use conversion_core::{
    detect_magic_format, ConversionError, ConversionResult, DetectedFormat, ImageTargetFormat,
};
use image::codecs::jpeg::JpegEncoder;
use image::codecs::png::PngEncoder;
use image::{
    ColorType, DynamicImage, ImageDecoder, ImageEncoder, ImageFormat, ImageReader, Limits, Rgb,
    RgbImage, RgbaImage,
};
use std::fs::File;
use std::io::{BufWriter, Cursor};
use std::path::Path;

const MAX_DECODE_ALLOC_BYTES: u64 = 512 * 1024 * 1024; // 512 MiB decompression-bomb cap
fn safe_image_limits() -> Limits {
    let mut limits = Limits::default();
    limits.max_image_width = Some(conversion_core::files::MAX_IMAGE_DIMENSION);
    limits.max_image_height = Some(conversion_core::files::MAX_IMAGE_DIMENSION);
    limits.max_alloc = Some(MAX_DECODE_ALLOC_BYTES);
    limits
}

pub(crate) fn parse_hex_color(hex: &str) -> [u8; 3] {
    let cleaned = hex.trim().trim_start_matches('#');
    if cleaned.len() == 6 {
        if let (Ok(r), Ok(g), Ok(b)) = (
            u8::from_str_radix(&cleaned[0..2], 16),
            u8::from_str_radix(&cleaned[2..4], 16),
            u8::from_str_radix(&cleaned[4..6], 16),
        ) {
            return [r, g, b];
        }
    }
    [255, 255, 255]
}

/// Flattens an RGBA image onto a solid RGB background color (used for PNG/WebP -> JPEG).
pub fn flatten_to_rgb(img: &DynamicImage, bg: [u8; 3]) -> RgbImage {
    let rgba = img.to_rgba8();
    let (w, h) = rgba.dimensions();
    let mut out = RgbImage::new(w, h);
    for (x, y, px) in rgba.enumerate_pixels() {
        let a = px[3] as f32 / 255.0;
        let inv = 1.0 - a;
        let r = (px[0] as f32 * a + bg[0] as f32 * inv)
            .round()
            .clamp(0.0, 255.0) as u8;
        let g = (px[1] as f32 * a + bg[1] as f32 * inv)
            .round()
            .clamp(0.0, 255.0) as u8;
        let b = (px[2] as f32 * a + bg[2] as f32 * inv)
            .round()
            .clamp(0.0, 255.0) as u8;
        out.put_pixel(x, y, Rgb([r, g, b]));
    }
    out
}

/// Renders a vector SVG file into a crisp straight-RGBA `DynamicImage` using pure-Rust `resvg`.
fn render_svg_to_image(path: &Path) -> ConversionResult<DynamicImage> {
    let data = std::fs::read(path)?;
    let opts = resvg::usvg::Options::default();
    let tree =
        resvg::usvg::Tree::from_data(&data, &opts).map_err(|e| ConversionError::MalformedFile {
            file_name: path.display().to_string(),
            reason: format!("Invalid SVG document: {e}"),
        })?;

    let size = tree.size();
    let base_w = size.width().max(1.0);
    let base_h = size.height().max(1.0);
    // Render small vector icons at crisp HD resolution (at least 1024px on longest edge), capped at 4096px
    let max_edge = base_w.max(base_h);
    let scale = if max_edge < 1024.0 {
        (1024.0 / max_edge).min(8.0)
    } else if max_edge > 4096.0 {
        4096.0 / max_edge
    } else {
        1.0
    };
    let px_w = (base_w * scale).round().clamp(1.0, 4096.0) as u32;
    let px_h = (base_h * scale).round().clamp(1.0, 4096.0) as u32;

    let mut pixmap = resvg::tiny_skia::Pixmap::new(px_w, px_h).ok_or_else(|| {
        ConversionError::EngineError("Failed to allocate pixel buffer for SVG.".to_string())
    })?;
    let transform = resvg::tiny_skia::Transform::from_scale(scale, scale);
    resvg::render(&tree, transform, &mut pixmap.as_mut());

    // Convert premultiplied RGBA -> straight RGBA8
    let mut straight = vec![0u8; (px_w * px_h * 4) as usize];
    for (src, dst) in pixmap
        .data()
        .as_chunks::<4>()
        .0
        .iter()
        .zip(straight.as_chunks_mut::<4>().0.iter_mut())
    {
        let a = src[3];
        if a == 0 {
            dst.copy_from_slice(&[0, 0, 0, 0]);
        } else if a == 255 {
            dst.copy_from_slice(src);
        } else {
            let af = a as f32 / 255.0;
            dst[0] = ((src[0] as f32 / af).round().clamp(0.0, 255.0)) as u8;
            dst[1] = ((src[1] as f32 / af).round().clamp(0.0, 255.0)) as u8;
            dst[2] = ((src[2] as f32 / af).round().clamp(0.0, 255.0)) as u8;
            dst[3] = a;
        }
    }

    let rgba = RgbaImage::from_raw(px_w, px_h, straight).ok_or_else(|| {
        ConversionError::EngineError("Failed constructing RGBA buffer from SVG.".to_string())
    })?;
    Ok(DynamicImage::ImageRgba8(rgba))
}

/// Loads an image (including vector SVG) with strict decompression limits and applies EXIF orientation if present.
pub fn load_image_oriented(path: &Path) -> ConversionResult<DynamicImage> {
    if detect_magic_format(path).ok() == Some(DetectedFormat::Svg) {
        return render_svg_to_image(path);
    }

    let mut reader = ImageReader::open(path)
        .map_err(|e| ConversionError::Io(format!("Failed to open '{}': {e}", path.display())))?
        .with_guessed_format()
        .map_err(|e| ConversionError::MalformedFile {
            file_name: path.display().to_string(),
            reason: e.to_string(),
        })?;
    reader.limits(safe_image_limits());

    let mut decoder = reader
        .into_decoder()
        .map_err(|e| ConversionError::MalformedFile {
            file_name: path.display().to_string(),
            reason: e.to_string(),
        })?;
    let orientation = decoder.orientation().ok();
    let mut img =
        DynamicImage::from_decoder(decoder).map_err(|e| ConversionError::MalformedFile {
            file_name: path.display().to_string(),
            reason: e.to_string(),
        })?;
    if let Some(orient) = orientation {
        img.apply_orientation(orient);
    }
    Ok(img)
}

/// Generates a lightweight PNG thumbnail (base64 data URL) for UI previews.
pub fn create_image_thumbnail_png_bytes(path: &Path, max_dim: u32) -> ConversionResult<Vec<u8>> {
    let img = load_image_oriented(path)?;
    let thumb = img.thumbnail(max_dim, max_dim);
    let rgba = thumb.to_rgba8();
    let (w, h) = rgba.dimensions();
    let mut out = Cursor::new(Vec::new());
    let encoder = PngEncoder::new(&mut out);
    encoder
        .write_image(&rgba, w, h, ColorType::Rgba8.into())
        .map_err(|e| ConversionError::EngineError(format!("Thumbnail encode failed: {e}")))?;
    Ok(out.into_inner())
}

/// Encodes a `DynamicImage` into any supported `ImageTargetFormat`, returning optional info warnings
/// (such as alpha flattening for JPEG/BMP or automatic 256×256 scaling for ICO).
pub fn encode_image_to_file(
    img: &DynamicImage,
    dest: &Path,
    target: ImageTargetFormat,
    quality: u8,
    bg_hex: &str,
    source_name: &str,
    has_alpha_hint: bool,
) -> ConversionResult<Vec<String>> {
    let mut warnings = Vec::new();
    let bg = parse_hex_color(bg_hex);

    match target {
        ImageTargetFormat::Jpg => {
            if has_alpha_hint || img.color().has_alpha() {
                warnings.push(format!(
                    "'{source_name}' contains transparency; flattened onto {bg_hex} for JPEG output."
                ));
            }
            let rgb = flatten_to_rgb(img, bg);
            let mut writer = BufWriter::new(File::create(dest)?);
            let mut encoder = JpegEncoder::new_with_quality(&mut writer, quality.clamp(1, 100));
            encoder
                .encode_image(&rgb)
                .map_err(|e| ConversionError::EngineError(format!("JPEG encoding failed: {e}")))?;
        }
        ImageTargetFormat::Png => {
            let rgba = img.to_rgba8();
            let (w, h) = rgba.dimensions();
            let writer = BufWriter::new(File::create(dest)?);
            let encoder = PngEncoder::new(writer);
            encoder
                .write_image(&rgba, w, h, ColorType::Rgba8.into())
                .map_err(|e| ConversionError::EngineError(format!("PNG encoding failed: {e}")))?;
        }
        ImageTargetFormat::Webp => {
            img.save_with_format(dest, ImageFormat::WebP)
                .map_err(|e| ConversionError::EngineError(format!("WebP encoding failed: {e}")))?;
        }
        ImageTargetFormat::Bmp => {
            if has_alpha_hint || img.color().has_alpha() {
                warnings.push(format!(
                    "'{source_name}' contains transparency; flattened onto {bg_hex} for BMP output."
                ));
            }
            let rgb = flatten_to_rgb(img, bg);
            DynamicImage::ImageRgb8(rgb)
                .save_with_format(dest, ImageFormat::Bmp)
                .map_err(|e| ConversionError::EngineError(format!("BMP encoding failed: {e}")))?;
        }
        ImageTargetFormat::Tiff => {
            img.save_with_format(dest, ImageFormat::Tiff)
                .map_err(|e| ConversionError::EngineError(format!("TIFF encoding failed: {e}")))?;
        }
        ImageTargetFormat::Gif => {
            img.save_with_format(dest, ImageFormat::Gif)
                .map_err(|e| ConversionError::EngineError(format!("GIF encoding failed: {e}")))?;
        }
        ImageTargetFormat::Ico => {
            let to_save = if img.width() > 256 || img.height() > 256 {
                warnings.push(format!(
                    "'{source_name}' scaled to fit 256×256 maximum ICO icon size."
                ));
                img.thumbnail(256, 256)
            } else {
                img.clone()
            };
            to_save
                .to_rgba8()
                .save_with_format(dest, ImageFormat::Ico)
                .map_err(|e| ConversionError::EngineError(format!("ICO encoding failed: {e}")))?;
        }
        ImageTargetFormat::Qoi => {
            img.to_rgba8()
                .save_with_format(dest, ImageFormat::Qoi)
                .map_err(|e| ConversionError::EngineError(format!("QOI encoding failed: {e}")))?;
        }
    }

    Ok(warnings)
}
