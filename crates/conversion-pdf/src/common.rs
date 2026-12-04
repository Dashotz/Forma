use conversion_core::{
    detect_magic_format, inspect_file, ConversionError, ConversionResult, DetectedFormat,
};
use lopdf::{dictionary, Document, Object, ObjectId, Stream};
use std::path::Path;
pub(crate) fn validate_pdf_input(path: &Path) -> ConversionResult<Document> {
    let info = inspect_file(path)?;
    if info.format != DetectedFormat::Pdf {
        return Err(ConversionError::UnsupportedFormat {
            file_name: info.name,
            detected: info.format.as_str().to_string(),
        });
    }
    if info.is_encrypted {
        return Err(ConversionError::EncryptedPdf(info.name));
    }
    Document::load(path).map_err(|e| ConversionError::MalformedFile {
        file_name: info.name,
        reason: format!("Failed to parse PDF: {e}"),
    })
}

pub(crate) fn validate_pdf_output(path: &Path) -> ConversionResult<u32> {
    let fmt = detect_magic_format(path)?;
    if fmt != DetectedFormat::Pdf {
        return Err(ConversionError::OutputValidationFailed(
            "Generated file does not have a valid PDF header.".to_string(),
        ));
    }
    let doc = Document::load(path).map_err(|e| {
        ConversionError::OutputValidationFailed(format!(
            "Generated PDF failed integrity check: {e}"
        ))
    })?;
    let pages = doc.get_pages().len() as u32;
    if pages == 0 {
        return Err(ConversionError::OutputValidationFailed(
            "Generated PDF contains 0 pages.".to_string(),
        ));
    }
    Ok(pages)
}

/// Helper: extract a subset of 1-based page numbers from a loaded PDF into a brand-new clean Document.
pub(crate) fn extract_pages_document(
    src: &Document,
    pages_1based: &[u32],
) -> ConversionResult<Document> {
    let mut doc = src.clone();
    let total = doc.get_pages().len() as u32;
    let keep: std::collections::HashSet<u32> = pages_1based.iter().copied().collect();
    let to_delete: Vec<u32> = (1..=total).filter(|p| !keep.contains(p)).collect();
    if !to_delete.is_empty() {
        doc.delete_pages(&to_delete);
    }
    doc.prune_objects();
    doc.renumber_objects();
    Ok(doc)
}

pub(crate) fn pdf_escape_text(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    for ch in input.chars() {
        // Standard Type1 Helvetica supports WinAnsi/ASCII; replace non-ASCII safely
        let c = if ch.is_ascii() { ch } else { ' ' };
        match c {
            '\\' => out.push_str(r"\\"),
            '(' => out.push_str(r"\("),
            ')' => out.push_str(r"\)"),
            '\r' | '\n' => out.push(' '),
            other => out.push(other),
        }
    }
    out
}

/// Resolve a page's MediaBox (width, height) in PDF points, checking inherited Parent dictionaries.
pub(crate) fn resolve_page_box(doc: &Document, page_id: ObjectId) -> (f32, f32, f32, f32) {
    let mut current_id = Some(page_id);
    for _ in 0..8 {
        let Some(id) = current_id else { break };
        let Ok(Object::Dictionary(dict)) = doc.get_object(id) else {
            break;
        };
        if let Ok(mb) = dict.get(b"MediaBox").and_then(|o| o.as_array()) {
            if mb.len() == 4 {
                let to_f32 = |o: &Object| -> f32 {
                    match o {
                        Object::Real(v) => *v,
                        Object::Integer(v) => *v as f32,
                        _ => 0.0,
                    }
                };
                let x0 = to_f32(&mb[0]);
                let y0 = to_f32(&mb[1]);
                let x1 = to_f32(&mb[2]);
                let y1 = to_f32(&mb[3]);
                if (x1 - x0).abs() > 1.0 && (y1 - y0).abs() > 1.0 {
                    return (x0, y0, (x1 - x0).abs(), (y1 - y0).abs());
                }
            }
        }
        current_id = dict.get(b"Parent").ok().and_then(|o| o.as_reference().ok());
    }
    (0.0, 0.0, 595.28, 841.89)
}

/// Safely injects a font (and optional ExtGState) into a page's Resources and appends an overlay content stream.
pub(crate) fn append_overlay_to_page(
    doc: &mut Document,
    page_id: ObjectId,
    font_key: &str,
    font_id: ObjectId,
    ext_gstate: Option<(&str, ObjectId)>,
    overlay_bytes: Vec<u8>,
) -> ConversionResult<()> {
    let overlay_stream_id = doc.add_object(Stream::new(dictionary! {}, overlay_bytes));

    // Resolve or create Resources dictionary (cloning if shared via Reference so we don't mutate unrelated pages unexpectedly)
    let res_obj = doc
        .get_object(page_id)
        .ok()
        .and_then(|o| o.as_dict().ok())
        .and_then(|d| d.get(b"Resources").ok())
        .cloned();

    let mut resources_dict = match res_obj {
        Some(Object::Dictionary(d)) => d,
        Some(Object::Reference(rid)) => doc
            .get_object(rid)
            .ok()
            .and_then(|o| o.as_dict().ok())
            .cloned()
            .unwrap_or_default(),
        _ => lopdf::Dictionary::new(),
    };

    // Update /Font sub-dictionary
    let mut font_dict = match resources_dict.get(b"Font").ok().cloned() {
        Some(Object::Dictionary(d)) => d,
        Some(Object::Reference(fid)) => doc
            .get_object(fid)
            .ok()
            .and_then(|o| o.as_dict().ok())
            .cloned()
            .unwrap_or_default(),
        _ => lopdf::Dictionary::new(),
    };
    font_dict.set(font_key, Object::Reference(font_id));
    resources_dict.set("Font", Object::Dictionary(font_dict));

    // Optionally update /ExtGState sub-dictionary
    if let Some((gs_key, gs_id)) = ext_gstate {
        let mut gs_dict = match resources_dict.get(b"ExtGState").ok().cloned() {
            Some(Object::Dictionary(d)) => d,
            Some(Object::Reference(gid)) => doc
                .get_object(gid)
                .ok()
                .and_then(|o| o.as_dict().ok())
                .cloned()
                .unwrap_or_default(),
            _ => lopdf::Dictionary::new(),
        };
        gs_dict.set(gs_key, Object::Reference(gs_id));
        resources_dict.set("ExtGState", Object::Dictionary(gs_dict));
    }

    // Wrap existing page contents in q ... Q so existing CTM/graphics state cannot distort our overlay
    let existing_contents = doc
        .get_object(page_id)
        .ok()
        .and_then(|o| o.as_dict().ok())
        .and_then(|d| d.get(b"Contents").ok())
        .cloned();

    let q_open_id = doc.add_object(Stream::new(dictionary! {}, b"q\n".to_vec()));
    let q_close_id = doc.add_object(Stream::new(dictionary! {}, b"\nQ\n".to_vec()));

    let mut new_contents: Vec<Object> = Vec::new();
    match existing_contents {
        Some(Object::Reference(cid)) => {
            new_contents.push(Object::Reference(q_open_id));
            new_contents.push(Object::Reference(cid));
            new_contents.push(Object::Reference(q_close_id));
        }
        Some(Object::Array(arr)) => {
            new_contents.push(Object::Reference(q_open_id));
            new_contents.extend(arr);
            new_contents.push(Object::Reference(q_close_id));
        }
        _ => {}
    }
    new_contents.push(Object::Reference(overlay_stream_id));

    if let Ok(Object::Dictionary(page_dict)) = doc.get_object_mut(page_id) {
        page_dict.set("Resources", Object::Dictionary(resources_dict));
        page_dict.set("Contents", Object::Array(new_contents));
    }
    Ok(())
}
