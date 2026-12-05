pub mod batch;
pub mod errors;
pub mod files;
pub mod jobs;
pub mod magic;

pub use batch::{list_matching_files_in_folder, validate_output_dir, MAX_BATCH_FOLDER_FILES};

pub use errors::{ConversionError, ConversionResult};
pub use files::{
    cleanup_stale_workspaces, detect_magic_format, finalize_output, inspect_file,
    sanitize_filename, unique_output_path, DetectedFormat, FileInfo, TempWorkspace,
};
pub use jobs::{
    parse_page_ranges, CancellationToken, CompressionLevel, FileToolOptions, ImageEditOptions,
    ImageTargetFormat, JobEvent, JobOptions, JobRequest, JobResult, JobState, MediaOptions,
    OcrOutputMode, OutputArtifact, PageInstruction, PageNumberFormat, PageNumberPosition,
    PageOrientation, PdfPageSize, ProgressReporter, SplitMode, ToolId, WatermarkPosition,
};

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    #[test]
    fn rejects_empty_and_missing_files() {
        let ws = TempWorkspace::new().unwrap();
        let empty = ws.file_path("empty.pdf");
        fs::write(&empty, b"").unwrap();
        assert!(matches!(
            inspect_file(&empty),
            Err(ConversionError::MalformedFile { .. })
        ));

        let missing = ws.file_path("does_not_exist.png");
        assert!(matches!(
            inspect_file(&missing),
            Err(ConversionError::FileNotFound(_))
        ));
    }

    #[test]
    fn detects_spoofed_extension_via_magic_bytes() {
        let ws = TempWorkspace::new().unwrap();
        let fake_pdf = ws.file_path("fake.pdf");
        fs::write(&fake_pdf, b"This is plain text, not a PDF").unwrap();
        let info = inspect_file(&fake_pdf).unwrap();
        assert_eq!(info.format, DetectedFormat::Unknown);
        assert!(!info.warnings.is_empty());
    }

    #[test]
    fn unique_output_path_never_overwrites_and_preserves_unicode() {
        let ws = TempWorkspace::new().unwrap();
        let first = unique_output_path(ws.path(), "résumé_日本語", "pdf");
        assert!(first.to_string_lossy().contains("résumé_日本語.pdf"));
        fs::write(&first, b"v1").unwrap();

        let second = unique_output_path(ws.path(), "résumé_日本語", "pdf");
        assert!(second.to_string_lossy().ends_with("résumé_日本語 (1).pdf"));
        fs::write(&second, b"v2").unwrap();

        let third = unique_output_path(ws.path(), "résumé_日本語", "pdf");
        assert!(third.to_string_lossy().ends_with("résumé_日本語 (2).pdf"));
    }

    #[test]
    fn temp_workspace_cleans_up_on_drop() {
        let dir_path;
        {
            let ws = TempWorkspace::new().unwrap();
            dir_path = ws.path().to_path_buf();
            fs::write(ws.file_path("scratch.tmp"), b"abc").unwrap();
            assert!(dir_path.exists());
        }
        assert!(!dir_path.exists());
    }

    #[test]
    fn parses_valid_and_rejects_invalid_page_ranges() {
        let parsed = parse_page_ranges("1-3, 5, 7-8", 10).unwrap();
        assert_eq!(parsed, vec![vec![1, 2, 3], vec![5], vec![7, 8]]);

        assert!(parse_page_ranges("", 10).is_err());
        assert!(parse_page_ranges("0-2", 10).is_err());
        assert!(parse_page_ranges("5-2", 10).is_err());
        assert!(parse_page_ranges("1-12", 10).is_err());
        assert!(parse_page_ranges("abc", 10).is_err());
    }
}
