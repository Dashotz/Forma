use crate::common::{materialize_inherited_attrs, validate_pdf_input, validate_pdf_output};
use conversion_core::{
    finalize_output, unique_output_path, CancellationToken, ConversionError, ConversionResult,
    JobOptions, JobState, OutputArtifact, ProgressReporter, TempWorkspace,
};
use lopdf::{dictionary, Document, Object, ObjectId};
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
    let mut ordered_pages: Vec<(ObjectId, Object)> = Vec::new();
    let mut highest_version = "1.5".to_string();
    let mut merged = Document::with_version("1.5");

    let total_docs = documents.len();
    for (idx, mut doc) in documents.into_iter().enumerate() {
        if cancel.is_cancelled() {
            return Err(ConversionError::Cancelled);
        }
        if doc.version > highest_version {
            highest_version = doc.version.clone();
        }

        // Materialize inherited /Resources, /MediaBox, /CropBox, /Rotate onto every leaf page
        // BEFORE renumbering and flattening so pages never render blank after reparenting.
        let orig_page_ids: Vec<ObjectId> = doc.get_pages().into_values().collect();
        for pid in orig_page_ids {
            materialize_inherited_attrs(&mut doc, pid);
        }

        doc.renumber_objects_with(max_id);
        let doc_highest = doc
            .objects
            .keys()
            .map(|(id, _)| *id)
            .max()
            .unwrap_or(max_id)
            .max(doc.max_id);
        max_id = doc_highest + 1;

        for (_, object_id) in doc.get_pages() {
            if let Ok(obj) = doc.get_object(object_id) {
                ordered_pages.push((object_id, obj.to_owned()));
            }
        }

        for (object_id, object) in doc.objects {
            match object.type_name().unwrap_or(b"") {
                b"Catalog" | b"Pages" | b"Page" | b"Outlines" | b"Outline" | b"ObjStm"
                | b"XRef" => {}
                _ => {
                    merged.objects.insert(object_id, object);
                }
            }
        }

        let pct = 25 + (((idx + 1) * 50) / total_docs) as u8;
        report(
            JobState::Processing,
            pct,
            format!("Merged {}/{} documents...", idx + 1, total_docs),
        );
    }

    if ordered_pages.is_empty() {
        return Err(ConversionError::EngineError(
            "No pages were found across the selected PDF files.".to_string(),
        ));
    }

    let pages_id: ObjectId = (max_id, 0);
    let catalog_id: ObjectId = (max_id + 1, 0);

    let mut kids: Vec<Object> = Vec::with_capacity(ordered_pages.len());
    for (object_id, mut object) in ordered_pages {
        if let Ok(dict) = object.as_dict_mut() {
            dict.set("Parent", pages_id);
            dict.remove(b"StructParents");
            dict.remove(b"B");
        }
        kids.push(Object::Reference(object_id));
        merged.objects.insert(object_id, object);
    }

    merged.version = highest_version;

    merged.objects.insert(
        pages_id,
        Object::Dictionary(dictionary! {
            "Type" => "Pages",
            "Count" => kids.len() as i64,
            "Kids" => Object::Array(kids),
        }),
    );

    merged.objects.insert(
        catalog_id,
        Object::Dictionary(dictionary! {
            "Type" => "Catalog",
            "Pages" => pages_id,
        }),
    );

    merged.trailer.set("Root", catalog_id);
    merged.max_id = catalog_id.0;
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
