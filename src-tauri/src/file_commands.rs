use conversion_core::{CancellationToken, OutputArtifact, ProgressReporter};
use conversion_files::{
    compute_file_hashes, inspect_file_deep, inspect_zip_archive, DeepFileInspection,
    FileHashReport, ZipArchiveSummary,
};
use conversion_pdf::{
    bates_number_pdf, inspect_pdf_advanced, nup_pdf, pdf_to_text, save_flattened_pdf_pages,
    strip_pdf_metadata, PdfAdvancedReport,
};
use std::path::PathBuf;
use std::sync::Arc;

#[tauri::command]
pub async fn inspect_zip(path: String) -> Result<ZipArchiveSummary, String> {
    tokio::task::spawn_blocking(move || inspect_zip_archive(&PathBuf::from(path)))
        .await
        .map_err(|e| e.to_string())?
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn compute_hashes(path: String) -> Result<FileHashReport, String> {
    tokio::task::spawn_blocking(move || compute_file_hashes(&PathBuf::from(path)))
        .await
        .map_err(|e| e.to_string())?
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn inspect_file_deep_cmd(path: String) -> Result<DeepFileInspection, String> {
    tokio::task::spawn_blocking(move || inspect_file_deep(&PathBuf::from(path)))
        .await
        .map_err(|e| e.to_string())?
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn inspect_pdf_advanced_cmd(path: String) -> Result<PdfAdvancedReport, String> {
    tokio::task::spawn_blocking(move || inspect_pdf_advanced(&PathBuf::from(path)))
        .await
        .map_err(|e| e.to_string())?
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn strip_pdf_metadata_cmd(path: String) -> Result<OutputArtifact, String> {
    tokio::task::spawn_blocking(move || strip_pdf_metadata(&PathBuf::from(path)))
        .await
        .map_err(|e| e.to_string())?
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn pdf_to_text_cmd(path: String) -> Result<OutputArtifact, String> {
    tokio::task::spawn_blocking(move || pdf_to_text(&PathBuf::from(path)))
        .await
        .map_err(|e| e.to_string())?
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn bates_number_pdf_cmd(
    path: String,
    prefix: String,
    start_num: u32,
    pad_digits: usize,
) -> Result<OutputArtifact, String> {
    tokio::task::spawn_blocking(move || {
        bates_number_pdf(&PathBuf::from(path), &prefix, start_num, pad_digits)
    })
    .await
    .map_err(|e| e.to_string())?
    .map_err(|e| e.to_string())
}

pub(crate) fn encode_base64(input: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(input.len().div_ceil(3) * 4);
    for chunk in input.chunks(3) {
        let b0 = chunk[0] as u32;
        let b1 = *chunk.get(1).unwrap_or(&0) as u32;
        let b2 = *chunk.get(2).unwrap_or(&0) as u32;
        let n = (b0 << 16) | (b1 << 8) | b2;
        out.push(TABLE[((n >> 18) & 63) as usize] as char);
        out.push(TABLE[((n >> 12) & 63) as usize] as char);
        out.push(if chunk.len() > 1 {
            TABLE[((n >> 6) & 63) as usize] as char
        } else {
            '='
        });
        out.push(if chunk.len() > 2 {
            TABLE[(n & 63) as usize] as char
        } else {
            '='
        });
    }
    out
}

#[tauri::command]
pub async fn read_audio_preview_data_url(path: String) -> Result<String, String> {
    tokio::task::spawn_blocking(move || {
        let pb = PathBuf::from(&path);
        let info = conversion_core::inspect_file(&pb).map_err(|e| e.to_string())?;
        if info.format != conversion_core::DetectedFormat::Audio {
            return Err("File is not a supported audio format.".to_string());
        }
        if info.size_bytes > 25 * 1024 * 1024 {
            return Err("Audio preview is limited to files under 25 MB.".to_string());
        }
        let bytes = std::fs::read(&pb).map_err(|e| e.to_string())?;
        let ext = pb
            .extension()
            .and_then(|e| e.to_str())
            .unwrap_or("wav")
            .to_ascii_lowercase();
        let mime = match ext.as_str() {
            "mp3" => "audio/mpeg",
            "ogg" => "audio/ogg",
            "flac" => "audio/flac",
            "m4a" => "audio/mp4",
            "aiff" | "aif" => "audio/aiff",
            _ => "audio/wav",
        };
        let b64 = encode_base64(&bytes);
        Ok(format!("data:{mime};base64,{b64}"))
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn save_signed_pdf_cmd(
    path: String,
    edited_pages: Vec<(u32, Vec<u8>)>,
) -> Result<OutputArtifact, String> {
    tokio::task::spawn_blocking(move || {
        save_flattened_pdf_pages(&PathBuf::from(path), &edited_pages)
    })
    .await
    .map_err(|e| e.to_string())?
    .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn nup_pdf_cmd(path: String, pages_per_sheet: u8) -> Result<OutputArtifact, String> {
    tokio::task::spawn_blocking(move || {
        let cancel = CancellationToken::new();
        let report: ProgressReporter = Arc::new(|_, _, _| {});
        nup_pdf(&PathBuf::from(path), pages_per_sheet, &cancel, &report)
    })
    .await
    .map_err(|e| e.to_string())?
    .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn strip_office_metadata_cmd(path: String) -> Result<OutputArtifact, String> {
    tokio::task::spawn_blocking(move || {
        conversion_office::strip_office_metadata(&PathBuf::from(path))
    })
    .await
    .map_err(|e| e.to_string())?
    .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn remove_pdf_watermark_cmd(
    path: String,
    target_text: Option<String>,
    remove_transparent_overlays: bool,
) -> Result<OutputArtifact, String> {
    tokio::task::spawn_blocking(move || {
        conversion_pdf::remove_pdf_watermark(
            std::path::Path::new(&path),
            target_text.as_deref(),
            remove_transparent_overlays,
            None,
        )
        .map(|r| r.artifact)
        .map_err(|e| e.to_string())
    })
    .await
    .map_err(|e| e.to_string())?
}
