use crate::PdfRenderer;
use conversion_core::{
    CancellationToken, ConversionError, ConversionResult, ImageTargetFormat, JobState,
    ProgressReporter, TempWorkspace,
};
use conversion_images::encode_image_to_file;
use std::path::{Path, PathBuf};
use windows::core::HSTRING;
use windows::Data::Pdf::{PdfDocument, PdfPageRenderOptions};
use windows::Storage::StorageFile;
use windows::Storage::Streams::{DataReader, DataWriter, InMemoryRandomAccessStream};
use windows::Win32::System::WinRT::{RoInitialize, RO_INIT_MULTITHREADED};

pub struct WindowsPdfRenderer;

impl PdfRenderer for WindowsPdfRenderer {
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
    ) -> ConversionResult<Vec<(u32, PathBuf)>> {
        unsafe {
            let _ = RoInitialize(RO_INIT_MULTITHREADED);
        }

        // StorageFile requires an absolute canonical path on Windows
        let abs_path = std::fs::canonicalize(pdf_path)?;
        // Strip \\?\ extended prefix if present for WinRT StorageFile compatibility
        let path_str = abs_path.to_string_lossy();
        let clean_path = path_str.strip_prefix(r"\\?\").unwrap_or(&path_str);

        let storage_file = StorageFile::GetFileFromPathAsync(&HSTRING::from(clean_path))
            .map_err(|e| ConversionError::EngineError(format!("WinRT StorageFile error: {e}")))?
            .get()
            .map_err(|e| ConversionError::EngineError(format!("Could not open PDF file: {e}")))?;

        let pdf_doc = PdfDocument::LoadFromFileAsync(&storage_file)
            .map_err(|e| ConversionError::EngineError(format!("WinRT PdfDocument error: {e}")))?
            .get()
            .map_err(|e| {
                ConversionError::EngineError(format!("Could not load PDF for rendering: {e}"))
            })?;

        let doc_page_count = pdf_doc
            .PageCount()
            .map_err(|e| ConversionError::EngineError(e.to_string()))?;

        let scale = (dpi.clamp(72, 600) as f64) / 96.0;
        let mut rendered = Vec::with_capacity(pages_1based.len());
        let total = pages_1based.len();

        for (idx, &page_1based) in pages_1based.iter().enumerate() {
            if cancel.is_cancelled() {
                return Err(ConversionError::Cancelled);
            }
            if page_1based == 0 || page_1based > doc_page_count {
                return Err(ConversionError::InvalidOptions(format!(
                    "Page {page_1based} is out of bounds (PDF has {doc_page_count} pages)."
                )));
            }

            let pct = 15 + ((idx * 70) / total) as u8;
            report(
                JobState::Processing,
                pct,
                format!("Rendering page {page_1based} ({}/{total})...", idx + 1),
            );

            let page = pdf_doc
                .GetPage(page_1based - 1)
                .map_err(|e| ConversionError::EngineError(format!("GetPage failed: {e}")))?;

            let size = page
                .Size()
                .map_err(|e| ConversionError::EngineError(e.to_string()))?;
            let render_opts = PdfPageRenderOptions::new()
                .map_err(|e| ConversionError::EngineError(e.to_string()))?;
            let _ = render_opts
                .SetDestinationWidth(((size.Width as f64) * scale).round().max(1.0) as u32);
            let _ = render_opts
                .SetDestinationHeight(((size.Height as f64) * scale).round().max(1.0) as u32);

            let stream = InMemoryRandomAccessStream::new()
                .map_err(|e| ConversionError::EngineError(e.to_string()))?;
            page.RenderWithOptionsToStreamAsync(&stream, &render_opts)
                .map_err(|e| ConversionError::EngineError(format!("Render failed: {e}")))?
                .get()
                .map_err(|e| ConversionError::EngineError(format!("Render wait failed: {e}")))?;

            let byte_len = stream
                .Size()
                .map_err(|e| ConversionError::EngineError(e.to_string()))?
                as u32;
            let input_stream = stream
                .GetInputStreamAt(0)
                .map_err(|e| ConversionError::EngineError(e.to_string()))?;
            let reader = DataReader::CreateDataReader(&input_stream)
                .map_err(|e| ConversionError::EngineError(e.to_string()))?;
            reader
                .LoadAsync(byte_len)
                .map_err(|e| ConversionError::EngineError(e.to_string()))?
                .get()
                .map_err(|e| ConversionError::EngineError(e.to_string()))?;

            let mut png_bytes = vec![0u8; byte_len as usize];
            reader
                .ReadBytes(&mut png_bytes)
                .map_err(|e| ConversionError::EngineError(e.to_string()))?;

            let temp_path =
                workspace.file_path(&format!("page-{page_1based}.{}", target.extension()));

            match target {
                ImageTargetFormat::Png => {
                    std::fs::write(&temp_path, &png_bytes)?;
                }
                other => {
                    let img = image::load_from_memory(&png_bytes).map_err(|e| {
                        ConversionError::EngineError(format!("Decode rendered page failed: {e}"))
                    })?;
                    encode_image_to_file(
                        &img,
                        &temp_path,
                        other,
                        quality,
                        "#FFFFFF",
                        &format!("page-{page_1based}"),
                        false,
                    )?;
                }
            }

            rendered.push((page_1based, temp_path));
        }

        Ok(rendered)
    }
}

pub fn render_page_thumbnail_png(
    pdf_path: &Path,
    page_1based: u32,
    max_dim: u32,
) -> ConversionResult<Vec<u8>> {
    unsafe {
        let _ = RoInitialize(RO_INIT_MULTITHREADED);
    }
    let abs_path = std::fs::canonicalize(pdf_path)?;
    let path_str = abs_path.to_string_lossy();
    let clean_path = path_str.strip_prefix(r"\\?\").unwrap_or(&path_str);

    let storage_file = StorageFile::GetFileFromPathAsync(&HSTRING::from(clean_path))
        .map_err(|e| ConversionError::EngineError(e.to_string()))?
        .get()
        .map_err(|e| ConversionError::EngineError(e.to_string()))?;
    let pdf_doc = PdfDocument::LoadFromFileAsync(&storage_file)
        .map_err(|e| ConversionError::EngineError(e.to_string()))?
        .get()
        .map_err(|e| ConversionError::EngineError(e.to_string()))?;
    let total_pages = pdf_doc.PageCount().unwrap_or(0);
    if page_1based == 0 || page_1based > total_pages {
        return Err(ConversionError::InvalidOptions(format!(
            "Page {page_1based} is out of bounds (PDF has {total_pages} pages)."
        )));
    }
    let page = pdf_doc
        .GetPage(page_1based - 1)
        .map_err(|e| ConversionError::EngineError(e.to_string()))?;
    let size = page
        .Size()
        .map_err(|e| ConversionError::EngineError(e.to_string()))?;
    let scale = (max_dim as f64 / (size.Width.max(size.Height).max(1.0) as f64)).min(1.0);
    let opts =
        PdfPageRenderOptions::new().map_err(|e| ConversionError::EngineError(e.to_string()))?;
    let _ = opts.SetDestinationWidth(((size.Width as f64) * scale).round().max(1.0) as u32);
    let _ = opts.SetDestinationHeight(((size.Height as f64) * scale).round().max(1.0) as u32);

    let stream = InMemoryRandomAccessStream::new()
        .map_err(|e| ConversionError::EngineError(e.to_string()))?;
    page.RenderWithOptionsToStreamAsync(&stream, &opts)
        .map_err(|e| ConversionError::EngineError(e.to_string()))?
        .get()
        .map_err(|e| ConversionError::EngineError(e.to_string()))?;
    let byte_len = stream
        .Size()
        .map_err(|e| ConversionError::EngineError(e.to_string()))? as u32;
    let input_stream = stream
        .GetInputStreamAt(0)
        .map_err(|e| ConversionError::EngineError(e.to_string()))?;
    let reader = DataReader::CreateDataReader(&input_stream)
        .map_err(|e| ConversionError::EngineError(e.to_string()))?;
    reader
        .LoadAsync(byte_len)
        .map_err(|e| ConversionError::EngineError(e.to_string()))?
        .get()
        .map_err(|e| ConversionError::EngineError(e.to_string()))?;
    let mut png_bytes = vec![0u8; byte_len as usize];
    reader
        .ReadBytes(&mut png_bytes)
        .map_err(|e| ConversionError::EngineError(e.to_string()))?;
    Ok(png_bytes)
}

pub struct OcrWordBox {
    pub text: String,
    pub x_px: f32,
    pub y_px: f32,
    pub h_px: f32,
}

pub struct OcrPageResult {
    pub page_1based: u32,
    pub full_text: String,
    pub words: Vec<OcrWordBox>,
    pub render_w: f32,
    pub render_h: f32,
}

/// Runs Microsoft's built-in offline Windows.Media.Ocr engine over selected PDF pages.
pub fn recognize_pdf_pages_windows(
    pdf_path: &Path,
    pages_1based: &[u32],
    cancel: &CancellationToken,
    report: &ProgressReporter,
) -> ConversionResult<Vec<OcrPageResult>> {
    use windows::Graphics::Imaging::BitmapDecoder;
    use windows::Media::Ocr::OcrEngine;

    unsafe {
        let _ = RoInitialize(RO_INIT_MULTITHREADED);
    }

    let engine = OcrEngine::TryCreateFromUserProfileLanguages().map_err(|e| {
        ConversionError::EngineError(format!(
            "Windows OCR engine is unavailable (ensure a Windows language pack is installed): {e}"
        ))
    })?;

    let abs_path = std::fs::canonicalize(pdf_path)?;
    let path_str = abs_path.to_string_lossy();
    let clean_path = path_str.strip_prefix(r"\\?\").unwrap_or(&path_str);

    let storage_file = StorageFile::GetFileFromPathAsync(&HSTRING::from(clean_path))
        .map_err(|e| ConversionError::EngineError(e.to_string()))?
        .get()
        .map_err(|e| ConversionError::EngineError(e.to_string()))?;
    let pdf_doc = PdfDocument::LoadFromFileAsync(&storage_file)
        .map_err(|e| ConversionError::EngineError(e.to_string()))?
        .get()
        .map_err(|e| ConversionError::EngineError(e.to_string()))?;

    let target_scale = 300.0f64 / 96.0; // 300 DPI for crisp OCR accuracy on small transcript/form text
    let total = pages_1based.len();
    let mut results = Vec::with_capacity(total);

    for (idx, &page_1based) in pages_1based.iter().enumerate() {
        if cancel.is_cancelled() {
            return Err(ConversionError::Cancelled);
        }
        let pct = 15 + ((idx * 65) / total) as u8;
        report(
            JobState::Processing,
            pct,
            format!(
                "Running offline OCR on page {page_1based} ({}/{total})...",
                idx + 1
            ),
        );

        let page = pdf_doc
            .GetPage(page_1based - 1)
            .map_err(|e| ConversionError::EngineError(e.to_string()))?;
        let size = page
            .Size()
            .map_err(|e| ConversionError::EngineError(e.to_string()))?;
        let max_edge = size.Width.max(size.Height).max(1.0) as f64;
        let scale = target_scale.min(3500.0 / max_edge);
        let dest_w = ((size.Width as f64) * scale).round().max(1.0) as u32;
        let dest_h = ((size.Height as f64) * scale).round().max(1.0) as u32;

        let render_opts =
            PdfPageRenderOptions::new().map_err(|e| ConversionError::EngineError(e.to_string()))?;
        let _ = render_opts.SetDestinationWidth(dest_w);
        let _ = render_opts.SetDestinationHeight(dest_h);

        let stream = InMemoryRandomAccessStream::new()
            .map_err(|e| ConversionError::EngineError(e.to_string()))?;
        page.RenderWithOptionsToStreamAsync(&stream, &render_opts)
            .map_err(|e| ConversionError::EngineError(e.to_string()))?
            .get()
            .map_err(|e| ConversionError::EngineError(e.to_string()))?;

        // Preprocess rendered page to suppress colored watermarks/seals and sharpen dark ink
        let ocr_stream = {
            let byte_len = stream
                .Size()
                .map_err(|e| ConversionError::EngineError(e.to_string()))?
                as u32;
            let input_stream = stream
                .GetInputStreamAt(0)
                .map_err(|e| ConversionError::EngineError(e.to_string()))?;
            let reader = DataReader::CreateDataReader(&input_stream)
                .map_err(|e| ConversionError::EngineError(e.to_string()))?;
            reader
                .LoadAsync(byte_len)
                .map_err(|e| ConversionError::EngineError(e.to_string()))?
                .get()
                .map_err(|e| ConversionError::EngineError(e.to_string()))?;
            let mut raw_png = vec![0u8; byte_len as usize];
            reader
                .ReadBytes(&mut raw_png)
                .map_err(|e| ConversionError::EngineError(e.to_string()))?;

            if let Ok(decoded) = image::load_from_memory(&raw_png) {
                let enhanced = conversion_images::enhance_scanned_document_for_ocr(&decoded);
                let mut clean_png = std::io::Cursor::new(Vec::new());
                if enhanced
                    .write_to(&mut clean_png, image::ImageFormat::Png)
                    .is_ok()
                {
                    let mem = InMemoryRandomAccessStream::new()
                        .map_err(|e| ConversionError::EngineError(e.to_string()))?;
                    let writer = DataWriter::CreateDataWriter(&mem)
                        .map_err(|e| ConversionError::EngineError(e.to_string()))?;
                    writer
                        .WriteBytes(&clean_png.into_inner())
                        .map_err(|e| ConversionError::EngineError(e.to_string()))?;
                    writer
                        .StoreAsync()
                        .map_err(|e| ConversionError::EngineError(e.to_string()))?
                        .get()
                        .map_err(|e| ConversionError::EngineError(e.to_string()))?;
                    let _ = writer.DetachStream();
                    let _ = mem.Seek(0);
                    mem
                } else {
                    let _ = stream.Seek(0);
                    stream
                }
            } else {
                let _ = stream.Seek(0);
                stream
            }
        };

        let decoder = BitmapDecoder::CreateAsync(&ocr_stream)
            .map_err(|e| ConversionError::EngineError(e.to_string()))?
            .get()
            .map_err(|e| ConversionError::EngineError(e.to_string()))?;
        let bitmap = decoder
            .GetSoftwareBitmapAsync()
            .map_err(|e| ConversionError::EngineError(e.to_string()))?
            .get()
            .map_err(|e| ConversionError::EngineError(e.to_string()))?;

        let ocr_res = engine
            .RecognizeAsync(&bitmap)
            .map_err(|e| ConversionError::EngineError(e.to_string()))?
            .get()
            .map_err(|e| ConversionError::EngineError(e.to_string()))?;

        let mut lines_text = Vec::new();
        let mut words = Vec::new();
        if let Ok(lines) = ocr_res.Lines() {
            let line_count = lines.Size().unwrap_or(0);
            for li in 0..line_count {
                if let Ok(line) = lines.GetAt(li) {
                    if let Ok(t) = line.Text() {
                        lines_text.push(t.to_string());
                    }
                    if let Ok(wlist) = line.Words() {
                        let wc = wlist.Size().unwrap_or(0);
                        for wi in 0..wc {
                            if let Ok(w) = wlist.GetAt(wi) {
                                if let (Ok(wt), Ok(rect)) = (w.Text(), w.BoundingRect()) {
                                    words.push(OcrWordBox {
                                        text: wt.to_string(),
                                        x_px: rect.X,
                                        y_px: rect.Y,
                                        h_px: rect.Height,
                                    });
                                }
                            }
                        }
                    }
                }
            }
        }

        results.push(OcrPageResult {
            page_1based,
            full_text: lines_text.join("\n"),
            words,
            render_w: dest_w as f32,
            render_h: dest_h as f32,
        });
    }

    Ok(results)
}
