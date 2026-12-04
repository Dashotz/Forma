use crate::ooxml::split_line_into_cells;
use conversion_core::{inspect_file, ConversionError, ConversionResult, DetectedFormat};
use lopdf::Document;
use std::path::Path;
#[derive(Debug, Clone)]
struct TextSpan {
    x: f32,
    y: f32,
    text: String,
}

fn obj_to_f32(obj: &lopdf::Object) -> f32 {
    match obj {
        lopdf::Object::Real(v) => *v,
        lopdf::Object::Integer(v) => *v as f32,
        _ => 0.0,
    }
}

fn mat_mul(m1: [f32; 6], m2: [f32; 6]) -> [f32; 6] {
    [
        m1[0] * m2[0] + m1[2] * m2[1],
        m1[1] * m2[0] + m1[3] * m2[1],
        m1[0] * m2[2] + m1[2] * m2[3],
        m1[1] * m2[2] + m1[3] * m2[3],
        m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
        m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
    ]
}

fn decode_pdf_bytes_best_effort(bytes: &[u8]) -> String {
    if bytes.len() >= 2 && bytes[0] == 0xFE && bytes[1] == 0xFF {
        let units: Vec<u16> = bytes[2..]
            .as_chunks::<2>()
            .0
            .iter()
            .map(|c| u16::from_be_bytes([c[0], c[1]]))
            .collect();
        return String::from_utf16_lossy(&units);
    }
    if let Ok(s) = std::str::from_utf8(bytes) {
        return s.to_string();
    }
    bytes.iter().map(|&b| b as char).collect()
}

/// Extracts positioned text spans (X, Y) from each page of a PDF so borderless tables align by exact column coordinates.
pub(crate) fn extract_spatial_grids(
    path: &Path,
) -> ConversionResult<(Vec<Vec<Vec<String>>>, usize)> {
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

    let pages_map = doc.get_pages();
    let mut grids = Vec::with_capacity(pages_map.len());
    let mut total_chars = 0usize;

    for (&page_num, &page_id) in &pages_map {
        let mut spans: Vec<TextSpan> = Vec::new();
        let fonts = doc.get_page_fonts(page_id).unwrap_or_default();
        let mut current_font_key: Option<Vec<u8>> = None;

        if let Ok(content_bytes) = doc.get_page_content(page_id) {
            if let Ok(content) = lopdf::content::Content::decode(&content_bytes) {
                let mut ctm_stack: Vec<[f32; 6]> = vec![[1.0, 0.0, 0.0, 1.0, 0.0, 0.0]];
                let mut tm = [1.0f32, 0.0, 0.0, 1.0, 0.0, 0.0];
                let mut tlm = tm;
                let mut leading = 12.0f32;

                for op in &content.operations {
                    match op.operator.as_str() {
                        "q" => {
                            let cur = *ctm_stack.last().unwrap_or(&[1.0, 0.0, 0.0, 1.0, 0.0, 0.0]);
                            ctm_stack.push(cur);
                        }
                        "Q" => {
                            if ctm_stack.len() > 1 {
                                ctm_stack.pop();
                            }
                        }
                        "cm" if op.operands.len() == 6 => {
                            let m = [
                                obj_to_f32(&op.operands[0]),
                                obj_to_f32(&op.operands[1]),
                                obj_to_f32(&op.operands[2]),
                                obj_to_f32(&op.operands[3]),
                                obj_to_f32(&op.operands[4]),
                                obj_to_f32(&op.operands[5]),
                            ];
                            if let Some(last) = ctm_stack.last_mut() {
                                *last = mat_mul(*last, m);
                            }
                        }
                        "BT" => {
                            tm = [1.0, 0.0, 0.0, 1.0, 0.0, 0.0];
                            tlm = tm;
                        }
                        "Tf" if !op.operands.is_empty() => {
                            if let Ok(name) = op.operands[0].as_name() {
                                current_font_key = Some(name.to_vec());
                            }
                        }
                        "TL" if !op.operands.is_empty() => {
                            leading = obj_to_f32(&op.operands[0]);
                        }
                        "Tm" if op.operands.len() == 6 => {
                            tm = [
                                obj_to_f32(&op.operands[0]),
                                obj_to_f32(&op.operands[1]),
                                obj_to_f32(&op.operands[2]),
                                obj_to_f32(&op.operands[3]),
                                obj_to_f32(&op.operands[4]),
                                obj_to_f32(&op.operands[5]),
                            ];
                            tlm = tm;
                        }
                        "Td" | "TD" if op.operands.len() == 2 => {
                            let tx = obj_to_f32(&op.operands[0]);
                            let ty = obj_to_f32(&op.operands[1]);
                            if op.operator == "TD" {
                                leading = -ty;
                            }
                            tlm = mat_mul(tlm, [1.0, 0.0, 0.0, 1.0, tx, ty]);
                            tm = tlm;
                        }
                        "T*" => {
                            tlm = mat_mul(tlm, [1.0, 0.0, 0.0, 1.0, 0.0, -leading]);
                            tm = tlm;
                        }
                        "Tj" | "'" | "\"" | "TJ" => {
                            if op.operator == "'" || op.operator == "\"" {
                                tlm = mat_mul(tlm, [1.0, 0.0, 0.0, 1.0, 0.0, -leading]);
                                tm = tlm;
                            }
                            let encoding = current_font_key
                                .as_deref()
                                .and_then(|k| fonts.get(k))
                                .and_then(|f| f.get_font_encoding(&doc).ok());

                            let mut piece = String::new();
                            let decode_bytes = |b: &[u8]| -> String {
                                if let Some(ref enc) = encoding {
                                    if let Ok(s) = Document::decode_text(enc, b) {
                                        return s;
                                    }
                                }
                                decode_pdf_bytes_best_effort(b)
                            };

                            if op.operator == "TJ" {
                                if let Some(lopdf::Object::Array(arr)) = op.operands.first() {
                                    for item in arr {
                                        if let lopdf::Object::String(bytes, _) = item {
                                            piece.push_str(&decode_bytes(bytes));
                                        }
                                    }
                                }
                            } else {
                                let str_op = if op.operator == "\"" {
                                    op.operands.get(2)
                                } else {
                                    op.operands.first()
                                };
                                if let Some(lopdf::Object::String(bytes, _)) = str_op {
                                    piece.push_str(&decode_bytes(bytes));
                                }
                            }

                            let trimmed = piece.trim().to_string();
                            if !trimmed.is_empty() {
                                let ctm =
                                    *ctm_stack.last().unwrap_or(&[1.0, 0.0, 0.0, 1.0, 0.0, 0.0]);
                                let m = mat_mul(ctm, tm);
                                total_chars += trimmed.len();
                                spans.push(TextSpan {
                                    x: m[4],
                                    y: m[5],
                                    text: trimmed,
                                });
                            }
                        }
                        _ => {}
                    }
                }
            }
        }

        // If spatial decode found nothing on this page, fall back to lopdf::extract_text
        if spans.is_empty() {
            let fallback = doc.extract_text(&[page_num]).unwrap_or_default();
            let mut rows = Vec::new();
            for line in fallback.lines() {
                if !line.trim().is_empty() {
                    total_chars += line.trim().len();
                    rows.push(split_line_into_cells(line));
                }
            }
            grids.push(rows);
            continue;
        }

        // 1. Group spans into visual rows (same Y within 4pt tolerance), top-to-bottom
        spans.sort_by(|a, b| {
            b.y.partial_cmp(&a.y)
                .unwrap_or(std::cmp::Ordering::Equal)
                .then_with(|| a.x.partial_cmp(&b.x).unwrap_or(std::cmp::Ordering::Equal))
        });

        let mut raw_rows: Vec<(f32, Vec<TextSpan>)> = Vec::new();
        for span in spans {
            if let Some(last) = raw_rows.last_mut() {
                if (last.0 - span.y).abs() <= 4.0 {
                    last.1.push(span);
                    continue;
                }
            }
            let y = span.y;
            raw_rows.push((y, vec![span]));
        }
        for (_, row) in &mut raw_rows {
            row.sort_by(|a, b| a.x.partial_cmp(&b.x).unwrap_or(std::cmp::Ordering::Equal));
        }

        // 2. Discover column X anchors from the densest row (typically the table header) + all spans
        let header_row = raw_rows
            .iter()
            .max_by_key(|(_, r)| r.len())
            .map(|(_, r)| r.as_slice())
            .unwrap_or(&[]);

        let mut anchors: Vec<f32> = header_row.iter().map(|s| s.x).collect();
        anchors.sort_by(|a, b| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal));
        // Deduplicate anchors closer than 12pt
        let mut col_anchors: Vec<f32> = Vec::new();
        for x in anchors {
            if col_anchors
                .last()
                .map(|&prev| (x - prev).abs() > 12.0)
                .unwrap_or(true)
            {
                col_anchors.push(x);
            }
        }
        if col_anchors.is_empty() {
            col_anchors.push(0.0);
        }

        // 3. Assign every span in every row to its nearest column anchor (preserving empty cells!)
        let num_cols = col_anchors.len();
        let mut grid: Vec<Vec<String>> = Vec::with_capacity(raw_rows.len());
        for (_, row_spans) in raw_rows {
            let mut cells = vec![String::new(); num_cols];
            for span in row_spans {
                let mut best_col = 0usize;
                let mut best_dist = f32::MAX;
                for (ci, &anchor_x) in col_anchors.iter().enumerate() {
                    let dist = (span.x - anchor_x).abs();
                    if dist < best_dist {
                        best_dist = dist;
                        best_col = ci;
                    }
                }
                if cells[best_col].is_empty() {
                    cells[best_col] = span.text;
                } else {
                    cells[best_col].push(' ');
                    cells[best_col].push_str(&span.text);
                }
            }
            grid.push(cells);
        }
        grids.push(grid);
    }

    Ok((grids, total_chars))
}
