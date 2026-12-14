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
$word.ScreenUpdating = $false
$word.DisplayAlerts = 0
$word.AutomationSecurity = 3

$excel = New-Object -ComObject Excel.Application
$excel.Visible = $false
$excel.ScreenUpdating = $false
$excel.DisplayAlerts = $false
$excel.AutomationSecurity = 3

try {
    $doc = $word.Documents.Open($env:FORMA_INPUT_PATH, $false, $true, $false)
    $hasTables = ($doc.Tables.Count -gt 0)
    if (-not $hasTables) {
        $doc.Close($false)
        return
    }

    # Export Word's reflowed tables to Filtered HTML (format 10) so Excel natively imports
    # every colspan/rowspan merge, cell shading color, font color, border, and alignment
    # with zero column shifting and zero clipboard usage.
    $htmlPath = $env:FORMA_HTML_PATH
    try {
        $doc.SaveAs2($htmlPath, 10)
    } finally {
        $doc.Close($false)
    }

    $wb = $excel.Workbooks.Open($htmlPath)
    try { $excel.Calculation = -4135 } catch {}
    try {
        foreach ($ws in $wb.Worksheets) {
            $used = $ws.UsedRange
            if ($null -ne $used) {
                $used.WrapText = $true
                foreach ($col in $used.Columns) {
                    try {
                        if ($col.ColumnWidth -gt 48) { $col.ColumnWidth = 48 }
                        elseif ($col.ColumnWidth -lt 4) { $col.ColumnWidth = 4 }
                    } catch {}
                }
                try { $used.Rows.AutoFit() | Out-Null } catch {}
            }
            try {
                $ws.PageSetup.Zoom = $false
                $ws.PageSetup.FitToPagesWide = 1
                $ws.PageSetup.FitToPagesTall = $false
            } catch {}
        }
        $wb.Worksheets.Item(1).Activate()
        $wb.SaveAs($env:FORMA_OUTPUT_PATH, 51)
    } finally {
        $wb.Close($false)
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
    let html_path = work_dir.join(format!(
        "{}_bridge.htm",
        dest_xlsx
            .file_stem()
            .and_then(|s| s.to_str())
            .unwrap_or("sheet")
    ));
    let clean_html = html_path.to_string_lossy();

    run_powershell_with_timeout(
        PDF_TO_XLSX_PS,
        &[
            ("FORMA_INPUT_PATH", clean_in),
            ("FORMA_HTML_PATH", clean_html.as_ref()),
            ("FORMA_OUTPUT_PATH", clean_out.as_ref()),
        ],
        work_dir,
        150,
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
    options: &JobOptions,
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
    let grid_only = options.pdf_to_excel_mode.as_deref() == Some("grid");
    let use_office_tables = !grid_only && has_microsoft_word() && has_microsoft_excel();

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
        #[allow(unused_mut)]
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
