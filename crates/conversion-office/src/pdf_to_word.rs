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
$word.ScreenUpdating = $false
$word.DisplayAlerts = 0
$word.AutomationSecurity = 3
try {
    $doc = $word.Documents.Open($env:FORMA_INPUT_PATH, $false, $true, $false)
    try {
        # Only gently trim BottomMargin on pure text-only documents with 1-page overflow.
        # Never shift TopMargin or paragraph spacing when floating shapes/banners or tables exist,
        # because moving text upward misaligns it from page-anchored colored bars and divider lines.
        $targetPages = [int]$env:FORMA_TARGET_PAGES
        if ($targetPages -gt 0 -and $doc.Shapes.Count -eq 0 -and $doc.Tables.Count -eq 0) {
            $doc.Repaginate()
            $curPages = $doc.ComputeStatistics(2)
            if ($curPages -eq ($targetPages + 1)) {
                foreach ($sec in $doc.Sections) {
                    $ps = $sec.PageSetup
                    if ($ps.BottomMargin -gt 24) { $ps.BottomMargin = [Math]::Max(20, $ps.BottomMargin * 0.75) }
                    if ($ps.FooterDistance -gt 12) { $ps.FooterDistance = [Math]::Max(10, $ps.FooterDistance * 0.8) }
                }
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

    let timeout_secs = (90u64 + (orig_page_count as u64) * 10).clamp(120, 240);
    run_powershell_with_timeout(
        PDF_TO_DOCX_PS,
        &[
            ("FORMA_INPUT_PATH", clean_in),
            ("FORMA_OUTPUT_PATH", clean_out.as_ref()),
            ("FORMA_TARGET_PAGES", &pages_str),
        ],
        work_dir,
        timeout_secs,
        cancel,
    )
}

/// Convert PDF to editable Word (.docx).
/// Uses Microsoft Word's native PDF Reflow engine on Windows when installed (preserves logos, tables,
/// images, and page layout), and falls back to pure-Rust OOXML text extraction otherwise.
pub fn pdf_to_word(
    input_paths: &[PathBuf],
    output_dir: Option<&Path>,
    options: &JobOptions,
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
        let exact_visual = options.pdf_to_word_mode.as_deref() == Some("exact");

        if exact_visual {
            match crate::docx_visual::write_visual_docx_from_pdf(
                src_path, &temp_docx, cancel, report,
            ) {
                Ok(()) if temp_docx.is_file() => {
                    converted_with_word = true;
                }
                Ok(()) => {}
                Err(ConversionError::Cancelled) => return Err(ConversionError::Cancelled),
                Err(e) => {
                    warnings.push(format!(
                        "Exact Visual Layout unavailable for '{name}' ({e}); fell back to standard conversion."
                    ));
                }
            }
        }

        if !converted_with_word && use_word_reflow {
            #[cfg(windows)]
            {
                // Detect scanned/image-only PDFs (no embedded text layer). Cleaning colored watermarks
                // and sharpening dark ink at 300 DPI dramatically improves Microsoft Word's OCR accuracy
                // on scanned transcripts, certificates, and forms with crests/seals behind the text.
                let mut word_input = src_path.to_path_buf();
                let is_scanned = extract_pages_text(src_path)
                    .map(|(_, chars)| chars < 30)
                    .unwrap_or(false);
                if is_scanned {
                    report(
                        JobState::Processing,
                        18 + ((idx * 25) / total) as u8,
                        format!(
                            "Cleaning scanned watermarks & sharpening ink for {} ({}/{total})...",
                            name,
                            idx + 1
                        ),
                    );
                    let cleaned_pdf = workspace.file_path(&format!("ocr-clean-{idx}.pdf"));
                    if conversion_pdf::create_ocr_cleaned_pdf(
                        src_path,
                        &cleaned_pdf,
                        cancel,
                        report,
                    )
                    .is_ok()
                        && cleaned_pdf.is_file()
                    {
                        word_input = cleaned_pdf;
                        warnings.push(format!(
                            "'{name}' is a scanned/image-only PDF; cleaned background watermarks and sharpened ink at 300 DPI before Word OCR to improve text accuracy."
                        ));
                    }
                }

                report(
                    JobState::Processing,
                    40 + ((idx * 40) / total) as u8,
                    format!(
                        "Reconstructing layout with Word engine ({}/{total})...",
                        idx + 1
                    ),
                );
                let orig_pages = info.page_count.unwrap_or(0);
                match convert_pdf_to_docx_via_word(&word_input, &temp_docx, orig_pages, cancel) {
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
