use crate::common::{validate_pdf_input, validate_pdf_output};
use conversion_core::{
    finalize_output, unique_output_path, CancellationToken, ConversionError, ConversionResult,
    ImageTargetFormat, JobOptions, OutputArtifact, ProgressReporter, TempWorkspace,
};
use image::codecs::jpeg::JpegEncoder;
use lopdf::content::{Content, Operation};
use lopdf::{dictionary, Document, Object, Stream};
use std::collections::HashMap;
use std::path::{Path, PathBuf};

/// Replaces specific 1-based pages of an existing PDF with flattened PNG images (e.g. signed or
/// permanently redacted pages), while keeping all untouched pages 100% vector-intact.
pub fn save_flattened_pdf_pages(
    src_pdf: &Path,
    edited_pages: &[(u32, Vec<u8>)],
) -> ConversionResult<OutputArtifact> {
    if edited_pages.is_empty() {
        return Err(ConversionError::InvalidOptions(
            "Make at least one signature or redaction before saving.".to_string(),
        ));
    }

    let mut doc = validate_pdf_input(src_pdf)?;
    let pages_map = doc.get_pages();
    let edited_lookup: HashMap<u32, &[u8]> = edited_pages
        .iter()
        .map(|(p, bytes)| (*p, bytes.as_slice()))
        .collect();

    for (page_num, page_id) in pages_map {
        let Some(&png_bytes) = edited_lookup.get(&page_num) else {
            continue;
        };
        let img = image::load_from_memory(png_bytes).map_err(|e| {
            ConversionError::EngineError(format!("Invalid edited page {page_num} image: {e}"))
        })?;
        let rgb = conversion_images::flatten_to_rgb(&img, [255, 255, 255]);
        let (px_w, px_h) = rgb.dimensions();

        let mut jpeg_bytes = Vec::new();
        {
            let mut enc = JpegEncoder::new_with_quality(&mut jpeg_bytes, 92);
            enc.encode_image(&rgb).map_err(|e| {
                ConversionError::EngineError(format!("Failed encoding edited page {page_num}: {e}"))
            })?;
        }

        let geom = crate::common::resolve_page_geometry(&doc, page_id);
        let page_w = geom.vis_w;
        let page_h = geom.vis_h;

        let image_id = doc.add_object(Stream::new(
            dictionary! {
                "Type" => "XObject",
                "Subtype" => "Image",
                "Width" => px_w as i64,
                "Height" => px_h as i64,
                "ColorSpace" => "DeviceRGB",
                "BitsPerComponent" => 8,
                "Filter" => "DCTDecode",
            },
            jpeg_bytes,
        ));
        let content = Content {
            operations: vec![
                Operation::new("q", vec![]),
                Operation::new(
                    "cm",
                    vec![
                        page_w.into(),
                        0.into(),
                        0.into(),
                        page_h.into(),
                        0.into(),
                        0.into(),
                    ],
                ),
                Operation::new("Do", vec![Object::Name(b"Im0".to_vec())]),
                Operation::new("Q", vec![]),
            ],
        };
        let content_id = doc.add_object(Stream::new(
            dictionary! {},
            content.encode().unwrap_or_default(),
        ));
        let resources_id = doc.add_object(dictionary! {
            "XObject" => dictionary! { "Im0" => image_id },
        });

        // Replace page contents & normalize MediaBox/Rotate so redacted text streams are completely gone
        if let Ok(Object::Dictionary(page_dict)) = doc.get_object_mut(page_id) {
            page_dict.set(
                "MediaBox",
                vec![0.into(), 0.into(), page_w.into(), page_h.into()],
            );
            page_dict.remove(b"CropBox");
            page_dict.set("Rotate", Object::Integer(0));
            page_dict.set("Resources", Object::Reference(resources_id));
            page_dict.set("Contents", Object::Reference(content_id));
        }
    }

    doc.prune_objects();
    let ws = TempWorkspace::new()?;
    let tmp = ws.file_path("signed_redacted.pdf");
    doc.save(&tmp)
        .map_err(|e| ConversionError::EngineError(format!("Failed writing signed PDF: {e}")))?;
    validate_pdf_output(&tmp)?;

    let dest_dir = src_pdf.parent().unwrap_or_else(|| Path::new("."));
    let stem = src_pdf
        .file_stem()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| "document".to_string());
    let dest: PathBuf = unique_output_path(dest_dir, &format!("{stem}_signed"), "pdf");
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

/// Builds a printable 2-Up (landscape A4) or 4-Up (portrait A4) multi-page PDF sheet layout.
pub fn nup_pdf(
    src_pdf: &Path,
    pages_per_sheet: u8,
    cancel: &CancellationToken,
    report: &ProgressReporter,
) -> ConversionResult<OutputArtifact> {
    let per_sheet = if pages_per_sheet == 4 { 4usize } else { 2usize };
    let ws = TempWorkspace::new()?;
    let render_opts = JobOptions {
        target_format: Some(ImageTargetFormat::Png),
        dpi: Some(180),
        ..Default::default()
    };
    let (rendered, _) = crate::render::pdf_to_images(
        &[src_pdf.to_path_buf()],
        Some(ws.path()),
        &render_opts,
        cancel,
        report,
    )?;
    if rendered.is_empty() {
        return Err(ConversionError::EngineError(
            "PDF renderer produced 0 pages for N-Up layout.".to_string(),
        ));
    }

    // 2-Up = A4 landscape (841.89 x 595.28), 4-Up = A4 portrait (595.28 x 841.89)
    let (sheet_w, sheet_h, cols, rows) = if per_sheet == 4 {
        (595.28f32, 841.89f32, 2usize, 2usize)
    } else {
        (841.89f32, 595.28f32, 2usize, 1usize)
    };
    let margin = 20.0f32;
    let gap = 14.0f32;
    let cell_w = (sheet_w - margin * 2.0 - gap * (cols - 1) as f32) / cols as f32;
    let cell_h = (sheet_h - margin * 2.0 - gap * (rows - 1) as f32) / rows as f32;

    let mut out_doc = Document::with_version("1.5");
    let pages_id = out_doc.new_object_id();
    let mut sheet_ids = Vec::new();

    for chunk in rendered.chunks(per_sheet) {
        if cancel.is_cancelled() {
            return Err(ConversionError::Cancelled);
        }
        let mut ops = Vec::new();
        let mut xobjects = lopdf::Dictionary::new();

        for (slot, art) in chunk.iter().enumerate() {
            let img = conversion_images::load_image_oriented(Path::new(&art.path))?;
            let rgb = conversion_images::flatten_to_rgb(&img, [255, 255, 255]);
            let (pw, ph) = rgb.dimensions();
            let mut jpeg = Vec::new();
            {
                let mut enc = JpegEncoder::new_with_quality(&mut jpeg, 88);
                enc.encode_image(&rgb).map_err(|e| {
                    ConversionError::EngineError(format!("N-Up JPEG encode failed: {e}"))
                })?;
            }
            let img_id = out_doc.add_object(Stream::new(
                dictionary! {
                    "Type" => "XObject",
                    "Subtype" => "Image",
                    "Width" => pw as i64,
                    "Height" => ph as i64,
                    "ColorSpace" => "DeviceRGB",
                    "BitsPerComponent" => 8,
                    "Filter" => "DCTDecode",
                },
                jpeg,
            ));
            let name = format!("Im{slot}");
            xobjects.set(name.as_str(), Object::Reference(img_id));

            let col = slot % cols;
            let row = slot / cols;
            let cx = margin + (col as f32) * (cell_w + gap);
            let cy = sheet_h - margin - ((row + 1) as f32) * cell_h - (row as f32) * gap;
            let scale = (cell_w / pw.max(1) as f32).min(cell_h / ph.max(1) as f32);
            let dw = (pw as f32) * scale;
            let dh = (ph as f32) * scale;
            let dx = cx + (cell_w - dw) * 0.5;
            let dy = cy + (cell_h - dh) * 0.5;

            ops.push(Operation::new("q", vec![]));
            ops.push(Operation::new(
                "cm",
                vec![
                    dw.into(),
                    0.into(),
                    0.into(),
                    dh.into(),
                    dx.into(),
                    dy.into(),
                ],
            ));
            ops.push(Operation::new("Do", vec![Object::Name(name.into_bytes())]));
            ops.push(Operation::new("Q", vec![]));
        }

        let content_id = out_doc.add_object(Stream::new(
            dictionary! {},
            Content { operations: ops }.encode().unwrap_or_default(),
        ));
        let resources_id = out_doc.add_object(dictionary! { "XObject" => xobjects });
        let page_id = out_doc.add_object(dictionary! {
            "Type" => "Page",
            "Parent" => pages_id,
            "MediaBox" => vec![0.into(), 0.into(), sheet_w.into(), sheet_h.into()],
            "Resources" => resources_id,
            "Contents" => content_id,
        });
        sheet_ids.push(page_id);
    }

    out_doc.objects.insert(
        pages_id,
        Object::Dictionary(dictionary! {
            "Type" => "Pages",
            "Kids" => sheet_ids.iter().map(|&id| Object::Reference(id)).collect::<Vec<_>>(),
            "Count" => sheet_ids.len() as i64,
        }),
    );
    let catalog_id = out_doc.add_object(dictionary! {
        "Type" => "Catalog",
        "Pages" => pages_id,
    });
    out_doc.trailer.set("Root", catalog_id);

    let tmp = ws.file_path("nup.pdf");
    out_doc
        .save(&tmp)
        .map_err(|e| ConversionError::EngineError(format!("Failed writing N-Up PDF: {e}")))?;
    validate_pdf_output(&tmp)?;

    let dest_dir = src_pdf.parent().unwrap_or_else(|| Path::new("."));
    let stem = src_pdf
        .file_stem()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| "document".to_string());
    let dest = unique_output_path(dest_dir, &format!("{stem}_{per_sheet}up"), "pdf");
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
