use crate::engine::{detect_office_engine, run_command_with_timeout, OfficeEngine};
#[cfg(windows)]
use crate::engine::{run_powershell_with_timeout, CREATE_NO_WINDOW};
use crate::ooxml_fallback::convert_ooxml_to_pdf_builtin;
use conversion_core::{
    detect_magic_format, finalize_output, inspect_file, unique_output_path, CancellationToken,
    ConversionError, ConversionResult, DetectedFormat, JobOptions, JobState, OutputArtifact,
    ProgressReporter, TempWorkspace,
};
use lopdf::Document;
use std::path::{Path, PathBuf};
use std::process::Command;

#[cfg(windows)]
use std::os::windows::process::CommandExt;
fn validate_pdf_output(path: &Path) -> ConversionResult<()> {
    if !path.is_file() {
        return Err(ConversionError::OutputValidationFailed(
            "Office backend did not produce a PDF file.".to_string(),
        ));
    }
    if detect_magic_format(path)? != DetectedFormat::Pdf {
        return Err(ConversionError::OutputValidationFailed(
            "Generated file does not have a valid PDF signature.".to_string(),
        ));
    }
    let doc = Document::load(path).map_err(|e| {
        ConversionError::OutputValidationFailed(format!(
            "Generated PDF failed integrity check: {e}"
        ))
    })?;
    if doc.get_pages().is_empty() {
        return Err(ConversionError::OutputValidationFailed(
            "Generated PDF has 0 pages.".to_string(),
        ));
    }
    Ok(())
}

fn convert_via_libreoffice(
    soffice: &Path,
    input: &Path,
    workspace: &TempWorkspace,
    cancel: &CancellationToken,
) -> ConversionResult<PathBuf> {
    let profile_dir = workspace.file_path("lo-profile");
    std::fs::create_dir_all(&profile_dir)?;
    let profile_uri = format!(
        "file:///{}",
        profile_dir.to_string_lossy().replace('\\', "/")
    );

    let mut cmd = Command::new(soffice);
    cmd.args([
        "--headless",
        "--nologo",
        "--nofirststartwizard",
        &format!("-env:UserInstallation={profile_uri}"),
        "--convert-to",
        "pdf",
        "--outdir",
    ])
    .arg(workspace.path())
    .arg(input)
    .current_dir(workspace.path());

    #[cfg(windows)]
    cmd.creation_flags(CREATE_NO_WINDOW);

    run_command_with_timeout(&mut cmd, 150, cancel, "LibreOffice")?;

    let stem = input
        .file_stem()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| "output".to_string());
    Ok(workspace.path().join(format!("{stem}.pdf")))
}

#[cfg(windows)]
const WORD_TO_PDF_PS: &str = r#"$ErrorActionPreference = 'Stop'
$word = New-Object -ComObject Word.Application
$word.Visible = $false
$word.ScreenUpdating = $false
$word.DisplayAlerts = 0
$word.AutomationSecurity = 3
try {
    $doc = $word.Documents.Open($env:FORMA_INPUT_PATH, $false, $true)
    try {
        $doc.ExportAsFixedFormat($env:FORMA_OUTPUT_PATH, 17)
    } finally {
        $doc.Close($false)
    }
} finally {
    $word.Quit()
    [System.Runtime.InteropServices.Marshal]::ReleaseComObject($word) | Out-Null
}"#;

#[cfg(windows)]
const EXCEL_TO_PDF_PS: &str = r#"$ErrorActionPreference = 'Stop'
$excel = New-Object -ComObject Excel.Application
$excel.Visible = $false
$excel.ScreenUpdating = $false
$excel.DisplayAlerts = $false
$excel.AutomationSecurity = 3
try {
    $wb = $excel.Workbooks.Open($env:FORMA_INPUT_PATH, 0, $true)
    try {
        $wb.ExportAsFixedFormat(0, $env:FORMA_OUTPUT_PATH)
    } finally {
        $wb.Close($false)
    }
} finally {
    $excel.Quit()
    [System.Runtime.InteropServices.Marshal]::ReleaseComObject($excel) | Out-Null
}"#;

#[cfg(windows)]
const PPT_TO_PDF_PS: &str = r#"$ErrorActionPreference = 'Stop'
$ppt = New-Object -ComObject PowerPoint.Application
$ppt.AutomationSecurity = 3
try {
    $pres = $ppt.Presentations.Open($env:FORMA_INPUT_PATH, [Microsoft.Office.Core.MsoTriState]::msoTrue, [Microsoft.Office.Core.MsoTriState]::msoFalse, [Microsoft.Office.Core.MsoTriState]::msoFalse)
    try {
        $pres.SaveAs($env:FORMA_OUTPUT_PATH, 32)
    } finally {
        $pres.Close()
    }
} finally {
    $ppt.Quit()
    [System.Runtime.InteropServices.Marshal]::ReleaseComObject($ppt) | Out-Null
}"#;

#[cfg(windows)]
fn convert_via_ms_office(
    format: DetectedFormat,
    input: &Path,
    dest_pdf: &Path,
    working_dir: &Path,
    cancel: &CancellationToken,
) -> ConversionResult<()> {
    let abs_in = std::fs::canonicalize(input)?;
    let in_str = abs_in.to_string_lossy();
    let clean_in = in_str.strip_prefix(r"\\?\").unwrap_or(&in_str);
    let clean_out = dest_pdf.to_string_lossy();

    let script = match format {
        DetectedFormat::Docx | DetectedFormat::Doc => WORD_TO_PDF_PS,
        DetectedFormat::Xlsx | DetectedFormat::Xls => EXCEL_TO_PDF_PS,
        DetectedFormat::Pptx | DetectedFormat::Ppt => PPT_TO_PDF_PS,
        _ => {
            return Err(ConversionError::UnsupportedFormat {
                file_name: input.display().to_string(),
                detected: format.as_str().to_string(),
            })
        }
    };

    run_powershell_with_timeout(
        script,
        &[
            ("FORMA_INPUT_PATH", clean_in),
            ("FORMA_OUTPUT_PATH", clean_out.as_ref()),
        ],
        working_dir,
        150,
        cancel,
    )
}

/// Convert Word (.docx/.doc), Excel (.xlsx/.xls), or PowerPoint (.pptx/.ppt) files to PDF.
pub fn office_to_pdf(
    input_paths: &[PathBuf],
    output_dir: Option<&Path>,
    _options: &JobOptions,
    cancel: &CancellationToken,
    report: &ProgressReporter,
) -> ConversionResult<(Vec<OutputArtifact>, Vec<String>)> {
    if input_paths.is_empty() {
        return Err(ConversionError::InvalidOptions(
            "Select at least 1 Word, Excel, or PowerPoint file to convert.".to_string(),
        ));
    }

    report(
        JobState::Inspecting,
        8,
        format!("Inspecting {} Office document(s)...", input_paths.len()),
    );

    let mut inspected = Vec::with_capacity(input_paths.len());
    for path in input_paths {
        if cancel.is_cancelled() {
            return Err(ConversionError::Cancelled);
        }
        let info = inspect_file(path)?;
        if !info.format.is_office() {
            return Err(ConversionError::UnsupportedFormat {
                file_name: info.name,
                detected: info.format.as_str().to_string(),
            });
        }
        inspected.push((path, info));
    }

    let engine = detect_office_engine();
    let mut warnings = Vec::new();
    if engine == OfficeEngine::None {
        warnings.push(
            "Microsoft Office / LibreOffice not detected; converted using Forma's built-in offline Office engine (text & tables preserved).".to_string(),
        );
    }

    let workspace = TempWorkspace::new()?;
    let mut outputs = Vec::with_capacity(inspected.len());
    let total = inspected.len();

    for (idx, (src_path, info)) in inspected.into_iter().enumerate() {
        if cancel.is_cancelled() {
            return Err(ConversionError::Cancelled);
        }

        let pct = 15 + ((idx * 70) / total) as u8;
        report(
            JobState::Processing,
            pct,
            format!("Rendering {} to PDF ({}/{total})...", info.name, idx + 1),
        );

        let temp_pdf = match &engine {
            OfficeEngine::LibreOffice(soffice) => {
                convert_via_libreoffice(soffice, src_path, &workspace, cancel)?
            }
            OfficeEngine::MicrosoftOffice => {
                #[cfg(windows)]
                {
                    let out = workspace.file_path(&format!("office-{idx}.pdf"));
                    convert_via_ms_office(info.format, src_path, &out, workspace.path(), cancel)?;
                    out
                }
                #[cfg(not(windows))]
                {
                    convert_ooxml_to_pdf_builtin(info.format, src_path, &workspace, idx, cancel)?
                }
            }
            OfficeEngine::None => {
                convert_ooxml_to_pdf_builtin(info.format, src_path, &workspace, idx, cancel)?
            }
        };

        report(
            JobState::Finalizing,
            88,
            format!("Validating PDF for {}...", info.name),
        );
        validate_pdf_output(&temp_pdf)?;

        let dest_dir = output_dir
            .map(Path::to_path_buf)
            .or_else(|| src_path.parent().map(Path::to_path_buf))
            .unwrap_or_else(|| PathBuf::from("."));
        let stem = src_path
            .file_stem()
            .map(|s| s.to_string_lossy().to_string())
            .unwrap_or_else(|| "document".to_string());
        let dest_path = unique_output_path(&dest_dir, &stem, "pdf");
        let size_bytes = finalize_output(&temp_pdf, &dest_path)?;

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
