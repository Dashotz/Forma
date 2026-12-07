use conversion_core::{
    finalize_output, inspect_file, unique_output_path, ConversionError, ConversionResult,
    DetectedFormat, OutputArtifact, TempWorkspace,
};
use std::fs::File;
use std::io::{Read, Write};
use std::path::Path;
use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipArchive, ZipWriter};

const CLEAN_CORE_XML: &str = r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <dc:creator></dc:creator>
  <cp:lastModifiedBy></cp:lastModifiedBy>
</cp:coreProperties>"#;

const CLEAN_APP_XML: &str = r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties">
  <Application></Application>
  <Company></Company>
</Properties>"#;

/// Strips author, company, title, comments, and revision metadata from OOXML Office files
/// (`.docx`, `.xlsx`, `.pptx`) 100% offline without modifying document content.
pub fn strip_office_metadata(src_path: &Path) -> ConversionResult<OutputArtifact> {
    let info = inspect_file(src_path)?;
    let ext = match info.format {
        DetectedFormat::Docx => "docx",
        DetectedFormat::Xlsx => "xlsx",
        DetectedFormat::Pptx => "pptx",
        _ => {
            return Err(ConversionError::UnsupportedFormat {
                file_name: info.name,
                detected: info.format.as_str().to_string(),
            });
        }
    };

    let src_file = File::open(src_path)?;
    let mut archive = ZipArchive::new(src_file).map_err(|e| ConversionError::MalformedFile {
        file_name: info.name.clone(),
        reason: format!("Invalid Office archive: {e}"),
    })?;

    let ws = TempWorkspace::new()?;
    let tmp = ws.file_path(&format!("clean.{ext}"));
    {
        let out_file = File::create(&tmp)?;
        let mut writer = ZipWriter::new(out_file);
        let deflate = SimpleFileOptions::default().compression_method(CompressionMethod::Deflated);

        for i in 0..archive.len() {
            let mut entry = archive
                .by_index(i)
                .map_err(|e| ConversionError::EngineError(e.to_string()))?;
            let name = entry.name().to_string();
            let lower = name.to_ascii_lowercase();

            if lower == "docprops/core.xml" {
                writer
                    .start_file(&name, deflate)
                    .map_err(|e| ConversionError::EngineError(e.to_string()))?;
                writer.write_all(CLEAN_CORE_XML.as_bytes())?;
            } else if lower == "docprops/app.xml" {
                writer
                    .start_file(&name, deflate)
                    .map_err(|e| ConversionError::EngineError(e.to_string()))?;
                writer.write_all(CLEAN_APP_XML.as_bytes())?;
            } else if lower.starts_with("docprops/custom.xml") {
                // Drop custom properties completely
                continue;
            } else {
                let opts = SimpleFileOptions::default().compression_method(entry.compression());
                writer
                    .start_file(&name, opts)
                    .map_err(|e| ConversionError::EngineError(e.to_string()))?;
                let mut buf = Vec::new();
                entry.read_to_end(&mut buf)?;
                writer.write_all(&buf)?;
            }
        }
        writer
            .finish()
            .map_err(|e| ConversionError::EngineError(e.to_string()))?;
    }

    let dest_dir = src_path.parent().unwrap_or_else(|| Path::new("."));
    let stem = src_path
        .file_stem()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| "document".to_string());
    let dest = unique_output_path(dest_dir, &format!("{stem}_no_metadata"), ext);
    let size_bytes = finalize_output(&tmp, &dest)?;
    Ok(OutputArtifact {
        name: dest
            .file_name()
            .unwrap_or_default()
            .to_string_lossy()
            .to_string(),
        path: dest.to_string_lossy().to_string(),
        size_bytes,
    })
}
