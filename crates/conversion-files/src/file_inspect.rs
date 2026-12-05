use conversion_core::{inspect_file, ConversionError, ConversionResult, DetectedFormat};
use serde::{Deserialize, Serialize};
use std::fs::File;
use std::io::Read;
use std::path::Path;

const HEX_PREVIEW_BYTES: usize = 256;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DeepFileInspection {
    pub file_name: String,
    pub path: String,
    pub size_bytes: u64,
    pub extension: String,
    pub detected_format: String,
    pub mime_guess: String,
    pub is_likely_text: bool,
    pub preview_byte_count: usize,
    pub hex_lines: Vec<String>,
}

fn mime_for_format(format: DetectedFormat, ext: &str) -> &'static str {
    match format {
        DetectedFormat::Pdf => "application/pdf",
        DetectedFormat::Png => "image/png",
        DetectedFormat::Jpeg => "image/jpeg",
        DetectedFormat::Webp => "image/webp",
        DetectedFormat::Gif => "image/gif",
        DetectedFormat::Bmp => "image/bmp",
        DetectedFormat::Tiff => "image/tiff",
        DetectedFormat::Ico => "image/x-icon",
        DetectedFormat::Svg => "image/svg+xml",
        DetectedFormat::Docx => {
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        }
        DetectedFormat::Xlsx => "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        DetectedFormat::Pptx => {
            "application/vnd.openxmlformats-officedocument.presentationml.presentation"
        }
        DetectedFormat::Csv => "text/csv",
        DetectedFormat::Markdown => "text/markdown",
        DetectedFormat::Audio => "audio/*",
        DetectedFormat::Video => "video/*",
        DetectedFormat::Archive => "application/zip",
        DetectedFormat::Encrypted => "application/x-forma-encrypted",
        _ => match ext {
            "json" => "application/json",
            "txt" => "text/plain",
            "html" | "htm" => "text/html",
            "xml" => "application/xml",
            "yaml" | "yml" => "application/yaml",
            _ => "application/octet-stream",
        },
    }
}

/// Inspects a local file's magic bytes, format, MIME guess, and first 256 bytes as a hex + ASCII dump.
pub fn inspect_file_deep(path: &Path) -> ConversionResult<DeepFileInspection> {
    if !path.is_file() {
        return Err(ConversionError::FileNotFound(path.display().to_string()));
    }
    let info = inspect_file(path)?;
    let mut file = File::open(path)?;
    let mut header = vec![0u8; HEX_PREVIEW_BYTES];
    let n = file.read(&mut header)?;
    header.truncate(n);

    let non_text = header
        .iter()
        .filter(|&&b| b == 0 || (b < 0x09) || (b > 0x0D && b < 0x20))
        .count();
    let is_likely_text = !header.is_empty() && non_text == 0;

    let mut hex_lines = Vec::new();
    for (row_idx, chunk) in header.chunks(16).enumerate() {
        let offset = row_idx * 16;
        let mut hex_part = String::with_capacity(48);
        let mut ascii_part = String::with_capacity(16);
        for i in 0..16 {
            if let Some(&b) = chunk.get(i) {
                use std::fmt::Write;
                let _ = write!(&mut hex_part, "{b:02x} ");
                ascii_part.push(if (0x20..=0x7E).contains(&b) {
                    b as char
                } else {
                    '.'
                });
            } else {
                hex_part.push_str("   ");
            }
        }
        hex_lines.push(format!("{offset:04x}  {hex_part} |{ascii_part}|"));
    }

    let ext = path
        .extension()
        .and_then(|e| e.to_str())
        .map(|s| s.to_ascii_lowercase())
        .unwrap_or_default();
    let mime_guess = mime_for_format(info.format, &ext).to_string();

    Ok(DeepFileInspection {
        file_name: info.name,
        path: info.path,
        size_bytes: info.size_bytes,
        extension: ext,
        detected_format: info.format.as_str().to_string(),
        mime_guess,
        is_likely_text,
        preview_byte_count: header.len(),
        hex_lines,
    })
}
