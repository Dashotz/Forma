use crate::errors::ConversionError;
use serde::{Deserialize, Serialize};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum ToolId {
    ImageConvert,
    ImagesToPdf,
    PdfToImages,
    PdfMerge,
    PdfSplit,
    PdfRotate,
    PdfCompress,
    PdfWatermark,
    PdfPageNumbers,
    OfficeToPdf,
    PdfToWord,
    PdfToExcel,
    PdfToPptx,
    PdfOcr,
    ImageResize,
    PdfProtect,
    PdfUnlock,
    CsvToExcel,
    PdfOrganize,
    MarkdownToPdf,
    GifExtract,
    ImagesToGif,
    AudioInspect,
    AudioGenerate,
    AudioEdit,
    AudioToWav,
    AudioJoin,
    VideoFrames,
    VideoEdit,
    VideoExtractAudio,
    MediaCapture,
    ZipStudio,
    FileHasher,
    FileInspector,
    FileCrypto,
    ImageEdit,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum JobState {
    Queued,
    Inspecting,
    Processing,
    Finalizing,
    Completed,
    Failed,
    Cancelled,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ImageTargetFormat {
    Png,
    Jpg,
    Webp,
    Bmp,
    Tiff,
    Gif,
    Ico,
    Qoi,
}

impl ImageTargetFormat {
    pub fn extension(&self) -> &'static str {
        match self {
            ImageTargetFormat::Png => "png",
            ImageTargetFormat::Jpg => "jpg",
            ImageTargetFormat::Webp => "webp",
            ImageTargetFormat::Bmp => "bmp",
            ImageTargetFormat::Tiff => "tiff",
            ImageTargetFormat::Gif => "gif",
            ImageTargetFormat::Ico => "ico",
            ImageTargetFormat::Qoi => "qoi",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum PdfPageSize {
    A4,
    Letter,
    Fit,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum PageOrientation {
    Auto,
    Portrait,
    Landscape,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum SplitMode {
    AllPages,
    Ranges,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum CompressionLevel {
    Low,
    Medium,
    High,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum WatermarkPosition {
    Center,
    TopRight,
    BottomCenter,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum PageNumberPosition {
    BottomCenter,
    BottomRight,
    BottomLeft,
    TopRight,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum PageNumberFormat {
    NumberOnly,
    PageXOfY,
    XSlashY,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum OcrOutputMode {
    SearchablePdf,
    TextFile,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PageInstruction {
    pub page: u32,
    pub rotation_delta: i32,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MediaOptions {
    pub gif_fps: Option<u8>,
    pub gif_max_width: Option<u32>,
    pub gif_loop_count: Option<u16>,
    pub gen_mode: Option<String>,
    pub waveform: Option<String>,
    pub noise_type: Option<String>,
    pub frequency_hz: Option<f32>,
    pub end_frequency_hz: Option<f32>,
    pub beat_hz: Option<f32>,
    pub duration_secs: Option<f32>,
    pub dtmf_digits: Option<String>,
    pub bpm: Option<u16>,
    pub beats_per_bar: Option<u8>,
    pub sample_rate: Option<u32>,
    // Audio Editor / Joiner / WAV Converter options
    pub trim_start_secs: Option<f32>,
    pub trim_end_secs: Option<f32>,
    pub volume_db: Option<f32>,
    pub normalize_peak: Option<bool>,
    pub fade_in_secs: Option<f32>,
    pub fade_out_secs: Option<f32>,
    pub speed_factor: Option<f32>,
    pub reverse_audio: Option<bool>,
    pub remove_silence: Option<bool>,
    pub silence_threshold_db: Option<f32>,
    pub silence_min_secs: Option<f32>,
    pub channel_mode: Option<String>,
    pub join_gap_secs: Option<f32>,
    pub join_crossfade_secs: Option<f32>,
    /// "wav" | "mp3" | "flac" | "ogg" | "m4a"
    pub audio_output_format: Option<String>,
    // Video Studio & Frame Extractor options
    pub video_format: Option<String>,
    pub video_crf: Option<u8>,
    pub video_crop_aspect: Option<String>,
    pub video_max_width: Option<u32>,
    pub video_rotate: Option<String>,
    pub video_mute: Option<bool>,
    /// Optional target output file size in MB (computes video bitrate automatically via FFmpeg)
    pub video_target_mb: Option<f32>,
    pub frame_mode: Option<String>,
    pub frame_timestamp_secs: Option<f32>,
    pub frame_interval_secs: Option<f32>,
    pub sheet_columns: Option<u8>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct JobOptions {
    // Image convert & PDF-to-Images
    pub target_format: Option<ImageTargetFormat>,
    pub quality: Option<u8>,
    pub background_hex: Option<String>,
    /// Optional target max output file size in KB for Image Convert compression
    pub target_size_kb: Option<u32>,

    // Images-to-PDF
    pub page_size: Option<PdfPageSize>,
    pub orientation: Option<PageOrientation>,
    pub margin_mm: Option<f32>,

    // PDF-to-Images
    pub dpi: Option<u32>,

    // PDF Split / Rotate / PDF-to-Images / Watermark / Page Numbers
    pub split_mode: Option<SplitMode>,
    pub page_ranges: Option<String>,
    pub rotation_degrees: Option<i32>,

    // PDF Compress
    pub compression_level: Option<CompressionLevel>,

    // PDF Watermark
    pub watermark_text: Option<String>,
    pub watermark_image_path: Option<String>,
    pub watermark_position: Option<WatermarkPosition>,
    pub watermark_opacity: Option<f32>,
    pub watermark_font_size: Option<f32>,

    // PDF Page Numbers
    pub page_number_position: Option<PageNumberPosition>,
    pub page_number_format: Option<PageNumberFormat>,
    pub start_number: Option<u32>,

    // PDF OCR
    pub ocr_output_mode: Option<OcrOutputMode>,

    // Image Resize
    pub resize_width: Option<u32>,
    pub resize_height: Option<u32>,
    pub maintain_aspect_ratio: Option<bool>,

    // PDF Protect / Unlock (never logged)
    pub pdf_password: Option<String>,
    pub pdf_owner_password: Option<String>,

    // PDF Organize (ordered kept pages + per-page rotation delta)
    pub page_instructions: Option<Vec<PageInstruction>>,

    // Media Tools (GIF Maker / Audio Generator)
    pub media: Option<MediaOptions>,

    // Files & Archives Tools (ZIP / AES-256 File Locker)
    pub file_tools: Option<FileToolOptions>,

    // Image Studio (Crop, Rotate/Flip, Filters, EXIF Strip)
    pub image_edit: Option<ImageEditOptions>,

    // PDF to Word mode: "editable" (Word Reflow) | "exact" (Visual Image-Locked DOCX)
    pub pdf_to_word_mode: Option<String>,
    // PDF to Excel mode: "auto" (Office + Grid fallback) | "grid" (Instant Pure-Rust Grid)
    pub pdf_to_excel_mode: Option<String>,
    // PDF to PowerPoint: merge 2+ selected PDFs into a single .pptx deck
    pub pptx_merge_all: Option<bool>,

    // Optional custom output filename stem (for merge / images-to-pdf)
    pub output_name: Option<String>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ImageEditOptions {
    /// "none" | "1:1" | "4:5" | "16:9" | "9:16"
    pub crop_aspect: Option<String>,
    /// 0 | 90 | 180 | 270
    pub rotate_degrees: Option<u16>,
    pub flip_horizontal: Option<bool>,
    pub flip_vertical: Option<bool>,
    pub grayscale: Option<bool>,
    pub invert: Option<bool>,
    pub brightness: Option<i32>,
    pub contrast: Option<f32>,
    pub blur_sigma: Option<f32>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FileToolOptions {
    /// "create" | "extract"
    pub zip_mode: Option<String>,
    /// "encrypt" | "decrypt"
    pub crypto_mode: Option<String>,
    pub crypto_password: Option<String>,
}

impl Default for JobOptions {
    fn default() -> Self {
        Self {
            target_format: Some(ImageTargetFormat::Png),
            quality: Some(90),
            background_hex: Some("#FFFFFF".to_string()),
            target_size_kb: None,
            page_size: Some(PdfPageSize::A4),
            orientation: Some(PageOrientation::Auto),
            margin_mm: Some(10.0),
            dpi: Some(150),
            split_mode: Some(SplitMode::AllPages),
            page_ranges: None,
            rotation_degrees: Some(90),
            compression_level: Some(CompressionLevel::Medium),
            watermark_text: Some("CONFIDENTIAL".to_string()),
            watermark_image_path: None,
            watermark_position: Some(WatermarkPosition::Center),
            watermark_opacity: Some(0.25),
            watermark_font_size: Some(48.0),
            page_number_position: Some(PageNumberPosition::BottomCenter),
            page_number_format: Some(PageNumberFormat::PageXOfY),
            start_number: Some(1),
            ocr_output_mode: Some(OcrOutputMode::SearchablePdf),
            resize_width: Some(1920),
            resize_height: None,
            maintain_aspect_ratio: Some(true),
            pdf_password: None,
            pdf_owner_password: None,
            page_instructions: None,
            media: None,
            file_tools: None,
            image_edit: None,
            pdf_to_word_mode: None,
            pdf_to_excel_mode: None,
            pptx_merge_all: None,
            output_name: None,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct JobRequest {
    pub tool: ToolId,
    pub input_paths: Vec<String>,
    pub output_dir: Option<String>,
    pub options: JobOptions,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OutputArtifact {
    pub path: String,
    pub name: String,
    pub size_bytes: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct JobResult {
    pub job_id: String,
    pub tool: ToolId,
    pub state: JobState,
    pub outputs: Vec<OutputArtifact>,
    pub warnings: Vec<String>,
    pub duration_ms: u64,
    pub error: Option<ConversionError>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct JobEvent {
    pub job_id: String,
    pub state: JobState,
    pub progress: u8,
    pub message: String,
    pub result: Option<JobResult>,
}

#[derive(Clone, Default)]
pub struct CancellationToken {
    cancelled: Arc<AtomicBool>,
}

impl CancellationToken {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn cancel(&self) {
        self.cancelled.store(true, Ordering::SeqCst);
    }

    pub fn is_cancelled(&self) -> bool {
        self.cancelled.load(Ordering::SeqCst)
    }
}

pub type ProgressReporter = Arc<dyn Fn(JobState, u8, String) + Send + Sync>;

/// Parses a human page-range expression like "1-3, 5, 7-9" into 1-based page indices.
pub fn parse_page_ranges(expr: &str, total_pages: u32) -> Result<Vec<Vec<u32>>, ConversionError> {
    let trimmed = expr.trim();
    if trimmed.is_empty() {
        return Err(ConversionError::InvalidOptions(
            "Page range cannot be empty. Example: 1-3, 5, 7-9".to_string(),
        ));
    }
    let mut groups = Vec::new();
    for part in trimmed.split(',') {
        let p = part.trim();
        if p.is_empty() {
            continue;
        }
        if let Some((start_s, end_s)) = p.split_once('-') {
            let start: u32 = start_s.trim().parse().map_err(|_| {
                ConversionError::InvalidOptions(format!("Invalid start page in range '{p}'."))
            })?;
            let end: u32 = end_s.trim().parse().map_err(|_| {
                ConversionError::InvalidOptions(format!("Invalid end page in range '{p}'."))
            })?;
            if start == 0 || end == 0 || start > end || end > total_pages {
                return Err(ConversionError::InvalidOptions(format!(
                    "Page range '{p}' is out of bounds (document has {total_pages} pages)."
                )));
            }
            groups.push((start..=end).collect());
        } else {
            let page: u32 = p.parse().map_err(|_| {
                ConversionError::InvalidOptions(format!("Invalid page number '{p}'."))
            })?;
            if page == 0 || page > total_pages {
                return Err(ConversionError::InvalidOptions(format!(
                    "Page {page} is out of bounds (document has {total_pages} pages)."
                )));
            }
            groups.push(vec![page]);
        }
    }
    if groups.is_empty() {
        return Err(ConversionError::InvalidOptions(
            "No valid pages found in range expression.".to_string(),
        ));
    }
    Ok(groups)
}
