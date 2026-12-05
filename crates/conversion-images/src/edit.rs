use crate::io::{encode_image_to_file, load_image_oriented};
use conversion_core::{
    finalize_output, inspect_file, unique_output_path, CancellationToken, ConversionError,
    ConversionResult, ImageTargetFormat, JobOptions, JobState, OutputArtifact, ProgressReporter,
    TempWorkspace,
};
use image::{DynamicImage, GenericImageView};
use std::path::{Path, PathBuf};

fn crop_to_aspect(img: DynamicImage, ratio_w: u32, ratio_h: u32) -> DynamicImage {
    let (w, h) = img.dimensions();
    if w == 0 || h == 0 {
        return img;
    }
    let target_ratio = ratio_w as f64 / ratio_h as f64;
    let current_ratio = w as f64 / h as f64;
    let (crop_w, crop_h) = if current_ratio > target_ratio {
        let cw = ((h as f64) * target_ratio).round().max(1.0) as u32;
        (cw.min(w), h)
    } else {
        let ch = ((w as f64) / target_ratio).round().max(1.0) as u32;
        (w, ch.min(h))
    };
    let x = (w.saturating_sub(crop_w)) / 2;
    let y = (h.saturating_sub(crop_h)) / 2;
    img.crop_imm(x, y, crop_w, crop_h)
}

/// Crop (aspect/social presets), rotate, flip, apply filters, and strip EXIF metadata from images.
pub fn edit_images(
    input_paths: &[PathBuf],
    output_dir: Option<&Path>,
    options: &JobOptions,
    cancel: &CancellationToken,
    report: &ProgressReporter,
) -> ConversionResult<(Vec<OutputArtifact>, Vec<String>)> {
    if input_paths.is_empty() {
        return Err(ConversionError::InvalidOptions(
            "Select at least one image to edit.".to_string(),
        ));
    }

    let edit = options.image_edit.clone().unwrap_or_default();
    let quality = options.quality.unwrap_or(90).clamp(1, 100);
    let bg_hex = options.background_hex.as_deref().unwrap_or("#FFFFFF");
    let workspace = TempWorkspace::new()?;
    let mut outputs = Vec::with_capacity(input_paths.len());
    let mut warnings = Vec::new();
    let total = input_paths.len();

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
            format!("Editing {}...", info.name),
        );

        let mut img = load_image_oriented(path)?;

        // Rotate
        match edit.rotate_degrees.unwrap_or(0) {
            90 => img = img.rotate90(),
            180 => img = img.rotate180(),
            270 => img = img.rotate270(),
            _ => {}
        }
        if edit.flip_horizontal.unwrap_or(false) {
            img = img.fliph();
        }
        if edit.flip_vertical.unwrap_or(false) {
            img = img.flipv();
        }

        // Aspect / Social center crop
        match edit.crop_aspect.as_deref() {
            Some("1:1") => img = crop_to_aspect(img, 1, 1),
            Some("4:5") => img = crop_to_aspect(img, 4, 5),
            Some("16:9") => img = crop_to_aspect(img, 16, 9),
            Some("9:16") => img = crop_to_aspect(img, 9, 16),
            _ => {}
        }

        // Filters & adjustments
        if edit.grayscale.unwrap_or(false) {
            img = img.grayscale();
        }
        if edit.invert.unwrap_or(false) {
            img.invert();
        }
        if let Some(bright) = edit.brightness.filter(|&b| b != 0) {
            img = img.brighten(bright.clamp(-100, 100));
        }
        if let Some(contrast) = edit.contrast.filter(|&c| c.abs() > 0.1) {
            img = img.adjust_contrast(contrast.clamp(-50.0, 50.0));
        }
        if let Some(sigma) = edit.blur_sigma.filter(|&s| s > 0.0) {
            img = img.blur(sigma.clamp(0.5, 12.0));
        }

        let target = options.target_format.unwrap_or(match info.format {
            conversion_core::DetectedFormat::Jpeg => ImageTargetFormat::Jpg,
            conversion_core::DetectedFormat::Webp => ImageTargetFormat::Webp,
            _ => ImageTargetFormat::Png,
        });

        let temp_file = workspace.file_path(&format!("edited_{idx}.{}", target.extension()));
        let enc_warnings = encode_image_to_file(
            &img,
            &temp_file,
            target,
            quality,
            bg_hex,
            &info.name,
            info.has_alpha,
        )?;
        warnings.extend(enc_warnings);

        let dest_dir = output_dir
            .map(Path::to_path_buf)
            .or_else(|| path.parent().map(Path::to_path_buf))
            .unwrap_or_else(|| PathBuf::from("."));
        let stem = path
            .file_stem()
            .map(|s| s.to_string_lossy().to_string())
            .unwrap_or_else(|| "image".to_string());
        let dest_path =
            unique_output_path(&dest_dir, &format!("{stem}_edited"), target.extension());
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
