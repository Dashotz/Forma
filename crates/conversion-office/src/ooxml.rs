use conversion_core::{inspect_file, ConversionError, ConversionResult, DetectedFormat};
use lopdf::Document;
use std::fs::File;
use std::io::Write;
use std::path::Path;
use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipWriter};
pub(crate) fn xml_escape(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    for ch in input.chars() {
        // Strip XML 1.0 illegal control characters
        if matches!(ch, '\u{0000}'..='\u{0008}' | '\u{000B}' | '\u{000C}' | '\u{000E}'..='\u{001F}')
        {
            continue;
        }
        match ch {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            '"' => out.push_str("&quot;"),
            '\'' => out.push_str("&apos;"),
            other => out.push(other),
        }
    }
    out
}

pub(crate) fn extract_pages_text(path: &Path) -> ConversionResult<(Vec<String>, usize)> {
    let info = inspect_file(path)?;
    if info.format != DetectedFormat::Pdf {
        return Err(ConversionError::UnsupportedFormat {
            file_name: info.name,
            detected: info.format.as_str().to_string(),
        });
    }
    if info.is_encrypted {
        return Err(ConversionError::EncryptedPdf(info.name));
    }
    let doc = Document::load(path).map_err(|e| ConversionError::MalformedFile {
        file_name: info.name,
        reason: format!("Failed to parse PDF: {e}"),
    })?;
    let total_pages = doc.get_pages().len() as u32;
    let mut pages_text = Vec::with_capacity(total_pages as usize);
    let mut total_chars = 0usize;

    for page_num in 1..=total_pages {
        let text = doc.extract_text(&[page_num]).unwrap_or_default();
        total_chars += text.trim().len();
        pages_text.push(text);
    }
    Ok((pages_text, total_chars))
}

pub(crate) fn write_docx_file(dest: &Path, pages_text: &[String]) -> ConversionResult<()> {
    let file = File::create(dest)?;
    let mut zip = ZipWriter::new(file);
    let opts = SimpleFileOptions::default().compression_method(CompressionMethod::Deflated);

    zip.start_file("[Content_Types].xml", opts)
        .map_err(|e| ConversionError::EngineError(e.to_string()))?;
    zip.write_all(
        br#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>"#,
    )?;

    zip.start_file("_rels/.rels", opts)
        .map_err(|e| ConversionError::EngineError(e.to_string()))?;
    zip.write_all(
        br#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>"#,
    )?;

    let mut body = String::from(
        r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
"#,
    );

    for (idx, page) in pages_text.iter().enumerate() {
        let lines: Vec<&str> = page.lines().collect();
        if lines.is_empty() {
            body.push_str("    <w:p><w:r><w:t></w:t></w:r></w:p>\n");
        } else {
            for line in lines {
                let escaped = xml_escape(line);
                body.push_str(&format!(
                    "    <w:p><w:r><w:t xml:space=\"preserve\">{escaped}</w:t></w:r></w:p>\n"
                ));
            }
        }
        if idx + 1 < pages_text.len() {
            body.push_str("    <w:p><w:r><w:br w:type=\"page\"/></w:r></w:p>\n");
        }
    }

    body.push_str("    <w:sectPr/>\n  </w:body>\n</w:document>");

    zip.start_file("word/document.xml", opts)
        .map_err(|e| ConversionError::EngineError(e.to_string()))?;
    zip.write_all(body.as_bytes())?;

    zip.finish()
        .map_err(|e| ConversionError::EngineError(e.to_string()))?;
    Ok(())
}

pub(crate) fn col_letter(mut col_1based: usize) -> String {
    let mut s = String::new();
    while col_1based > 0 {
        let rem = (col_1based - 1) % 26;
        s.insert(0, (b'A' + rem as u8) as char);
        col_1based = (col_1based - 1) / 26;
    }
    s
}

/// Split a PDF text line into columns heuristically (by tabs or 2+ consecutive spaces).
pub(crate) fn split_line_into_cells(line: &str) -> Vec<String> {
    if line.contains('\t') {
        return line.split('\t').map(|s| s.trim().to_string()).collect();
    }
    let mut cells = Vec::new();
    let mut current = String::new();
    let mut spaces = 0usize;

    for ch in line.chars() {
        if ch == ' ' {
            spaces += 1;
        } else {
            if spaces >= 2 {
                if !current.trim().is_empty() {
                    cells.push(current.trim().to_string());
                }
                current.clear();
            } else if spaces == 1 && !current.is_empty() {
                current.push(' ');
            }
            spaces = 0;
            current.push(ch);
        }
    }
    if !current.trim().is_empty() {
        cells.push(current.trim().to_string());
    }
    if cells.is_empty() {
        vec![line.trim().to_string()]
    } else {
        cells
    }
}

pub(crate) fn write_xlsx_grids(
    dest: &Path,
    page_grids: &[Vec<Vec<String>>],
) -> ConversionResult<()> {
    let file = File::create(dest)?;
    let mut zip = ZipWriter::new(file);
    let opts = SimpleFileOptions::default().compression_method(CompressionMethod::Deflated);

    let sheet_count = page_grids.len().max(1);

    let mut content_types = String::from(
        r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
"#,
    );
    for i in 1..=sheet_count {
        content_types.push_str(&format!(
            "  <Override PartName=\"/xl/worksheets/sheet{i}.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml\"/>\n"
        ));
    }
    content_types.push_str("</Types>");

    zip.start_file("[Content_Types].xml", opts)
        .map_err(|e| ConversionError::EngineError(e.to_string()))?;
    zip.write_all(content_types.as_bytes())?;

    zip.start_file("_rels/.rels", opts)
        .map_err(|e| ConversionError::EngineError(e.to_string()))?;
    zip.write_all(
        br#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>"#,
    )?;

    let mut wb_xml = String::from(
        r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
"#,
    );
    let mut wb_rels = String::from(
        r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
"#,
    );

    for i in 1..=sheet_count {
        wb_xml.push_str(&format!(
            "    <sheet name=\"Page {i}\" sheetId=\"{i}\" r:id=\"rId{i}\"/>\n"
        ));
        wb_rels.push_str(&format!(
            "  <Relationship Id=\"rId{i}\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet\" Target=\"worksheets/sheet{i}.xml\"/>\n"
        ));
    }
    wb_xml.push_str("  </sheets>\n</workbook>");
    wb_rels.push_str("</Relationships>");

    zip.start_file("xl/workbook.xml", opts)
        .map_err(|e| ConversionError::EngineError(e.to_string()))?;
    zip.write_all(wb_xml.as_bytes())?;

    zip.start_file("xl/_rels/workbook.xml.rels", opts)
        .map_err(|e| ConversionError::EngineError(e.to_string()))?;
    zip.write_all(wb_rels.as_bytes())?;

    for i in 0..sheet_count {
        let rows = page_grids.get(i).map(|g| g.as_slice()).unwrap_or(&[]);
        // Compute auto-fitted column widths
        let max_cols = rows.iter().map(|r| r.len()).max().unwrap_or(1);
        let mut col_widths = vec![12usize; max_cols];
        for r in rows {
            for (ci, val) in r.iter().enumerate() {
                if ci < col_widths.len() {
                    col_widths[ci] = col_widths[ci].max(val.chars().count() + 3).min(45);
                }
            }
        }

        let mut sheet = String::from(
            r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <cols>
"#,
        );
        for (ci, &w) in col_widths.iter().enumerate() {
            let idx = ci + 1;
            sheet.push_str(&format!(
                "    <col min=\"{idx}\" max=\"{idx}\" width=\"{w}\" customWidth=\"1\"/>\n"
            ));
        }
        sheet.push_str("  </cols>\n  <sheetData>\n");

        for (r_idx, cells) in rows.iter().enumerate() {
            let row_num = r_idx + 1;
            sheet.push_str(&format!("    <row r=\"{row_num}\">"));
            for (c_idx, val) in cells.iter().enumerate() {
                if val.is_empty() {
                    continue;
                }
                let cell_ref = format!("{}{}", col_letter(c_idx + 1), row_num);
                let escaped = xml_escape(val);
                sheet.push_str(&format!(
                    "<c r=\"{cell_ref}\" t=\"inlineStr\"><is><t>{escaped}</t></is></c>"
                ));
            }
            sheet.push_str("</row>\n");
        }
        sheet.push_str("  </sheetData>\n</worksheet>");

        zip.start_file(format!("xl/worksheets/sheet{}.xml", i + 1), opts)
            .map_err(|e| ConversionError::EngineError(e.to_string()))?;
        zip.write_all(sheet.as_bytes())?;
    }

    zip.finish()
        .map_err(|e| ConversionError::EngineError(e.to_string()))?;
    Ok(())
}
