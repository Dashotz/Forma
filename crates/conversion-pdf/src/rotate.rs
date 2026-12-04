use crate::common::{validate_pdf_input, validate_pdf_output};
use conversion_core::{
    finalize_output, parse_page_ranges, unique_output_path, CancellationToken, ConversionError,
    ConversionResult, JobOptions, JobState, OutputArtifact, ProgressReporter, TempWorkspace,
};
use lopdf::Object;
use std::path::{Path, PathBuf};
pub fn rotate_pdf(
    input_paths: &[PathBuf],
    output_dir: Option<&Path>,
    options: &JobOptions,
    cancel: &CancellationToken,
    report: &ProgressReporter,
) -> ConversionResult<(Vec<OutputArtifact>, Vec<String>)> {
    if input_paths.is_empty() {
        return Err(ConversionError::InvalidOptions(
            "Select at least 1 PDF file to rotate.".to_string(),
        ));
    }

    let delta = options.rotation_degrees.unwrap_or(90).rem_euclid(360);
    if ![90, 180, 270].contains(&delta) {
        return Err(ConversionError::InvalidOptions(
            "Rotation angle must be 90, 180, or 270 degrees.".to_string(),
        ));
    }

    let workspace = TempWorkspace::new()?;
    let mut outputs = Vec::with_capacity(input_paths.len());
    let total = input_paths.len();

    for (idx, src_path) in input_paths.iter().enumerate() {
        if cancel.is_cancelled() {
            return Err(ConversionError::Cancelled);
        }
        report(
            JobState::Inspecting,
            10 + ((idx * 20) / total) as u8,
            format!(
                "Inspecting {}...",
                src_path.file_name().unwrap_or_default().to_string_lossy()
            ),
        );
        let mut doc = validate_pdf_input(src_path)?;
        let pages_map = doc.get_pages();
        let total_pages = pages_map.len() as u32;

        let target_pages: std::collections::HashSet<u32> = match options.page_ranges.as_deref() {
            Some(expr) if !expr.trim().is_empty() => parse_page_ranges(expr, total_pages)?
                .into_iter()
                .flatten()
                .collect(),
            _ => (1..=total_pages).collect(),
        };

        report(
            JobState::Processing,
            35 + ((idx * 45) / total) as u8,
            format!("Rotating {} page(s) by {delta}°...", target_pages.len()),
        );

        for (page_num, page_id) in pages_map {
            if !target_pages.contains(&page_num) {
                continue;
            }
            if let Ok(Object::Dictionary(dict)) = doc.get_object_mut(page_id) {
                let current = dict
                    .get(b"Rotate")
                    .ok()
                    .and_then(|o| o.as_i64().ok())
                    .unwrap_or(0) as i32;
                let next = (current + delta).rem_euclid(360);
                dict.set("Rotate", Object::Integer(next as i64));
            }
        }

        let temp_out = workspace.file_path(&format!("rotated-{idx}.pdf"));
        doc.save(&temp_out).map_err(|e| {
            ConversionError::EngineError(format!("Failed to write rotated PDF: {e}"))
        })?;

        report(
            JobState::Finalizing,
            88,
            "Validating rotated PDF...".to_string(),
        );
        validate_pdf_output(&temp_out)?;

        let dest_dir = output_dir
            .map(Path::to_path_buf)
            .or_else(|| src_path.parent().map(Path::to_path_buf))
            .unwrap_or_else(|| PathBuf::from("."));
        let stem = src_path
            .file_stem()
            .map(|s| s.to_string_lossy().to_string())
            .unwrap_or_else(|| "document".to_string());
        let dest_path = unique_output_path(&dest_dir, &format!("{stem}_rotated"), "pdf");
        let size_bytes = finalize_output(&temp_out, &dest_path)?;

        outputs.push(OutputArtifact {
            name: dest_path
                .file_name()
                .map(|n| n.to_string_lossy().to_string())
                .unwrap_or_default(),
            path: dest_path.to_string_lossy().to_string(),
            size_bytes,
        });
    }

    Ok((outputs, Vec::new()))
}
