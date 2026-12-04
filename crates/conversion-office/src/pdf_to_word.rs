use crate::engine::has_microsoft_word;
#[cfg(windows)]
use crate::engine::run_powershell_with_timeout;
use crate::ooxml::{extract_pages_text, write_docx_file};
use conversion_core::{
    detect_magic_format, finalize_output, inspect_file, unique_output_path, CancellationToken,
    ConversionError, ConversionResult, DetectedFormat, JobOptions, JobState, OutputArtifact,
    ProgressReporter, TempWorkspace,
};
use std::path::{Path, PathBuf};
#[cfg(windows)]
const PDF_TO_DOCX_PS: &str = r#"$ErrorActionPreference = 'Stop'
# Suppress Word's first-time PDF Reflow confirmation modal so headless COM never blocks
$optKey = 'HKCU:\Software\Microsoft\Office\16.0\Word\Options'
if (-not (Test-Path $optKey)) { New-Item -Path $optKey -Force | Out-Null }
Set-ItemProperty -Path $optKey -Name 'DisableConvertPdfWarning' -Value 1 -Type DWord -ErrorAction SilentlyContinue

$word = New-Object -ComObject Word.Application
$word.Visible = $false
$word.DisplayAlerts = 0
$word.AutomationSecurity = 3
try {
    $doc = $word.Documents.Open($env:FORMA_INPUT_PATH, $false, $true, $false)
    try {
        # Match original PDF page count when Word PDF Reflow adds extra margin/spacing overflow
        $targetPages = [int]$env:FORMA_TARGET_PAGES
        if ($targetPages -gt 0) {
            $doc.Repaginate()
            $curPages = $doc.ComputeStatistics(2)
            $step = 0
            while ($curPages -gt $targetPages -and $step -lt 4) {
                foreach ($sec in $doc.Sections) {
                    $ps = $sec.PageSetup
                    if ($ps.TopMargin -gt 20) { $ps.TopMargin = [Math]::Max(18, $ps.TopMargin * 0.78) }
                    if ($ps.BottomMargin -gt 20) { $ps.BottomMargin = [Math]::Max(18, $ps.BottomMargin * 0.78) }
                    if ($ps.HeaderDistance -gt 12) { $ps.HeaderDistance = [Math]::Max(10, $ps.HeaderDistance * 0.8) }
                    if ($ps.FooterDistance -gt 12) { $ps.FooterDistance = [Math]::Max(10, $ps.FooterDistance * 0.8) }
                }
                foreach ($p in $doc.Paragraphs) {
                    if ($p.SpaceAfter -gt 0) { $p.SpaceAfter = [Math]::Round($p.SpaceAfter * 0.72, 1) }
                    if ($p.SpaceBefore -gt 0) { $p.SpaceBefore = [Math]::Round($p.SpaceBefore * 0.72, 1) }
                }
                if ($step -ge 2) {
                    foreach ($p in $doc.Paragraphs) {
                        try {
                            $sz = $p.Range.Font.Size
                            if ($sz -gt 7 -and $sz -lt 400) {
                                $p.Range.Font.Size = [Math]::Round($sz * 0.95, 1)
                            }
                        } catch {}
                    }
                }
                $doc.Repaginate()
                $curPages = $doc.ComputeStatistics(2)
                $step++
            }
        }

        # 16 = wdFormatXMLDocument (.docx)
        $doc.SaveAs2($env:FORMA_OUTPUT_PATH, 16)
    } finally {
        $doc.Close($false)
    }
} finally {
    $word.Quit()
    [System.Runtime.InteropServices.Marshal]::ReleaseComObject($word) | Out-Null
}"#;

#[cfg(windows)]
fn convert_pdf_to_docx_via_word(
    input_pdf: &Path,
    dest_docx: &Path,
    orig_page_count: u32,
    cancel: &CancellationToken,
) -> ConversionResult<()> {
    let abs_in = std::fs::canonicalize(input_pdf)?;
    let in_str = abs_in.to_string_lossy();
    let clean_in = in_str.strip_prefix(r"\\?\").unwrap_or(&in_str);
    let clean_out = dest_docx.to_string_lossy();
    let pages_str = orig_page_count.to_string();
    let work_dir = dest_docx.parent().unwrap_or_else(|| Path::new("."));

    run_powershell_with_timeout(
        PDF_TO_DOCX_PS,
        &[
            ("FORMA_INPUT_PATH", clean_in),
            ("FORMA_OUTPUT_PATH", clean_out.as_ref()),
            ("FORMA_TARGET_PAGES", &pages_str),
        ],
        work_dir,
        75,
        cancel,
    )
}

/// Convert PDF to editable Word (.docx).
/// Uses Microsoft Word's native PDF Reflow engine on Windows when installed (preserves logos, tables,
/// images, and page layout), and falls back to pure-Rust OOXML text extraction otherwise.
pub fn pdf_to_word(
    input_paths: &[PathBuf],
    output_dir: Option<&Path>,
    _options: &JobOptions,
    cancel: &CancellationToken,
    report: &ProgressReporter,
) -> ConversionResult<(Vec<OutputArtifact>, Vec<String>)> {
    if input_paths.is_empty() {
        return Err(ConversionError::InvalidOptions(
            "Select at least 1 PDF file to convert to Word.".to_string(),
        ));
    }

    let workspace = TempWorkspace::new()?;
    let mut outputs = Vec::with_capacity(input_paths.len());
    let mut warnings = Vec::new();
    let total = input_paths.len();
    let use_word_reflow = has_microsoft_word();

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
        let temp_docx = workspace.file_path(&format!("doc-{idx}.docx"));
        let mut converted_with_word = false;

        if use_word_reflow {
            report(
                JobState::Processing,
                25 + ((idx * 55) / total) as u8,
                format!(
                    "Reconstructing layout with Word engine ({}/{total})...",
                    idx + 1
                ),
            );
            #[cfg(windows)]
            {
                let orig_pages = info.page_count.unwrap_or(0);
                match convert_pdf_to_docx_via_word(src_path, &temp_docx, orig_pages, cancel) {
                    Ok(()) if temp_docx.is_file() => {
                        converted_with_word = true;
                    }
                    Ok(()) => {}
                    Err(ConversionError::Cancelled) => return Err(ConversionError::Cancelled),
                    Err(e) => {
                        warnings.push(format!(
                            "Word layout engine unavailable for '{name}' ({e}); fell back to text-only extraction."
                        ));
                    }
                }
            }
        }

        if !converted_with_word {
            report(
                JobState::Inspecting,
                15 + ((idx * 25) / total) as u8,
                format!("Extracting text from {name}..."),
            );
            let (pages_text, total_chars) = extract_pages_text(src_path)?;
            if total_chars == 0 {
                warnings.push(format!(
                    "'{name}' contains no selectable text (it may be a scanned/image-only PDF). OCR is required to extract text from scanned pages."
                ));
            }
            report(
                JobState::Processing,
                55 + ((idx * 25) / total) as u8,
                format!("Building Word document ({}/{total})...", idx + 1),
            );
            write_docx_file(&temp_docx, &pages_text)?;
        }

        report(
            JobState::Finalizing,
            90,
            "Validating .docx package...".to_string(),
        );
        if detect_magic_format(&temp_docx)? != DetectedFormat::Docx {
            return Err(ConversionError::OutputValidationFailed(
                "Generated .docx failed OOXML validation.".to_string(),
            ));
        }

        let dest_dir = output_dir
            .map(Path::to_path_buf)
            .or_else(|| src_path.parent().map(Path::to_path_buf))
            .unwrap_or_else(|| PathBuf::from("."));
        let stem = src_path
            .file_stem()
            .map(|s| s.to_string_lossy().to_string())
            .unwrap_or_else(|| "document".to_string());
        let dest_path = unique_output_path(&dest_dir, &stem, "docx");
        let size_bytes = finalize_output(&temp_docx, &dest_path)?;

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
