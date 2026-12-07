use crate::io::{encode_image_to_file, flatten_to_rgb, load_image_oriented};
use conversion_core::{
    detect_magic_format, finalize_output, inspect_file, unique_output_path, CancellationToken,
    ConversionError, ConversionResult, ImageTargetFormat, JobOptions, JobState, OutputArtifact,
    ProgressReporter, TempWorkspace,
};
use image::codecs::jpeg::JpegEncoder;
use image::{DynamicImage, ImageReader};
use std::path::{Path, PathBuf};

/// Encodes an image to JPEG targeting `<= target_bytes` using binary search on quality (92..24)
/// and gentle downscaling if needed, preserving maximum visual sharpness.
fn encode_jpeg_to_target_size(
    img: &DynamicImage,
    dest: &Path,
    target_bytes: usize,
    bg_hex: &str,
) -> ConversionResult<String> {
    let bg = crate::io::parse_hex_color(bg_hex);
    let encode_buf = |rgb: &image::RgbImage, q: u8| -> ConversionResult<Vec<u8>> {
        let mut buf = Vec::new();
        let mut enc = JpegEncoder::new_with_quality(&mut buf, q);
        enc.encode_image(rgb)
            .map_err(|e| ConversionError::EngineError(format!("JPEG target encode failed: {e}")))?;
        Ok(buf)
    };

    for scale in [1.0f32, 0.85, 0.72, 0.60, 0.48, 0.36] {
        let candidate = if scale < 0.99 {
            let nw = ((img.width() as f32) * scale).round().max(64.0) as u32;
            let nh = ((img.height() as f32) * scale).round().max(64.0) as u32;
            img.resize_exact(nw, nh, image::imageops::FilterType::Lanczos3)
        } else {
            img.clone()
        };
        let rgb = flatten_to_rgb(&candidate, bg);
        let min_buf = encode_buf(&rgb, 24)?;
        if min_buf.len() > target_bytes && scale > 0.37 {
            continue;
        }
        // Binary search highest quality in 24..=92 that fits <= target_bytes
        let mut lo = 24u8;
        let mut hi = 92u8;
        let mut best = min_buf;
        let mut best_q = 24u8;
        while lo <= hi {
            let mid = lo + (hi - lo) / 2;
            let buf = encode_buf(&rgb, mid)?;
            if buf.len() <= target_bytes {
                best = buf;
                best_q = mid;
                lo = mid.saturating_add(1);
            } else if mid == 0 {
                break;
            } else {
                hi = mid - 1;
            }
        }
        std::fs::write(dest, &best)?;
        return Ok(format!(
            "Compressed to {:.1} KB (JPEG quality {best_q}%, scale {}%).",
            best.len() as f64 / 1024.0,
            (scale * 100.0).round() as u32
        ));
    }
    Err(ConversionError::EngineError(
        "Could not compress image to requested target size.".to_string(),
    ))
}
pub fn convert_images(
    input_paths: &[PathBuf],
    output_dir: Option<&Path>,
    options: &JobOptions,
    cancel: &CancellationToken,
    report: &ProgressReporter,
) -> ConversionResult<(Vec<OutputArtifact>, Vec<String>)> {
    if input_paths.is_empty() {
        return Err(ConversionError::InvalidOptions(
            "Select at least one image to convert.".to_string(),
        ));
    }

    let target = options.target_format.unwrap_or(ImageTargetFormat::Png);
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
            format!("Converting {} ({}/{})...", info.name, idx + 1, total),
        );

        let img = load_image_oriented(path)?;
        let target_kb = options.target_size_kb.filter(|&kb| kb >= 20);
        let effective_target = if target_kb.is_some() {
            ImageTargetFormat::Jpg
        } else {
            target
        };
        let temp_file = workspace.file_path(&format!("out-{idx}.{}", effective_target.extension()));
        if let Some(kb) = target_kb {
            let note = encode_jpeg_to_target_size(&img, &temp_file, (kb as usize) * 1024, bg_hex)?;
            warnings.push(format!("'{}': {note}", info.name));
        } else {
            let enc_warnings = encode_image_to_file(
                &img,
                &temp_file,
                effective_target,
                quality,
                bg_hex,
                &info.name,
                info.has_alpha,
            )?;
            warnings.extend(enc_warnings);
        }

        // Integrity check: verify magic bytes and readable dimensions
        let detected = detect_magic_format(&temp_file)?;
        if !detected.is_image() {
            return Err(ConversionError::OutputValidationFailed(format!(
                "Generated file for '{}' did not pass image signature verification.",
                info.name
            )));
        }
        ImageReader::open(&temp_file)
            .and_then(|r| r.with_guessed_format())
            .map_err(|e| ConversionError::OutputValidationFailed(e.to_string()))?
            .into_dimensions()
            .map_err(|e| ConversionError::OutputValidationFailed(e.to_string()))?;

        if cancel.is_cancelled() {
            return Err(ConversionError::Cancelled);
        }

        let dest_dir = output_dir
            .map(Path::to_path_buf)
            .or_else(|| path.parent().map(Path::to_path_buf))
            .unwrap_or_else(|| PathBuf::from("."));
        let stem = path
            .file_stem()
            .map(|s| s.to_string_lossy().to_string())
            .unwrap_or_else(|| "image".to_string());
        let dest_path = unique_output_path(&dest_dir, &stem, effective_target.extension());

        report(
            JobState::Finalizing,
            85 + (((idx + 1) * 14) / total) as u8,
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
