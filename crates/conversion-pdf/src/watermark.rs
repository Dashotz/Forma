use crate::common::{
    append_overlay_to_page, append_xobject_overlay_to_page, pdf_escape_text, resolve_page_geometry,
    validate_pdf_input, validate_pdf_output,
};
use conversion_core::{
    finalize_output, parse_page_ranges, unique_output_path, CancellationToken, ConversionError,
    ConversionResult, JobOptions, JobState, OutputArtifact, ProgressReporter, TempWorkspace,
    WatermarkPosition,
};
use image::codecs::jpeg::JpegEncoder;
use lopdf::{dictionary, Document, ObjectId, Stream};
use std::path::{Path, PathBuf};

/// Embeds a logo/photo image (with optional PNG alpha SMask) into a PDF and returns `(xobj_id, px_w, px_h)`.
fn embed_watermark_image(
    doc: &mut Document,
    img_path: &Path,
) -> ConversionResult<(ObjectId, u32, u32)> {
    let img = conversion_images::load_image_oriented(img_path)?;
    let resized = if img.width() > 1000 || img.height() > 1000 {
        img.thumbnail(1000, 1000)
    } else {
        img
    };
    let rgba = resized.to_rgba8();
    let (w, h) = rgba.dimensions();

    let mut has_alpha = false;
    let mut alpha_bytes = Vec::with_capacity((w * h) as usize);
    for px in rgba.pixels() {
        if px[3] < 255 {
            has_alpha = true;
        }
        alpha_bytes.push(px[3]);
    }

    let rgb = conversion_images::flatten_to_rgb(&resized, [255, 255, 255]);
    let mut jpeg = Vec::new();
    {
        let mut enc = JpegEncoder::new_with_quality(&mut jpeg, 90);
        enc.encode_image(&rgb).map_err(|e| {
            ConversionError::EngineError(format!("Failed encoding watermark image: {e}"))
        })?;
    }

    let mut img_dict = dictionary! {
        "Type" => "XObject",
        "Subtype" => "Image",
        "Width" => w as i64,
        "Height" => h as i64,
        "ColorSpace" => "DeviceRGB",
        "BitsPerComponent" => 8,
        "Filter" => "DCTDecode",
    };

    if has_alpha {
        let smask_id = doc.add_object(Stream::new(
            dictionary! {
                "Type" => "XObject",
                "Subtype" => "Image",
                "Width" => w as i64,
                "Height" => h as i64,
                "ColorSpace" => "DeviceGray",
                "BitsPerComponent" => 8,
            },
            alpha_bytes,
        ));
        img_dict.set("SMask", smask_id);
    }

    let xobj_id = doc.add_object(Stream::new(img_dict, jpeg));
    Ok((xobj_id, w, h))
}
pub fn watermark_pdf(
    input_paths: &[PathBuf],
    output_dir: Option<&Path>,
    options: &JobOptions,
    cancel: &CancellationToken,
    report: &ProgressReporter,
) -> ConversionResult<(Vec<OutputArtifact>, Vec<String>)> {
    if input_paths.is_empty() {
        return Err(ConversionError::InvalidOptions(
            "Select at least 1 PDF file to watermark.".to_string(),
        ));
    }

    let wm_img_path = options
        .watermark_image_path
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(PathBuf::from);
    let raw_text = options.watermark_text.as_deref().unwrap_or("").trim();
    if wm_img_path.is_none() && raw_text.is_empty() {
        return Err(ConversionError::InvalidOptions(
            "Enter watermark text or select a watermark image before running.".to_string(),
        ));
    }
    let escaped_text = pdf_escape_text(raw_text);
    let position = options
        .watermark_position
        .unwrap_or(WatermarkPosition::Center);
    let opacity = options.watermark_opacity.unwrap_or(0.25).clamp(0.05, 0.9);
    let font_size = options
        .watermark_font_size
        .unwrap_or(48.0)
        .clamp(10.0, 120.0);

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
            "BaseFont" => "Helvetica-Bold",
        });
        let gs_id = doc.add_object(dictionary! {
            "Type" => "ExtGState",
            "ca" => opacity,
            "CA" => opacity,
        });
        let img_wm = match wm_img_path.as_deref() {
            Some(p) => Some(embed_watermark_image(&mut doc, p)?),
            None => None,
        };

        report(
            JobState::Processing,
            35 + ((idx * 45) / total) as u8,
            format!("Applying watermark to {} page(s)...", target_pages.len()),
        );

        // Rough width estimate for Helvetica-Bold (~0.58 * font_size per char)
        let est_width = (raw_text.chars().count() as f32) * font_size * 0.58;

        for (page_num, page_id) in pages_map {
            if cancel.is_cancelled() {
                return Err(ConversionError::Cancelled);
            }
            if !target_pages.contains(&page_num) {
                continue;
            }
            let geom = resolve_page_geometry(&doc, page_id);
            let (w, h) = (geom.vis_w, geom.vis_h);
            let ctm = geom.visual_ctm_cmd();

            if let Some((xobj_id, iw, ih)) = img_wm {
                let ratio = ih.max(1) as f32 / iw.max(1) as f32;
                let (dw, dh, tx, ty) = match position {
                    WatermarkPosition::Center => {
                        let tw = (w * 0.45).min(h * 0.45 / ratio.max(0.1));
                        let th = tw * ratio;
                        (tw, th, (w - tw) * 0.5, (h - th) * 0.5)
                    }
                    WatermarkPosition::TopRight => {
                        let tw = (w * 0.22).clamp(48.0, 180.0);
                        let th = tw * ratio;
                        (tw, th, (w - tw - 24.0).max(16.0), (h - th - 24.0).max(16.0))
                    }
                    WatermarkPosition::BottomCenter => {
                        let tw = (w * 0.24).clamp(48.0, 200.0);
                        let th = tw * ratio;
                        (tw, th, (w - tw) * 0.5, 22.0)
                    }
                };
                let overlay = format!(
                    "q\n{ctm}/GS_FormaWM gs\n{dw:.2} 0 0 {dh:.2} {tx:.2} {ty:.2} cm\n/Im_FormaWM Do\nQ\n"
                );
                append_xobject_overlay_to_page(
                    &mut doc,
                    page_id,
                    "Im_FormaWM",
                    xobj_id,
                    Some(("GS_FormaWM", gs_id)),
                    overlay.into_bytes(),
                )?;
                continue;
            }
            let overlay = match position {
                WatermarkPosition::Center => {
                    // 45-degree diagonal centered on the visual upright page
                    let cos = std::f32::consts::FRAC_1_SQRT_2;
                    let sin = std::f32::consts::FRAC_1_SQRT_2;
                    let cx = w * 0.5;
                    let cy = h * 0.5;
                    let tx = cx - (est_width * 0.5) * cos + (font_size * 0.3) * sin;
                    let ty = cy - (est_width * 0.5) * sin - (font_size * 0.3) * cos;
                    format!(
                        "q\n{ctm}/GS_FormaWM gs\n0.35 0.35 0.35 rg\nBT\n/F_FormaWM {font_size:.2} Tf\n{cos:.4} {sin:.4} {neg_sin:.4} {cos:.4} {tx:.2} {ty:.2} Tm\n({escaped_text}) Tj\nET\nQ\n",
                        neg_sin = -sin
                    )
                }
                WatermarkPosition::TopRight => {
                    let size = font_size.min(28.0);
                    let w_est = (raw_text.chars().count() as f32) * size * 0.58;
                    let tx = (w - w_est - 28.0).max(24.0);
                    let ty = h - size - 24.0;
                    format!(
                        "q\n{ctm}/GS_FormaWM gs\n0.35 0.35 0.35 rg\nBT\n/F_FormaWM {size:.2} Tf\n1 0 0 1 {tx:.2} {ty:.2} Tm\n({escaped_text}) Tj\nET\nQ\n"
                    )
                }
                WatermarkPosition::BottomCenter => {
                    let size = font_size.min(28.0);
                    let w_est = (raw_text.chars().count() as f32) * size * 0.58;
                    let tx = ((w - w_est) * 0.5).max(24.0);
                    let ty = 24.0;
                    format!(
                        "q\n{ctm}/GS_FormaWM gs\n0.35 0.35 0.35 rg\nBT\n/F_FormaWM {size:.2} Tf\n1 0 0 1 {tx:.2} {ty:.2} Tm\n({escaped_text}) Tj\nET\nQ\n"
                    )
                }
            };

            append_overlay_to_page(
                &mut doc,
                page_id,
                "F_FormaWM",
                font_id,
                Some(("GS_FormaWM", gs_id)),
                overlay.into_bytes(),
            )?;
        }

        let temp_out = workspace.file_path(&format!("watermarked-{idx}.pdf"));
        doc.save(&temp_out).map_err(|e| {
            ConversionError::EngineError(format!("Failed to write watermarked PDF: {e}"))
        })?;

        report(
            JobState::Finalizing,
            88,
            "Validating watermarked PDF...".to_string(),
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
        let dest_path = unique_output_path(&dest_dir, &format!("{stem}_watermarked"), "pdf");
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
