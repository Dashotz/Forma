use crate::common::{validate_pdf_input, validate_pdf_output};
use conversion_core::{
    finalize_output, unique_output_path, CancellationToken, CompressionLevel, ConversionError,
    ConversionResult, JobOptions, JobState, OutputArtifact, ProgressReporter, TempWorkspace,
};
use conversion_images::flatten_to_rgb;
use image::codecs::jpeg::JpegEncoder;
use lopdf::{Object, ObjectId};
use std::path::{Path, PathBuf};
pub fn compress_pdf(
    input_paths: &[PathBuf],
    output_dir: Option<&Path>,
    options: &JobOptions,
    cancel: &CancellationToken,
    report: &ProgressReporter,
) -> ConversionResult<(Vec<OutputArtifact>, Vec<String>)> {
    if input_paths.is_empty() {
        return Err(ConversionError::InvalidOptions(
            "Select at least 1 PDF file to compress.".to_string(),
        ));
    }

    let level = options
        .compression_level
        .unwrap_or(CompressionLevel::Medium);
    let (jpeg_quality, max_dim) = match level {
        CompressionLevel::Low => (0u8, 0u32), // Lossless stream/object compression only
        CompressionLevel::Medium => (72u8, 1600u32),
        CompressionLevel::High => (52u8, 1200u32),
    };

    let workspace = TempWorkspace::new()?;
    let mut outputs = Vec::with_capacity(input_paths.len());
    let mut warnings = Vec::new();
    let total = input_paths.len();

    for (idx, src_path) in input_paths.iter().enumerate() {
        if cancel.is_cancelled() {
            return Err(ConversionError::Cancelled);
        }
        let orig_size = std::fs::metadata(src_path)?.len();
        let file_name = src_path
            .file_name()
            .map(|n| n.to_string_lossy().to_string())
            .unwrap_or_default();

        report(
            JobState::Inspecting,
            8 + ((idx * 15) / total) as u8,
            format!("Inspecting {file_name}..."),
        );
        let mut doc = validate_pdf_input(src_path)?;

        report(
            JobState::Processing,
            25 + ((idx * 55) / total) as u8,
            format!("Compressing {file_name} ({}/{total})...", idx + 1),
        );

        // Re-encode eligible JPEG Image XObjects for Medium / High presets
        if jpeg_quality > 0 {
            let obj_ids: Vec<ObjectId> = doc.objects.keys().copied().collect();
            for oid in obj_ids {
                if cancel.is_cancelled() {
                    return Err(ConversionError::Cancelled);
                }
                let Some(Object::Stream(stream)) = doc.objects.get_mut(&oid) else {
                    continue;
                };
                let is_image = stream
                    .dict
                    .get(b"Subtype")
                    .ok()
                    .and_then(|o| o.as_name().ok())
                    == Some(b"Image");
                if !is_image {
                    continue;
                }
                // Skip images with transparency masks or custom Decode arrays (e.g. inverted CMYK)
                // so we never break alpha compositing or invert print colors.
                if stream.dict.has(b"SMask")
                    || stream.dict.has(b"Mask")
                    || stream.dict.has(b"Decode")
                {
                    continue;
                }
                let is_cmyk = stream
                    .dict
                    .get(b"ColorSpace")
                    .ok()
                    .and_then(|o| o.as_name().ok())
                    == Some(b"DeviceCMYK");
                if is_cmyk {
                    continue;
                }
                let is_dct = stream
                    .dict
                    .get(b"Filter")
                    .ok()
                    .and_then(|o| o.as_name().ok())
                    == Some(b"DCTDecode");
                if !is_dct {
                    continue;
                }

                let orig_len = stream.content.len();
                if orig_len < 16 * 1024 {
                    continue; // Already tiny
                }

                if let Ok(img) = image::load_from_memory(&stream.content) {
                    let (w, h) = (img.width(), img.height());
                    let resized = if w > max_dim || h > max_dim {
                        img.thumbnail(max_dim, max_dim)
                    } else {
                        img
                    };
                    let rgb = flatten_to_rgb(&resized, [255, 255, 255]);
                    let (nw, nh) = rgb.dimensions();
                    let mut new_jpeg = Vec::new();
                    let mut enc = JpegEncoder::new_with_quality(&mut new_jpeg, jpeg_quality);
                    if enc.encode_image(&rgb).is_ok() && new_jpeg.len() + 1024 < orig_len {
                        stream.content = new_jpeg;
                        stream.dict.set("Width", nw as i64);
                        stream.dict.set("Height", nh as i64);
                        stream.dict.set("ColorSpace", "DeviceRGB");
                        stream.dict.set("BitsPerComponent", 8);
                        stream.dict.set("Filter", "DCTDecode");
                        stream.dict.set("Length", stream.content.len() as i64);
                    }
                }
            }
        }

        doc.prune_objects();
        doc.compress();

        let temp_out = workspace.file_path(&format!("compressed-{idx}.pdf"));
        doc.save(&temp_out).map_err(|e| {
            ConversionError::EngineError(format!("Failed to write compressed PDF: {e}"))
        })?;

        report(
            JobState::Finalizing,
            88,
            "Validating compressed PDF...".to_string(),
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
        let dest_path = unique_output_path(&dest_dir, &format!("{stem}_compressed"), "pdf");
        let new_size = finalize_output(&temp_out, &dest_path)?;

        if new_size < orig_size {
            let pct = ((orig_size - new_size) as f64 / orig_size as f64) * 100.0;
            warnings.push(format!(
                "'{file_name}' reduced by {:.1}% ({:.1} KB → {:.1} KB).",
                pct,
                orig_size as f64 / 1024.0,
                new_size as f64 / 1024.0
            ));
        } else {
            warnings.push(format!(
                "'{file_name}' is already tightly compressed (no significant size reduction possible)."
            ));
        }

        outputs.push(OutputArtifact {
            name: dest_path
                .file_name()
                .map(|n| n.to_string_lossy().to_string())
                .unwrap_or_default(),
            path: dest_path.to_string_lossy().to_string(),
            size_bytes: new_size,
        });
    }

    Ok((outputs, warnings))
}
