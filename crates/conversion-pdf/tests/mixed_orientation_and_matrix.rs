use conversion_core::{
    CancellationToken, CompressionLevel, ConversionError, JobOptions, PageInstruction,
    PageNumberFormat, PageNumberPosition, ProgressReporter, SplitMode, TempWorkspace,
    WatermarkPosition,
};
use conversion_pdf::{
    add_page_numbers, compress_pdf, images_to_pdf, markdown_to_pdf, merge_pdfs, organize_pdf,
    protect_pdf, rotate_pdf, split_pdf, unlock_pdf, watermark_pdf,
};
use image::{Rgb, RgbImage};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Arc;

fn noop_reporter() -> ProgressReporter {
    Arc::new(|_, _, _| {})
}

fn page_count(path: &Path) -> usize {
    lopdf::Document::load(path).unwrap().get_pages().len()
}

#[test]
fn mixed_orientation_pdf_full_pipeline_and_security_matrix() {
    let ws = TempWorkspace::new().unwrap();
    let cancel = CancellationToken::new();
    let rep = noop_reporter();

    // Mixed portrait (100x160), landscape (200x100), portrait (120x180)
    let p1 = ws.file_path("portrait_1.png");
    let p2 = ws.file_path("landscape_2.png");
    let p3 = ws.file_path("portrait_3.png");
    RgbImage::from_pixel(100, 160, Rgb([210, 60, 60]))
        .save(&p1)
        .unwrap();
    RgbImage::from_pixel(200, 100, Rgb([60, 180, 90]))
        .save(&p2)
        .unwrap();
    RgbImage::from_pixel(120, 180, Rgb([60, 90, 210]))
        .save(&p3)
        .unwrap();

    let (created, _) = images_to_pdf(
        &[p1, p2, p3],
        Some(ws.path()),
        &JobOptions::default(),
        &cancel,
        &rep,
    )
    .unwrap();
    let mixed_pdf = PathBuf::from(&created[0].path);
    let original_bytes = fs::read(&mixed_pdf).unwrap();
    assert_eq!(page_count(&mixed_pdf), 3);

    // Split range "1-2, 3" -> 2 PDFs (2 pages + 1 page), then merge back -> 3 pages
    let (split_out, _) = split_pdf(
        std::slice::from_ref(&mixed_pdf),
        Some(ws.path()),
        &JobOptions {
            split_mode: Some(SplitMode::Ranges),
            page_ranges: Some("1-2, 3".to_string()),
            ..Default::default()
        },
        &cancel,
        &rep,
    )
    .unwrap();
    assert_eq!(split_out.len(), 2);

    let split_paths: Vec<PathBuf> = split_out.iter().map(|a| PathBuf::from(&a.path)).collect();
    let (merged_out, _) = merge_pdfs(
        &split_paths,
        Some(ws.path()),
        &JobOptions {
            output_name: Some("recombined".to_string()),
            ..Default::default()
        },
        &cancel,
        &rep,
    )
    .unwrap();
    let merged_pdf = PathBuf::from(&merged_out[0].path);
    assert_eq!(page_count(&merged_pdf), 3);

    // Organize: reverse order & rotate middle page +90°
    let (org_out, _) = organize_pdf(
        std::slice::from_ref(&merged_pdf),
        Some(ws.path()),
        &JobOptions {
            page_instructions: Some(vec![
                PageInstruction {
                    page: 3,
                    rotation_delta: 0,
                },
                PageInstruction {
                    page: 2,
                    rotation_delta: 90,
                },
                PageInstruction {
                    page: 1,
                    rotation_delta: 180,
                },
            ]),
            ..Default::default()
        },
        &cancel,
        &rep,
    )
    .unwrap();
    let organized_pdf = PathBuf::from(&org_out[0].path);
    assert_eq!(page_count(&organized_pdf), 3);

    // Compress -> Watermark -> Page Numbers
    let (comp_out, _) = compress_pdf(
        &[organized_pdf],
        Some(ws.path()),
        &JobOptions {
            compression_level: Some(CompressionLevel::Medium),
            ..Default::default()
        },
        &cancel,
        &rep,
    )
    .unwrap();
    let (wm_out, _) = watermark_pdf(
        &[PathBuf::from(&comp_out[0].path)],
        Some(ws.path()),
        &JobOptions {
            watermark_text: Some("LOCAL MATRIX".to_string()),
            watermark_position: Some(WatermarkPosition::Center),
            ..Default::default()
        },
        &cancel,
        &rep,
    )
    .unwrap();
    let (num_out, _) = add_page_numbers(
        &[PathBuf::from(&wm_out[0].path)],
        Some(ws.path()),
        &JobOptions {
            page_number_position: Some(PageNumberPosition::BottomCenter),
            page_number_format: Some(PageNumberFormat::PageXOfY),
            ..Default::default()
        },
        &cancel,
        &rep,
    )
    .unwrap();
    let final_plain = PathBuf::from(&num_out[0].path);
    assert_eq!(page_count(&final_plain), 3);

    // Protect with AES-256 -> verify rotate rejects encrypted PDF -> unlock -> verify 3 pages
    let (prot_out, _) = protect_pdf(
        &[final_plain],
        Some(ws.path()),
        &JobOptions {
            pdf_password: Some("matrix-pass".to_string()),
            ..Default::default()
        },
        &cancel,
        &rep,
    )
    .unwrap();
    let locked_pdf = PathBuf::from(&prot_out[0].path);

    let locked_rotate = rotate_pdf(
        std::slice::from_ref(&locked_pdf),
        Some(ws.path()),
        &JobOptions {
            rotation_degrees: Some(90),
            ..Default::default()
        },
        &cancel,
        &rep,
    );
    assert!(matches!(
        locked_rotate,
        Err(ConversionError::EncryptedPdf(_))
    ));

    let (unlocked_out, _) = unlock_pdf(
        &[locked_pdf],
        Some(ws.path()),
        &JobOptions {
            pdf_password: Some("matrix-pass".to_string()),
            ..Default::default()
        },
        &cancel,
        &rep,
    )
    .unwrap();
    assert_eq!(page_count(Path::new(&unlocked_out[0].path)), 3);

    // Source PDF must never be modified
    assert_eq!(fs::read(&mixed_pdf).unwrap(), original_bytes);
}

#[test]
fn markdown_to_pdf_renders_headings_lists_quotes_and_code_blocks() {
    let ws = TempWorkspace::new().unwrap();
    let cancel = CancellationToken::new();
    let rep = noop_reporter();

    let md_path = ws.file_path("notes.md");
    let sample = "# Forma Notes\n\n## Overview\n\nThis is **bold** and [Forma](https://example.com).\n\n- First item\n- Second item\n\n> Offline-first document processing.\n\n---\n\n```rust\nfn main() {\n    println!(\"hello\");\n}\n```\n";
    fs::write(&md_path, sample).unwrap();

    let (outputs, _) = markdown_to_pdf(
        &[md_path],
        Some(ws.path()),
        &JobOptions::default(),
        &cancel,
        &rep,
    )
    .unwrap();
    assert_eq!(outputs.len(), 1);
    assert!(outputs[0].name.ends_with(".pdf"));
    assert_eq!(page_count(Path::new(&outputs[0].path)), 1);
}
