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

/// Resolved visual geometry of a PDF page (CropBox preferred over MediaBox, plus inherited `/Rotate`).
#[derive(Debug, Clone, Copy)]
pub(crate) struct PageGeometry {
    pub x0: f32,
    pub y0: f32,
    pub raw_w: f32,
    pub raw_h: f32,
    pub rotate: i32,
    pub vis_w: f32,
    pub vis_h: f32,
}

impl PageGeometry {
    /// Emits a PDF `cm` operator mapping upright visual coordinates `(0..vis_w, 0..vis_h)`
    /// into the page's raw PDF coordinate space, compensating for CropBox origin and `/Rotate`.
    pub fn visual_ctm_cmd(&self) -> String {
        match self.rotate {
            90 => format!("0 1 -1 0 {:.2} {:.2} cm\n", self.x0 + self.raw_w, self.y0),
            180 => format!(
                "-1 0 0 -1 {:.2} {:.2} cm\n",
                self.x0 + self.raw_w,
                self.y0 + self.raw_h
            ),
            270 => format!("0 -1 1 0 {:.2} {:.2} cm\n", self.x0, self.y0 + self.raw_h),
            _ => format!("1 0 0 1 {:.2} {:.2} cm\n", self.x0, self.y0),
        }
    }
}

fn find_inherited_box(
    doc: &Document,
    page_id: ObjectId,
    key: &[u8],
) -> Option<(f32, f32, f32, f32)> {
    let mut current_id = Some(page_id);
    for _ in 0..8 {
        let id = current_id?;
        let Ok(Object::Dictionary(dict)) = doc.get_object(id) else {
            break;
        };
        if let Ok(arr) = dict.get(key).and_then(|o| o.as_array()) {
            if arr.len() == 4 {
                let to_f32 = |o: &Object| -> f32 {
                    match o {
                        Object::Real(v) => *v,
                        Object::Integer(v) => *v as f32,
                        _ => 0.0,
                    }
                };
                let x0 = to_f32(&arr[0]).min(to_f32(&arr[2]));
                let y0 = to_f32(&arr[1]).min(to_f32(&arr[3]));
                let x1 = to_f32(&arr[0]).max(to_f32(&arr[2]));
                let y1 = to_f32(&arr[1]).max(to_f32(&arr[3]));
                if (x1 - x0) > 1.0 && (y1 - y0) > 1.0 {
                    return Some((x0, y0, x1 - x0, y1 - y0));
                }
            }
        }
        current_id = dict.get(b"Parent").ok().and_then(|o| o.as_reference().ok());
    }
    None
}

/// Resolve a page's effective `/Rotate` (0, 90, 180, or 270), checking inherited Parent dictionaries.
pub(crate) fn resolve_page_rotation(doc: &Document, page_id: ObjectId) -> i32 {
    let mut current_id = Some(page_id);
    for _ in 0..8 {
        let Some(id) = current_id else { break };
        let Ok(Object::Dictionary(dict)) = doc.get_object(id) else {
            break;
        };
        if let Ok(rot) = dict.get(b"Rotate").and_then(|o| o.as_i64()) {
            let norm = (rot as i32).rem_euclid(360);
            return match norm {
                90 | 180 | 270 => norm,
                _ => 0,
            };
        }
        current_id = dict.get(b"Parent").ok().and_then(|o| o.as_reference().ok());
    }
    0
}

/// Resolve a page's CropBox/MediaBox and `/Rotate` into upright visual dimensions.
pub(crate) fn resolve_page_geometry(doc: &Document, page_id: ObjectId) -> PageGeometry {
    let (x0, y0, raw_w, raw_h) = find_inherited_box(doc, page_id, b"CropBox")
        .or_else(|| find_inherited_box(doc, page_id, b"MediaBox"))
        .unwrap_or((0.0, 0.0, 595.28, 841.89));
    let rotate = resolve_page_rotation(doc, page_id);
    let (vis_w, vis_h) = if rotate == 90 || rotate == 270 {
        (raw_h, raw_w)
    } else {
        (raw_w, raw_h)
    };
    PageGeometry {
        x0,
        y0,
        raw_w,
        raw_h,
        rotate,
        vis_w,
        vis_h,
    }
}

/// Resolve a page's visual bounding box `(x0, y0, vis_w, vis_h)` in PDF points.
pub(crate) fn resolve_page_box(doc: &Document, page_id: ObjectId) -> (f32, f32, f32, f32) {
    let g = resolve_page_geometry(doc, page_id);
    (g.x0, g.y0, g.vis_w, g.vis_h)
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

/// Safely injects an Image XObject (and optional ExtGState) into a page's Resources and appends an overlay stream.
pub(crate) fn append_xobject_overlay_to_page(
    doc: &mut Document,
    page_id: ObjectId,
    xobj_key: &str,
    xobj_id: ObjectId,
    ext_gstate: Option<(&str, ObjectId)>,
    overlay_bytes: Vec<u8>,
) -> ConversionResult<()> {
    let overlay_stream_id = doc.add_object(Stream::new(dictionary! {}, overlay_bytes));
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
    let mut xobj_dict = match resources_dict.get(b"XObject").ok().cloned() {
        Some(Object::Dictionary(d)) => d,
        Some(Object::Reference(xid)) => doc
            .get_object(xid)
            .ok()
            .and_then(|o| o.as_dict().ok())
            .cloned()
            .unwrap_or_default(),
        _ => lopdf::Dictionary::new(),
    };
    xobj_dict.set(xobj_key, Object::Reference(xobj_id));
    resources_dict.set("XObject", Object::Dictionary(xobj_dict));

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
