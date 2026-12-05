use crate::ffmpeg::{find_ffmpeg, find_ffprobe, run_ffmpeg_with_timeout};
use conversion_core::{
    finalize_output, inspect_file, unique_output_path, CancellationToken, ConversionError,
    ConversionResult, DetectedFormat, JobOptions, JobState, OutputArtifact, ProgressReporter,
    TempWorkspace,
};
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};

const MAX_EXTRACTED_FRAMES: usize = 60;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VideoSummary {
    pub file_name: String,
    pub size_bytes: u64,
    pub duration_secs: f64,
    pub width: u32,
    pub height: u32,
    pub fps: f64,
    pub video_codec: String,
    pub audio_codec: Option<String>,
    pub has_audio: bool,
}

pub(crate) fn require_ffmpeg() -> ConversionResult<PathBuf> {
    find_ffmpeg().ok_or_else(|| {
        ConversionError::EngineError(
            "Local FFmpeg was not found. Install FFmpeg (e.g. `winget install Gyan.FFmpeg`) and restart Forma to use Video tools."
                .to_string(),
        )
    })
}

fn parse_fps(raw: &str) -> f64 {
    if let Some((num, den)) = raw.split_once('/') {
        let n: f64 = num.parse().unwrap_or(0.0);
        let d: f64 = den.parse().unwrap_or(1.0);
        if d > 0.0 {
            return n / d;
        }
    }
    raw.parse().unwrap_or(0.0)
}

/// Probes video container/stream metadata via local `ffprobe`.
pub fn inspect_video_file(path: &Path) -> ConversionResult<VideoSummary> {
    if !path.is_file() {
        return Err(ConversionError::FileNotFound(path.display().to_string()));
    }
    let ffprobe = find_ffprobe().ok_or_else(|| {
        ConversionError::EngineError(
            "Local ffprobe was not found. Install FFmpeg to inspect video metadata.".to_string(),
        )
    })?;
    let meta = std::fs::metadata(path)?;
    let file_name = path
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_else(|| path.display().to_string());

    let ws = TempWorkspace::new()?;
    let args = vec![
        "-v".to_string(),
        "quiet".to_string(),
        "-print_format".to_string(),
        "json".to_string(),
        "-show_format".to_string(),
        "-show_streams".to_string(),
        path.to_string_lossy().to_string(),
    ];
    let stdout =
        run_ffmpeg_with_timeout(&ffprobe, &args, ws.path(), 20, &CancellationToken::new())?;
    let parsed: serde_json::Value =
        serde_json::from_slice(&stdout).map_err(|e| ConversionError::MalformedFile {
            file_name: file_name.clone(),
            reason: format!("Could not parse ffprobe metadata: {e}"),
        })?;

    let duration_secs = parsed
        .pointer("/format/duration")
        .and_then(|v| v.as_str())
        .and_then(|s| s.parse::<f64>().ok())
        .unwrap_or(0.0);

    let mut width = 0u32;
    let mut height = 0u32;
    let mut fps = 0.0f64;
    let mut video_codec = "unknown".to_string();
    let mut audio_codec = None;

    if let Some(streams) = parsed.get("streams").and_then(|v| v.as_array()) {
        for s in streams {
            let kind = s.get("codec_type").and_then(|v| v.as_str()).unwrap_or("");
            if kind == "video" && width == 0 {
                width = s.get("width").and_then(|v| v.as_u64()).unwrap_or(0) as u32;
                height = s.get("height").and_then(|v| v.as_u64()).unwrap_or(0) as u32;
                video_codec = s
                    .get("codec_name")
                    .and_then(|v| v.as_str())
                    .unwrap_or("unknown")
                    .to_string();
                let r_fps = s
                    .get("avg_frame_rate")
                    .or_else(|| s.get("r_frame_rate"))
                    .and_then(|v| v.as_str())
                    .unwrap_or("0");
                fps = parse_fps(r_fps);
            } else if kind == "audio" && audio_codec.is_none() {
                audio_codec = s
                    .get("codec_name")
                    .and_then(|v| v.as_str())
                    .map(ToString::to_string);
            }
        }
    }

    Ok(VideoSummary {
        file_name,
        size_bytes: meta.len(),
        duration_secs,
        width,
        height,
        fps,
        video_codec,
        has_audio: audio_codec.is_some(),
        audio_codec,
    })
}

/// Extract a single video frame, interval frames, or a thumbnail contact sheet via local FFmpeg.
pub fn video_extract_frames(
    input_paths: &[PathBuf],
    output_dir: Option<&Path>,
    options: &JobOptions,
    cancel: &CancellationToken,
    report: &ProgressReporter,
) -> ConversionResult<(Vec<OutputArtifact>, Vec<String>)> {
    if input_paths.len() != 1 {
        return Err(ConversionError::InvalidOptions(
            "Select 1 video file to extract frames or thumbnails.".to_string(),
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
    let mode = media.frame_mode.as_deref().unwrap_or("single");
    let workspace = TempWorkspace::new()?;
    let dest_dir = output_dir
        .map(Path::to_path_buf)
        .or_else(|| src.parent().map(Path::to_path_buf))
        .unwrap_or_else(|| PathBuf::from("."));
    let stem = src
        .file_stem()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| "video".to_string());

    report(
        JobState::Processing,
        35,
        format!("Extracting video frames ({mode})..."),
    );

    let mut outputs = Vec::new();
    match mode {
        "sheet" => {
            let cols = media.sheet_columns.unwrap_or(4).clamp(2, 6);
            let rows = 3u8;
            let interval = media.frame_interval_secs.unwrap_or(5.0).clamp(0.5, 60.0);
            let out_tmp = workspace.file_path("sheet.png");
            let vf = format!("fps=1/{interval:.2},scale=320:-2,tile={cols}x{rows}");
            let args = vec![
                "-y".into(),
                "-i".into(),
                src.to_string_lossy().to_string(),
                "-vf".into(),
                vf,
                "-frames:v".into(),
                "1".into(),
                out_tmp.to_string_lossy().to_string(),
            ];
            run_ffmpeg_with_timeout(&ffmpeg, &args, workspace.path(), 120, cancel)?;
            let dest = unique_output_path(&dest_dir, &format!("{stem}_thumbnails"), "png");
            let size_bytes = finalize_output(&out_tmp, &dest)?;
            outputs.push(OutputArtifact {
                name: dest
                    .file_name()
                    .unwrap_or_default()
                    .to_string_lossy()
                    .to_string(),
                path: dest.to_string_lossy().to_string(),
                size_bytes,
            });
        }
        "interval" => {
            let interval = media.frame_interval_secs.unwrap_or(2.0).clamp(0.2, 60.0);
            let pattern = workspace.file_path("frame_%03d.png");
            let args = vec![
                "-y".into(),
                "-i".into(),
                src.to_string_lossy().to_string(),
                "-vf".into(),
                format!("fps=1/{interval:.2}"),
                "-frames:v".into(),
                MAX_EXTRACTED_FRAMES.to_string(),
                pattern.to_string_lossy().to_string(),
            ];
            run_ffmpeg_with_timeout(&ffmpeg, &args, workspace.path(), 120, cancel)?;
            let mut files: Vec<PathBuf> = std::fs::read_dir(workspace.path())?
                .flatten()
                .map(|e| e.path())
                .filter(|p| p.extension().and_then(|e| e.to_str()) == Some("png"))
                .collect();
            files.sort();
            for (idx, f) in files.into_iter().enumerate() {
                let dest =
                    unique_output_path(&dest_dir, &format!("{stem}_frame-{:03}", idx + 1), "png");
                let size_bytes = finalize_output(&f, &dest)?;
                outputs.push(OutputArtifact {
                    name: dest
                        .file_name()
                        .unwrap_or_default()
                        .to_string_lossy()
                        .to_string(),
                    path: dest.to_string_lossy().to_string(),
                    size_bytes,
                });
            }
        }
        _ => {
            let ts = media.frame_timestamp_secs.unwrap_or(0.0).max(0.0);
            let out_tmp = workspace.file_path("frame.png");
            let args = vec![
                "-y".into(),
                "-ss".into(),
                format!("{ts:.2}"),
                "-i".into(),
                src.to_string_lossy().to_string(),
                "-frames:v".into(),
                "1".into(),
                out_tmp.to_string_lossy().to_string(),
            ];
            run_ffmpeg_with_timeout(&ffmpeg, &args, workspace.path(), 60, cancel)?;
            let dest = unique_output_path(&dest_dir, &format!("{stem}_frame"), "png");
            let size_bytes = finalize_output(&out_tmp, &dest)?;
            outputs.push(OutputArtifact {
                name: dest
                    .file_name()
                    .unwrap_or_default()
                    .to_string_lossy()
                    .to_string(),
                path: dest.to_string_lossy().to_string(),
                size_bytes,
            });
        }
    }

    Ok((outputs, Vec::new()))
}
