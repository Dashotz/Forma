use crate::common::{
    append_overlay_to_page, pdf_escape_text, resolve_page_box, validate_pdf_input,
    validate_pdf_output,
};
use conversion_core::{
    finalize_output, parse_page_ranges, unique_output_path, CancellationToken, ConversionError,
    ConversionResult, JobOptions, JobState, OcrOutputMode, OutputArtifact, ProgressReporter,
    TempWorkspace,
};
use lopdf::dictionary;
use std::path::{Path, PathBuf};
pub fn ocr_pdf(
    input_paths: &[PathBuf],
    output_dir: Option<&Path>,
    options: &JobOptions,
    cancel: &CancellationToken,
    report: &ProgressReporter,
) -> ConversionResult<(Vec<OutputArtifact>, Vec<String>)> {
    if input_paths.len() != 1 {
        return Err(ConversionError::InvalidOptions(
            "Select 1 PDF file to run OCR.".to_string(),
        ));
    }

    let src_path = &input_paths[0];
    report(JobState::Inspecting, 8, "Inspecting PDF...".to_string());
    let mut doc = validate_pdf_input(src_path)?;
    let pages_map = doc.get_pages();
    let total_pages = pages_map.len() as u32;

    let pages_1based: Vec<u32> = match options.page_ranges.as_deref() {
        Some(expr) if !expr.trim().is_empty() => parse_page_ranges(expr, total_pages)?
            .into_iter()
            .flatten()
            .collect(),
        _ => (1..=total_pages).collect(),
    };

    #[cfg(not(windows))]
    {
        let _ = (output_dir, options, cancel, pages_1based);
        return Err(ConversionError::EngineError(
            "Offline OCR currently uses Windows built-in OCR (Vision.framework adapter planned for iOS)."
                .to_string(),
        ));
    }

    #[cfg(windows)]
    {
        let ocr_pages = crate::windows_renderer::recognize_pdf_pages_windows(
            src_path,
            &pages_1based,
            cancel,
            report,
        )?;
        let total_words: usize = ocr_pages.iter().map(|p| p.words.len()).sum();
        let mut warnings = Vec::new();
        if total_words == 0 {
            warnings.push("No recognizable text was detected on the selected pages.".to_string());
        } else {
            warnings.push(format!(
                "Recognized {total_words} word(s) across {} page(s) using offline Windows OCR.",
                ocr_pages.len()
            ));
        }

        let mode = options
            .ocr_output_mode
            .unwrap_or(OcrOutputMode::SearchablePdf);
        let workspace = TempWorkspace::new()?;
        let dest_dir = output_dir
            .map(Path::to_path_buf)
            .or_else(|| src_path.parent().map(Path::to_path_buf))
            .unwrap_or_else(|| PathBuf::from("."));
        let stem = src_path
            .file_stem()
            .map(|s| s.to_string_lossy().to_string())
            .unwrap_or_else(|| "document".to_string());

        match mode {
            OcrOutputMode::TextFile => {
                report(
                    JobState::Finalizing,
                    90,
                    "Saving extracted OCR text...".to_string(),
                );
                let mut combined = String::new();
                for p in &ocr_pages {
                    combined.push_str(&format!(
                        "--- Page {} ---\n{}\n\n",
                        p.page_1based, p.full_text
                    ));
                }
                let temp_txt = workspace.file_path("ocr.txt");
                std::fs::write(&temp_txt, combined.as_bytes())?;
                let dest_path = unique_output_path(&dest_dir, &format!("{stem}_ocr"), "txt");
                let size_bytes = finalize_output(&temp_txt, &dest_path)?;
                Ok((
                    vec![OutputArtifact {
                        name: dest_path
                            .file_name()
                            .map(|n| n.to_string_lossy().to_string())
                            .unwrap_or_default(),
                        path: dest_path.to_string_lossy().to_string(),
                        size_bytes,
                    }],
                    warnings,
                ))
            }
            OcrOutputMode::SearchablePdf => {
                report(
                    JobState::Processing,
                    82,
                    "Embedding invisible searchable text layer...".to_string(),
                );
                let font_id = doc.add_object(dictionary! {
                    "Type" => "Font",
                    "Subtype" => "Type1",
                    "BaseFont" => "Helvetica",
                });

                for ocr_page in &ocr_pages {
                    if ocr_page.words.is_empty() {
                        continue;
                    }
                    let Some(&page_id) = pages_map.get(&ocr_page.page_1based) else {
                        continue;
                    };
                    let (x0, y0, page_w, page_h) = resolve_page_box(&doc, page_id);
                    let sx = page_w / ocr_page.render_w.max(1.0);
                    let sy = page_h / ocr_page.render_h.max(1.0);

                    // PDF Text Rendering Mode 3 (`3 Tr`) = invisible selectable/searchable text layer
                    let mut stream = String::from("q\nBT\n3 Tr\n");
                    for w in &ocr_page.words {
                        let escaped = pdf_escape_text(&w.text);
                        if escaped.trim().is_empty() {
                            continue;
                        }
                        let font_pt = (w.h_px * sy * 0.85).clamp(6.0, 72.0);
                        let tx = x0 + w.x_px * sx;
                        let ty = y0 + page_h - (w.y_px + w.h_px) * sy;
                        stream.push_str(&format!(
                            "/F_FormaOCR {font_pt:.2} Tf\n1 0 0 1 {tx:.2} {ty:.2} Tm\n({escaped} ) Tj\n"
                        ));
                    }
                    stream.push_str("ET\nQ\n");

                    append_overlay_to_page(
                        &mut doc,
                        page_id,
                        "F_FormaOCR",
                        font_id,
                        None,
                        stream.into_bytes(),
                    )?;
                }

                let temp_pdf = workspace.file_path("ocr_searchable.pdf");
                doc.save(&temp_pdf).map_err(|e| {
                    ConversionError::EngineError(format!("Failed to write searchable PDF: {e}"))
                })?;
                report(
                    JobState::Finalizing,
                    92,
                    "Validating searchable PDF...".to_string(),
                );
                validate_pdf_output(&temp_pdf)?;

                let dest_path = unique_output_path(&dest_dir, &format!("{stem}_searchable"), "pdf");
                let size_bytes = finalize_output(&temp_pdf, &dest_path)?;
                Ok((
                    vec![OutputArtifact {
                        name: dest_path
                            .file_name()
                            .map(|n| n.to_string_lossy().to_string())
                            .unwrap_or_default(),
                        path: dest_path.to_string_lossy().to_string(),
                        size_bytes,
                    }],
                    warnings,
                ))
            }
        }
    }
}
