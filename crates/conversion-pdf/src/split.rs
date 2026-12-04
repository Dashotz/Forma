use crate::common::{extract_pages_document, validate_pdf_input, validate_pdf_output};
use conversion_core::{
    finalize_output, parse_page_ranges, unique_output_path, CancellationToken, ConversionError,
    ConversionResult, JobOptions, JobState, OutputArtifact, ProgressReporter, SplitMode,
    TempWorkspace,
};
use std::path::{Path, PathBuf};
pub fn split_pdf(
    input_paths: &[PathBuf],
    output_dir: Option<&Path>,
    options: &JobOptions,
    cancel: &CancellationToken,
    report: &ProgressReporter,
) -> ConversionResult<(Vec<OutputArtifact>, Vec<String>)> {
    if input_paths.len() != 1 {
        return Err(ConversionError::InvalidOptions(
            "Select exactly 1 PDF file to split.".to_string(),
        ));
    }
    let src_path = &input_paths[0];
    report(JobState::Inspecting, 10, "Inspecting PDF...".to_string());
    let src_doc = validate_pdf_input(src_path)?;
    let total_pages = src_doc.get_pages().len() as u32;
    if total_pages == 0 {
        return Err(ConversionError::MalformedFile {
            file_name: src_path.display().to_string(),
            reason: "PDF has 0 pages.".to_string(),
        });
    }

    let mode = options.split_mode.unwrap_or(SplitMode::AllPages);
    let groups: Vec<Vec<u32>> = match mode {
        SplitMode::AllPages => (1..=total_pages).map(|p| vec![p]).collect(),
        SplitMode::Ranges => {
            let expr = options.page_ranges.as_deref().unwrap_or("");
            parse_page_ranges(expr, total_pages)?
        }
    };

    let workspace = TempWorkspace::new()?;
    let dest_dir = output_dir
        .map(Path::to_path_buf)
        .or_else(|| src_path.parent().map(Path::to_path_buf))
        .unwrap_or_else(|| PathBuf::from("."));
    let base_stem = src_path
        .file_stem()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| "split".to_string());

    let mut outputs = Vec::with_capacity(groups.len());
    let total_groups = groups.len();

    for (idx, pages) in groups.iter().enumerate() {
        if cancel.is_cancelled() {
            return Err(ConversionError::Cancelled);
        }
        let pct = 15 + ((idx * 70) / total_groups) as u8;
        let label = if pages.len() == 1 {
            format!("page-{}", pages[0])
        } else {
            format!("pages-{}-{}", pages[0], pages[pages.len() - 1])
        };
        report(
            JobState::Processing,
            pct,
            format!("Extracting {label} ({}/{total_groups})...", idx + 1),
        );

        let mut part_doc = extract_pages_document(&src_doc, pages)?;
        let temp_out = workspace.file_path(&format!("part-{idx}.pdf"));
        part_doc.save(&temp_out).map_err(|e| {
            ConversionError::EngineError(format!("Failed to save split part '{label}': {e}"))
        })?;
        validate_pdf_output(&temp_out)?;

        let dest_path = unique_output_path(&dest_dir, &format!("{base_stem}_{label}"), "pdf");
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

    report(
        JobState::Finalizing,
        95,
        "Finalizing split files...".to_string(),
    );
    Ok((outputs, Vec::new()))
}
