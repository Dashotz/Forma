use crate::common::{
    append_overlay_to_page, pdf_escape_text, resolve_page_box, validate_pdf_input,
    validate_pdf_output,
};
use conversion_core::{
    finalize_output, parse_page_ranges, unique_output_path, CancellationToken, ConversionError,
    ConversionResult, JobOptions, JobState, OutputArtifact, PageNumberFormat, PageNumberPosition,
    ProgressReporter, TempWorkspace,
};
use lopdf::dictionary;
use std::path::{Path, PathBuf};
pub fn add_page_numbers(
    input_paths: &[PathBuf],
    output_dir: Option<&Path>,
    options: &JobOptions,
    cancel: &CancellationToken,
    report: &ProgressReporter,
) -> ConversionResult<(Vec<OutputArtifact>, Vec<String>)> {
    if input_paths.is_empty() {
        return Err(ConversionError::InvalidOptions(
            "Select at least 1 PDF file to add page numbers.".to_string(),
        ));
    }

    let position = options
        .page_number_position
        .unwrap_or(PageNumberPosition::BottomCenter);
    let format = options
        .page_number_format
        .unwrap_or(PageNumberFormat::PageXOfY);
    let start_num = options.start_number.unwrap_or(1);

    let workspace = TempWorkspace::new()?;
    let mut outputs = Vec::with_capacity(input_paths.len());
    let total = input_paths.len();

    for (idx, src_path) in input_paths.iter().enumerate() {
        if cancel.is_cancelled() {
            return Err(ConversionError::Cancelled);
        }
        report(
            JobState::Inspecting,
            10 + ((idx * 15) / total) as u8,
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

        let font_id = doc.add_object(dictionary! {
            "Type" => "Font",
            "Subtype" => "Type1",
            "BaseFont" => "Helvetica",
        });

        report(
            JobState::Processing,
            35 + ((idx * 45) / total) as u8,
            format!("Numbering {} page(s)...", target_pages.len()),
        );

        let font_size = 10.5f32;
        let display_total = start_num.saturating_add(total_pages.saturating_sub(1));

        for (page_num, page_id) in pages_map {
            if cancel.is_cancelled() {
                return Err(ConversionError::Cancelled);
            }
            if !target_pages.contains(&page_num) {
                continue;
            }
            let current = start_num.saturating_add(page_num - 1);
            let label = match format {
                PageNumberFormat::NumberOnly => format!("{current}"),
                PageNumberFormat::PageXOfY => format!("Page {current} of {display_total}"),
                PageNumberFormat::XSlashY => format!("{current} / {display_total}"),
            };
            let escaped = pdf_escape_text(&label);
            let est_width = (label.len() as f32) * font_size * 0.52;
            let (x0, y0, w, h) = resolve_page_box(&doc, page_id);

            let (tx, ty) = match position {
                PageNumberPosition::BottomCenter => {
                    ((x0 + (w - est_width) * 0.5).max(x0 + 20.0), y0 + 22.0)
                }
                PageNumberPosition::BottomRight => {
                    ((x0 + w - est_width - 28.0).max(x0 + 20.0), y0 + 22.0)
                }
                PageNumberPosition::BottomLeft => (x0 + 28.0, y0 + 22.0),
                PageNumberPosition::TopRight => {
                    ((x0 + w - est_width - 28.0).max(x0 + 20.0), y0 + h - 30.0)
                }
            };

            let overlay = format!(
                "q\n0.25 0.25 0.25 rg\nBT\n/F_FormaPN {font_size:.2} Tf\n1 0 0 1 {tx:.2} {ty:.2} Tm\n({escaped}) Tj\nET\nQ\n"
            );

            append_overlay_to_page(
                &mut doc,
                page_id,
                "F_FormaPN",
                font_id,
                None,
                overlay.into_bytes(),
            )?;
        }

        let temp_out = workspace.file_path(&format!("numbered-{idx}.pdf"));
        doc.save(&temp_out).map_err(|e| {
            ConversionError::EngineError(format!("Failed to write numbered PDF: {e}"))
        })?;

        report(
            JobState::Finalizing,
            88,
            "Validating numbered PDF...".to_string(),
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
        let dest_path = unique_output_path(&dest_dir, &format!("{stem}_numbered"), "pdf");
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
