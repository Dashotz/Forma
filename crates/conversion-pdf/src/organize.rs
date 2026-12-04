use crate::common::{validate_pdf_input, validate_pdf_output};
use conversion_core::{
    finalize_output, unique_output_path, CancellationToken, ConversionError, ConversionResult,
    JobOptions, JobState, OutputArtifact, PageInstruction, ProgressReporter, TempWorkspace,
};
use lopdf::{Document, Object, ObjectId};
use std::collections::HashSet;
use std::path::{Path, PathBuf};

/// Materialize inheritable page attributes (MediaBox, CropBox, Resources, Rotate)
/// onto a leaf page dictionary before reparenting it directly under the root /Pages node.
fn materialize_inherited_attrs(doc: &mut Document, page_id: ObjectId) {
    const INHERITABLE_KEYS: [&[u8]; 4] = [b"MediaBox", b"CropBox", b"Resources", b"Rotate"];
    let mut missing: Vec<(&[u8], Object)> = Vec::new();

    for key in INHERITABLE_KEYS {
        let already_on_page = doc
            .get_object(page_id)
            .ok()
            .and_then(|o| o.as_dict().ok())
            .is_some_and(|d| d.has(key));
        if already_on_page {
            continue;
        }

        let mut parent_id = doc
            .get_object(page_id)
            .ok()
            .and_then(|o| o.as_dict().ok())
            .and_then(|d| d.get(b"Parent").ok())
            .and_then(|o| o.as_reference().ok());

        for _ in 0..16 {
            let Some(pid) = parent_id else { break };
            let Ok(Object::Dictionary(pdict)) = doc.get_object(pid) else {
                break;
            };
            if let Ok(val) = pdict.get(key) {
                missing.push((key, val.clone()));
                break;
            }
            parent_id = pdict
                .get(b"Parent")
                .ok()
                .and_then(|o| o.as_reference().ok());
        }
    }

    if let Ok(Object::Dictionary(page_dict)) = doc.get_object_mut(page_id) {
        for (key, val) in missing {
            page_dict.set(key, val);
        }
    }
}

/// Reorder, rotate, or delete individual pages of a PDF according to `options.page_instructions`.
pub fn organize_pdf(
    input_paths: &[PathBuf],
    output_dir: Option<&Path>,
    options: &JobOptions,
    cancel: &CancellationToken,
    report: &ProgressReporter,
) -> ConversionResult<(Vec<OutputArtifact>, Vec<String>)> {
    if input_paths.len() != 1 {
        return Err(ConversionError::InvalidOptions(
            "Select 1 PDF file to organize.".to_string(),
        ));
    }

    let instructions: &[PageInstruction] = options
        .page_instructions
        .as_deref()
        .filter(|list| !list.is_empty())
        .ok_or_else(|| {
            ConversionError::InvalidOptions(
                "Keep at least 1 page before saving the organized PDF.".to_string(),
            )
        })?;

    let src_path = &input_paths[0];
    report(JobState::Inspecting, 12, "Inspecting PDF...".to_string());
    let mut doc = validate_pdf_input(src_path)?;
    let pages_map = doc.get_pages();
    let total_pages = pages_map.len() as u32;

    if total_pages == 0 {
        return Err(ConversionError::MalformedFile {
            file_name: src_path
                .file_name()
                .unwrap_or_default()
                .to_string_lossy()
                .to_string(),
            reason: "PDF contains 0 pages.".to_string(),
        });
    }

    // Validate every instruction up front
    for instr in instructions {
        if instr.page == 0 || instr.page > total_pages {
            return Err(ConversionError::InvalidOptions(format!(
                "Page {} is out of bounds (PDF has {total_pages} pages).",
                instr.page
            )));
        }
        if instr.rotation_delta.rem_euclid(90) != 0 {
            return Err(ConversionError::InvalidOptions(format!(
                "Rotation delta for page {} must be a multiple of 90 degrees.",
                instr.page
            )));
        }
    }

    if cancel.is_cancelled() {
        return Err(ConversionError::Cancelled);
    }

    report(
        JobState::Processing,
        45,
        format!("Organizing {} page(s)...", instructions.len()),
    );

    let root_pages_id = doc
        .catalog()
        .and_then(|cat| cat.get(b"Pages"))
        .and_then(|o| o.as_reference())
        .map_err(|e| ConversionError::MalformedFile {
            file_name: src_path
                .file_name()
                .unwrap_or_default()
                .to_string_lossy()
                .to_string(),
            reason: format!("Missing root /Pages dictionary: {e}"),
        })?;

    let mut used_pages: HashSet<u32> = HashSet::with_capacity(instructions.len());
    let mut new_kids: Vec<Object> = Vec::with_capacity(instructions.len());

    for instr in instructions {
        if cancel.is_cancelled() {
            return Err(ConversionError::Cancelled);
        }

        let orig_id = *pages_map.get(&instr.page).ok_or_else(|| {
            ConversionError::InvalidOptions(format!("Page {} was not found in PDF.", instr.page))
        })?;

        let target_id = if used_pages.insert(instr.page) {
            orig_id
        } else {
            let cloned_obj = doc
                .get_object(orig_id)
                .map_err(|e| ConversionError::EngineError(format!("Failed to clone page: {e}")))?
                .clone();
            doc.add_object(cloned_obj)
        };

        materialize_inherited_attrs(&mut doc, target_id);

        if let Ok(Object::Dictionary(dict)) = doc.get_object_mut(target_id) {
            dict.set("Parent", Object::Reference(root_pages_id));
            let delta = instr.rotation_delta.rem_euclid(360);
            if delta != 0 {
                let current = dict
                    .get(b"Rotate")
                    .ok()
                    .and_then(|o| o.as_i64().ok())
                    .unwrap_or(0) as i32;
                let next = (current + delta).rem_euclid(360);
                dict.set("Rotate", Object::Integer(next as i64));
            }
        }

        new_kids.push(Object::Reference(target_id));
    }

    let kept_count = new_kids.len() as i64;
    if let Ok(Object::Dictionary(root_pages)) = doc.get_object_mut(root_pages_id) {
        root_pages.set("Kids", Object::Array(new_kids));
        root_pages.set("Count", Object::Integer(kept_count));
    } else {
        return Err(ConversionError::EngineError(
            "Failed to update root /Pages dictionary.".to_string(),
        ));
    }

    doc.prune_objects();
    doc.renumber_objects();

    let workspace = TempWorkspace::new()?;
    let temp_out = workspace.file_path("organized.pdf");
    doc.save(&temp_out)
        .map_err(|e| ConversionError::EngineError(format!("Failed to write organized PDF: {e}")))?;

    report(
        JobState::Finalizing,
        85,
        "Validating organized PDF...".to_string(),
    );
    let out_pages = validate_pdf_output(&temp_out)?;
    if out_pages != instructions.len() as u32 {
        return Err(ConversionError::OutputValidationFailed(format!(
            "Expected {} page(s) in organized PDF, found {out_pages}.",
            instructions.len()
        )));
    }

    let dest_dir = output_dir
        .map(Path::to_path_buf)
        .or_else(|| src_path.parent().map(Path::to_path_buf))
        .unwrap_or_else(|| PathBuf::from("."));
    let stem = src_path
        .file_stem()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| "document".to_string());
    let dest_path = unique_output_path(&dest_dir, &format!("{stem}_organized"), "pdf");
    let size_bytes = finalize_output(&temp_out, &dest_path)?;

    let artifact = OutputArtifact {
        name: dest_path
            .file_name()
            .map(|n| n.to_string_lossy().to_string())
            .unwrap_or_default(),
        path: dest_path.to_string_lossy().to_string(),
        size_bytes,
    };

    Ok((vec![artifact], Vec::new()))
}
