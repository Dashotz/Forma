use conversion_core::{
    detect_magic_format, finalize_output, inspect_file, unique_output_path, CancellationToken,
    ConversionError, ConversionResult, DetectedFormat, ImageTargetFormat, JobOptions, JobState,
    OutputArtifact, ProgressReporter, TempWorkspace,
};
use conversion_images::{encode_image_to_file, load_image_oriented};
use image::codecs::gif::{GifDecoder, GifEncoder, Repeat};
use image::imageops::{overlay, FilterType};
use image::{AnimationDecoder, Delay, DynamicImage, Frame, Rgba, RgbaImage};
use std::fs::File;
use std::io::BufReader;
use std::path::{Path, PathBuf};

const MAX_GIF_FRAMES: usize = 500;

/// Split an animated GIF into ordered individual image frames (PNG, JPG, or WebP).
pub fn gif_extract_frames(
    input_paths: &[PathBuf],
    output_dir: Option<&Path>,
    options: &JobOptions,
    cancel: &CancellationToken,
    report: &ProgressReporter,
) -> ConversionResult<(Vec<OutputArtifact>, Vec<String>)> {
    if input_paths.len() != 1 {
        return Err(ConversionError::InvalidOptions(
            "Select 1 animated GIF file to extract frames.".to_string(),
        ));
    }

    let src_path = &input_paths[0];
    let info = inspect_file(src_path)?;
    if info.format != DetectedFormat::Gif {
        return Err(ConversionError::UnsupportedFormat {
            file_name: info.name,
            detected: info.format.as_str().to_string(),
        });
    }

    report(
        JobState::Inspecting,
        10,
        format!("Decoding GIF frames from {}...", info.name),
    );

    let file = File::open(src_path)?;
    let decoder =
        GifDecoder::new(BufReader::new(file)).map_err(|e| ConversionError::MalformedFile {
            file_name: info.name.clone(),
            reason: format!("Invalid GIF stream: {e}"),
        })?;

    let target = options.target_format.unwrap_or(ImageTargetFormat::Png);
    let quality = options.quality.unwrap_or(90).clamp(50, 100);
    let bg_hex = options.background_hex.as_deref().unwrap_or("#FFFFFF");

    let workspace = TempWorkspace::new()?;
    let dest_dir = output_dir
        .map(Path::to_path_buf)
        .or_else(|| src_path.parent().map(Path::to_path_buf))
        .unwrap_or_else(|| PathBuf::from("."));
    let base_stem = src_path
        .file_stem()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| "gif".to_string());

    let mut outputs = Vec::new();
    let mut warnings = Vec::new();
    let frames_iter = decoder.into_frames();
    let mut idx = 0usize;

    for frame_res in frames_iter {
        if cancel.is_cancelled() {
            return Err(ConversionError::Cancelled);
        }
        if idx >= MAX_GIF_FRAMES {
            warnings.push(format!(
                "GIF exceeded {MAX_GIF_FRAMES}-frame safety limit; exported the first {MAX_GIF_FRAMES} frames."
            ));
            break;
        }
        let frame = frame_res.map_err(|e| ConversionError::MalformedFile {
            file_name: info.name.clone(),
            reason: format!("Corrupt GIF frame {}: {e}", idx + 1),
        })?;
        idx += 1;
        let pct = (15 + (idx * 75) / (idx + 5)).min(90) as u8;
        report(
            JobState::Processing,
            pct,
            format!("Exporting frame {idx}..."),
        );

        let dyn_img = DynamicImage::ImageRgba8(frame.into_buffer());
        let temp_path = workspace.file_path(&format!("frame-{idx:04}.{}", target.extension()));
        encode_image_to_file(
            &dyn_img,
            &temp_path,
            target,
            quality,
            bg_hex,
            &format!("{base_stem}_frame-{idx:03}"),
            false,
        )?;

        let dest_path = unique_output_path(
            &dest_dir,
            &format!("{base_stem}_frame-{idx:03}"),
            target.extension(),
        );
        let size_bytes = finalize_output(&temp_path, &dest_path)?;
        outputs.push(OutputArtifact {
            name: dest_path
                .file_name()
                .map(|n| n.to_string_lossy().to_string())
                .unwrap_or_default(),
            path: dest_path.to_string_lossy().to_string(),
            size_bytes,
        });
    }

    if outputs.is_empty() {
        return Err(ConversionError::MalformedFile {
            file_name: info.name,
            reason: "GIF contained 0 readable frames.".to_string(),
        });
    }

    Ok((outputs, warnings))
}

/// Combine an ordered image sequence into an animated GIF with configurable FPS, size, and loop count.
pub fn images_to_gif(
    input_paths: &[PathBuf],
    output_dir: Option<&Path>,
    options: &JobOptions,
    cancel: &CancellationToken,
    report: &ProgressReporter,
) -> ConversionResult<(Vec<OutputArtifact>, Vec<String>)> {
    if input_paths.len() < 2 {
        return Err(ConversionError::InvalidOptions(
            "Select at least 2 images to create an animated GIF.".to_string(),
        ));
    }

    let media = options.media.clone().unwrap_or_default();
    let fps = media.gif_fps.unwrap_or(5).clamp(1, 30);
    let max_width = media.gif_max_width.unwrap_or(480).clamp(64, 1280);
    let loop_count = media.gif_loop_count.unwrap_or(0);
    let delay_ms = (1000u32 / fps as u32).max(20);

    report(
        JobState::Inspecting,
        10,
        format!("Loading {} image(s) for GIF...", input_paths.len()),
    );

    let mut decoded = Vec::with_capacity(input_paths.len());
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
        let pct = 12 + ((idx * 35) / input_paths.len()) as u8;
        report(
            JobState::Processing,
            pct,
            format!("Decoding frame {}/{}...", idx + 1, input_paths.len()),
        );
        decoded.push(load_image_oriented(path)?);
    }

    // Fit canvas dimensions to first image scaled to max_width
    let (first_w, first_h) = (decoded[0].width().max(1), decoded[0].height().max(1));
    let (canvas_w, canvas_h) = if first_w > max_width {
        let scale = max_width as f64 / first_w as f64;
        (
            max_width,
            ((first_h as f64) * scale).round().max(1.0) as u32,
        )
    } else {
        (first_w, first_h)
    };

    let workspace = TempWorkspace::new()?;
    let temp_out = workspace.file_path("animated.gif");

    {
        let out_file = File::create(&temp_out)?;
        let mut encoder = GifEncoder::new_with_speed(out_file, 10);
        let repeat = if loop_count == 0 {
            Repeat::Infinite
        } else {
            Repeat::Finite(loop_count)
        };
        encoder
            .set_repeat(repeat)
            .map_err(|e| ConversionError::EngineError(format!("GIF repeat error: {e}")))?;

        let total = decoded.len();
        for (idx, img) in decoded.into_iter().enumerate() {
            if cancel.is_cancelled() {
                return Err(ConversionError::Cancelled);
            }
            let pct = 50 + ((idx * 38) / total) as u8;
            report(
                JobState::Processing,
                pct,
                format!("Encoding GIF frame {}/{total}...", idx + 1),
            );
            let resized = if img.width() == canvas_w && img.height() == canvas_h {
                img.to_rgba8()
            } else {
                // Preserve natural aspect ratio and center on canvas so mixed-aspect frames never stretch
                let fitted = img
                    .resize(canvas_w, canvas_h, FilterType::Lanczos3)
                    .to_rgba8();
                let mut canvas = RgbaImage::from_pixel(canvas_w, canvas_h, Rgba([0, 0, 0, 0]));
                let ox = (canvas_w.saturating_sub(fitted.width())) / 2;
                let oy = (canvas_h.saturating_sub(fitted.height())) / 2;
                overlay(&mut canvas, &fitted, ox as i64, oy as i64);
                canvas
            };
            let frame = Frame::from_parts(resized, 0, 0, Delay::from_numer_denom_ms(delay_ms, 1));
            encoder
                .encode_frame(frame)
                .map_err(|e| ConversionError::EngineError(format!("GIF encode failed: {e}")))?;
        }
    }

    report(
        JobState::Finalizing,
        92,
        "Validating animated GIF...".to_string(),
    );
    if detect_magic_format(&temp_out)? != DetectedFormat::Gif {
        return Err(ConversionError::OutputValidationFailed(
            "Generated GIF failed signature validation.".to_string(),
        ));
    }

    let dest_dir = output_dir
        .map(Path::to_path_buf)
        .or_else(|| input_paths[0].parent().map(Path::to_path_buf))
        .unwrap_or_else(|| PathBuf::from("."));
    let stem = options
        .output_name
        .as_deref()
        .filter(|s| !s.trim().is_empty())
        .unwrap_or("animation");
    let dest_path = unique_output_path(&dest_dir, stem, "gif");
    let size_bytes = finalize_output(&temp_out, &dest_path)?;

    let artifact = OutputArtifact {
        name: dest_path
            .file_name()
            .map(|n| n.to_string_lossy().to_string())
            .unwrap_or_default(),
        path: dest_path.to_string_lossy().to_string(),
        size_bytes,
    };

    Ok((
        vec![artifact],
        vec!["GIF uses a 256-color palette per frame; subtle gradients may dither.".to_string()],
    ))
}
