use crate::common::validate_pdf_input;
use crate::PdfRenderer;
use conversion_core::{
    detect_magic_format, finalize_output, parse_page_ranges, unique_output_path, CancellationToken,
    ConversionError, ConversionResult, ImageTargetFormat, JobOptions, JobState, OutputArtifact,
    ProgressReporter, TempWorkspace,
};
use std::path::{Path, PathBuf};
/// Renders page 1 of a PDF to PNG bytes for lightweight UI previews (Windows native; PDFKit on iOS).
pub fn create_pdf_thumbnail_png_bytes(pdf_path: &Path, max_dim: u32) -> ConversionResult<Vec<u8>> {
    create_pdf_page_thumbnail_png_bytes(pdf_path, 1, max_dim)
}

/// Renders a specific 1-based page of a PDF to PNG bytes for page-grid previews.
pub fn create_pdf_page_thumbnail_png_bytes(
    pdf_path: &Path,
    page_1based: u32,
    max_dim: u32,
) -> ConversionResult<Vec<u8>> {
    #[cfg(windows)]
    {
        crate::windows_renderer::render_page_thumbnail_png(pdf_path, page_1based, max_dim)
    }
    #[cfg(target_os = "ios")]
    {
        crate::ios_renderer::render_page_thumbnail_png(pdf_path, page_1based, max_dim)
    }
    #[cfg(not(any(windows, target_os = "ios")))]
    {
        let _ = (pdf_path, page_1based, max_dim);
        Err(ConversionError::EngineError(
            "PDF preview thumbnails are not available on this platform.".to_string(),
        ))
    }
}

#[cfg(not(any(windows, target_os = "ios")))]
mod fallback_renderer {
    use super::*;
    pub struct FallbackPdfRenderer;

    impl PdfRenderer for FallbackPdfRenderer {
        fn render_pages(
            &self,
            _pdf_path: &Path,
            _pages_1based: &[u32],
            _dpi: u32,
            _target: ImageTargetFormat,
            _quality: u8,
            _workspace: &TempWorkspace,
            _cancel: &CancellationToken,
            _report: &ProgressReporter,
        ) -> ConversionResult<Vec<(u32, PathBuf)>> {
            Err(ConversionError::EngineError(
                "PDF-to-Image rendering requires the platform PDF renderer (Windows.Data.Pdf on Windows, PDFKit on iOS).".to_string(),
            ))
        }
    }
}

/// Export selected pages (or all pages) of a PDF to PNG, JPEG, or WebP images.
pub fn pdf_to_images(
    input_paths: &[PathBuf],
    output_dir: Option<&Path>,
    options: &JobOptions,
    cancel: &CancellationToken,
    report: &ProgressReporter,
) -> ConversionResult<(Vec<OutputArtifact>, Vec<String>)> {
    if input_paths.len() != 1 {
        return Err(ConversionError::InvalidOptions(
            "Select 1 PDF file to export as images.".to_string(),
        ));
    }

    let src_path = &input_paths[0];
    report(JobState::Inspecting, 8, "Inspecting PDF...".to_string());
    let doc = validate_pdf_input(src_path)?;
    let total_pages = doc.get_pages().len() as u32;

    let pages_1based: Vec<u32> = match options.page_ranges.as_deref() {
        Some(expr) if !expr.trim().is_empty() => parse_page_ranges(expr, total_pages)?
            .into_iter()
            .flatten()
            .collect(),
        _ => (1..=total_pages).collect(),
    };

    let target = options.target_format.unwrap_or(ImageTargetFormat::Png);
    let dpi = options.dpi.unwrap_or(150).clamp(72, 600);
    let quality = options.quality.unwrap_or(90).clamp(50, 100);
    let workspace = TempWorkspace::new()?;

    #[cfg(windows)]
    let renderer = crate::windows_renderer::WindowsPdfRenderer;
    #[cfg(target_os = "ios")]
    let renderer = crate::ios_renderer::IosPdfRenderer;
    #[cfg(not(any(windows, target_os = "ios")))]
    let renderer = fallback_renderer::FallbackPdfRenderer;

    let rendered = renderer.render_pages(
        src_path,
        &pages_1based,
        dpi,
        target,
        quality,
        &workspace,
        cancel,
        report,
    )?;

    let dest_dir = output_dir
        .map(Path::to_path_buf)
        .or_else(|| src_path.parent().map(Path::to_path_buf))
        .unwrap_or_else(|| PathBuf::from("."));
    let base_stem = src_path
        .file_stem()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| "page".to_string());

    report(
        JobState::Finalizing,
        90,
        "Validating and saving exported images...".to_string(),
    );

    let mut outputs = Vec::with_capacity(rendered.len());
    for (page_num, temp_path) in rendered {
        let fmt = detect_magic_format(&temp_path)?;
        if !fmt.is_image() {
            return Err(ConversionError::OutputValidationFailed(format!(
                "Rendered image for page {page_num} failed validation."
            )));
        }
        let dest_path = unique_output_path(
            &dest_dir,
            &format!("{base_stem}_page-{page_num:03}"),
            target.extension(),
        );
        let size_bytes = finalize_output(&temp_path, &dest_path)?;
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
