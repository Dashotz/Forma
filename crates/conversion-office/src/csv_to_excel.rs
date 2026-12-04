use crate::ooxml::write_xlsx_grids;
use conversion_core::{
    detect_magic_format, finalize_output, inspect_file, unique_output_path, CancellationToken,
    ConversionError, ConversionResult, DetectedFormat, JobOptions, JobState, OutputArtifact,
    ProgressReporter, TempWorkspace,
};
use std::path::{Path, PathBuf};

/// RFC-4180 compliant delimited text parser supporting quoted fields, escaped `""`, and CSV/TSV.
pub(crate) fn parse_delimited_text(input: &str, delimiter: char) -> Vec<Vec<String>> {
    let mut rows: Vec<Vec<String>> = Vec::new();
    let mut row: Vec<String> = Vec::new();
    let mut field = String::new();
    let mut in_quotes = false;
    let mut chars = input.chars().peekable();

    // Strip optional UTF-8 BOM
    if chars.peek() == Some(&'\u{FEFF}') {
        chars.next();
    }

    while let Some(ch) = chars.next() {
        if in_quotes {
            if ch == '"' {
                if chars.peek() == Some(&'"') {
                    chars.next();
                    field.push('"');
                } else {
                    in_quotes = false;
                }
            } else {
                field.push(ch);
            }
        } else if ch == '"' && field.is_empty() {
            in_quotes = true;
        } else if ch == delimiter {
            row.push(std::mem::take(&mut field));
        } else if ch == '\r' {
            if chars.peek() == Some(&'\n') {
                chars.next();
            }
            row.push(std::mem::take(&mut field));
            if row.iter().any(|c| !c.is_empty()) {
                rows.push(std::mem::take(&mut row));
            } else {
                row.clear();
            }
        } else if ch == '\n' {
            row.push(std::mem::take(&mut field));
            if row.iter().any(|c| !c.is_empty()) {
                rows.push(std::mem::take(&mut row));
            } else {
                row.clear();
            }
        } else {
            field.push(ch);
        }
    }

    if !field.is_empty() || !row.is_empty() {
        row.push(field);
        if row.iter().any(|c| !c.is_empty()) {
            rows.push(row);
        }
    }

    rows
}

/// Convert one or more CSV / TSV files into clean, auto-fitted Excel (`.xlsx`) workbooks offline.
pub fn csv_to_excel(
    input_paths: &[PathBuf],
    output_dir: Option<&Path>,
    _options: &JobOptions,
    cancel: &CancellationToken,
    report: &ProgressReporter,
) -> ConversionResult<(Vec<OutputArtifact>, Vec<String>)> {
    if input_paths.is_empty() {
        return Err(ConversionError::InvalidOptions(
            "Select at least 1 CSV or TSV file to convert.".to_string(),
        ));
    }

    let workspace = TempWorkspace::new()?;
    let mut outputs = Vec::with_capacity(input_paths.len());
    let total = input_paths.len();

    for (idx, src_path) in input_paths.iter().enumerate() {
        if cancel.is_cancelled() {
            return Err(ConversionError::Cancelled);
        }
        let info = inspect_file(src_path)?;
        if info.format != DetectedFormat::Csv {
            return Err(ConversionError::UnsupportedFormat {
                file_name: info.name,
                detected: info.format.as_str().to_string(),
            });
        }

        report(
            JobState::Inspecting,
            10 + ((idx * 15) / total) as u8,
            format!("Reading {}...", info.name),
        );
        let text =
            std::fs::read_to_string(src_path).map_err(|e| ConversionError::MalformedFile {
                file_name: info.name.clone(),
                reason: format!("Could not read UTF-8 CSV/TSV text: {e}"),
            })?;

        let is_tsv = src_path
            .extension()
            .and_then(|e| e.to_str())
            .map(|e| e.eq_ignore_ascii_case("tsv"))
            .unwrap_or(false);
        let delimiter = if is_tsv { '\t' } else { ',' };

        report(
            JobState::Processing,
            45 + ((idx * 35) / total) as u8,
            format!("Building Excel workbook ({}/{total})...", idx + 1),
        );
        let grid = parse_delimited_text(&text, delimiter);
        let temp_xlsx = workspace.file_path(&format!("csv-{idx}.xlsx"));
        write_xlsx_grids(&temp_xlsx, &[grid])?;

        report(
            JobState::Finalizing,
            90,
            "Validating .xlsx workbook...".to_string(),
        );
        if detect_magic_format(&temp_xlsx)? != DetectedFormat::Xlsx {
            return Err(ConversionError::OutputValidationFailed(
                "Generated .xlsx failed OOXML validation.".to_string(),
            ));
        }

        let dest_dir = output_dir
            .map(Path::to_path_buf)
            .or_else(|| src_path.parent().map(Path::to_path_buf))
            .unwrap_or_else(|| PathBuf::from("."));
        let stem = src_path
            .file_stem()
            .map(|s| s.to_string_lossy().to_string())
            .unwrap_or_else(|| "spreadsheet".to_string());
        let dest_path = unique_output_path(&dest_dir, &stem, "xlsx");
        let size_bytes = finalize_output(&temp_xlsx, &dest_path)?;

        outputs.push(OutputArtifact {
            name: dest_path
                .file_name()
                .map(|n| n.to_string_lossy().to_string())
                .unwrap_or_default(),
            path: dest_path.to_string_lossy().to_string(),
            size_bytes,
        });
    }

    Ok((outputs, Vec::new()))
}
