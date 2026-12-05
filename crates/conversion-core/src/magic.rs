use crate::errors::ConversionResult;
use crate::files::DetectedFormat;
use std::fs::File;
use std::io::Read;
use std::path::Path;

/// Inspect magic bytes from the start of a file rather than trusting extensions alone.
pub fn detect_magic_format(path: &Path) -> ConversionResult<DetectedFormat> {
    let mut file = File::open(path)?;
    let mut header = [0u8; 16];
    let n = file.read(&mut header)?;
    let bytes = &header[..n];

    if bytes.starts_with(b"FRMAENC1") {
        return Ok(DetectedFormat::Encrypted);
    }
    if bytes.starts_with(b"%PDF-") {
        return Ok(DetectedFormat::Pdf);
    }
    if bytes.len() >= 8 && bytes[..8] == [0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A] {
        return Ok(DetectedFormat::Png);
    }
    if bytes.len() >= 3 && bytes[..3] == [0xFF, 0xD8, 0xFF] {
        return Ok(DetectedFormat::Jpeg);
    }
    if bytes.len() >= 12 && &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"WEBP" {
        return Ok(DetectedFormat::Webp);
    }
    if bytes.len() >= 12 && &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"AVI " {
        return Ok(DetectedFormat::Video);
    }
    if (bytes.len() >= 4 && bytes[0..4] == [0x1A, 0x45, 0xDF, 0xA3])
        || bytes.starts_with(b"FLV\x01")
    {
        return Ok(DetectedFormat::Video);
    }
    if bytes.len() >= 8 && &bytes[4..8] == b"ftyp" {
        let is_m4a = path
            .extension()
            .and_then(|e| e.to_str())
            .is_some_and(|e| e.eq_ignore_ascii_case("m4a"));
        return Ok(if is_m4a {
            DetectedFormat::Audio
        } else {
            DetectedFormat::Video
        });
    }
    if (bytes.len() >= 12 && &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"WAVE")
        || (bytes.len() >= 12 && &bytes[0..4] == b"FORM" && &bytes[8..12] == b"AIFF")
        || bytes.starts_with(b"fLaC")
        || bytes.starts_with(b"OggS")
        || bytes.starts_with(b"ID3")
        || (bytes.len() >= 2 && bytes[0] == 0xFF && (bytes[1] & 0xE0) == 0xE0)
    {
        return Ok(DetectedFormat::Audio);
    }
    if bytes.len() >= 2 && &bytes[0..2] == b"BM" {
        return Ok(DetectedFormat::Bmp);
    }
    if bytes.len() >= 4
        && ((bytes[0..4] == [0x49, 0x49, 0x2A, 0x00]) || (bytes[0..4] == [0x4D, 0x4D, 0x00, 0x2A]))
    {
        return Ok(DetectedFormat::Tiff);
    }
    if bytes.len() >= 6 && (&bytes[0..6] == b"GIF87a" || &bytes[0..6] == b"GIF89a") {
        return Ok(DetectedFormat::Gif);
    }
    if bytes.len() >= 4 && bytes[0..4] == [0x00, 0x00, 0x01, 0x00] {
        return Ok(DetectedFormat::Ico);
    }
    if bytes.len() >= 4 && &bytes[0..4] == b"qoif" {
        return Ok(DetectedFormat::Qoi);
    }
    if bytes.len() >= 3
        && bytes[0] == b'P'
        && matches!(bytes[1], b'1'..=b'6')
        && matches!(bytes[2], b' ' | b'\n' | b'\r' | b'\t')
    {
        return Ok(DetectedFormat::Pnm);
    }
    if bytes.len() >= 10 && (&bytes[0..10] == b"#?RADIANCE" || bytes.starts_with(b"#?RGBE")) {
        return Ok(DetectedFormat::Hdr);
    }

    // OOXML Office files are ZIP containers (PK\x03\x04) containing word/, xl/, or ppt/
    if bytes.len() >= 4 && bytes[0..4] == [0x50, 0x4B, 0x03, 0x04] {
        if let Ok(f) = File::open(path) {
            if let Ok(mut archive) = zip::ZipArchive::new(f) {
                for i in 0..archive.len().min(64) {
                    if let Ok(entry) = archive.by_index(i) {
                        let name = entry.name();
                        if name.starts_with("word/") {
                            return Ok(DetectedFormat::Docx);
                        }
                        if name.starts_with("xl/") {
                            return Ok(DetectedFormat::Xlsx);
                        }
                        if name.starts_with("ppt/") {
                            return Ok(DetectedFormat::Pptx);
                        }
                    }
                }
            }
        }
        return Ok(DetectedFormat::Archive);
    }

    // Legacy OLE2 Compound Binary Office files
    if bytes.len() >= 8 && bytes[0..8] == [0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1] {
        let ext = path
            .extension()
            .and_then(|e| e.to_str())
            .map(|e| e.to_ascii_lowercase())
            .unwrap_or_default();
        return Ok(match ext.as_str() {
            "doc" => DetectedFormat::Doc,
            "xls" => DetectedFormat::Xls,
            "ppt" => DetectedFormat::Ppt,
            _ => DetectedFormat::Unknown,
        });
    }

    // Check for SVG XML signature in the first 512 bytes
    if let Ok(mut f) = File::open(path) {
        let mut head = [0u8; 512];
        if let Ok(read_n) = f.read(&mut head) {
            if let Ok(snippet) = std::str::from_utf8(&head[..read_n]) {
                if snippet.to_ascii_lowercase().contains("<svg") {
                    return Ok(DetectedFormat::Svg);
                }
            }
        }
    }

    // CSV / TSV / Markdown / Text: validate UTF-8 text without null bytes
    if let Some(ext) = path.extension().and_then(|e| e.to_str()) {
        let is_csv = ext.eq_ignore_ascii_case("csv") || ext.eq_ignore_ascii_case("tsv");
        let is_md = ext.eq_ignore_ascii_case("md")
            || ext.eq_ignore_ascii_case("markdown")
            || ext.eq_ignore_ascii_case("txt");
        if is_csv || is_md {
            if let Ok(mut f) = File::open(path) {
                let mut sample = [0u8; 1024];
                if let Ok(read_n) = f.read(&mut sample) {
                    let slice = &sample[..read_n];
                    if !slice.contains(&0) && std::str::from_utf8(slice).is_ok() {
                        return Ok(if is_csv {
                            DetectedFormat::Csv
                        } else {
                            DetectedFormat::Markdown
                        });
                    }
                }
            }
        }
    }

    // TGA has no fixed header magic; validate via extension + image crate header check
    if let Some(ext) = path.extension().and_then(|e| e.to_str()) {
        if ext.eq_ignore_ascii_case("tga") {
            if let Ok(r) = image::ImageReader::open(path) {
                if r.format() == Some(image::ImageFormat::Tga) && r.into_dimensions().is_ok() {
                    return Ok(DetectedFormat::Tga);
                }
            }
        }
    }

    Ok(DetectedFormat::Unknown)
}
