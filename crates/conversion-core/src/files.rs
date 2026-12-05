use crate::errors::{ConversionError, ConversionResult};
pub use crate::magic::detect_magic_format;
use serde::{Deserialize, Serialize};
use std::fs::{self, File};
use std::io::Read;
use std::path::{Path, PathBuf};
use uuid::Uuid;

pub const MAX_FILE_SIZE_BYTES: u64 = 500 * 1024 * 1024; // 500 MB safety cap
pub const MAX_IMAGE_DIMENSION: u32 = 25_000;
pub const MAX_PDF_PAGES: u32 = 5_000;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum DetectedFormat {
    Pdf,
    Jpeg,
    Png,
    Webp,
    Bmp,
    Tiff,
    Gif,
    Ico,
    Qoi,
    Pnm,
    Tga,
    Hdr,
    Svg,
    Csv,
    Markdown,
    Audio,
    Video,
    Archive,
    Encrypted,
    Docx,
    Xlsx,
    Pptx,
    Doc,
    Xls,
    Ppt,
    Unknown,
}

impl DetectedFormat {
    pub fn as_str(&self) -> &'static str {
        match self {
            DetectedFormat::Pdf => "PDF",
            DetectedFormat::Jpeg => "JPEG",
            DetectedFormat::Png => "PNG",
            DetectedFormat::Webp => "WebP",
            DetectedFormat::Bmp => "BMP",
            DetectedFormat::Tiff => "TIFF",
            DetectedFormat::Gif => "GIF",
            DetectedFormat::Ico => "ICO",
            DetectedFormat::Qoi => "QOI",
            DetectedFormat::Pnm => "PNM",
            DetectedFormat::Tga => "TGA",
            DetectedFormat::Hdr => "HDR",
            DetectedFormat::Svg => "SVG",
            DetectedFormat::Csv => "CSV",
            DetectedFormat::Markdown => "Markdown",
            DetectedFormat::Audio => "Audio",
            DetectedFormat::Video => "Video",
            DetectedFormat::Archive => "ZIP",
            DetectedFormat::Encrypted => "Encrypted",
            DetectedFormat::Docx => "DOCX",
            DetectedFormat::Xlsx => "XLSX",
            DetectedFormat::Pptx => "PPTX",
            DetectedFormat::Doc => "DOC",
            DetectedFormat::Xls => "XLS",
            DetectedFormat::Ppt => "PPT",
            DetectedFormat::Unknown => "Unknown",
        }
    }

    pub fn is_image(&self) -> bool {
        matches!(
            self,
            DetectedFormat::Jpeg
                | DetectedFormat::Png
                | DetectedFormat::Webp
                | DetectedFormat::Bmp
                | DetectedFormat::Tiff
                | DetectedFormat::Gif
                | DetectedFormat::Ico
                | DetectedFormat::Qoi
                | DetectedFormat::Pnm
                | DetectedFormat::Tga
                | DetectedFormat::Hdr
                | DetectedFormat::Svg
        )
    }

    pub fn is_office(&self) -> bool {
        matches!(
            self,
            DetectedFormat::Docx
                | DetectedFormat::Xlsx
                | DetectedFormat::Pptx
                | DetectedFormat::Doc
                | DetectedFormat::Xls
                | DetectedFormat::Ppt
        )
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FileInfo {
    pub path: String,
    pub name: String,
    pub size_bytes: u64,
    pub format: DetectedFormat,
    pub width: Option<u32>,
    pub height: Option<u32>,
    pub page_count: Option<u32>,
    pub has_alpha: bool,
    pub is_encrypted: bool,
    pub warnings: Vec<String>,
}

pub fn inspect_file(path: &Path) -> ConversionResult<FileInfo> {
    if !path.exists() {
        return Err(ConversionError::FileNotFound(path.display().to_string()));
    }

    let metadata = fs::metadata(path)?;
    let size_bytes = metadata.len();
    let name = path
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_else(|| path.display().to_string());

    let mut warnings = Vec::new();
    if size_bytes == 0 {
        return Err(ConversionError::MalformedFile {
            file_name: name,
            reason: "File is empty (0 bytes).".to_string(),
        });
    }
    if size_bytes > MAX_FILE_SIZE_BYTES {
        return Err(ConversionError::LimitExceeded(format!(
            "'{}' is {:.1} MB, which exceeds the 500 MB safety limit.",
            name,
            size_bytes as f64 / (1024.0 * 1024.0)
        )));
    }
    if size_bytes > 100 * 1024 * 1024 {
        warnings.push("Large file (>100 MB): processing may take longer.".to_string());
    }

    let format = detect_magic_format(path)?;
    let mut width = None;
    let mut height = None;
    let mut page_count = None;
    let mut has_alpha = false;
    let mut is_encrypted = false;

    if format == DetectedFormat::Svg {
        // SVG is vector-based; dimensions are resolved at render time by resvg
        has_alpha = true;
    } else if format.is_image() {
        match image::ImageReader::open(path).and_then(|r| r.with_guessed_format()) {
            Ok(reader) => {
                if let Ok((w, h)) = reader.into_dimensions() {
                    width = Some(w);
                    height = Some(h);
                    if w > MAX_IMAGE_DIMENSION || h > MAX_IMAGE_DIMENSION {
                        return Err(ConversionError::LimitExceeded(format!(
                            "Image '{}' dimensions ({w}x{h}px) exceed the {MAX_IMAGE_DIMENSION}px safety limit.",
                            name
                        )));
                    }
                }
            }
            Err(e) => {
                return Err(ConversionError::MalformedFile {
                    file_name: name,
                    reason: format!("Image header unreadable: {e}"),
                });
            }
        }
        // Fast check for PNG alpha channel via IHDR color type byte (offset 25)
        if format == DetectedFormat::Png {
            if let Ok(mut f) = File::open(path) {
                let mut buf = [0u8; 26];
                if f.read_exact(&mut buf).is_ok() {
                    let color_type = buf[25];
                    // Color types 4 (Grayscale+Alpha) and 6 (RGBA) have alpha
                    has_alpha = color_type == 4 || color_type == 6;
                }
            }
        }
    } else if format == DetectedFormat::Pdf {
        match lopdf::Document::load(path) {
            Ok(doc) => {
                is_encrypted = doc.is_encrypted();
                let count = doc.get_pages().len() as u32;
                page_count = Some(count);
                if is_encrypted {
                    warnings.push("PDF is encrypted/password-protected.".to_string());
                }
                if count > MAX_PDF_PAGES {
                    return Err(ConversionError::LimitExceeded(format!(
                        "PDF '{}' has {count} pages, exceeding the {MAX_PDF_PAGES}-page safety limit.",
                        name
                    )));
                }
            }
            Err(e) => {
                let msg = e.to_string();
                if msg.to_lowercase().contains("decrypt") || msg.to_lowercase().contains("encrypt")
                {
                    is_encrypted = true;
                    warnings.push("PDF appears to be password-protected.".to_string());
                } else {
                    return Err(ConversionError::MalformedFile {
                        file_name: name,
                        reason: format!("Invalid or corrupted PDF structure: {msg}"),
                    });
                }
            }
        }
    } else if format.is_office()
        || matches!(
            format,
            DetectedFormat::Csv
                | DetectedFormat::Markdown
                | DetectedFormat::Audio
                | DetectedFormat::Video
        )
    {
        // Validated Office container, CSV/TSV, or UTF-8 Markdown/Text
    } else {
        warnings.push("Unrecognized file signature.".to_string());
    }

    Ok(FileInfo {
        path: path.to_string_lossy().to_string(),
        name,
        size_bytes,
        format,
        width,
        height,
        page_count,
        has_alpha,
        is_encrypted,
        warnings,
    })
}

/// Root folder for temporary job workspaces.
pub fn workspaces_root() -> PathBuf {
    std::env::temp_dir().join("forma-workspaces")
}

/// Unique temporary workspace that automatically cleans up on drop.
pub struct TempWorkspace {
    dir: PathBuf,
}

impl TempWorkspace {
    pub fn new() -> ConversionResult<Self> {
        let root = workspaces_root();
        fs::create_dir_all(&root)?;
        let dir = root.join(format!("job-{}", Uuid::new_v4()));
        fs::create_dir_all(&dir)?;
        Ok(Self { dir })
    }

    pub fn path(&self) -> &Path {
        &self.dir
    }

    pub fn file_path(&self, name: &str) -> PathBuf {
        self.dir.join(name)
    }
}

impl Drop for TempWorkspace {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.dir);
    }
}

/// Cleans any stale temporary workspaces left behind after an interrupted run.
pub fn cleanup_stale_workspaces() -> usize {
    let root = workspaces_root();
    if !root.exists() {
        return 0;
    }
    let mut cleaned = 0;
    if let Ok(entries) = fs::read_dir(&root) {
        for entry in entries.flatten() {
            let p = entry.path();
            if p.is_dir() && fs::remove_dir_all(&p).is_ok() {
                cleaned += 1;
            }
        }
    }
    cleaned
}

/// Generates a non-clobbering output path so existing files and source files are never overwritten.
pub fn unique_output_path(dir: &Path, stem: &str, ext: &str) -> PathBuf {
    let clean_stem = sanitize_filename(stem);
    let clean_ext = ext.trim_start_matches('.');
    let initial = dir.join(format!("{clean_stem}.{clean_ext}"));
    if !initial.exists() {
        return initial;
    }
    for i in 1..10_000 {
        let candidate = dir.join(format!("{clean_stem} ({i}).{clean_ext}"));
        if !candidate.exists() {
            return candidate;
        }
    }
    dir.join(format!("{clean_stem}-{}.{clean_ext}", Uuid::new_v4()))
}

pub fn sanitize_filename(name: &str) -> String {
    let sanitized: String = name
        .chars()
        .map(|c| match c {
            '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*' => '_',
            c if c.is_control() => '_',
            c => c,
        })
        .collect();
    let trimmed = sanitized.trim().trim_matches('.');
    if trimmed.is_empty() {
        return "forma-output".to_string();
    }
    // Neutralize Windows reserved device names (CON, PRN, AUX, NUL, COM1-9, LPT1-9)
    const RESERVED: &[&str] = &[
        "CON", "PRN", "AUX", "NUL", "COM1", "COM2", "COM3", "COM4", "COM5", "COM6", "COM7", "COM8",
        "COM9", "LPT1", "LPT2", "LPT3", "LPT4", "LPT5", "LPT6", "LPT7", "LPT8", "LPT9",
    ];
    let upper = trimmed.to_ascii_uppercase();
    if RESERVED.contains(&upper.as_str()) {
        format!("_{trimmed}")
    } else {
        trimmed.to_string()
    }
}

/// Safely moves a completed temporary file to its final destination, handling cross-drive moves.
pub fn finalize_output(temp_path: &Path, dest_path: &Path) -> ConversionResult<u64> {
    if let Some(parent) = dest_path.parent() {
        fs::create_dir_all(parent)?;
    }
    match fs::rename(temp_path, dest_path) {
        Ok(()) => {}
        Err(_) => {
            fs::copy(temp_path, dest_path)?;
            let _ = fs::remove_file(temp_path);
        }
    }
    let size = fs::metadata(dest_path)?.len();
    Ok(size)
}

#[cfg(test)]
#[path = "files_tests.rs"]
mod tests;
