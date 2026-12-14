use crate::common::{validate_pdf_input, validate_pdf_output};
use conversion_core::{
    finalize_output, unique_output_path, ConversionError, ConversionResult, OutputArtifact,
    TempWorkspace,
};
use lopdf::content::{Content, Operation};
use lopdf::{Document, Object, ObjectId};
use std::collections::HashSet;
use std::path::{Path, PathBuf};

#[derive(Debug, Clone)]
pub struct WatermarkRemovalReport {
    pub artifact: OutputArtifact,
    pub removed_blocks: usize,
    pub pages_cleaned: usize,
}

fn collect_transparent_gstates(doc: &Document, page_id: ObjectId) -> HashSet<String> {
    let mut out = HashSet::new();
    let res_obj = doc
        .get_page_resources(page_id)
        .ok()
        .and_then(|(opt_dict, ids)| {
            opt_dict.or_else(|| ids.first().and_then(|id| doc.get_dictionary(*id).ok()))
        });
    let Some(res) = res_obj else {
        return out;
    };
    let gs_dict = match res.get(b"ExtGState") {
        Ok(Object::Reference(r)) => doc.get_dictionary(*r).ok(),
        Ok(Object::Dictionary(d)) => Some(d),
        _ => None,
    };
    let Some(gs_map) = gs_dict else {
        return out;
    };

    for (name_bytes, val) in gs_map.iter() {
        let dict = match val {
            Object::Reference(r) => doc.get_dictionary(*r).ok(),
            Object::Dictionary(d) => Some(d),
            _ => None,
        };
        if let Some(d) = dict {
            let ca = obj_to_f32(d.get(b"ca").ok());
            let ca_stroke = obj_to_f32(d.get(b"CA").ok());
            if ca.is_some_and(|v| v < 0.85) || ca_stroke.is_some_and(|v| v < 0.85) {
                out.insert(String::from_utf8_lossy(name_bytes).to_string());
            }
        }
    }
    out
}

fn obj_to_f32(obj: Option<&Object>) -> Option<f32> {
    match obj {
        Some(Object::Real(v)) => Some(*v),
        Some(Object::Integer(v)) => Some(*v as f32),
        _ => None,
    }
}

fn extract_text_from_op(op: &Operation) -> String {
    match op.operator.as_str() {
        "Tj" | "'" | "\"" => op
            .operands
            .iter()
            .filter_map(|o| match o {
                Object::String(bytes, _) => Some(String::from_utf8_lossy(bytes).to_string()),
                _ => None,
            })
            .collect::<Vec<_>>()
            .join(""),
        "TJ" => {
            let mut s = String::new();
            for o in &op.operands {
                if let Object::Array(arr) = o {
                    for item in arr {
                        if let Object::String(bytes, _) = item {
                            s.push_str(&String::from_utf8_lossy(bytes));
                        }
                    }
                }
            }
            s
        }
        _ => String::new(),
    }
}

fn is_watermark_bdc(op: &Operation) -> bool {
    if op.operator != "BDC" && op.operator != "BMC" {
        return false;
    }
    for operand in &op.operands {
        match operand {
            Object::Name(n) => {
                let s = String::from_utf8_lossy(n).to_ascii_lowercase();
                if s.contains("watermark") {
                    return true;
                }
            }
            Object::Dictionary(d) => {
                if let Ok(Object::Name(sub)) = d.get(b"Subtype") {
                    if String::from_utf8_lossy(sub).eq_ignore_ascii_case("watermark") {
                        return true;
                    }
                }
            }
            _ => {}
        }
    }
    false
}

/// Removes matching text watermarks, /Watermark marked-content artifacts,
/// and semi-transparent overlay blocks from a PDF while keeping real text vector-sharp.
pub fn remove_pdf_watermark(
    src_path: &Path,
    target_text: Option<&str>,
    remove_transparent_overlays: bool,
    output_dir: Option<&Path>,
) -> ConversionResult<WatermarkRemovalReport> {
    let mut doc = validate_pdf_input(src_path)?;
    let needle = target_text
        .map(|s| s.trim().to_ascii_lowercase())
        .filter(|s| !s.is_empty());

    let page_ids: Vec<ObjectId> = doc.get_pages().values().copied().collect();
    let mut removed_blocks = 0usize;
    let mut pages_cleaned = 0usize;

    for page_id in page_ids {
        let transparent_gs = if remove_transparent_overlays {
            collect_transparent_gstates(&doc, page_id)
        } else {
            HashSet::new()
        };

        let Ok(raw_bytes) = doc.get_page_content(page_id) else {
            continue;
        };
        let Ok(content) = Content::decode(&raw_bytes) else {
            continue;
        };

        let mut kept: Vec<Operation> = Vec::with_capacity(content.operations.len());
        let mut page_removed = 0usize;
        let ops = content.operations;
        let mut i = 0usize;

        while i < ops.len() {
            // 1. Strip /Watermark BDC..EMC blocks
            if is_watermark_bdc(&ops[i]) {
                let mut depth = 1usize;
                i += 1;
                while i < ops.len() && depth > 0 {
                    if ops[i].operator == "BDC" || ops[i].operator == "BMC" {
                        depth += 1;
                    } else if ops[i].operator == "EMC" {
                        depth -= 1;
                    }
                    i += 1;
                }
                page_removed += 1;
                continue;
            }

            // 2. Strip q ... Q blocks that use a transparent ExtGState or contain matching watermark text
            if ops[i].operator == "q" {
                let start = i;
                let mut depth = 1usize;
                let mut j = i + 1;
                let mut uses_transparent_gs = false;
                let mut block_text = String::new();
                while j < ops.len() && depth > 0 {
                    if ops[j].operator == "q" {
                        depth += 1;
                    } else if ops[j].operator == "Q" {
                        depth -= 1;
                    } else if ops[j].operator == "gs" {
                        if let Some(Object::Name(n)) = ops[j].operands.first() {
                            if transparent_gs.contains(&String::from_utf8_lossy(n).to_string()) {
                                uses_transparent_gs = true;
                            }
                        }
                    } else {
                        block_text.push_str(&extract_text_from_op(&ops[j]));
                    }
                    j += 1;
                }
                let text_matches = needle
                    .as_ref()
                    .is_some_and(|n| block_text.to_ascii_lowercase().contains(n));
                if uses_transparent_gs || text_matches {
                    page_removed += 1;
                    i = j;
                    continue;
                }
                kept.push(ops[start].clone());
                i += 1;
                continue;
            }

            // 3. Strip standalone BT ... ET blocks matching target_text
            if ops[i].operator == "BT" && needle.is_some() {
                let start = i;
                let mut j = i + 1;
                let mut block_text = String::new();
                while j < ops.len() && ops[j].operator != "ET" {
                    block_text.push_str(&extract_text_from_op(&ops[j]));
                    j += 1;
                }
                if j < ops.len() && ops[j].operator == "ET" {
                    j += 1;
                }
                if needle
                    .as_ref()
                    .is_some_and(|n| block_text.to_ascii_lowercase().contains(n))
                {
                    page_removed += 1;
                    i = j;
                    continue;
                }
                kept.extend_from_slice(&ops[start..j]);
                i = j;
                continue;
            }

            kept.push(ops[i].clone());
            i += 1;
        }

        if page_removed > 0 {
            let new_content = Content { operations: kept };
            if let Ok(encoded) = new_content.encode() {
                let _ = doc.change_page_content(page_id, encoded);
                removed_blocks += page_removed;
                pages_cleaned += 1;
            }
        }
    }

    let workspace = TempWorkspace::new()?;
    let temp_pdf = workspace.file_path("watermark-removed.pdf");
    doc.save(&temp_pdf)
        .map_err(|e| ConversionError::EngineError(format!("Failed to save cleaned PDF: {e}")))?;
    validate_pdf_output(&temp_pdf)?;

    let dest_dir = output_dir
        .map(Path::to_path_buf)
        .or_else(|| src_path.parent().map(Path::to_path_buf))
        .unwrap_or_else(|| PathBuf::from("."));
    let stem = src_path
        .file_stem()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| "document".to_string());
    let dest_path = unique_output_path(&dest_dir, &format!("{stem}_cleaned"), "pdf");
    let size_bytes = finalize_output(&temp_pdf, &dest_path)?;

    Ok(WatermarkRemovalReport {
        artifact: OutputArtifact {
            name: dest_path
                .file_name()
                .map(|n| n.to_string_lossy().to_string())
                .unwrap_or_default(),
            path: dest_path.to_string_lossy().to_string(),
            size_bytes,
        },
        removed_blocks,
        pages_cleaned,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::watermark::watermark_pdf;
    use conversion_core::{CancellationToken, JobOptions, ProgressReporter};
    use std::sync::Arc;

    #[test]
    fn removes_stamped_text_watermark_while_preserving_pdf() {
        let tmp = TempWorkspace::new().unwrap();
        let md = tmp.file_path("src.md");
        std::fs::write(
            &md,
            "# Quarterly Report\n\nReal body content stays intact.\n",
        )
        .unwrap();
        let noop: ProgressReporter = Arc::new(|_, _, _| {});
        let cancel = CancellationToken::new();
        let (md_out, _) = crate::markdown_to_pdf(
            &[md],
            Some(tmp.path()),
            &JobOptions::default(),
            &cancel,
            &noop,
        )
        .unwrap();

        let wm_opts = JobOptions {
            watermark_text: Some("CONFIDENTIAL".to_string()),
            watermark_opacity: Some(0.3),
            ..Default::default()
        };
        let (wm_out, _) = watermark_pdf(
            &[PathBuf::from(&md_out[0].path)],
            Some(tmp.path()),
            &wm_opts,
            &cancel,
            &noop,
        )
        .unwrap();

        let report = remove_pdf_watermark(
            Path::new(&wm_out[0].path),
            Some("CONFIDENTIAL"),
            true,
            Some(tmp.path()),
        )
        .unwrap();
        assert!(report.removed_blocks >= 1);
        assert_eq!(report.pages_cleaned, 1);
        assert!(Path::new(&report.artifact.path).is_file());
    }
}
