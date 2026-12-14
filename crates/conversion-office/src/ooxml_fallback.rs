use conversion_core::{
    CancellationToken, ConversionError, ConversionResult, DetectedFormat, JobOptions, TempWorkspace,
};
use std::fs::File;
use std::io::Read;
use std::path::{Path, PathBuf};
use zip::ZipArchive;

fn decode_xml_entities(input: &str) -> String {
    input
        .replace("&amp;", "&")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&quot;", "\"")
        .replace("&apos;", "'")
        .replace("&#10;", "\n")
        .replace("&#13;", "")
        .replace("&#9;", "  ")
}

fn read_zip_text(archive: &mut ZipArchive<File>, name: &str) -> Option<String> {
    let mut entry = archive.by_name(name).ok()?;
    let mut buf = String::new();
    entry.read_to_string(&mut buf).ok()?;
    Some(buf)
}

fn extract_tag_text(xml: &str, open_tag: &str, close_tag: &str) -> Vec<String> {
    let mut out = Vec::new();
    let mut rest = xml;
    while let Some(pos) = rest.find(open_tag) {
        let after = &rest[pos + open_tag.len()..];
        // Enforce exact tag boundary so "<w:t" never matches "<w:tbl>", "<w:tr>", "<w:tc>", or "<w:tab/>",
        // and "<a:t" never matches "<a:txBody>".
        let next_byte = after.as_bytes().first().copied();
        if !matches!(next_byte, Some(b'>' | b' ' | b'\t' | b'\n' | b'\r')) {
            rest = after;
            continue;
        }
        let Some(gt) = after.find('>') else {
            break;
        };
        if gt > 0 && after.as_bytes()[gt - 1] == b'/' {
            rest = &after[gt + 1..];
            continue;
        }
        let body = &after[gt + 1..];
        let Some(end) = body.find(close_tag) else {
            break;
        };
        let text = decode_xml_entities(&body[..end]);
        if !text.is_empty() {
            out.push(text);
        }
        rest = &body[end + close_tag.len()..];
    }
    out
}

fn extract_docx_markdown(src_path: &Path) -> ConversionResult<String> {
    let file = File::open(src_path)?;
    let mut archive = ZipArchive::new(file)
        .map_err(|e| ConversionError::EngineError(format!("Failed to open .docx archive: {e}")))?;
    let xml = read_zip_text(&mut archive, "word/document.xml").ok_or_else(|| {
        ConversionError::EngineError("Invalid .docx: missing word/document.xml".to_string())
    })?;

    let mut md = String::new();
    for para in xml.split("</w:p>") {
        let runs = extract_tag_text(para, "<w:t", "</w:t>");
        let line = runs.join("").trim().to_string();
        if line.is_empty() {
            continue;
        }
        if para.contains("Heading1") || para.contains("Title") {
            md.push_str("# ");
        } else if para.contains("Heading2") || para.contains("Subtitle") {
            md.push_str("## ");
        } else if para.contains("Heading3") {
            md.push_str("### ");
        } else if para.contains("<w:numPr>") {
            md.push_str("- ");
        }
        md.push_str(&line);
        md.push_str("\n\n");
    }

    if md.trim().is_empty() {
        md.push_str("(Empty Word document)\n");
    }
    Ok(md)
}

fn extract_xlsx_markdown(src_path: &Path) -> ConversionResult<String> {
    let file = File::open(src_path)?;
    let mut archive = ZipArchive::new(file)
        .map_err(|e| ConversionError::EngineError(format!("Failed to open .xlsx archive: {e}")))?;

    let shared_strings: Vec<String> = read_zip_text(&mut archive, "xl/sharedStrings.xml")
        .map(|xml| {
            xml.split("</si>")
                .filter_map(|si| {
                    let t = extract_tag_text(si, "<t", "</t>").join("");
                    if t.is_empty() && !si.contains("<t") {
                        None
                    } else {
                        Some(t)
                    }
                })
                .collect()
        })
        .unwrap_or_default();

    let mut sheet_entries: Vec<(usize, String)> = (0..archive.len())
        .filter_map(|i| {
            let name = archive.by_index(i).ok()?.name().to_string();
            if name.starts_with("xl/worksheets/sheet") && name.ends_with(".xml") {
                let num = name
                    .trim_start_matches("xl/worksheets/sheet")
                    .trim_end_matches(".xml")
                    .parse::<usize>()
                    .unwrap_or(usize::MAX);
                Some((num, name))
            } else {
                None
            }
        })
        .collect();
    sheet_entries.sort_by_key(|(n, _)| *n);
    let sheet_names: Vec<String> = sheet_entries.into_iter().map(|(_, n)| n).collect();

    let mut md = String::new();
    for (idx, sname) in sheet_names.iter().enumerate() {
        let Some(xml) = read_zip_text(&mut archive, sname) else {
            continue;
        };
        md.push_str(&format!("## Sheet {}\n\n", idx + 1));
        for row in xml.split("</row>") {
            let mut cells = Vec::new();
            for cell in row.split("</c>") {
                if !cell.contains("<c") {
                    continue;
                }
                let is_shared = cell.contains("t=\"s\"");
                let val = extract_tag_text(cell, "<v", "</v>")
                    .into_iter()
                    .next()
                    .or_else(|| extract_tag_text(cell, "<t", "</t>").into_iter().next())
                    .unwrap_or_default();
                let resolved = if is_shared {
                    val.trim()
                        .parse::<usize>()
                        .ok()
                        .and_then(|i| shared_strings.get(i))
                        .cloned()
                        .unwrap_or(val)
                } else {
                    val
                };
                if !resolved.trim().is_empty() {
                    cells.push(resolved.trim().to_string());
                }
            }
            if !cells.is_empty() {
                md.push_str(&cells.join("  |  "));
                md.push('\n');
            }
        }
        md.push('\n');
    }

    if md.trim().is_empty() {
        md.push_str("(Empty Excel workbook)\n");
    }
    Ok(md)
}

fn extract_pptx_markdown(src_path: &Path) -> ConversionResult<String> {
    let file = File::open(src_path)?;
    let mut archive = ZipArchive::new(file)
        .map_err(|e| ConversionError::EngineError(format!("Failed to open .pptx archive: {e}")))?;

    let mut slides: Vec<(usize, String)> = (0..archive.len())
        .filter_map(|i| {
            let name = archive.by_index(i).ok()?.name().to_string();
            if name.starts_with("ppt/slides/slide") && name.ends_with(".xml") {
                let num = name
                    .trim_start_matches("ppt/slides/slide")
                    .trim_end_matches(".xml")
                    .parse::<usize>()
                    .ok()?;
                Some((num, name))
            } else {
                None
            }
        })
        .collect();
    slides.sort_by_key(|(n, _)| *n);

    let mut md = String::new();
    for (num, name) in slides {
        let Some(xml) = read_zip_text(&mut archive, &name) else {
            continue;
        };
        md.push_str(&format!("## Slide {num}\n\n"));
        for para in xml.split("</a:p>") {
            let line = extract_tag_text(para, "<a:t", "</a:t>")
                .join("")
                .trim()
                .to_string();
            if !line.is_empty() {
                md.push_str("- ");
                md.push_str(&line);
                md.push('\n');
            }
        }
        md.push_str("\n---\n\n");
    }

    if md.trim().is_empty() {
        md.push_str("(Empty PowerPoint presentation)\n");
    }
    Ok(md)
}

/// Pure-Rust offline fallback for converting OOXML (.docx, .xlsx, .pptx) to PDF
/// when neither Microsoft Office nor LibreOffice is installed.
pub fn convert_ooxml_to_pdf_builtin(
    format: DetectedFormat,
    src_path: &Path,
    workspace: &TempWorkspace,
    idx: usize,
    cancel: &CancellationToken,
) -> ConversionResult<PathBuf> {
    let md = match format {
        DetectedFormat::Docx => extract_docx_markdown(src_path)?,
        DetectedFormat::Xlsx => extract_xlsx_markdown(src_path)?,
        DetectedFormat::Pptx => extract_pptx_markdown(src_path)?,
        _ => {
            return Err(ConversionError::EngineError(
                "Legacy binary Office files (.doc/.xls/.ppt) require LibreOffice or Microsoft Office. Save as .docx/.xlsx/.pptx for built-in offline conversion.".to_string(),
            ));
        }
    };

    let md_path = workspace.file_path(&format!("ooxml-fallback-{idx}.md"));
    std::fs::write(&md_path, md)?;
    let out_dir = workspace.path().join(format!("ooxml-pdf-{idx}"));
    std::fs::create_dir_all(&out_dir)?;

    let noop: conversion_core::ProgressReporter = std::sync::Arc::new(|_, _, _| {});
    let (artifacts, _) = conversion_pdf::markdown_to_pdf(
        &[md_path],
        Some(&out_dir),
        &JobOptions::default(),
        cancel,
        &noop,
    )?;

    artifacts
        .into_iter()
        .next()
        .map(|a| PathBuf::from(a.path))
        .ok_or_else(|| {
            ConversionError::EngineError(
                "Built-in Office-to-PDF fallback produced no output.".to_string(),
            )
        })
}

#[cfg(test)]
mod tests {
    use super::extract_tag_text;

    #[test]
    fn extract_tag_text_respects_tag_boundaries_for_tables_and_slides() {
        let docx_xml = r#"<w:tbl><w:tr><w:tc><w:p><w:r><w:tab/><w:t xml:space="preserve">Hello &amp; World</w:t></w:r></w:p></w:tc></w:tr></w:tbl>"#;
        assert_eq!(
            extract_tag_text(docx_xml, "<w:t", "</w:t>"),
            vec!["Hello & World"]
        );

        let pptx_xml = r#"<a:txBody><a:p><a:r><a:t>Slide One</a:t></a:r></a:p></a:txBody>"#;
        assert_eq!(
            extract_tag_text(pptx_xml, "<a:t", "</a:t>"),
            vec!["Slide One"]
        );
    }
}
