use crate::spatial_grid::extract_spatial_grids;
use crate::*;
use conversion_core::{
    detect_magic_format, CancellationToken, ConversionError, DetectedFormat, JobOptions,
    ProgressReporter, TempWorkspace,
};
use lopdf::Document;
use lopdf::{dictionary, Object, Stream};
use std::path::Path;
use std::sync::Arc;

fn noop_reporter() -> ProgressReporter {
    Arc::new(|_, _, _| {})
}

fn create_sample_text_pdf(path: &Path) {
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
    let content =
        b"BT /F1 12 Tf 72 720 Td (Item   Qty   Price) Tj 0 -18 Td (Widget   5   19.99) Tj ET";
    let content_id = doc.add_object(Stream::new(dictionary! {}, content.to_vec()));
    let page_id = doc.add_object(dictionary! {
        "Type" => "Page",
        "Parent" => pages_id,
        "MediaBox" => vec![0.into(), 0.into(), 612.into(), 792.into()],
        "Resources" => resources_id,
        "Contents" => content_id,
    });
    doc.objects.insert(
        pages_id,
        Object::Dictionary(dictionary! {
            "Type" => "Pages",
            "Kids" => vec![page_id.into()],
            "Count" => 1,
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
fn converts_pdf_to_valid_docx_and_xlsx() {
    let ws = TempWorkspace::new().unwrap();
    let pdf = ws.file_path("invoice.pdf");
    create_sample_text_pdf(&pdf);

    let cancel = CancellationToken::new();
    let rep = noop_reporter();

    let (docx_out, _) = pdf_to_word(
        std::slice::from_ref(&pdf),
        Some(ws.path()),
        &JobOptions::default(),
        &cancel,
        &rep,
    )
    .unwrap();
    assert_eq!(docx_out.len(), 1);
    assert!(docx_out[0].name.ends_with(".docx"));
    assert_eq!(
        detect_magic_format(Path::new(&docx_out[0].path)).unwrap(),
        DetectedFormat::Docx
    );

    let (xlsx_out, _) = pdf_to_excel(
        &[pdf],
        Some(ws.path()),
        &JobOptions::default(),
        &cancel,
        &rep,
    )
    .unwrap();
    assert_eq!(xlsx_out.len(), 1);
    assert!(xlsx_out[0].name.ends_with(".xlsx"));
    assert_eq!(
        detect_magic_format(Path::new(&xlsx_out[0].path)).unwrap(),
        DetectedFormat::Xlsx
    );
}

#[test]
fn converts_pdf_to_valid_pptx() {
    let ws = TempWorkspace::new().unwrap();
    let pdf = ws.file_path("slides.pdf");
    create_sample_text_pdf(&pdf);

    let cancel = CancellationToken::new();
    let rep = noop_reporter();
    let (pptx_out, _) = pdf_to_pptx(
        &[pdf],
        Some(ws.path()),
        &JobOptions::default(),
        &cancel,
        &rep,
    )
    .unwrap();
    assert_eq!(pptx_out.len(), 1);
    assert!(pptx_out[0].name.ends_with(".pptx"));
    assert_eq!(
        detect_magic_format(Path::new(&pptx_out[0].path)).unwrap(),
        DetectedFormat::Pptx
    );
}

#[test]
fn spatial_grid_preserves_empty_columns_in_borderless_table() {
    let ws = TempWorkspace::new().unwrap();
    let pdf = ws.file_path("borderless.pdf");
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
    // Row 1 (y=720): 8 columns; Row 2 (y=700): Remarks (x=320) empty; Row 3 (y=680): Remarks & VoidReason empty
    let content = concat!(
        "BT /F1 10 Tf ",
        "1 0 0 1 50 720 Tm (Date) Tj ",
        "1 0 0 1 110 720 Tm (Payee) Tj ",
        "1 0 0 1 170 720 Tm (Amount) Tj ",
        "1 0 0 1 220 720 Tm (Status) Tj ",
        "1 0 0 1 270 720 Tm (Crossed) Tj ",
        "1 0 0 1 320 720 Tm (Remarks) Tj ",
        "1 0 0 1 370 720 Tm (VoidReason) Tj ",
        "1 0 0 1 430 720 Tm (CreatedAt) Tj ",
        "1 0 0 1 50 700 Tm (2026-10-08) Tj ",
        "1 0 0 1 110 700 Tm (FRANCIS C) Tj ",
        "1 0 0 1 170 700 Tm (15000.56) Tj ",
        "1 0 0 1 220 700 Tm (void) Tj ",
        "1 0 0 1 270 700 Tm (NO) Tj ",
        "1 0 0 1 370 700 Tm (test) Tj ",
        "1 0 0 1 430 700 Tm (2026-10-08T02:06) Tj ",
        "1 0 0 1 50 680 Tm (2026-10-08) Tj ",
        "1 0 0 1 110 680 Tm (FRANCIS C) Tj ",
        "1 0 0 1 170 680 Tm (15000) Tj ",
        "1 0 0 1 220 680 Tm (printed) Tj ",
        "1 0 0 1 270 680 Tm (YES) Tj ",
        "1 0 0 1 430 680 Tm (2026-10-08T01:02) Tj ",
        "ET"
    );
    let content_id = doc.add_object(Stream::new(dictionary! {}, content.as_bytes().to_vec()));
    let page_id = doc.add_object(dictionary! {
        "Type" => "Page",
        "Parent" => pages_id,
        "MediaBox" => vec![0.into(), 0.into(), 612.into(), 792.into()],
        "Resources" => resources_id,
        "Contents" => content_id,
    });
    doc.objects.insert(
        pages_id,
        Object::Dictionary(dictionary! {
            "Type" => "Pages",
            "Kids" => vec![page_id.into()],
            "Count" => 1,
        }),
    );
    let catalog_id = doc.add_object(dictionary! {
        "Type" => "Catalog",
        "Pages" => pages_id,
    });
    doc.trailer.set("Root", catalog_id);
    doc.save(&pdf).unwrap();

    let (grids, _) = extract_spatial_grids(&pdf).unwrap();
    assert_eq!(grids.len(), 1);
    assert_eq!(grids[0].len(), 3);
    assert_eq!(grids[0][0].len(), 8);
    assert_eq!(grids[0][0][7], "CreatedAt");
    // Row 2: Remarks (idx 5) is empty, VoidReason (idx 6) = "test", CreatedAt (idx 7) stays in col H!
    assert_eq!(grids[0][1][5], "");
    assert_eq!(grids[0][1][6], "test");
    assert_eq!(grids[0][1][7], "2026-10-08T02:06");
    // Row 3: Remarks & VoidReason both empty, CreatedAt stays in col H!
    assert_eq!(grids[0][2][5], "");
    assert_eq!(grids[0][2][6], "");
    assert_eq!(grids[0][2][7], "2026-10-08T01:02");
}

#[test]
fn rejects_spoofed_office_file() {
    let ws = TempWorkspace::new().unwrap();
    let fake = ws.file_path("fake.docx");
    std::fs::write(&fake, b"not a zip or docx").unwrap();

    let cancel = CancellationToken::new();
    let rep = noop_reporter();
    let res = office_to_pdf(
        &[fake],
        Some(ws.path()),
        &JobOptions::default(),
        &cancel,
        &rep,
    );
    assert!(matches!(
        res,
        Err(ConversionError::UnsupportedFormat { .. })
    ));
}

#[test]
fn converts_csv_with_quoted_commas_to_valid_xlsx() {
    let ws = TempWorkspace::new().unwrap();
    let csv = ws.file_path("contacts.csv");
    std::fs::write(
        &csv,
        b"Name,Role,Notes\n\"Doe, Jane\",Engineer,\"Said \"\"Hello\"\"\"\nBob,Designer,Clean\n",
    )
    .unwrap();

    let cancel = CancellationToken::new();
    let rep = noop_reporter();
    let (out, _) = csv_to_excel(
        &[csv],
        Some(ws.path()),
        &JobOptions::default(),
        &cancel,
        &rep,
    )
    .unwrap();
    assert_eq!(out.len(), 1);
    assert!(out[0].name.ends_with(".xlsx"));
    assert_eq!(
        detect_magic_format(Path::new(&out[0].path)).unwrap(),
        DetectedFormat::Xlsx
    );
}

#[cfg(windows)]
#[test]
fn converts_pdf_to_exact_visual_docx() {
    let ws = TempWorkspace::new().unwrap();
    let pdf = ws.file_path("overlap_demo.pdf");
    let mut doc = lopdf::Document::with_version("1.7");
    let pages_id = doc.new_object_id();
    let font_id = doc.add_object(lopdf::dictionary! {
        "Type" => "Font",
        "Subtype" => "Type1",
        "BaseFont" => "Helvetica",
    });
    let resources_id = doc.add_object(lopdf::dictionary! {
        "Font" => lopdf::dictionary! { "F1" => font_id },
    });
    let content_id = doc.add_object(lopdf::Stream::new(
        lopdf::dictionary! {},
        b"BT /F1 18 Tf 72 720 Td (Exact Visual Layout Test) Tj ET".to_vec(),
    ));
    let page_id = doc.add_object(lopdf::dictionary! {
        "Type" => "Page",
        "Parent" => pages_id,
        "MediaBox" => vec![0.into(), 0.into(), 595.into(), 842.into()],
        "Resources" => resources_id,
        "Contents" => content_id,
    });
    doc.objects.insert(
        pages_id,
        lopdf::Object::Dictionary(lopdf::dictionary! {
            "Type" => "Pages",
            "Kids" => vec![page_id.into()],
            "Count" => 1,
        }),
    );
    let catalog_id = doc.add_object(lopdf::dictionary! {
        "Type" => "Catalog",
        "Pages" => pages_id,
    });
    doc.trailer.set("Root", catalog_id);
    doc.save(&pdf).unwrap();

    let cancel = CancellationToken::new();
    let rep = noop_reporter();
    let (out, warnings) = pdf_to_word(
        &[pdf],
        Some(ws.path()),
        &JobOptions {
            pdf_to_word_mode: Some("exact".to_string()),
            ..Default::default()
        },
        &cancel,
        &rep,
    )
    .unwrap();
    assert_eq!(out.len(), 1);
    assert!(warnings.is_empty(), "Unexpected warnings: {warnings:?}");
    assert_eq!(
        detect_magic_format(Path::new(&out[0].path)).unwrap(),
        DetectedFormat::Docx
    );
    let file = std::fs::File::open(&out[0].path).unwrap();
    let mut zip = zip::ZipArchive::new(file).unwrap();
    assert!(zip.by_name("word/media/page1.png").is_ok());
    assert!(zip.by_name("word/document.xml").is_ok());
}
