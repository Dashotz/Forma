use conversion_core::{CancellationToken, JobOptions, ProgressReporter, TempWorkspace};
use conversion_pdf::{
    bates_number_pdf, inspect_pdf_advanced, markdown_to_pdf, pdf_to_text, strip_pdf_metadata,
};
use lopdf::{dictionary, Document, Object};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Arc;

fn noop_reporter() -> ProgressReporter {
    Arc::new(|_, _, _| {})
}

#[test]
fn advanced_pdf_inspect_strip_metadata_extract_text_and_bates() {
    let ws = TempWorkspace::new().unwrap();
    let cancel = CancellationToken::new();
    let rep = noop_reporter();

    // 1. Generate a real PDF from Markdown so it has real text content
    let md_path = ws.file_path("brief.md");
    fs::write(
        &md_path,
        "# Case Brief\n\nConfidential local test document for Forma.\n\n- Item One\n- Item Two\n",
    )
    .unwrap();
    let (md_out, _) = markdown_to_pdf(
        &[md_path],
        Some(ws.path()),
        &JobOptions::default(),
        &cancel,
        &rep,
    )
    .unwrap();
    let pdf_path = PathBuf::from(&md_out[0].path);

    // 2. Inject /Info metadata so we can prove inspect_pdf_advanced reads it and strip_pdf_metadata removes it
    {
        let mut doc = Document::load(&pdf_path).unwrap();
        let info_id = doc.add_object(dictionary! {
            "Author" => Object::string_literal("Forma QA"),
            "Title" => Object::string_literal("Secret Brief"),
        });
        doc.trailer.set("Info", info_id);
        doc.save(&pdf_path).unwrap();
    }

    // 3. Inspect PDF metadata, fonts, pages, and objects
    let report = inspect_pdf_advanced(&pdf_path).unwrap();
    assert!(report.page_count >= 1);
    assert!(report.object_count > 0);
    assert!(report.first_page_pts.is_some());
    assert!(
        report
            .metadata
            .iter()
            .any(|(k, v)| k == "Author" && v.contains("Forma QA")),
        "Expected Author metadata to be detected, got {:?}",
        report.metadata
    );

    // 4. Strip metadata and verify /Info is completely gone in the output
    let cleaned = strip_pdf_metadata(&pdf_path).unwrap();
    assert!(cleaned.name.ends_with("_no_metadata.pdf"));
    let cleaned_report = inspect_pdf_advanced(Path::new(&cleaned.path)).unwrap();
    assert!(
        cleaned_report.metadata.is_empty(),
        "Expected stripped PDF to have 0 metadata entries, got {:?}",
        cleaned_report.metadata
    );

    // 5. Extract plain text (.txt)
    let txt_art = pdf_to_text(&pdf_path).unwrap();
    assert!(txt_art.name.ends_with("_text.txt"));
    let txt_body = fs::read_to_string(&txt_art.path).unwrap();
    assert!(txt_body.contains("--- Page 1 ---"));

    // 6. Stamp Bates numbers and verify output is a valid PDF
    let bates_art = bates_number_pdf(&pdf_path, "CASE-", 100, 5).unwrap();
    assert!(bates_art.name.ends_with("_bates.pdf"));
    let bates_report = inspect_pdf_advanced(Path::new(&bates_art.path)).unwrap();
    assert_eq!(bates_report.page_count, report.page_count);
    assert!(bates_art.size_bytes > 0);
}

#[test]
fn rotated_cropped_pdf_overlays_use_visual_ctm() {
    let ws = TempWorkspace::new().unwrap();
    let cancel = CancellationToken::new();
    let rep = noop_reporter();

    let md_path = ws.file_path("rot.md");
    fs::write(&md_path, "- Bullet One\n- Bullet Two\n").unwrap();
    let (md_out, _) = markdown_to_pdf(
        &[md_path],
        Some(ws.path()),
        &JobOptions::default(),
        &cancel,
        &rep,
    )
    .unwrap();
    let pdf_path = PathBuf::from(&md_out[0].path);

    // Verify Markdown bullets are preserved (not stripped to spaces)
    let txt_art = pdf_to_text(&pdf_path).unwrap();
    let txt_body = fs::read_to_string(&txt_art.path).unwrap();
    assert!(
        txt_body.contains("-  Bullet One") || txt_body.contains("- Bullet One"),
        "Expected preserved ASCII bullet in extracted PDF text, got: {txt_body}"
    );

    // Set /Rotate 90 and a cropped /CropBox on Page 1
    {
        let mut doc = Document::load(&pdf_path).unwrap();
        let (_, page_id) = doc.get_pages().into_iter().next().unwrap();
        if let Ok(Object::Dictionary(dict)) = doc.get_object_mut(page_id) {
            dict.set("Rotate", Object::Integer(90));
            dict.set(
                "CropBox",
                Object::Array(vec![20.into(), 30.into(), 500.into(), 700.into()]),
            );
        }
        doc.save(&pdf_path).unwrap();
    }

    // Visual dimensions of a 480x670 CropBox rotated 90° should be 670x480
    let report = inspect_pdf_advanced(&pdf_path).unwrap();
    let (vw, vh) = report.first_page_pts.unwrap();
    assert!((vw - 670.0).abs() < 1.0 && (vh - 480.0).abs() < 1.0);

    // Bates stamp should emit the 90° visual CTM `0 1 -1 0 500.00 30.00 cm`
    let bates = bates_number_pdf(&pdf_path, "ROT-", 1, 3).unwrap();
    let stamped_doc = Document::load(&bates.path).unwrap();
    let (_, pid) = stamped_doc.get_pages().into_iter().next().unwrap();
    let bytes = stamped_doc.get_page_content(pid).unwrap();
    let content = String::from_utf8_lossy(&bytes);
    assert!(
        content.contains("0 1 -1 0 500.00 30.00 cm"),
        "Expected 90-degree visual CTM in Bates overlay stream"
    );
}
