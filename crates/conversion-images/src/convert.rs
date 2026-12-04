use crate::io::{encode_image_to_file, load_image_oriented};
use conversion_core::{
    detect_magic_format, finalize_output, inspect_file, unique_output_path, CancellationToken,
    ConversionError, ConversionResult, ImageTargetFormat, JobOptions, JobState, OutputArtifact,
    ProgressReporter, TempWorkspace,
};
use image::ImageReader;
use std::path::{Path, PathBuf};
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
        let temp_file = workspace.file_path(&format!("out-{idx}.{}", target.extension()));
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
        let dest_path = unique_output_path(&dest_dir, &stem, target.extension());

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
