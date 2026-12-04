use conversion_core::{
    CancellationToken, ImageTargetFormat, JobOptions, ProgressReporter, TempWorkspace,
};
use conversion_images::{convert_images, load_image_oriented};
use image::{Rgb, RgbImage};
use std::fs;
use std::path::Path;
use std::sync::Arc;

fn noop_reporter() -> ProgressReporter {
    Arc::new(|_, _, _| {})
}

/// Injects a valid EXIF APP1 segment with Orientation = 6 (90° CW) right after JPEG SOI (FF D8).
fn inject_exif_orientation_6(jpeg_bytes: &[u8]) -> Vec<u8> {
    assert!(jpeg_bytes.len() >= 2 && jpeg_bytes[0] == 0xFF && jpeg_bytes[1] == 0xD8);
    // Minimal big-endian TIFF header + 1 IFD entry: Tag 0x0112 (Orientation), SHORT (3), Count 1, Value 6
    let exif_payload: &[u8] = &[
        b'E', b'x', b'i', b'f', 0x00, 0x00, // Exif\0\0
        b'M', b'M', // Big-endian TIFF
        0x00, 0x2A, // Magic 42
        0x00, 0x00, 0x00, 0x08, // IFD0 offset = 8
        0x00, 0x01, // 1 IFD entry
        0x01, 0x12, // Tag: Orientation (0x0112)
        0x00, 0x03, // Type: SHORT (3)
        0x00, 0x00, 0x00, 0x01, // Count: 1
        0x00, 0x06, 0x00, 0x00, // Value: 6 (Rotate 90 CW)
        0x00, 0x00, 0x00, 0x00, // Next IFD offset = 0
    ];
    let seg_len = (exif_payload.len() + 2) as u16;
    let mut out = Vec::with_capacity(jpeg_bytes.len() + exif_payload.len() + 4);
    out.extend_from_slice(&jpeg_bytes[..2]); // FF D8
    out.extend_from_slice(&[0xFF, 0xE1]); // APP1 marker
    out.extend_from_slice(&seg_len.to_be_bytes());
    out.extend_from_slice(exif_payload);
    out.extend_from_slice(&jpeg_bytes[2..]);
    out
}

#[test]
fn jpeg_with_exif_orientation_6_is_auto_rotated_on_convert() {
    let ws = TempWorkspace::new().unwrap();
    let raw_jpg = ws.file_path("raw.jpg");
    // Raw pixel buffer is 40x20 (landscape)
    RgbImage::from_pixel(40, 20, Rgb([30, 120, 210]))
        .save(&raw_jpg)
        .unwrap();

    let raw_bytes = fs::read(&raw_jpg).unwrap();
    let oriented_bytes = inject_exif_orientation_6(&raw_bytes);
    let oriented_jpg = ws.file_path("東京_exif_portrait.jpg");
    fs::write(&oriented_jpg, &oriented_bytes).unwrap();

    let cancel = CancellationToken::new();
    let rep = noop_reporter();
    let (outputs, _) = convert_images(
        std::slice::from_ref(&oriented_jpg),
        Some(ws.path()),
        &JobOptions {
            target_format: Some(ImageTargetFormat::Png),
            ..Default::default()
        },
        &cancel,
        &rep,
    )
    .unwrap();

    assert_eq!(outputs.len(), 1);
    let decoded = load_image_oriented(Path::new(&outputs[0].path)).unwrap();
    // Orientation = 6 rotates 40x20 by 90° CW -> 20x40 portrait
    assert_eq!((decoded.width(), decoded.height()), (20, 40));
    // Source file must remain completely untouched
    assert_eq!(fs::read(&oriented_jpg).unwrap(), oriented_bytes);
}
