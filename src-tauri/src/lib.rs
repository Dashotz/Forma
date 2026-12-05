mod context_menu;
mod file_commands;
mod jobs;
mod media_commands;

use context_menu::ContextMenuStatus;
use conversion_core::{
    cleanup_stale_workspaces, detect_magic_format, inspect_file, list_matching_files_in_folder,
    DetectedFormat, FileInfo, JobRequest, ToolId, MAX_BATCH_FOLDER_FILES,
};
use jobs::JobManager;
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_opener::OpenerExt;

pub const LAUNCH_CONTEXT_EVENT: &str = "forma://launch-context";

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LaunchContext {
    pub tool: Option<ToolId>,
    pub files: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PlatformCapabilities {
    pub is_mobile: bool,
    pub os: String,
    pub supports_context_menu: bool,
    pub supports_reveal_in_folder: bool,
    pub supports_drag_and_drop: bool,
    pub supported_tools: Vec<ToolId>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DiagnosticsInfo {
    pub app_version: String,
    pub os: String,
    pub arch: String,
    pub pdf_engine: String,
    pub image_engine: String,
    pub office_engine: String,
    pub stale_workspaces_cleaned_on_boot: usize,
}

struct AppState {
    jobs: JobManager,
    launch_context: Mutex<LaunchContext>,
    cleaned_on_boot: usize,
}

fn parse_cli_args_from<I: IntoIterator<Item = String>>(iter: I) -> LaunchContext {
    let mut ctx = LaunchContext::default();
    let args: Vec<String> = iter.into_iter().skip(1).collect();
    let mut i = 0;
    while i < args.len() {
        let arg = &args[i];
        if arg == "--tool" && i + 1 < args.len() {
            ctx.tool = match args[i + 1].as_str() {
                "image-convert" => Some(ToolId::ImageConvert),
                "images-to-pdf" => Some(ToolId::ImagesToPdf),
                "pdf-to-images" => Some(ToolId::PdfToImages),
                "pdf-merge" => Some(ToolId::PdfMerge),
                "pdf-split" => Some(ToolId::PdfSplit),
                "pdf-rotate" => Some(ToolId::PdfRotate),
                "pdf-organize" => Some(ToolId::PdfOrganize),
                "pdf-compress" => Some(ToolId::PdfCompress),
                "pdf-watermark" => Some(ToolId::PdfWatermark),
                "pdf-page-numbers" => Some(ToolId::PdfPageNumbers),
                "office-to-pdf" => Some(ToolId::OfficeToPdf),
                "pdf-to-word" => Some(ToolId::PdfToWord),
                "pdf-to-excel" => Some(ToolId::PdfToExcel),
                "pdf-to-pptx" => Some(ToolId::PdfToPptx),
                "pdf-ocr" => Some(ToolId::PdfOcr),
                "image-resize" => Some(ToolId::ImageResize),
                "pdf-protect" => Some(ToolId::PdfProtect),
                "pdf-unlock" => Some(ToolId::PdfUnlock),
                "csv-to-excel" => Some(ToolId::CsvToExcel),
                "markdown-to-pdf" => Some(ToolId::MarkdownToPdf),
                "gif-extract" => Some(ToolId::GifExtract),
                "images-to-gif" => Some(ToolId::ImagesToGif),
                "audio-inspect" => Some(ToolId::AudioInspect),
                "audio-generate" => Some(ToolId::AudioGenerate),
                "audio-edit" => Some(ToolId::AudioEdit),
                "audio-to-wav" => Some(ToolId::AudioToWav),
                "audio-join" => Some(ToolId::AudioJoin),
                "video-frames" => Some(ToolId::VideoFrames),
                "video-edit" => Some(ToolId::VideoEdit),
                "video-extract-audio" => Some(ToolId::VideoExtractAudio),
                "media-capture" => Some(ToolId::MediaCapture),
                _ => None,
            };
            i += 2;
            continue;
        }
        if !arg.starts_with('-') {
            let p = PathBuf::from(arg);
            if p.exists() {
                ctx.files.push(p.to_string_lossy().to_string());
            }
        }
        i += 1;
    }
    ctx
}

fn parse_cli_args() -> LaunchContext {
    parse_cli_args_from(std::env::args())
}

/// Handles silent installer/uninstaller flags before booting the GUI.
/// Returns true if a maintenance flag was handled and the process should exit immediately.
pub fn handle_maintenance_cli() -> bool {
    for arg in std::env::args().skip(1) {
        if arg == "--register-context-menu" {
            let _ = context_menu::set_enabled(true);
            return true;
        }
        if arg == "--unregister-context-menu" {
            let _ = context_menu::set_enabled(false);
            return true;
        }
    }
    false
}

#[tauri::command]
fn get_launch_context(state: State<'_, AppState>) -> LaunchContext {
    let mut guard = state.launch_context.lock().unwrap();
    let current = guard.clone();
    // Consume once so reloading the UI doesn't re-import old launch files
    *guard = LaunchContext::default();
    current
}

#[tauri::command]
fn inspect_files(paths: Vec<String>) -> Vec<Result<FileInfo, String>> {
    paths
        .into_iter()
        .map(|p| inspect_file(&PathBuf::from(p)).map_err(|e| e.to_string()))
        .collect()
}

#[tauri::command]
async fn inspect_audio(
    path: String,
    peak_buckets: Option<usize>,
) -> Result<conversion_media::AudioSummary, String> {
    let buckets = peak_buckets.unwrap_or(120);
    tokio::task::spawn_blocking(move || {
        conversion_media::inspect_audio_file(&PathBuf::from(path), buckets)
            .map_err(|e| e.to_string())
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
fn list_folder_files(
    folder_path: String,
    allowed_extensions: Vec<String>,
) -> Result<Vec<String>, String> {
    let files = list_matching_files_in_folder(
        &PathBuf::from(folder_path),
        &allowed_extensions,
        MAX_BATCH_FOLDER_FILES,
    )
    .map_err(|e| e.to_string())?;
    Ok(files
        .into_iter()
        .map(|p| p.to_string_lossy().to_string())
        .collect())
}

#[tauri::command]
fn start_job(app: AppHandle, state: State<'_, AppState>, request: JobRequest) -> String {
    state.jobs.start_job(app, request)
}

#[tauri::command]
fn cancel_job(state: State<'_, AppState>, job_id: String) -> bool {
    state.jobs.cancel_job(&job_id)
}

#[tauri::command]
fn get_context_menu_status() -> ContextMenuStatus {
    context_menu::get_status()
}

#[tauri::command]
fn set_context_menu_enabled(enabled: bool) -> Result<ContextMenuStatus, String> {
    context_menu::set_enabled(enabled)
}

#[tauri::command]
fn cleanup_temp_files() -> usize {
    cleanup_stale_workspaces()
}

#[tauri::command]
fn exit_app(app: AppHandle) {
    app.exit(0);
}

#[tauri::command]
fn open_output_file(app: AppHandle, path: String) -> Result<(), String> {
    let raw = PathBuf::from(&path);
    // Canonicalize first so symlinks pointing to executables cannot bypass the allowlist
    let canonical = std::fs::canonicalize(&raw).map_err(|_| format!("File not found: {path}"))?;
    if !canonical.is_file() {
        return Err(format!("Not a regular file: {path}"));
    }
    // Security guard (Doc §8 / Security §6): only open allowlisted document/image outputs
    let ext = canonical
        .extension()
        .and_then(|e| e.to_str())
        .map(|e| e.to_ascii_lowercase())
        .unwrap_or_default();
    if !matches!(
        ext.as_str(),
        "pdf"
            | "png"
            | "jpg"
            | "jpeg"
            | "jfif"
            | "webp"
            | "bmp"
            | "tif"
            | "tiff"
            | "gif"
            | "ico"
            | "qoi"
            | "tga"
            | "ppm"
            | "pgm"
            | "pbm"
            | "pnm"
            | "hdr"
            | "svg"
            | "csv"
            | "tsv"
            | "docx"
            | "xlsx"
            | "pptx"
            | "txt"
            | "wav"
            | "mp3"
            | "flac"
            | "ogg"
            | "m4a"
            | "mp4"
            | "webm"
            | "mov"
            | "mkv"
    ) {
        return Err(format!("Refusing to open unsupported file type '.{ext}'."));
    }
    let clean_str = canonical.to_string_lossy();
    let open_target = clean_str.strip_prefix(r"\\?\").unwrap_or(&clean_str);
    app.opener()
        .open_path(open_target, None::<&str>)
        .map_err(|e| format!("Could not open file: {e}"))
}

#[tauri::command]
fn reveal_in_folder(path: String) -> Result<(), String> {
    #[cfg(windows)]
    {
        let canonical = std::fs::canonicalize(&path)
            .map_err(|_| "Target file no longer exists.".to_string())?;
        let clean_str = canonical.to_string_lossy();
        let clean_path = clean_str.strip_prefix(r"\\?\").unwrap_or(&clean_str);
        std::process::Command::new("explorer")
            .args(["/select,", clean_path])
            .spawn()
            .map_err(|e| format!("Could not open Windows Explorer: {e}"))?;
        Ok(())
    }
    #[cfg(not(windows))]
    {
        let _ = path;
        Ok(())
    }
}

fn encode_base64(input: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(input.len().div_ceil(3) * 4);
    for chunk in input.chunks(3) {
        let b0 = chunk[0] as u32;
        let b1 = if chunk.len() > 1 { chunk[1] as u32 } else { 0 };
        let b2 = if chunk.len() > 2 { chunk[2] as u32 } else { 0 };
        let triple = (b0 << 16) | (b1 << 8) | b2;
        out.push(TABLE[((triple >> 18) & 0x3F) as usize] as char);
        out.push(TABLE[((triple >> 12) & 0x3F) as usize] as char);
        out.push(if chunk.len() > 1 {
            TABLE[((triple >> 6) & 0x3F) as usize] as char
        } else {
            '='
        });
        out.push(if chunk.len() > 2 {
            TABLE[(triple & 0x3F) as usize] as char
        } else {
            '='
        });
    }
    out
}

#[tauri::command]
async fn get_file_thumbnail(path: String, max_dim: Option<u32>) -> Result<Option<String>, String> {
    let dim = max_dim.unwrap_or(160).clamp(48, 1600);
    tokio::task::spawn_blocking(move || {
        let p = PathBuf::from(&path);
        let fmt = detect_magic_format(&p).map_err(|e| e.to_string())?;
        let png_bytes = if fmt.is_image() {
            conversion_images::create_image_thumbnail_png_bytes(&p, dim).ok()
        } else if fmt == DetectedFormat::Pdf {
            conversion_pdf::create_pdf_thumbnail_png_bytes(&p, dim).ok()
        } else {
            None
        };
        Ok(png_bytes.map(|b| format!("data:image/png;base64,{}", encode_base64(&b))))
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn get_pdf_page_thumbnail(
    path: String,
    page: u32,
    max_dim: Option<u32>,
) -> Result<Option<String>, String> {
    let dim = max_dim.unwrap_or(180).clamp(48, 1600);
    tokio::task::spawn_blocking(move || {
        let p = PathBuf::from(&path);
        let fmt = detect_magic_format(&p).map_err(|e| e.to_string())?;
        if fmt != DetectedFormat::Pdf {
            return Ok(None);
        }
        let png_bytes = conversion_pdf::create_pdf_page_thumbnail_png_bytes(&p, page, dim).ok();
        Ok(png_bytes.map(|b| format!("data:image/png;base64,{}", encode_base64(&b))))
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
fn get_platform_capabilities() -> PlatformCapabilities {
    let is_mobile = cfg!(any(target_os = "ios", target_os = "android"));
    let mut tools = vec![
        ToolId::PdfMerge,
        ToolId::PdfSplit,
        ToolId::PdfRotate,
        ToolId::PdfOrganize,
        ToolId::PdfCompress,
        ToolId::PdfWatermark,
        ToolId::PdfPageNumbers,
        ToolId::PdfProtect,
        ToolId::PdfUnlock,
        ToolId::ImagesToPdf,
        ToolId::ImageConvert,
        ToolId::ImageResize,
        ToolId::ImageEdit,
        ToolId::PdfToWord,
        ToolId::PdfToExcel,
        ToolId::PdfToPptx,
        ToolId::CsvToExcel,
        ToolId::MarkdownToPdf,
        ToolId::GifExtract,
        ToolId::ImagesToGif,
        ToolId::AudioInspect,
        ToolId::AudioGenerate,
        ToolId::AudioEdit,
        ToolId::AudioToWav,
        ToolId::AudioJoin,
        ToolId::ZipStudio,
        ToolId::FileHasher,
        ToolId::FileInspector,
        ToolId::FileCrypto,
    ];
    // PDF-to-Images uses Windows.Data.Pdf on Windows (and PDFKit on iOS once linked on Mac)
    if cfg!(any(windows, target_os = "ios")) {
        tools.push(ToolId::PdfToImages);
    }
    // Offline OCR uses built-in Windows.Media.Ocr on Windows
    if cfg!(windows) {
        tools.push(ToolId::PdfOcr);
    }
    // Office-to-PDF and desktop Video/Capture tools require desktop capabilities
    if !is_mobile {
        tools.push(ToolId::OfficeToPdf);
        tools.push(ToolId::VideoFrames);
        tools.push(ToolId::VideoEdit);
        tools.push(ToolId::VideoExtractAudio);
        tools.push(ToolId::MediaCapture);
    }

    PlatformCapabilities {
        is_mobile,
        os: std::env::consts::OS.to_string(),
        supports_context_menu: cfg!(windows),
        supports_reveal_in_folder: cfg!(not(any(target_os = "ios", target_os = "android"))),
        supports_drag_and_drop: cfg!(not(any(target_os = "ios", target_os = "android"))),
        supported_tools: tools,
    }
}

#[tauri::command]
fn get_diagnostics(state: State<'_, AppState>) -> DiagnosticsInfo {
    DiagnosticsInfo {
        app_version: env!("CARGO_PKG_VERSION").to_string(),
        os: std::env::consts::OS.to_string(),
        arch: std::env::consts::ARCH.to_string(),
        pdf_engine: if cfg!(windows) {
            "lopdf (structure) + Windows.Data.Pdf (native rasterizer)".to_string()
        } else {
            "lopdf (structure)".to_string()
        },
        image_engine: "Rust image + resvg (PNG, JPG, JFIF, WebP, SVG, GIF, BMP, TIFF, ICO, QOI, TGA, PNM, HDR)".to_string(),
        office_engine: conversion_office::office_engine_summary(),
        stale_workspaces_cleaned_on_boot: state.cleaned_on_boot,
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    if handle_maintenance_cli() {
        return;
    }

    let cleaned_on_boot = cleanup_stale_workspaces();
    let launch_context = parse_cli_args();

    let mut builder = tauri::Builder::default();

    #[cfg(desktop)]
    {
        builder = builder.plugin(tauri_plugin_single_instance::init(|app, argv, _cwd| {
            let ctx = parse_cli_args_from(argv);
            if let Some(win) = app.get_webview_window("main") {
                let _ = win.unminimize();
                let _ = win.show();
                let _ = win.set_focus();
            }
            if ctx.tool.is_some() || !ctx.files.is_empty() {
                let _ = app.emit(LAUNCH_CONTEXT_EVENT, ctx);
            }
        }));
    }

    builder
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .manage(AppState {
            jobs: JobManager::default(),
            launch_context: Mutex::new(launch_context),
            cleaned_on_boot,
        })
        .invoke_handler(tauri::generate_handler![
            get_launch_context,
            inspect_files,
            inspect_audio,
            media_commands::get_ffmpeg_status,
            media_commands::inspect_video,
            media_commands::save_captured_media,
            file_commands::inspect_zip,
            file_commands::compute_hashes,
            file_commands::inspect_file_deep_cmd,
            list_folder_files,
            start_job,
            cancel_job,
            get_context_menu_status,
            set_context_menu_enabled,
            cleanup_temp_files,
            exit_app,
            open_output_file,
            reveal_in_folder,
            get_file_thumbnail,
            get_pdf_page_thumbnail,
            get_platform_capabilities,
            get_diagnostics,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Forma");
}
