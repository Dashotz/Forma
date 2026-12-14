mod advanced;
mod common;
mod compress;
mod images_to_pdf;
#[cfg(target_os = "ios")]
mod ios_renderer;
mod markdown_to_pdf;
mod merge;
mod ocr;
mod organize;
mod page_numbers;
mod render;
mod rotate;
mod security;
mod sign_redact;
mod split;
mod watermark;
mod watermark_remove;
#[cfg(windows)]
mod windows_renderer;

#[cfg(test)]
mod tests;

use conversion_core::{
    CancellationToken, ConversionResult, ImageTargetFormat, ProgressReporter, TempWorkspace,
};
use std::path::{Path, PathBuf};

/// Platform-agnostic PDF page rasterizer adapter.
/// On Windows, backed by the built-in Windows.Data.Pdf runtime (zero external DLLs).
/// On iOS, backed by ios_renderer (Apple PDFKit) without changing any caller code.
pub trait PdfRenderer {
    #[allow(clippy::too_many_arguments)]
    fn render_pages(
        &self,
        pdf_path: &Path,
        pages_1based: &[u32],
        dpi: u32,
        target: ImageTargetFormat,
        quality: u8,
        workspace: &TempWorkspace,
        cancel: &CancellationToken,
        report: &ProgressReporter,
    ) -> ConversionResult<Vec<(u32, PathBuf)>>;
}

pub use advanced::{
    bates_number_pdf, inspect_pdf_advanced, pdf_to_text, strip_pdf_metadata, PdfAdvancedReport,
};
pub use compress::compress_pdf;
pub use images_to_pdf::images_to_pdf;
pub use markdown_to_pdf::markdown_to_pdf;
pub use merge::merge_pdfs;
pub use ocr::{create_ocr_cleaned_pdf, ocr_pdf};
pub use organize::organize_pdf;
pub use page_numbers::add_page_numbers;
pub use render::{
    create_pdf_page_thumbnail_png_bytes, create_pdf_thumbnail_png_bytes, pdf_to_images,
};
pub use rotate::rotate_pdf;
pub use security::{protect_pdf, unlock_pdf};
pub use sign_redact::{nup_pdf, save_flattened_pdf_pages};
pub use split::split_pdf;
pub use watermark::watermark_pdf;
pub use watermark_remove::{remove_pdf_watermark, WatermarkRemovalReport};
