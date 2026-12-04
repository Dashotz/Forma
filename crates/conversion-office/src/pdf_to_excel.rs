#[cfg(windows)]
use crate::engine::run_powershell_with_timeout;
use crate::engine::{has_microsoft_excel, has_microsoft_word};
use crate::ooxml::write_xlsx_grids;
use crate::spatial_grid::extract_spatial_grids;
use conversion_core::{
    detect_magic_format, finalize_output, inspect_file, unique_output_path, CancellationToken,
    ConversionError, ConversionResult, DetectedFormat, JobOptions, JobState, OutputArtifact,
    ProgressReporter, TempWorkspace,
};
use std::path::{Path, PathBuf};
#[cfg(windows)]
const PDF_TO_XLSX_PS: &str = r#"$ErrorActionPreference = 'Stop'
$optKey = 'HKCU:\Software\Microsoft\Office\16.0\Word\Options'
if (-not (Test-Path $optKey)) { New-Item -Path $optKey -Force | Out-Null }
Set-ItemProperty -Path $optKey -Name 'DisableConvertPdfWarning' -Value 1 -Type DWord -ErrorAction SilentlyContinue

$word = New-Object -ComObject Word.Application
$word.Visible = $false
$word.DisplayAlerts = 0
$word.AutomationSecurity = 3

$excel = New-Object -ComObject Excel.Application
$excel.Visible = $false
$excel.DisplayAlerts = $false
$excel.AutomationSecurity = 3

try {
    $doc = $word.Documents.Open($env:FORMA_INPUT_PATH, $false, $true, $false)
    $wb = $excel.Workbooks.Add()
    try {
        # Recursively collect leaf tables so nested Word tables are never dumped raw into 1 cell
        function Collect-LeafTables($tableCollection, [System.Collections.ArrayList]$acc) {
            for ($i = 1; $i -le $tableCollection.Count; $i++) {
                $t = $tableCollection.Item($i)
                if ($t.Tables.Count -gt 0) {
                    Collect-LeafTables $t.Tables $acc
                } else {
                    [void]$acc.Add($t)
                }
            }
        }

        $leafTables = New-Object System.Collections.ArrayList
        if ($doc.Tables.Count -gt 0) {
            Collect-LeafTables $doc.Tables $leafTables
        }

        # If Word found 0 explicit bordered tables, exit cleanly without writing dest_xlsx
        # so Forma uses its exact PDF (X, Y) coordinate grid extractor instead!
        if ($leafTables.Count -eq 0) {
            return
        }

        $sheetIndex = 0
        foreach ($tbl in $leafTables) {
            $sheetIndex++
            if ($sheetIndex -eq 1) {
                $ws = $wb.Worksheets.Item(1)
            } else {
                $ws = $wb.Worksheets.Add([System.Reflection.Missing]::Value, $wb.Worksheets.Item($wb.Worksheets.Count))
            }
            $ws.Name = "Table $sheetIndex"

            foreach ($cell in $tbl.Range.Cells) {
                $r = $cell.RowIndex
                $c = $cell.ColumnIndex
                $raw = $cell.Range.Text
                if ($null -ne $raw) {
                    $clean = $raw.Replace([string][char]7, "").Replace("`r`n", "`n").Replace("`r", "`n").Trim()
                } else {
                    $clean = ""
                }
                $xlCell = $ws.Cells.Item($r, $c)
                $xlCell.Value2 = $clean
                $xlCell.WrapText = $true
                $xlCell.VerticalAlignment = -4108 # xlCenter
                try {
                    if ($cell.Range.Bold -eq -1) {
                        $xlCell.Font.Bold = $true
                    }
                } catch {}
            }

            $used = $ws.UsedRange
            if ($null -ne $used) {
                $used.Borders.LineStyle = 1 # xlContinuous
                $used.Borders.Weight = 2    # xlThin
                $used.Columns.AutoFit() | Out-Null
                foreach ($col in $used.Columns) {
                    if ($col.ColumnWidth -gt 48) { $col.ColumnWidth = 48 }
                    elseif ($col.ColumnWidth -lt 10) { $col.ColumnWidth = 10 }
                }
                $used.Rows.AutoFit() | Out-Null
            }
        }

        # Also export non-table paragraphs so letters/headers aren't dropped
        $nonTableLines = New-Object System.Collections.ArrayList
        foreach ($p in $doc.Paragraphs) {
            if (-not $p.Range.Information(12)) {
                $txt = $p.Range.Text.Replace([string][char]7, "").Replace("`r", "").Replace("`n", "").Trim()
                if ($txt.Length -gt 0) {
                    [void]$nonTableLines.Add($txt)
                }
            }
        }
        if ($nonTableLines.Count -gt 0) {
            $ws = $wb.Worksheets.Add([System.Reflection.Missing]::Value, $wb.Worksheets.Item($wb.Worksheets.Count))
            $ws.Name = "Text"
            $row = 1
            foreach ($line in $nonTableLines) {
                $ws.Cells.Item($row, 1).Value2 = $line
                $ws.Cells.Item($row, 1).WrapText = $true
                $row++
            }
            $ws.Columns.Item(1).ColumnWidth = 90
            if ($null -ne $ws.UsedRange) {
                $ws.UsedRange.Rows.AutoFit() | Out-Null
            }
        }

        $wb.Worksheets.Item(1).Activate()
        $wb.SaveAs($env:FORMA_OUTPUT_PATH, 51)
    } finally {
        $wb.Close($false)
        $doc.Close($false)
    }
} finally {
    $excel.Quit()
    $word.Quit()
    [System.Runtime.InteropServices.Marshal]::ReleaseComObject($excel) | Out-Null
    [System.Runtime.InteropServices.Marshal]::ReleaseComObject($word) | Out-Null
}"#;

#[cfg(windows)]
fn convert_pdf_to_xlsx_via_office(
    input_pdf: &Path,
    dest_xlsx: &Path,
    cancel: &CancellationToken,
) -> ConversionResult<()> {
    let abs_in = std::fs::canonicalize(input_pdf)?;
    let in_str = abs_in.to_string_lossy();
    let clean_in = in_str.strip_prefix(r"\\?\").unwrap_or(&in_str);
    let clean_out = dest_xlsx.to_string_lossy();
    let work_dir = dest_xlsx.parent().unwrap_or_else(|| Path::new("."));

    run_powershell_with_timeout(
        PDF_TO_XLSX_PS,
        &[
            ("FORMA_INPUT_PATH", clean_in),
            ("FORMA_OUTPUT_PATH", clean_out.as_ref()),
        ],
        work_dir,
        90,
        cancel,
    )
}

/// Convert PDF tables/text into an Excel (.xlsx) workbook.
/// Uses Microsoft Word PDF Reflow + Excel on Windows when installed (exports each detected table
/// into its own formatted, bordered, auto-fitted sheet: Table 1, Table 2, ...), and falls back
/// to pure-Rust OOXML extraction otherwise.
pub fn pdf_to_excel(
    input_paths: &[PathBuf],
    output_dir: Option<&Path>,
    _options: &JobOptions,
    cancel: &CancellationToken,
    report: &ProgressReporter,
) -> ConversionResult<(Vec<OutputArtifact>, Vec<String>)> {
    if input_paths.is_empty() {
        return Err(ConversionError::InvalidOptions(
            "Select at least 1 PDF file to convert to Excel.".to_string(),
        ));
    }

    let workspace = TempWorkspace::new()?;
    let mut outputs = Vec::with_capacity(input_paths.len());
    let mut warnings = Vec::new();
    let total = input_paths.len();
    let use_office_tables = has_microsoft_word() && has_microsoft_excel();

    for (idx, src_path) in input_paths.iter().enumerate() {
        if cancel.is_cancelled() {
            return Err(ConversionError::Cancelled);
        }
        let info = inspect_file(src_path)?;
        if info.format != DetectedFormat::Pdf {
            return Err(ConversionError::UnsupportedFormat {
                file_name: info.name,
                detected: info.format.as_str().to_string(),
            });
        }
        if info.is_encrypted {
            return Err(ConversionError::EncryptedPdf(info.name));
        }

        let name = info.name;
        let temp_xlsx = workspace.file_path(&format!("sheet-{idx}.xlsx"));
        let mut converted_with_office = false;

        if use_office_tables {
            report(
                JobState::Processing,
                25 + ((idx * 55) / total) as u8,
                format!(
                    "Extracting formatted tables with Office engine ({}/{total})...",
                    idx + 1
                ),
            );
            #[cfg(windows)]
            {
                match convert_pdf_to_xlsx_via_office(src_path, &temp_xlsx, cancel) {
                    Ok(()) if temp_xlsx.is_file() => {
                        converted_with_office = true;
                    }
                    Ok(()) => {}
                    Err(ConversionError::Cancelled) => return Err(ConversionError::Cancelled),
                    Err(e) => {
                        warnings.push(format!(
                            "Office table extraction unavailable for '{name}' ({e}); fell back to basic text extraction."
                        ));
                    }
                }
            }
        }

        if !converted_with_office {
            report(
                JobState::Inspecting,
                15 + ((idx * 25) / total) as u8,
                format!("Extracting coordinate-aligned columns from {name}..."),
            );
            let (page_grids, total_chars) = extract_spatial_grids(src_path)?;
            if total_chars == 0 {
                warnings.push(format!(
                    "'{name}' contains no selectable text (it may be a scanned/image-only PDF). OCR is required for scanned tables."
                ));
            }
            report(
                JobState::Processing,
                55 + ((idx * 25) / total) as u8,
                format!("Building Excel workbook ({}/{total})...", idx + 1),
            );
            write_xlsx_grids(&temp_xlsx, &page_grids)?;
        }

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

    Ok((outputs, warnings))
}
