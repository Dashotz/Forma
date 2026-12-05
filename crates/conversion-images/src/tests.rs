use crate::*;
use conversion_core::{
    CancellationToken, ConversionError, ImageTargetFormat, JobOptions, ProgressReporter,
    TempWorkspace,
};
use image::ImageReader;
use image::{Rgba, RgbaImage};
use std::sync::Arc;

#[test]
fn converts_transparent_png_to_jpg_with_warning() {
    let ws = TempWorkspace::new().unwrap();
    let src = ws.file_path("alpha.png");
    let mut rgba = RgbaImage::new(32, 32);
    rgba.put_pixel(0, 0, Rgba([255, 0, 0, 128]));
    rgba.save(&src).unwrap();

    let out_dir = ws.path().join("out");
    let opts = JobOptions {
        target_format: Some(ImageTargetFormat::Jpg),
        quality: Some(85),
        ..Default::default()
    };
    let cancel = CancellationToken::new();
    let reporter: ProgressReporter = Arc::new(|_, _, _| {});

    let (outputs, warnings) =
        convert_images(&[src], Some(&out_dir), &opts, &cancel, &reporter).unwrap();
    assert_eq!(outputs.len(), 1);
    assert!(outputs[0].name.ends_with(".jpg"));
    assert!(outputs[0].size_bytes > 0);
    assert!(!warnings.is_empty());
}

#[test]
fn rejects_spoofed_non_image_file() {
    let ws = TempWorkspace::new().unwrap();
    let fake = ws.file_path("spoofed.png");
    std::fs::write(&fake, b"not actually a png").unwrap();

    let cancel = CancellationToken::new();
    let reporter: ProgressReporter = Arc::new(|_, _, _| {});
    let res = convert_images(
        &[fake],
        Some(ws.path()),
        &JobOptions::default(),
        &cancel,
        &reporter,
    );
    assert!(matches!(
        res,
        Err(ConversionError::UnsupportedFormat { .. })
    ));
}

#[test]
fn respects_cancellation_and_preserves_unicode_and_duplicates() {
    let ws = TempWorkspace::new().unwrap();
    let src = ws.file_path("photo_東京.png");
    RgbaImage::from_pixel(40, 30, Rgba([10, 20, 30, 255]))
        .save(&src)
        .unwrap();
    let out_dir = ws.path().join("out");

    // Cancelled job produces no outputs
    let cancelled = CancellationToken::new();
    cancelled.cancel();
    let reporter: ProgressReporter = Arc::new(|_, _, _| {});
    let res = convert_images(
        std::slice::from_ref(&src),
        Some(&out_dir),
        &JobOptions::default(),
        &cancelled,
        &reporter,
    );
    assert!(matches!(res, Err(ConversionError::Cancelled)));

    // Running twice never overwrites existing output
    let active = CancellationToken::new();
    let opts = JobOptions {
        target_format: Some(ImageTargetFormat::Webp),
        ..Default::default()
    };
    let (first, _) = convert_images(
        std::slice::from_ref(&src),
        Some(&out_dir),
        &opts,
        &active,
        &reporter,
    )
    .unwrap();
    let (second, _) = convert_images(
        std::slice::from_ref(&src),
        Some(&out_dir),
        &opts,
        &active,
        &reporter,
    )
    .unwrap();
    assert_ne!(first[0].path, second[0].path);
    assert!(first[0].name.contains("photo_東京"));

    // Thumbnail helper returns valid PNG bytes
    let thumb = create_image_thumbnail_png_bytes(&src, 64).unwrap();
    assert!(thumb.starts_with(&[0x89, b'P', b'N', b'G']));
}

#[test]
fn resizes_image_preserving_aspect_ratio() {
    let ws = TempWorkspace::new().unwrap();
    let src = ws.file_path("wide.png");
    RgbaImage::from_pixel(400, 200, Rgba([50, 100, 150, 255]))
        .save(&src)
        .unwrap();

    let out_dir = ws.path().join("out");
    let opts = JobOptions {
        resize_width: Some(100),
        resize_height: None,
        maintain_aspect_ratio: Some(true),
        target_format: Some(ImageTargetFormat::Png),
        ..Default::default()
    };
    let cancel = CancellationToken::new();
    let reporter: ProgressReporter = Arc::new(|_, _, _| {});
    let (outputs, _) = resize_images(&[src], Some(&out_dir), &opts, &cancel, &reporter).unwrap();
    assert_eq!(outputs.len(), 1);
    assert!(outputs[0].name.contains("100x50"));
    let (w, h) = ImageReader::open(&outputs[0].path)
        .unwrap()
        .with_guessed_format()
        .unwrap()
        .into_dimensions()
        .unwrap();
    assert_eq!((w, h), (100, 50));
}

#[test]
fn converts_jfif_and_uncommon_formats_bmp_gif_ico_qoi_tiff() {
    let ws = TempWorkspace::new().unwrap();
    // Create a JPEG saved with .jfif extension (common Windows/browser download format)
    let jfif = ws.file_path("download.jfif");
    let img = image::RgbImage::from_pixel(64, 48, image::Rgb([30, 140, 220]));
    img.save_with_format(&jfif, image::ImageFormat::Jpeg)
        .unwrap();

    let out_dir = ws.path().join("out");
    let cancel = CancellationToken::new();
    let reporter: ProgressReporter = Arc::new(|_, _, _| {});

    for target in [
        ImageTargetFormat::Png,
        ImageTargetFormat::Webp,
        ImageTargetFormat::Bmp,
        ImageTargetFormat::Gif,
        ImageTargetFormat::Ico,
        ImageTargetFormat::Qoi,
        ImageTargetFormat::Tiff,
    ] {
        let opts = JobOptions {
            target_format: Some(target),
            ..Default::default()
        };
        let (outputs, _) = convert_images(
            std::slice::from_ref(&jfif),
            Some(&out_dir),
            &opts,
            &cancel,
            &reporter,
        )
        .unwrap();
        assert_eq!(outputs.len(), 1);
        assert!(outputs[0].name.ends_with(target.extension()));
        assert!(outputs[0].size_bytes > 0);

        // Also verify we can read back each uncommon format and convert it back to PNG!
        let back_opts = JobOptions {
            target_format: Some(ImageTargetFormat::Png),
            ..Default::default()
        };
        let (roundtrip, _) = convert_images(
            &[std::path::PathBuf::from(&outputs[0].path)],
            Some(&out_dir),
            &back_opts,
            &cancel,
            &reporter,
        )
        .unwrap();
        assert_eq!(roundtrip.len(), 1);
    }
}

#[test]
fn converts_vector_svg_to_png_and_ico() {
    let ws = TempWorkspace::new().unwrap();
    let svg = ws.file_path("logo.svg");
    std::fs::write(
        &svg,
        br##"<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">
            <rect width="128" height="128" rx="16" fill="#4f46e5"/>
            <circle cx="64" cy="64" r="32" fill="#ffffff"/>
        </svg>"##,
    )
    .unwrap();

    let out_dir = ws.path().join("out");
    let cancel = CancellationToken::new();
    let reporter: ProgressReporter = Arc::new(|_, _, _| {});

    let (png_out, _) = convert_images(
        std::slice::from_ref(&svg),
        Some(&out_dir),
        &JobOptions {
            target_format: Some(ImageTargetFormat::Png),
            ..Default::default()
        },
        &cancel,
        &reporter,
    )
    .unwrap();
    assert_eq!(png_out.len(), 1);
    assert!(png_out[0].size_bytes > 0);

    let (ico_out, _) = convert_images(
        &[svg],
        Some(&out_dir),
        &JobOptions {
            target_format: Some(ImageTargetFormat::Ico),
            ..Default::default()
        },
        &cancel,
        &reporter,
    )
    .unwrap();
    assert_eq!(ico_out.len(), 1);
    assert!(ico_out[0].name.ends_with(".ico"));
}

#[test]
fn edits_image_crop_rotate_flip_and_filters() {
    let ws = TempWorkspace::new().unwrap();
    let src = ws.file_path("wide.png");
    image::RgbImage::from_pixel(120, 60, image::Rgb([80, 140, 220]))
        .save(&src)
        .unwrap();

    let out_dir = ws.path().join("out");
    let cancel = CancellationToken::new();
    let reporter: ProgressReporter = Arc::new(|_, _, _| {});

    let (outputs, _) = crate::edit_images(
        &[src],
        Some(&out_dir),
        &JobOptions {
            target_format: Some(ImageTargetFormat::Png),
            image_edit: Some(conversion_core::ImageEditOptions {
                crop_aspect: Some("1:1".to_string()),
                rotate_degrees: Some(90),
                flip_horizontal: Some(true),
                grayscale: Some(true),
                brightness: Some(10),
                ..Default::default()
            }),
            ..Default::default()
        },
        &cancel,
        &reporter,
    )
    .unwrap();
    assert_eq!(outputs.len(), 1);
    let dims = image::ImageReader::open(&outputs[0].path)
        .unwrap()
        .into_dimensions()
        .unwrap();
    assert_eq!(dims, (60, 60));
}
