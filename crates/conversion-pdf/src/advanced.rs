use crate::common::{
    append_overlay_to_page, pdf_escape_text, resolve_page_box, resolve_page_geometry,
    validate_pdf_input, validate_pdf_output,
};
use conversion_core::{
    finalize_output, unique_output_path, ConversionError, ConversionResult, OutputArtifact,
    TempWorkspace,
};
use lopdf::{dictionary, Object};
use serde::{Deserialize, Serialize};
use std::collections::BTreeSet;
use std::fs;
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PdfAdvancedReport {
    pub file_name: String,
    pub size_bytes: u64,
    pub version: String,
    pub page_count: usize,
    pub object_count: usize,
    pub first_page_pts: Option<(f32, f32)>,
    pub fonts: Vec<String>,
    pub metadata: Vec<(String, String)>,
}

/// Analyzes PDF version, page count, dimensions, embedded font names, object count, and metadata.
pub fn inspect_pdf_advanced(path: &Path) -> ConversionResult<PdfAdvancedReport> {
    let doc = validate_pdf_input(path)?;
    let meta = fs::metadata(path)?;
    let file_name = path
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_else(|| path.display().to_string());

    let pages = doc.get_pages();
    let first_page_pts = pages.values().next().map(|&pid| {
        let (_, _, w, h) = resolve_page_box(&doc, pid);
        (w, h)
    });

    let mut fonts = BTreeSet::new();
    for obj in doc.objects.values() {
        if let Ok(dict) = obj.as_dict() {
            if dict
                .get(b"Type")
                .ok()
                .and_then(|o| o.as_name().ok())
                .is_some_and(|n| n == b"Font")
            {
                if let Ok(bf) = dict.get(b"BaseFont").and_then(|o| o.as_name()) {
                    fonts.insert(String::from_utf8_lossy(bf).to_string());
                }
            }
        }
    }

    let mut metadata = Vec::new();
    if let Ok(info_ref) = doc.trailer.get(b"Info") {
        let info_dict = match info_ref {
            Object::Reference(id) => doc.get_dictionary(*id).ok(),
            Object::Dictionary(d) => Some(d),
            _ => None,
        };
        if let Some(d) = info_dict {
            for (k, v) in d.iter() {
                let key = String::from_utf8_lossy(k).to_string();
                let val = match v {
                    Object::String(bytes, _) => String::from_utf8_lossy(bytes).to_string(),
                    Object::Name(bytes) => String::from_utf8_lossy(bytes).to_string(),
                    other => format!("{other:?}"),
                };
                metadata.push((key, val));
            }
        }
    }

    Ok(PdfAdvancedReport {
        file_name,
        size_bytes: meta.len(),
        version: doc.version.clone(),
        page_count: pages.len(),
        object_count: doc.objects.len(),
        first_page_pts,
        fonts: fonts.into_iter().take(60).collect(),
        metadata,
    })
}

/// Removes document `/Info` metadata and catalog `/Metadata` stream from a PDF.
pub fn strip_pdf_metadata(path: &Path) -> ConversionResult<OutputArtifact> {
    let mut doc = validate_pdf_input(path)?;
    doc.trailer.remove(b"Info");
    if let Ok(cat_id) = doc.trailer.get(b"Root").and_then(|o| o.as_reference()) {
        if let Ok(cat) = doc.get_dictionary_mut(cat_id) {
            cat.remove(b"Metadata");
        }
    }
    let ws = TempWorkspace::new()?;
    let tmp = ws.file_path("clean.pdf");
    doc.save(&tmp)
        .map_err(|e| ConversionError::EngineError(format!("Failed to save cleaned PDF: {e}")))?;
    validate_pdf_output(&tmp)?;

    let dest_dir = path.parent().unwrap_or_else(|| Path::new("."));
    let stem = path
        .file_stem()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| "document".to_string());
    let dest = unique_output_path(dest_dir, &format!("{stem}_no_metadata"), "pdf");
    let size_bytes = finalize_output(&tmp, &dest)?;
    Ok(OutputArtifact {
        name: dest
            .file_name()
            .unwrap_or_default()
            .to_string_lossy()
            .to_string(),
        path: dest.to_string_lossy().to_string(),
        size_bytes,
    })
}

/// Extracts plain UTF-8 text from all pages of a PDF into a `.txt` file.
pub fn pdf_to_text(path: &Path) -> ConversionResult<OutputArtifact> {
    let doc = validate_pdf_input(path)?;
    let page_nums: Vec<u32> = doc.get_pages().keys().copied().collect();
    let mut combined = String::new();
    for p in page_nums {
        let page_text = doc.extract_text(&[p]).unwrap_or_default();
        combined.push_str(&format!("--- Page {p} ---\n{}\n\n", page_text.trim()));
    }
    let ws = TempWorkspace::new()?;
    let tmp = ws.file_path("extracted.txt");
    fs::write(&tmp, combined.as_bytes())?;

    let dest_dir = path.parent().unwrap_or_else(|| Path::new("."));
    let stem = path
        .file_stem()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| "document".to_string());
    let dest = unique_output_path(dest_dir, &format!("{stem}_text"), "txt");
    let size_bytes = finalize_output(&tmp, &dest)?;
    Ok(OutputArtifact {
        name: dest
            .file_name()
            .unwrap_or_default()
            .to_string_lossy()
            .to_string(),
        path: dest.to_string_lossy().to_string(),
        size_bytes,
    })
}

/// Stamps Bates numbers (e.g., `CASE-0001`, `CASE-0002`) in the bottom-right corner of every page.
pub fn bates_number_pdf(
    path: &Path,
    prefix: &str,
    start_num: u32,
    pad_digits: usize,
) -> ConversionResult<OutputArtifact> {
    let mut doc = validate_pdf_input(path)?;
    let pages: Vec<(u32, lopdf::ObjectId)> = doc.get_pages().into_iter().collect();
    let pad = pad_digits.clamp(1, 10);
    let clean_prefix = prefix.trim();

    let font_id = doc.add_object(dictionary! {
        "Type" => "Font",
        "Subtype" => "Type1",
        "BaseFont" => "Helvetica",
    });

    for (idx, (_, page_id)) in pages.iter().enumerate() {
        let num = start_num.saturating_add(idx as u32);
        let label = format!("{clean_prefix}{num:0pad$}");
        let geom = resolve_page_geometry(&doc, *page_id);
        let ctm = geom.visual_ctm_cmd();
        let tx = (geom.vis_w - 24.0 - (label.len() as f32 * 5.8)).max(18.0);
        let ty = 18.0;
        let stream = format!(
            "q\n{ctm}BT /FormaHelv 10 Tf 0.25 0.25 0.25 rg 1 0 0 1 {tx:.2} {ty:.2} Tm ({}) Tj ET Q\n",
            pdf_escape_text(&label)
        );
        append_overlay_to_page(
            &mut doc,
            *page_id,
            "FormaHelv",
            font_id,
            None,
            stream.into_bytes(),
        )?;
    }

    let ws = TempWorkspace::new()?;
    let tmp = ws.file_path("bates.pdf");
    doc.save(&tmp)
        .map_err(|e| ConversionError::EngineError(format!("Failed to save Bates PDF: {e}")))?;
    validate_pdf_output(&tmp)?;

    let dest_dir = path.parent().unwrap_or_else(|| Path::new("."));
    let stem = path
        .file_stem()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| "document".to_string());
    let dest: PathBuf = unique_output_path(dest_dir, &format!("{stem}_bates"), "pdf");
    let size_bytes = finalize_output(&tmp, &dest)?;
    Ok(OutputArtifact {
        name: dest
            .file_name()
            .unwrap_or_default()
            .to_string_lossy()
            .to_string(),
        path: dest.to_string_lossy().to_string(),
        size_bytes,
    })
}
