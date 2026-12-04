use crate::common::{validate_pdf_input, validate_pdf_output};
use conversion_core::{
    finalize_output, unique_output_path, CancellationToken, ConversionError, ConversionResult,
    JobOptions, JobState, OutputArtifact, ProgressReporter, TempWorkspace,
};
use lopdf::{Document, Object, ObjectId};
use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
pub fn merge_pdfs(
    input_paths: &[PathBuf],
    output_dir: Option<&Path>,
    options: &JobOptions,
    cancel: &CancellationToken,
    report: &ProgressReporter,
) -> ConversionResult<(Vec<OutputArtifact>, Vec<String>)> {
    if input_paths.len() < 2 {
        return Err(ConversionError::InvalidOptions(
            "Select at least 2 PDF files to merge.".to_string(),
        ));
    }

    report(
        JobState::Inspecting,
        5,
        format!("Inspecting {} PDF files...", input_paths.len()),
    );

    let mut documents = Vec::with_capacity(input_paths.len());
    for path in input_paths {
        if cancel.is_cancelled() {
            return Err(ConversionError::Cancelled);
        }
        documents.push(validate_pdf_input(path)?);
    }

    report(
        JobState::Processing,
        25,
        "Merging PDF documents...".to_string(),
    );

    let mut max_id = 1u32;
    let mut documents_pages: BTreeMap<ObjectId, Object> = BTreeMap::new();
    let mut documents_objects: BTreeMap<ObjectId, Object> = BTreeMap::new();
    let mut merged = Document::with_version("1.5");

    let total_docs = documents.len();
    for (idx, mut doc) in documents.into_iter().enumerate() {
        if cancel.is_cancelled() {
            return Err(ConversionError::Cancelled);
        }
        doc.renumber_objects_with(max_id);
        max_id = doc.max_id + 1;

        for (_, object_id) in doc.get_pages() {
            if let Ok(obj) = doc.get_object(object_id) {
                documents_pages.insert(object_id, obj.to_owned());
            }
        }
        documents_objects.extend(doc.objects);

        let pct = 25 + (((idx + 1) * 50) / total_docs) as u8;
        report(
            JobState::Processing,
            pct,
            format!("Merged {}/{} documents...", idx + 1, total_docs),
        );
    }

    let mut catalog_object: Option<(ObjectId, Object)> = None;
    let mut pages_object: Option<(ObjectId, Object)> = None;

    for (object_id, object) in documents_objects {
        match object.type_name().unwrap_or(b"") {
            b"Catalog" => {
                catalog_object = Some((
                    if let Some((id, _)) = catalog_object {
                        id
                    } else {
                        object_id
                    },
                    object,
                ));
            }
            b"Pages" => {
                if let Ok(dictionary) = object.as_dict() {
                    let mut dictionary = dictionary.clone();
                    if let Some((_, ref existing)) = pages_object {
                        if let Ok(old_dict) = existing.as_dict() {
                            dictionary.extend(old_dict);
                        }
                    }
                    pages_object = Some((
                        if let Some((id, _)) = pages_object {
                            id
                        } else {
                            object_id
                        },
                        Object::Dictionary(dictionary),
                    ));
                }
            }
            b"Page" | b"Outlines" | b"Outline" => {}
            _ => {
                merged.objects.insert(object_id, object);
            }
        }
    }

    let (pages_id, pages_obj) = pages_object.ok_or_else(|| {
        ConversionError::EngineError("Could not locate PDF Pages root while merging.".to_string())
    })?;
    let (catalog_id, catalog_obj) = catalog_object.ok_or_else(|| {
        ConversionError::EngineError("Could not locate PDF Catalog root while merging.".to_string())
    })?;

    for (object_id, mut object) in documents_pages.iter().map(|(k, v)| (*k, v.clone())) {
        if let Ok(dict) = object.as_dict_mut() {
            dict.set("Parent", pages_id);
        }
        merged.objects.insert(object_id, object);
    }

    if let Ok(mut dict) = pages_obj.as_dict().cloned() {
        dict.set("Count", documents_pages.len() as u32);
        dict.set(
            "Kids",
            documents_pages
                .keys()
                .map(|&id| Object::Reference(id))
                .collect::<Vec<_>>(),
        );
        merged.objects.insert(pages_id, Object::Dictionary(dict));
    }

    if let Ok(mut dict) = catalog_obj.as_dict().cloned() {
        dict.set("Pages", pages_id);
        dict.remove(b"Outlines");
        merged.objects.insert(catalog_id, Object::Dictionary(dict));
    }

    merged.trailer.set("Root", catalog_id);
    merged.max_id = merged.objects.len() as u32;
    merged.renumber_objects();
    merged.adjust_zero_pages();

    let workspace = TempWorkspace::new()?;
    let temp_out = workspace.file_path("merged.pdf");
    merged
        .save(&temp_out)
        .map_err(|e| ConversionError::EngineError(format!("Failed to write merged PDF: {e}")))?;

    report(
        JobState::Finalizing,
        88,
        "Validating merged PDF...".to_string(),
    );
    validate_pdf_output(&temp_out)?;

    let dest_dir = output_dir
        .map(Path::to_path_buf)
        .or_else(|| input_paths[0].parent().map(Path::to_path_buf))
        .unwrap_or_else(|| PathBuf::from("."));
    let stem = options
        .output_name
        .as_deref()
        .filter(|s| !s.trim().is_empty())
        .unwrap_or("merged");
    let dest_path = unique_output_path(&dest_dir, stem, "pdf");

    let size_bytes = finalize_output(&temp_out, &dest_path)?;
    Ok((
        vec![OutputArtifact {
            name: dest_path
                .file_name()
                .map(|n| n.to_string_lossy().to_string())
                .unwrap_or_default(),
            path: dest_path.to_string_lossy().to_string(),
            size_bytes,
        }],
        Vec::new(),
    ))
}
