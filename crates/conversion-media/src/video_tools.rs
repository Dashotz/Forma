use crate::ffmpeg::run_ffmpeg_with_timeout;
use crate::video_inspect::require_ffmpeg;
use conversion_core::{
    finalize_output, inspect_file, unique_output_path, CancellationToken, ConversionError,
    ConversionResult, DetectedFormat, JobOptions, JobState, OutputArtifact, ProgressReporter,
    TempWorkspace,
};
use std::path::{Path, PathBuf};

/// Edit, trim, crop, resize, rotate/flip, speed, mute, compress, or convert video (MP4/WebM/GIF) via local FFmpeg.
pub fn video_edit(
    input_paths: &[PathBuf],
    output_dir: Option<&Path>,
    options: &JobOptions,
    cancel: &CancellationToken,
    report: &ProgressReporter,
) -> ConversionResult<(Vec<OutputArtifact>, Vec<String>)> {
    if input_paths.len() != 1 {
        return Err(ConversionError::InvalidOptions(
            "Select 1 video file to edit or convert.".to_string(),
        ));
    }
    let ffmpeg = require_ffmpeg()?;
    let src = &input_paths[0];
    let info = inspect_file(src)?;
    if info.format != DetectedFormat::Video {
        return Err(ConversionError::UnsupportedFormat {
            file_name: info.name,
            detected: info.format.as_str().to_string(),
        });
    }

    let media = options.media.clone().unwrap_or_default();
    let target_fmt = media.video_format.as_deref().unwrap_or("mp4");
    let crf = media.video_crf.unwrap_or(24).clamp(16, 40);
    let mute = media.video_mute.unwrap_or(false);
    let speed = media.speed_factor.unwrap_or(1.0).clamp(0.5, 2.0);

    let mut vfilters: Vec<String> = Vec::new();
    match media.video_crop_aspect.as_deref() {
        Some("1:1") => vfilters.push("crop='min(iw,ih)':'min(iw,ih)'".into()),
        Some("9:16") => vfilters.push("crop='min(iw,ih*9/16)':'min(ih,iw*16/9)'".into()),
        Some("4:5") => vfilters.push("crop='min(iw,ih*4/5)':'min(ih,iw*5/4)'".into()),
        Some("16:9") => vfilters.push("crop='min(iw,ih*16/9)':'min(ih,iw*9/16)'".into()),
        _ => {}
    }
    if let Some(max_w) = media.video_max_width.filter(|&w| (160..=3840).contains(&w)) {
        vfilters.push(format!("scale='min({max_w},iw)':-2"));
    }
    match media.video_rotate.as_deref() {
        Some("90") => vfilters.push("transpose=1".into()),
        Some("180") => vfilters.push("transpose=1,transpose=1".into()),
        Some("270") => vfilters.push("transpose=2".into()),
        Some("hflip") => vfilters.push("hflip".into()),
        Some("vflip") => vfilters.push("vflip".into()),
        _ => {}
    }
    if (speed - 1.0).abs() > 0.01 {
        vfilters.push(format!("setpts={:.4}*PTS", 1.0 / speed));
    }

    let workspace = TempWorkspace::new()?;
    let ext = match target_fmt {
        "webm" => "webm",
        "gif" => "gif",
        _ => "mp4",
    };
    let temp_out = workspace.file_path(&format!("output.{ext}"));
    let mut args: Vec<String> = vec!["-y".into()];

    if let Some(start) = media.trim_start_secs.filter(|&s| s > 0.0) {
        args.push("-ss".into());
        args.push(format!("{start:.2}"));
    }
    if let Some(end) = media.trim_end_secs.filter(|&e| e > 0.0) {
        args.push("-to".into());
        args.push(format!("{end:.2}"));
    }
    args.push("-i".into());
    args.push(src.to_string_lossy().to_string());

    let mut warnings = Vec::new();
    if ext == "gif" {
        let fps = media.gif_fps.unwrap_or(10).clamp(1, 24);
        let gif_w = media.video_max_width.unwrap_or(480).clamp(160, 960);
        vfilters.push(format!(
            "fps={fps},scale='min({gif_w},iw)':-2:flags=lanczos"
        ));
        args.push("-vf".into());
        args.push(vfilters.join(","));
        args.push("-loop".into());
        args.push("0".into());
        warnings.push(
            "GIF uses a 256-color palette and no audio; file sizes can be larger than MP4.".into(),
        );
    } else {
        let can_stream_copy = vfilters.is_empty()
            && ext == "mp4"
            && media.video_crf.is_none()
            && mute
            && src
                .extension()
                .and_then(|e| e.to_str())
                .is_some_and(|e| e.eq_ignore_ascii_case("mp4"));

        if can_stream_copy {
            args.extend(["-c:v".into(), "copy".into(), "-an".into()]);
        } else {
            if ext == "mp4" {
                // libx264 with yuv420p requires even width & height (aspect crops or odd widths can produce odd px)
                vfilters.push("scale=trunc(iw/2)*2:trunc(ih/2)*2".into());
            }
            if !vfilters.is_empty() {
                args.push("-vf".into());
                args.push(vfilters.join(","));
            }
            let target_bitrate_k: Option<u32> = media
                .video_target_mb
                .filter(|mb| (1.0..=2000.0).contains(mb))
                .map(|mb| {
                    let dur = crate::video_inspect::inspect_video_file(src)
                        .ok()
                        .map(|v| v.duration_secs)
                        .unwrap_or(0.0);
                    let eff_dur = match (media.trim_start_secs, media.trim_end_secs) {
                        (Some(s), Some(e)) if e > s => (e - s) as f64,
                        (Some(s), None) if dur > s as f64 => dur - s as f64,
                        (None, Some(e)) if e > 0.0 => e as f64,
                        _ => dur,
                    }
                    .max(1.0);
                    let total_kbps = (mb as f64 * 8192.0 * 0.90) / eff_dur;
                    let audio_kbps = if mute { 0.0 } else { 128.0 };
                    (total_kbps - audio_kbps).clamp(150.0, 20000.0).round() as u32
                });

            if ext == "webm" {
                args.extend(["-c:v".into(), "libvpx-vp9".into()]);
                if let Some(kbps) = target_bitrate_k {
                    args.extend(["-b:v".into(), format!("{kbps}k")]);
                } else {
                    args.extend(["-crf".into(), crf.to_string(), "-b:v".into(), "0".into()]);
                }
            } else {
                args.extend([
                    "-c:v".into(),
                    "libx264".into(),
                    "-preset".into(),
                    "medium".into(),
                ]);
                if let Some(kbps) = target_bitrate_k {
                    args.extend([
                        "-b:v".into(),
                        format!("{kbps}k"),
                        "-maxrate".into(),
                        format!("{}k", (kbps as f64 * 1.25).round() as u32),
                        "-bufsize".into(),
                        format!("{}k", kbps * 2),
                    ]);
                } else {
                    args.extend(["-crf".into(), crf.to_string()]);
                }
                args.extend(["-pix_fmt".into(), "yuv420p".into()]);
            }
            if mute {
                args.push("-an".into());
            } else {
                if (speed - 1.0).abs() > 0.01 {
                    args.extend(["-af".into(), format!("atempo={speed:.2}")]);
                }
                args.extend([
                    "-c:a".into(),
                    if ext == "webm" { "libopus" } else { "aac" }.into(),
                ]);
            }
        }
    }
    args.push(temp_out.to_string_lossy().to_string());

    report(
        JobState::Processing,
        40,
        format!(
            "Processing video to {} via local FFmpeg...",
            ext.to_uppercase()
        ),
    );
    run_ffmpeg_with_timeout(&ffmpeg, &args, workspace.path(), 300, cancel)?;

    let dest_dir = output_dir
        .map(Path::to_path_buf)
        .or_else(|| src.parent().map(Path::to_path_buf))
        .unwrap_or_else(|| PathBuf::from("."));
    let stem = src
        .file_stem()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| "video".to_string());
    let dest = unique_output_path(&dest_dir, &format!("{stem}_edited"), ext);
    let size_bytes = finalize_output(&temp_out, &dest)?;

    Ok((
        vec![OutputArtifact {
            name: dest
                .file_name()
                .unwrap_or_default()
                .to_string_lossy()
                .to_string(),
            path: dest.to_string_lossy().to_string(),
            size_bytes,
        }],
        warnings,
    ))
}

/// Extract audio soundtrack from a video file as 16-bit PCM WAV via local FFmpeg.
pub fn video_extract_audio(
    input_paths: &[PathBuf],
    output_dir: Option<&Path>,
    options: &JobOptions,
    cancel: &CancellationToken,
    report: &ProgressReporter,
) -> ConversionResult<(Vec<OutputArtifact>, Vec<String>)> {
    if input_paths.len() != 1 {
        return Err(ConversionError::InvalidOptions(
            "Select 1 video file to extract its audio track.".to_string(),
        ));
    }
    let ffmpeg = require_ffmpeg()?;
    let src = &input_paths[0];
    let info = inspect_file(src)?;
    if info.format != DetectedFormat::Video {
        return Err(ConversionError::UnsupportedFormat {
            file_name: info.name,
            detected: info.format.as_str().to_string(),
        });
    }

    let media = options.media.clone().unwrap_or_default();
    let workspace = TempWorkspace::new()?;
    let temp_out = workspace.file_path("extracted.wav");
    let mut args: Vec<String> = vec!["-y".into()];

    if let Some(start) = media.trim_start_secs.filter(|&s| s > 0.0) {
        args.extend(["-ss".into(), format!("{start:.2}")]);
    }
    if let Some(end) = media.trim_end_secs.filter(|&e| e > 0.0) {
        args.extend(["-to".into(), format!("{end:.2}")]);
    }
    args.extend([
        "-i".into(),
        src.to_string_lossy().to_string(),
        "-vn".into(),
        "-acodec".into(),
        "pcm_s16le".into(),
        temp_out.to_string_lossy().to_string(),
    ]);

    report(
        JobState::Processing,
        45,
        "Extracting audio track to WAV...".to_string(),
    );
    run_ffmpeg_with_timeout(&ffmpeg, &args, workspace.path(), 180, cancel)?;

    let dest_dir = output_dir
        .map(Path::to_path_buf)
        .or_else(|| src.parent().map(Path::to_path_buf))
        .unwrap_or_else(|| PathBuf::from("."));
    let stem = src
        .file_stem()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| "audio".to_string());
    let dest = unique_output_path(&dest_dir, &format!("{stem}_audio"), "wav");
    let size_bytes = finalize_output(&temp_out, &dest)?;

    Ok((
        vec![OutputArtifact {
            name: dest
                .file_name()
                .unwrap_or_default()
                .to_string_lossy()
                .to_string(),
            path: dest.to_string_lossy().to_string(),
            size_bytes,
        }],
        Vec::new(),
    ))
}
