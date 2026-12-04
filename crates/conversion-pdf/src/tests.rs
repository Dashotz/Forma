use crate::common::validate_pdf_output;
use crate::*;
use conversion_core::{
    CancellationToken, CompressionLevel, ConversionError, ImageTargetFormat, JobOptions,
    PageInstruction, PageNumberFormat, PageNumberPosition, ProgressReporter, SplitMode,
    TempWorkspace, WatermarkPosition,
};
use image::{Rgb, RgbImage};
use std::path::{Path, PathBuf};
use std::sync::Arc;

fn noop_reporter() -> ProgressReporter {
    Arc::new(|_, _, _| {})
}

#[test]
fn images_to_pdf_merge_split_rotate_roundtrip() {
    let ws = TempWorkspace::new().unwrap();
    let img1 = ws.file_path("one.png");
    let img2 = ws.file_path("two.png");
    RgbImage::from_pixel(100, 120, Rgb([40, 80, 160]))
        .save(&img1)
        .unwrap();
    RgbImage::from_pixel(160, 100, Rgb([160, 80, 40]))
        .save(&img2)
        .unwrap();

    let out_dir = ws.path().join("out");
    let cancel = CancellationToken::new();
    let rep = noop_reporter();

    // 1. Images -> PDF (2 pages)
    let (pdf_out, _) = images_to_pdf(
        &[img1.clone(), img2.clone()],
        Some(&out_dir),
        &JobOptions::default(),
        &cancel,
        &rep,
    )
    .unwrap();
    assert_eq!(pdf_out.len(), 1);
    let pdf1 = PathBuf::from(&pdf_out[0].path);
    assert_eq!(validate_pdf_output(&pdf1).unwrap(), 2);

    // 2. Rotate PDF
    let (rot_out, _) = rotate_pdf(
        std::slice::from_ref(&pdf1),
        Some(&out_dir),
        &JobOptions {
            rotation_degrees: Some(90),
            ..Default::default()
        },
        &cancel,
        &rep,
    )
    .unwrap();
    let pdf_rot = PathBuf::from(&rot_out[0].path);
    assert_eq!(validate_pdf_output(&pdf_rot).unwrap(), 2);

    // 3. Merge PDFs (2 + 2 = 4 pages)
    let (merged_out, _) = merge_pdfs(
        &[pdf1.clone(), pdf_rot.clone()],
        Some(&out_dir),
        &JobOptions::default(),
        &cancel,
        &rep,
    )
    .unwrap();
    let pdf_merged = PathBuf::from(&merged_out[0].path);
    assert_eq!(validate_pdf_output(&pdf_merged).unwrap(), 4);

    // 4. Split PDF (4 pages -> 2 ranges: 1-2, 3-4)
    let (split_out, _) = split_pdf(
        std::slice::from_ref(&pdf_merged),
        Some(&out_dir),
        &JobOptions {
            split_mode: Some(SplitMode::Ranges),
            page_ranges: Some("1-2, 3-4".to_string()),
            ..Default::default()
        },
        &cancel,
        &rep,
    )
    .unwrap();
    assert_eq!(split_out.len(), 2);
    assert_eq!(
        validate_pdf_output(Path::new(&split_out[0].path)).unwrap(),
        2
    );
    assert_eq!(
        validate_pdf_output(Path::new(&split_out[1].path)).unwrap(),
        2
    );

    // 5. On Windows, test native PDF -> Images rendering
    #[cfg(windows)]
    {
        let (imgs_out, _) = pdf_to_images(
            &[pdf1],
            Some(&out_dir),
            &JobOptions {
                target_format: Some(ImageTargetFormat::Png),
                dpi: Some(96),
                ..Default::default()
            },
            &cancel,
            &rep,
        )
        .unwrap();
        assert_eq!(imgs_out.len(), 2);
        assert!(imgs_out[0].size_bytes > 0);
    }
}

#[test]
fn rejects_corrupt_spoofed_invalid_options_and_preserves_source() {
    let ws = TempWorkspace::new().unwrap();
    let rep = noop_reporter();
    let cancel = CancellationToken::new();

    // 1. Corrupt PDF header
    let corrupt = ws.file_path("corrupt.pdf");
    std::fs::write(&corrupt, b"%PDF-1.7\ngarbage-not-valid-xref").unwrap();
    assert!(matches!(
        rotate_pdf(
            &[corrupt],
            Some(ws.path()),
            &JobOptions::default(),
            &cancel,
            &rep
        ),
        Err(ConversionError::MalformedFile { .. })
    ));

    // 2. Spoofed PDF extension
    let spoofed = ws.file_path("fake.pdf");
    std::fs::write(&spoofed, b"hello world").unwrap();
    assert!(matches!(
        split_pdf(
            &[spoofed],
            Some(ws.path()),
            &JobOptions::default(),
            &cancel,
            &rep
        ),
        Err(ConversionError::UnsupportedFormat { .. })
    ));

    // 3. Valid PDF: invalid rotation angle & out-of-bounds split range & source immutability
    let img = ws.file_path("sample.png");
    RgbImage::from_pixel(64, 64, Rgb([10, 100, 200]))
        .save(&img)
        .unwrap();
    let (pdf_out, _) = images_to_pdf(
        &[img],
        Some(ws.path()),
        &JobOptions::default(),
        &cancel,
        &rep,
    )
    .unwrap();
    let pdf_path = PathBuf::from(&pdf_out[0].path);
    let original_bytes = std::fs::read(&pdf_path).unwrap();

    assert!(matches!(
        rotate_pdf(
            std::slice::from_ref(&pdf_path),
            Some(ws.path()),
            &JobOptions {
                rotation_degrees: Some(45),
                ..Default::default()
            },
            &cancel,
            &rep
        ),
        Err(ConversionError::InvalidOptions(_))
    ));

    assert!(matches!(
        split_pdf(
            std::slice::from_ref(&pdf_path),
            Some(ws.path()),
            &JobOptions {
                split_mode: Some(SplitMode::Ranges),
                page_ranges: Some("1-99".to_string()),
                ..Default::default()
            },
            &cancel,
            &rep
        ),
        Err(ConversionError::InvalidOptions(_))
    ));

    // Source PDF bytes untouched
    assert_eq!(std::fs::read(&pdf_path).unwrap(), original_bytes);

    // Cancelled job produces Cancelled error
    let cancelled = CancellationToken::new();
    cancelled.cancel();
    assert!(matches!(
        rotate_pdf(
            &[pdf_path],
            Some(ws.path()),
            &JobOptions::default(),
            &cancelled,
            &rep
        ),
        Err(ConversionError::Cancelled)
    ));
}

#[test]
fn compress_watermark_and_page_numbers_produce_valid_pdfs() {
    let ws = TempWorkspace::new().unwrap();
    let rep = noop_reporter();
    let cancel = CancellationToken::new();

    // Create a 2-page PDF with high-res images so compression has real data to work on
    let img1 = ws.file_path("p1.png");
    let img2 = ws.file_path("p2.png");
    let mut p1 = RgbImage::new(800, 600);
    for (x, y, px) in p1.enumerate_pixels_mut() {
        *px = Rgb([(x % 256) as u8, (y % 256) as u8, ((x + y) % 256) as u8]);
    }
    p1.save(&img1).unwrap();
    p1.save(&img2).unwrap();

    let (pdf_out, _) = images_to_pdf(
        &[img1, img2],
        Some(ws.path()),
        &JobOptions {
            quality: Some(100),
            ..Default::default()
        },
        &cancel,
        &rep,
    )
    .unwrap();
    let src_pdf = PathBuf::from(&pdf_out[0].path);

    // 1. Compress PDF (High)
    let (comp_out, comp_warnings) = compress_pdf(
        std::slice::from_ref(&src_pdf),
        Some(ws.path()),
        &JobOptions {
            compression_level: Some(CompressionLevel::High),
            ..Default::default()
        },
        &cancel,
        &rep,
    )
    .unwrap();
    assert_eq!(
        validate_pdf_output(Path::new(&comp_out[0].path)).unwrap(),
        2
    );
    assert!(!comp_warnings.is_empty());

    // 2. Watermark PDF
    let (wm_out, _) = watermark_pdf(
        std::slice::from_ref(&src_pdf),
        Some(ws.path()),
        &JobOptions {
            watermark_text: Some("CONFIDENTIAL (2026)".to_string()),
            watermark_position: Some(WatermarkPosition::Center),
            watermark_opacity: Some(0.3),
            ..Default::default()
        },
        &cancel,
        &rep,
    )
    .unwrap();
    assert_eq!(validate_pdf_output(Path::new(&wm_out[0].path)).unwrap(), 2);

    // Empty watermark text rejected cleanly
    assert!(matches!(
        watermark_pdf(
            std::slice::from_ref(&src_pdf),
            Some(ws.path()),
            &JobOptions {
                watermark_text: Some("   ".to_string()),
                ..Default::default()
            },
            &cancel,
            &rep
        ),
        Err(ConversionError::InvalidOptions(_))
    ));

    // 3. Page Numbers
    let (num_out, _) = add_page_numbers(
        &[src_pdf],
        Some(ws.path()),
        &JobOptions {
            page_number_position: Some(PageNumberPosition::BottomCenter),
            page_number_format: Some(PageNumberFormat::PageXOfY),
            start_number: Some(1),
            ..Default::default()
        },
        &cancel,
        &rep,
    )
    .unwrap();
    assert_eq!(validate_pdf_output(Path::new(&num_out[0].path)).unwrap(), 2);
}

#[test]
fn protect_and_unlock_pdf_roundtrip_with_password_validation() {
    let ws = TempWorkspace::new().unwrap();
    let rep = noop_reporter();
    let cancel = CancellationToken::new();

    let img = ws.file_path("secret.png");
    RgbImage::from_pixel(64, 64, Rgb([20, 80, 140]))
        .save(&img)
        .unwrap();
    let (pdf_out, _) = images_to_pdf(
        &[img],
        Some(ws.path()),
        &JobOptions::default(),
        &cancel,
        &rep,
    )
    .unwrap();
    let plain_pdf = PathBuf::from(&pdf_out[0].path);

    // 1. Encrypt with AES-256
    let (prot_out, _) = protect_pdf(
        &[plain_pdf],
        Some(ws.path()),
        &JobOptions {
            pdf_password: Some("forma-secret-2026".to_string()),
            ..Default::default()
        },
        &cancel,
        &rep,
    )
    .unwrap();
    let protected_pdf = PathBuf::from(&prot_out[0].path);
    assert!(lopdf::Document::load(&protected_pdf)
        .unwrap()
        .is_encrypted());

    // 2. Wrong password returns clean error
    let wrong = unlock_pdf(
        std::slice::from_ref(&protected_pdf),
        Some(ws.path()),
        &JobOptions {
            pdf_password: Some("wrong-password".to_string()),
            ..Default::default()
        },
        &cancel,
        &rep,
    );
    assert!(matches!(wrong, Err(ConversionError::InvalidOptions(_))));

    // 3. Correct password decrypts cleanly
    let (unlocked_out, _) = unlock_pdf(
        &[protected_pdf],
        Some(ws.path()),
        &JobOptions {
            pdf_password: Some("forma-secret-2026".to_string()),
            ..Default::default()
        },
        &cancel,
        &rep,
    )
    .unwrap();
    let unlocked_pdf = PathBuf::from(&unlocked_out[0].path);
    assert!(!lopdf::Document::load(&unlocked_pdf).unwrap().is_encrypted());
    assert_eq!(validate_pdf_output(&unlocked_pdf).unwrap(), 1);
}

#[test]
fn organize_pdf_reorders_rotates_and_deletes_pages() {
    let ws = TempWorkspace::new().unwrap();
    let rep = noop_reporter();
    let cancel = CancellationToken::new();

    // Create a 3-page PDF
    let mut imgs = Vec::new();
    for (idx, color) in [Rgb([200, 40, 40]), Rgb([40, 200, 40]), Rgb([40, 40, 200])]
        .iter()
        .enumerate()
    {
        let p = ws.file_path(&format!("p{idx}.png"));
        RgbImage::from_pixel(80, 100, *color).save(&p).unwrap();
        imgs.push(p);
    }
    let (pdf_out, _) = images_to_pdf(
        &imgs,
        Some(ws.path()),
        &JobOptions::default(),
        &cancel,
        &rep,
    )
    .unwrap();
    let src_pdf = PathBuf::from(&pdf_out[0].path);
    assert_eq!(validate_pdf_output(&src_pdf).unwrap(), 3);

    // Keep page 3 rotated +90° first, then page 1 unrotated (delete page 2)
    let (org_out, _) = organize_pdf(
        &[src_pdf],
        Some(ws.path()),
        &JobOptions {
            page_instructions: Some(vec![
                PageInstruction {
                    page: 3,
                    rotation_delta: 90,
                },
                PageInstruction {
                    page: 1,
                    rotation_delta: 0,
                },
            ]),
            ..Default::default()
        },
        &cancel,
        &rep,
    )
    .unwrap();

    let organized_pdf = PathBuf::from(&org_out[0].path);
    assert_eq!(validate_pdf_output(&organized_pdf).unwrap(), 2);

    let doc = lopdf::Document::load(&organized_pdf).unwrap();
    let pages = doc.get_pages();
    let p1_rot = doc
        .get_object(*pages.get(&1).unwrap())
        .unwrap()
        .as_dict()
        .unwrap()
        .get(b"Rotate")
        .unwrap()
        .as_i64()
        .unwrap();
    assert_eq!(p1_rot, 90);
}
