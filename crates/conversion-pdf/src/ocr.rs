use crate::common::validate_pdf_input;
#[cfg(windows)]
use crate::common::{
    append_overlay_to_page, pdf_escape_text, resolve_page_geometry, validate_pdf_output,
};
#[cfg(windows)]
use conversion_core::{finalize_output, unique_output_path, OcrOutputMode};
use conversion_core::{
    parse_page_ranges, CancellationToken, ConversionError, ConversionResult, JobOptions, JobState,
    OutputArtifact, ProgressReporter, TempWorkspace,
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
    #[allow(unused_mut)]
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
                    let geom = resolve_page_geometry(&doc, page_id);
                    let sx = geom.vis_w / ocr_page.render_w.max(1.0);
                    let sy = geom.vis_h / ocr_page.render_h.max(1.0);

                    // PDF Text Rendering Mode 3 (`3 Tr`) = invisible selectable/searchable text layer
                    let mut stream = format!("q\n{}BT\n3 Tr\n", geom.visual_ctm_cmd());
                    for w in &ocr_page.words {
                        let escaped = pdf_escape_text(&w.text);
                        if escaped.trim().is_empty() {
                            continue;
                        }
                        let font_pt = (w.h_px * sy * 0.85).clamp(6.0, 72.0);
                        let tx = w.x_px * sx;
                        let ty = geom.vis_h - (w.y_px + w.h_px) * sy;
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

/// Renders a scanned/image-only PDF at 300 DPI, suppresses colored background watermarks/seals,
/// sharpens dark ink into clean anti-aliased grayscale, and writes a crisp temporary PDF at true
/// physical page dimensions (300 DPI -> 72 pt/in, capped under Word's 22-inch / 1584 pt limit).
pub fn create_ocr_cleaned_pdf(
    src_pdf: &Path,
    dest_pdf: &Path,
    cancel: &CancellationToken,
    report: &ProgressReporter,
) -> ConversionResult<()> {
    use image::codecs::jpeg::JpegEncoder;
    use lopdf::content::{Content, Operation};
    use lopdf::{Document, Object, Stream};

    let ws = TempWorkspace::new()?;
    let render_opts = JobOptions {
        target_format: Some(conversion_core::ImageTargetFormat::Png),
        dpi: Some(300),
        ..Default::default()
    };
    let (rendered, _) = crate::render::pdf_to_images(
        &[src_pdf.to_path_buf()],
        Some(ws.path()),
        &render_opts,
        cancel,
        report,
    )?;
    if rendered.is_empty() {
        return Err(ConversionError::EngineError(
            "PDF renderer produced 0 pages for OCR cleanup.".to_string(),
        ));
    }

    let mut out_doc = Document::with_version("1.5");
    let pages_id = out_doc.new_object_id();
    let mut page_ids = Vec::with_capacity(rendered.len());
    const WORD_MAX_PT: f32 = 1500.0; // Safely under Microsoft Word's 22 in (1584 pt) page limit

    for art in &rendered {
        if cancel.is_cancelled() {
            return Err(ConversionError::Cancelled);
        }
        let img = conversion_images::load_image_oriented(Path::new(&art.path))?;
        let enhanced = conversion_images::enhance_scanned_document_for_ocr(&img);
        let rgb = enhanced.to_rgb8();
        let (px_w, px_h) = rgb.dimensions();

        let mut jpeg_bytes = Vec::new();
        {
            let mut enc = JpegEncoder::new_with_quality(&mut jpeg_bytes, 95);
            enc.encode_image(&rgb).map_err(|e| {
                ConversionError::EngineError(format!("Failed encoding cleaned OCR page: {e}"))
            })?;
        }

        // Convert 300 DPI pixels back to true physical PDF points (72 / 300 = 0.24 pt/px)
        let mut page_w = (px_w as f32) * (72.0 / 300.0);
        let mut page_h = (px_h as f32) * (72.0 / 300.0);
        let max_side = page_w.max(page_h);
        if max_side > WORD_MAX_PT {
            let s = WORD_MAX_PT / max_side;
            page_w *= s;
            page_h *= s;
        }

        let image_id = out_doc.add_object(Stream::new(
            dictionary! {
                "Type" => "XObject",
                "Subtype" => "Image",
                "Width" => px_w as i64,
                "Height" => px_h as i64,
                "ColorSpace" => "DeviceRGB",
                "BitsPerComponent" => 8,
                "Filter" => "DCTDecode",
            },
            jpeg_bytes,
        ));
        let content = Content {
            operations: vec![
                Operation::new("q", vec![]),
                Operation::new(
                    "cm",
                    vec![
                        page_w.into(),
                        0.into(),
                        0.into(),
                        page_h.into(),
                        0.into(),
                        0.into(),
                    ],
                ),
                Operation::new("Do", vec![Object::Name(b"Im0".to_vec())]),
                Operation::new("Q", vec![]),
            ],
        };
        let content_id = out_doc.add_object(Stream::new(
            dictionary! {},
            content.encode().unwrap_or_default(),
        ));
        let resources_id = out_doc.add_object(dictionary! {
            "XObject" => dictionary! { "Im0" => image_id },
        });
        let page_id = out_doc.add_object(dictionary! {
            "Type" => "Page",
            "Parent" => pages_id,
            "MediaBox" => vec![0.into(), 0.into(), page_w.into(), page_h.into()],
            "Resources" => resources_id,
            "Contents" => content_id,
        });
        page_ids.push(page_id);
    }

    out_doc.objects.insert(
        pages_id,
        Object::Dictionary(dictionary! {
            "Type" => "Pages",
            "Kids" => page_ids.iter().map(|&id| Object::Reference(id)).collect::<Vec<_>>(),
            "Count" => page_ids.len() as i64,
        }),
    );
    let catalog_id = out_doc.add_object(dictionary! {
        "Type" => "Catalog",
        "Pages" => pages_id,
    });
    out_doc.trailer.set("Root", catalog_id);
    out_doc.save(dest_pdf).map_err(|e| {
        ConversionError::EngineError(format!("Failed writing cleaned OCR PDF: {e}"))
    })?;
    Ok(())
}
