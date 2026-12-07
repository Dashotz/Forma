use image::{DynamicImage, Rgb, RgbImage};

/// Preprocesses a scanned document page for high-accuracy OCR by:
/// 1. Estimating adaptive paper brightness (85th-percentile luminance) so shadowed scans normalize cleanly.
/// 2. Suppressing colored background watermarks, university crests, and seals (high chroma + non-black luminance)
///    to pure white while keeping dark printed ink sitting *on top* of watermarks intact.
/// 3. Stretching dark ink into smooth, anti-aliased grayscale (much cleaner for OCR than jagged 1-bit binarization).
pub fn enhance_scanned_document_for_ocr(img: &DynamicImage) -> DynamicImage {
    let rgb = img.to_rgb8();
    let (w, h) = rgb.dimensions();
    if w == 0 || h == 0 {
        return img.clone();
    }

    // Fast histogram sample (every 2nd pixel in each axis) to estimate paper white point
    let mut hist = [0u64; 256];
    let mut sampled = 0u64;
    for y in (0..h).step_by(2) {
        for x in (0..w).step_by(2) {
            let p = rgb.get_pixel(x, y);
            let lum =
                ((0.299 * p[0] as f32) + (0.587 * p[1] as f32) + (0.114 * p[2] as f32)) as usize;
            hist[lum.min(255)] += 1;
            sampled += 1;
        }
    }

    let target = (sampled as f64 * 0.85) as u64;
    let mut acc = 0u64;
    let mut paper_lum = 230.0f32;
    for (val, &count) in hist.iter().enumerate() {
        acc += count;
        if acc >= target {
            paper_lum = val as f32;
            break;
        }
    }

    let white_pt = (paper_lum - 26.0).clamp(155.0, 218.0);
    let black_pt = (white_pt - 98.0).clamp(55.0, 122.0);
    let inv_span = 1.0 / (white_pt - black_pt).max(1.0);

    let mut out = RgbImage::new(w, h);
    for (x, y, p) in rgb.enumerate_pixels() {
        let r = p[0];
        let g = p[1];
        let b = p[2];
        let max_c = r.max(g).max(b);
        let min_c = r.min(g).min(b);
        let sat = max_c - min_c;
        let lum = (0.299 * r as f32) + (0.587 * g as f32) + (0.114 * b as f32);

        // Colored watermarks/seals have noticeable chroma (sat >= 34) and mid-to-high luminance,
        // whereas black printed text sitting *on top* of a watermark stays dark (lum < black_pt + 20).
        let level = if sat >= 34 && lum >= (black_pt + 20.0) {
            255u8
        } else {
            let norm = ((lum - black_pt) * inv_span).clamp(0.0, 1.0);
            (norm * 255.0).round() as u8
        };
        out.put_pixel(x, y, Rgb([level, level, level]));
    }

    DynamicImage::ImageRgb8(out)
}

#[cfg(test)]
mod tests {
    use super::enhance_scanned_document_for_ocr;
    use image::{DynamicImage, Rgb, RgbImage};

    #[test]
    fn suppresses_green_watermark_while_preserving_black_text_on_watermark() {
        let mut img = RgbImage::from_pixel(40, 20, Rgb([236, 232, 220])); // off-white paper
                                                                          // Green university watermark patch
        for y in 0..20 {
            for x in 10..30 {
                img.put_pixel(x, y, Rgb([120, 185, 130]));
            }
        }
        // Crisp black text pixel on paper
        img.put_pixel(5, 10, Rgb([25, 25, 25]));
        // Black text printed *over* green watermark (slightly greenish dark ink)
        img.put_pixel(20, 10, Rgb([38, 62, 42]));

        let cleaned = enhance_scanned_document_for_ocr(&DynamicImage::ImageRgb8(img)).to_rgb8();
        assert_eq!(cleaned.get_pixel(2, 2)[0], 255, "paper should become white");
        assert_eq!(
            cleaned.get_pixel(15, 10)[0],
            255,
            "green watermark should be suppressed to white"
        );
        assert!(
            cleaned.get_pixel(5, 10)[0] <= 10,
            "black text on paper must stay black"
        );
        assert!(
            cleaned.get_pixel(20, 10)[0] <= 20,
            "black text over green watermark must stay dark"
        );
    }
}
