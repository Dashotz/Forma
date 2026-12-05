use conversion_files::{
    compute_file_hashes, inspect_file_deep, inspect_zip_archive, DeepFileInspection,
    FileHashReport, ZipArchiveSummary,
};
use std::path::PathBuf;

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
