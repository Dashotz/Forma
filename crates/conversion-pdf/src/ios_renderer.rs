//! iOS PDF rasterization adapter stub ready for Apple's PDFKit / CoreGraphics (`CGPDFDocument`).
//!
//! When building on macOS with Xcode (`npm run tauri ios build`), link `PDFKit.framework` and
//! `UIKit.framework` (via a small Swift/Obj-C bridge or `objc2-pdf-kit`) and implement
//! `render_page_png_ios` below without modifying any caller code in `conversion-core` or the UI.

use super::PdfRenderer;
use conversion_core::{
    CancellationToken, ConversionError, ConversionResult, ImageTargetFormat, ProgressReporter,
    TempWorkspace,
};
use std::path::{Path, PathBuf};

pub struct IosPdfRenderer;

impl PdfRenderer for IosPdfRenderer {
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
            "iOS PDFKit rasterizer bridge is ready to be linked in Xcode (see docs/IOS_BUILD_GUIDE.md)."
                .to_string(),
        ))
    }
}

pub fn render_page_thumbnail_png(
    _pdf_path: &Path,
    _page_1based: u32,
    _max_dim: u32,
) -> ConversionResult<Vec<u8>> {
    Err(ConversionError::EngineError(
        "iOS PDFKit thumbnail bridge is not yet linked.".to_string(),
    ))
}
