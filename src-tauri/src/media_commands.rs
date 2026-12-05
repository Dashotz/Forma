use conversion_core::{
    finalize_output, unique_output_path, validate_output_dir, OutputArtifact, TempWorkspace,
};
use conversion_media::{FfmpegStatus, VideoSummary};
use std::path::PathBuf;

const MAX_CAPTURE_BYTES: usize = 250 * 1024 * 1024; // 250 MB safety cap

#[tauri::command]
pub fn get_ffmpeg_status() -> FfmpegStatus {
    conversion_media::ffmpeg_status()
}

#[tauri::command]
pub async fn inspect_video(path: String) -> Result<VideoSummary, String> {
    tokio::task::spawn_blocking(move || {
        conversion_media::inspect_video_file(&PathBuf::from(path)).map_err(|e| e.to_string())
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Saves locally captured screen/webcam/voice media or snapshots safely via TempWorkspace.
#[tauri::command]
pub async fn save_captured_media(
    bytes: Vec<u8>,
    ext: String,
    stem: String,
    output_dir: Option<String>,
) -> Result<OutputArtifact, String> {
    if bytes.is_empty() {
        return Err("Captured media is empty.".to_string());
    }
    if bytes.len() > MAX_CAPTURE_BYTES {
        return Err("Captured media exceeds the 250 MB safety limit.".to_string());
    }
    let clean_ext = ext.trim().trim_start_matches('.').to_ascii_lowercase();
    if !matches!(clean_ext.as_str(), "webm" | "png" | "jpg" | "wav") {
        return Err(format!("Unsupported capture extension '.{clean_ext}'."));
    }

    tokio::task::spawn_blocking(move || {
        let dest_dir = match output_dir.as_deref() {
            Some(raw) if !raw.trim().is_empty() => {
                validate_output_dir(std::path::Path::new(raw)).map_err(|e| e.to_string())?
            }
            _ => std::env::temp_dir().join("forma-captures"),
        };
        let ws = TempWorkspace::new().map_err(|e| e.to_string())?;
        let temp_path = ws.file_path(&format!("capture.{clean_ext}"));
        std::fs::write(&temp_path, &bytes).map_err(|e| e.to_string())?;

        let dest_path = unique_output_path(&dest_dir, &stem, &clean_ext);
        let size_bytes = finalize_output(&temp_path, &dest_path).map_err(|e| e.to_string())?;

        Ok(OutputArtifact {
            name: dest_path
                .file_name()
                .map(|n| n.to_string_lossy().to_string())
                .unwrap_or_default(),
            path: dest_path.to_string_lossy().to_string(),
            size_bytes,
        })
    })
    .await
    .map_err(|e| e.to_string())?
}
