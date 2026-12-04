use crate::io::{encode_image_to_file, load_image_oriented};
use conversion_core::{
    finalize_output, inspect_file, unique_output_path, CancellationToken, ConversionError,
    ConversionResult, ImageTargetFormat, JobOptions, JobState, OutputArtifact, ProgressReporter,
    TempWorkspace,
};
use image::ImageReader;
use std::path::{Path, PathBuf};
/// Resize one or more raster images with high-quality Lanczos3 filtering, EXIF orientation,
/// and optional aspect-ratio preservation.
pub fn resize_images(
    input_paths: &[PathBuf],
    output_dir: Option<&Path>,
    options: &JobOptions,
    cancel: &CancellationToken,
    report: &ProgressReporter,
) -> ConversionResult<(Vec<OutputArtifact>, Vec<String>)> {
    if input_paths.is_empty() {
        return Err(ConversionError::InvalidOptions(
            "Select at least one image to resize.".to_string(),
        ));
    }

    let req_w = options.resize_width.filter(|&w| w > 0);
    let req_h = options.resize_height.filter(|&h| h > 0);
    if req_w.is_none() && req_h.is_none() {
        return Err(ConversionError::InvalidOptions(
            "Enter a target width, target height, or both (in pixels).".to_string(),
        ));
    }
    if req_w.unwrap_or(1) > conversion_core::files::MAX_IMAGE_DIMENSION
        || req_h.unwrap_or(1) > conversion_core::files::MAX_IMAGE_DIMENSION
    {
        return Err(ConversionError::LimitExceeded(format!(
            "Target dimensions cannot exceed {}px.",
            conversion_core::files::MAX_IMAGE_DIMENSION
        )));
    }

    let keep_aspect = options.maintain_aspect_ratio.unwrap_or(true);
    let quality = options.quality.unwrap_or(90).clamp(1, 100);
    let bg_hex = options.background_hex.as_deref().unwrap_or("#FFFFFF");

    let workspace = TempWorkspace::new()?;
    let mut outputs = Vec::with_capacity(input_paths.len());
    let mut warnings = Vec::new();
    let total = input_paths.len();

    report(
        JobState::Inspecting,
        5,
        format!("Inspecting {} image(s)...", total),
    );

    for (idx, path) in input_paths.iter().enumerate() {
        if cancel.is_cancelled() {
            return Err(ConversionError::Cancelled);
        }
        let info = inspect_file(path)?;
        if !info.format.is_image() {
            return Err(ConversionError::UnsupportedFormat {
                file_name: info.name,
                detected: info.format.as_str().to_string(),
            });
        }

        let pct = 10 + ((idx * 75) / total) as u8;
        report(
            JobState::Processing,
            pct,
            format!("Resizing {} ({}/{total})...", info.name, idx + 1),
        );

        let img = load_image_oriented(path)?;
        let (orig_w, orig_h) = (img.width().max(1), img.height().max(1));

        let (new_w, new_h) = match (req_w, req_h, keep_aspect) {
            (Some(w), Some(h), false) => (w, h),
            (Some(w), Some(h), true) => {
                let scale = (w as f64 / orig_w as f64).min(h as f64 / orig_h as f64);
                (
                    ((orig_w as f64) * scale).round().max(1.0) as u32,
                    ((orig_h as f64) * scale).round().max(1.0) as u32,
                )
            }
            (Some(w), None, _) => {
                let scale = w as f64 / orig_w as f64;
                (w, ((orig_h as f64) * scale).round().max(1.0) as u32)
            }
            (None, Some(h), _) => {
                let scale = h as f64 / orig_h as f64;
                (((orig_w as f64) * scale).round().max(1.0) as u32, h)
            }
            (None, None, _) => unreachable!(),
        };

        let resized = img.resize_exact(new_w, new_h, image::imageops::FilterType::Lanczos3);

        // Default to preserving source format (PNG/JPG/WebP) unless user explicitly picks target_format
        let target = options.target_format.unwrap_or(match info.format {
            conversion_core::DetectedFormat::Jpeg => ImageTargetFormat::Jpg,
            conversion_core::DetectedFormat::Webp => ImageTargetFormat::Webp,
            _ => ImageTargetFormat::Png,
        });

        let temp_file = workspace.file_path(&format!("resized-{idx}.{}", target.extension()));
        let enc_warnings = encode_image_to_file(
            &resized,
            &temp_file,
            target,
            quality,
            bg_hex,
            &info.name,
            info.has_alpha,
        )?;
        warnings.extend(enc_warnings);

        let (vw, vh) = ImageReader::open(&temp_file)
            .and_then(|r| r.with_guessed_format())
            .map_err(|e| ConversionError::OutputValidationFailed(e.to_string()))?
            .into_dimensions()
            .map_err(|e| ConversionError::OutputValidationFailed(e.to_string()))?;
        if vw != new_w || vh != new_h {
            return Err(ConversionError::OutputValidationFailed(format!(
                "Resized output dimensions ({vw}x{vh}) did not match expected ({new_w}x{new_h})."
            )));
        }

        let dest_dir = output_dir
            .map(Path::to_path_buf)
            .or_else(|| path.parent().map(Path::to_path_buf))
            .unwrap_or_else(|| PathBuf::from("."));
        let stem = path
            .file_stem()
            .map(|s| s.to_string_lossy().to_string())
            .unwrap_or_else(|| "image".to_string());
        let dest_path = unique_output_path(
            &dest_dir,
            &format!("{stem}_{new_w}x{new_h}"),
            target.extension(),
        );

        report(
            JobState::Finalizing,
            88,
            format!(
                "Saving {}...",
                dest_path.file_name().unwrap_or_default().to_string_lossy()
            ),
        );
        let size_bytes = finalize_output(&temp_file, &dest_path)?;
        outputs.push(OutputArtifact {
            name: dest_path
                .file_name()
                .map(|n| n.to_string_lossy().to_string())
                .unwrap_or_default(),
            path: dest_path.to_string_lossy().to_string(),
            size_bytes,
        });
    }

    Ok((outputs, warnings))
}
