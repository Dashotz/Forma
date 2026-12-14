use conversion_core::{CancellationToken, JobOptions, ProgressReporter, TempWorkspace};
use conversion_pdf::{
    add_page_numbers, bates_number_pdf, inspect_pdf_advanced, markdown_to_pdf, merge_pdfs,
    pdf_to_text, strip_pdf_metadata, watermark_pdf,
};
use lopdf::{dictionary, Document, Object, Stream};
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

/// Creates a PDF whose `/Resources` and `/MediaBox` live ONLY on the parent `/Pages` node
/// (inherited by `/Page`) and whose `/Contents` is an indirect `Object::Array` reference.
fn create_inherited_resources_pdf(path: &Path, text: &str) {
    let mut doc = Document::with_version("1.5");
    let pages_id = doc.new_object_id();
    let font_id = doc.add_object(dictionary! {
        "Type" => "Font",
        "Subtype" => "Type1",
        "BaseFont" => "Helvetica",
    });
    let resources_id = doc.add_object(dictionary! {
        "Font" => dictionary! { "F1" => font_id },
    });
    let stream_id = doc.add_object(Stream::new(
        dictionary! {},
        format!("BT /F1 18 Tf 72 720 Td ({text}) Tj ET").into_bytes(),
    ));
    let contents_array_id = doc.add_object(Object::Array(vec![Object::Reference(stream_id)]));
    let page_id = doc.add_object(dictionary! {
        "Type" => "Page",
        "Parent" => pages_id,
        "Contents" => contents_array_id,
    });
    doc.objects.insert(
        pages_id,
        Object::Dictionary(dictionary! {
            "Type" => "Pages",
            "Kids" => vec![page_id.into()],
            "Count" => 1,
            "MediaBox" => vec![0.into(), 0.into(), 612.into(), 792.into()],
            "Resources" => resources_id,
        }),
    );
    let catalog_id = doc.add_object(dictionary! {
        "Type" => "Catalog",
        "Pages" => pages_id,
    });
    doc.trailer.set("Root", catalog_id);
    doc.save(path).unwrap();
}

#[test]
fn inherited_resources_and_indirect_contents_survive_merge_watermark_and_page_numbers() {
    let ws = TempWorkspace::new().unwrap();
    let cancel = CancellationToken::new();
    let rep = noop_reporter();

    let p1 = ws.file_path("doc1.pdf");
    let p2 = ws.file_path("doc2.pdf");
    let p3 = ws.file_path("doc3.pdf");
    create_inherited_resources_pdf(&p1, "ALPHA_PAGE_ONE");
    create_inherited_resources_pdf(&p2, "BETA_PAGE_TWO");
    create_inherited_resources_pdf(&p3, "GAMMA_PAGE_THREE");

    // 1. Merge must preserve inherited /Resources + /MediaBox and readable text on every page
    let (merged_out, _) = merge_pdfs(
        &[p1.clone(), p2, p3],
        Some(ws.path()),
        &JobOptions::default(),
        &cancel,
        &rep,
    )
    .unwrap();
    let merged_doc = Document::load(&merged_out[0].path).unwrap();
    assert_eq!(merged_doc.get_pages().len(), 3);
    for (pnum, pid) in merged_doc.get_pages() {
        let pdict = merged_doc.get_dictionary(pid).unwrap();
        assert!(
            pdict.has(b"Resources"),
            "Page {pnum} missing materialized /Resources"
        );
        assert!(
            pdict.has(b"MediaBox"),
            "Page {pnum} missing materialized /MediaBox"
        );
    }
    assert!(merged_doc
        .extract_text(&[1])
        .unwrap()
        .contains("ALPHA_PAGE_ONE"));
    assert!(merged_doc
        .extract_text(&[2])
        .unwrap()
        .contains("BETA_PAGE_TWO"));
    assert!(merged_doc
        .extract_text(&[3])
        .unwrap()
        .contains("GAMMA_PAGE_THREE"));

    // 2. Watermark must preserve inherited /F1 font, flatten indirect /Contents array, and keep original text
    let wm_opts = JobOptions {
        watermark_text: Some("STAMPED".to_string()),
        ..Default::default()
    };
    let (wm_out, _) =
        watermark_pdf(&[p1.clone()], Some(ws.path()), &wm_opts, &cancel, &rep).unwrap();
    let wm_doc = Document::load(&wm_out[0].path).unwrap();
    let (_, wm_pid) = wm_doc.get_pages().into_iter().next().unwrap();
    let wm_pdict = wm_doc.get_dictionary(wm_pid).unwrap();
    if let Ok(Object::Array(arr)) = wm_pdict.get(b"Contents") {
        for item in arr {
            if let Object::Reference(rid) = item {
                assert!(
                    !matches!(wm_doc.get_object(*rid), Ok(Object::Array(_))),
                    "Nested array inside /Contents causes blank pages in PDF viewers"
                );
            }
        }
    }
    let wm_text = wm_doc.extract_text(&[1]).unwrap();
    assert!(
        wm_text.contains("ALPHA_PAGE_ONE"),
        "Original text lost after watermark: {wm_text}"
    );
    assert!(
        wm_text.contains("STAMPED"),
        "Watermark text missing: {wm_text}"
    );

    // 3. Page Numbers must also preserve inherited /Resources and original text
    let (pn_out, _) = add_page_numbers(
        &[p1],
        Some(ws.path()),
        &JobOptions::default(),
        &cancel,
        &rep,
    )
    .unwrap();
    let pn_doc = Document::load(&pn_out[0].path).unwrap();
    let pn_text = pn_doc.extract_text(&[1]).unwrap();
    assert!(
        pn_text.contains("ALPHA_PAGE_ONE"),
        "Original text lost after page numbers: {pn_text}"
    );

    // 4. Stress-test large batch merge (25 inherited-resource PDFs) to guarantee zero blank pages
    let mut batch_paths = Vec::new();
    for i in 1..=25 {
        let p = ws.file_path(&format!("batch_{i}.pdf"));
        create_inherited_resources_pdf(&p, &format!("BATCH_DOC_{i}_OK"));
        batch_paths.push(p);
    }
    let (batch_out, _) = merge_pdfs(
        &batch_paths,
        Some(ws.path()),
        &JobOptions::default(),
        &cancel,
        &rep,
    )
    .unwrap();
    let batch_doc = Document::load(&batch_out[0].path).unwrap();
    assert_eq!(batch_doc.get_pages().len(), 25);
    assert!(batch_doc
        .extract_text(&[1])
        .unwrap()
        .contains("BATCH_DOC_1_OK"));
    assert!(batch_doc
        .extract_text(&[13])
        .unwrap()
        .contains("BATCH_DOC_13_OK"));
    assert!(batch_doc
        .extract_text(&[25])
        .unwrap()
        .contains("BATCH_DOC_25_OK"));
}
