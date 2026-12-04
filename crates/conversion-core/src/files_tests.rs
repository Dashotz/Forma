use super::*;
use crate::jobs::parse_page_ranges;

#[test]
fn rejects_empty_and_missing_files() {
    let ws = TempWorkspace::new().unwrap();
    let missing = ws.file_path("does-not-exist.pdf");
    assert!(matches!(
        inspect_file(&missing),
        Err(ConversionError::FileNotFound(_))
    ));

    let empty = ws.file_path("empty.pdf");
    fs::write(&empty, b"").unwrap();
    assert!(matches!(
        inspect_file(&empty),
        Err(ConversionError::MalformedFile { .. })
    ));
}

#[test]
fn detects_spoofed_extension_by_magic_bytes() {
    let ws = TempWorkspace::new().unwrap();
    let fake_pdf = ws.file_path("spoofed.pdf");
    fs::write(&fake_pdf, b"Hello, I am plain text pretending to be a PDF").unwrap();
    let info = inspect_file(&fake_pdf).unwrap();
    assert_eq!(info.format, DetectedFormat::Unknown);
    assert!(!info.warnings.is_empty());
}

#[test]
fn detects_svg_and_csv_signatures() {
    let ws = TempWorkspace::new().unwrap();
    let svg = ws.file_path("icon.svg");
    fs::write(
        &svg,
        b"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"64\" height=\"64\"><rect width=\"64\" height=\"64\"/></svg>",
    )
    .unwrap();
    assert_eq!(inspect_file(&svg).unwrap().format, DetectedFormat::Svg);

    let csv = ws.file_path("data.csv");
    fs::write(&csv, b"Name,Qty\nWidget,10\n").unwrap();
    assert_eq!(inspect_file(&csv).unwrap().format, DetectedFormat::Csv);
}

#[test]
fn unique_output_path_never_overwrites_existing_files() {
    let ws = TempWorkspace::new().unwrap();
    let first = unique_output_path(ws.path(), "report", "pdf");
    assert_eq!(first.file_name().unwrap(), "report.pdf");
    fs::write(&first, b"v1").unwrap();

    let second = unique_output_path(ws.path(), "report", "pdf");
    assert_eq!(second.file_name().unwrap(), "report (1).pdf");
    fs::write(&second, b"v2").unwrap();

    let third = unique_output_path(ws.path(), "report", "pdf");
    assert_eq!(third.file_name().unwrap(), "report (2).pdf");
}

#[test]
fn sanitizes_illegal_filename_characters() {
    assert_eq!(sanitize_filename("my:file*name?.pdf"), "my_file_name_.pdf");
    assert_eq!(sanitize_filename("   ...  "), "forma-output");
}

#[test]
fn temp_workspace_cleans_up_on_drop() {
    let path = {
        let ws = TempWorkspace::new().unwrap();
        let p = ws.path().to_path_buf();
        fs::write(ws.file_path("scratch.tmp"), b"temp").unwrap();
        assert!(p.exists());
        p
    };
    assert!(!path.exists());
}

#[test]
fn page_range_parser_validates_bounds() {
    assert_eq!(
        parse_page_ranges("1-3, 5", 6).unwrap(),
        vec![vec![1, 2, 3], vec![5]]
    );
    assert!(parse_page_ranges("", 6).is_err());
    assert!(parse_page_ranges("0-2", 6).is_err());
    assert!(parse_page_ranges("4-2", 6).is_err());
    assert!(parse_page_ranges("1-9", 6).is_err());
    assert!(parse_page_ranges("abc", 6).is_err());
}
