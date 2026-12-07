use conversion_core::{
    CancellationToken, ConversionError, ConversionResult, ImageTargetFormat, JobOptions, JobState,
    ProgressReporter, TempWorkspace,
};
use std::fs::{self, File};
use std::io::Write;
use std::path::Path;
use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipWriter};

fn read_png_dimensions(bytes: &[u8]) -> (u32, u32) {
    if bytes.len() >= 24 && &bytes[0..8] == b"\x89PNG\r\n\x1a\n" {
        let w = u32::from_be_bytes([bytes[16], bytes[17], bytes[18], bytes[19]]);
        let h = u32::from_be_bytes([bytes[20], bytes[21], bytes[22], bytes[23]]);
        if w > 0 && h > 0 {
            return (w, h);
        }
    }
    (1654, 2339) // A4 @ 200 DPI fallback
}

/// Renders each PDF page at 200 DPI PNG and embeds it full-bleed inside a valid OOXML `.docx`.
/// Guarantees 0% text/photo/seal overlap shift on complex or heavily designed PDFs.
pub(crate) fn write_visual_docx_from_pdf(
    src_pdf: &Path,
    dest_docx: &Path,
    cancel: &CancellationToken,
    report: &ProgressReporter,
) -> ConversionResult<()> {
    let render_ws = TempWorkspace::new()?;
    let render_opts = JobOptions {
        target_format: Some(ImageTargetFormat::Png),
        dpi: Some(200),
        ..Default::default()
    };
    report(
        JobState::Processing,
        30,
        "Rendering pixel-exact PDF pages (200 DPI)...".to_string(),
    );
    let (rendered_pages, _) = conversion_pdf::pdf_to_images(
        &[src_pdf.to_path_buf()],
        Some(render_ws.path()),
        &render_opts,
        cancel,
        report,
    )?;
    if rendered_pages.is_empty() {
        return Err(ConversionError::EngineError(
            "PDF renderer produced no pages for Exact Visual Layout mode.".to_string(),
        ));
    }

    report(
        JobState::Processing,
        75,
        format!(
            "Packaging {} visual page(s) into Word (.docx)...",
            rendered_pages.len()
        ),
    );

    let file = File::create(dest_docx)?;
    let mut zip = ZipWriter::new(file);
    let deflate = SimpleFileOptions::default().compression_method(CompressionMethod::Deflated);
    let stored = SimpleFileOptions::default().compression_method(CompressionMethod::Stored);

    let content_types = r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Default Extension="png" ContentType="image/png"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>"#;
    zip.start_file("[Content_Types].xml", deflate)
        .map_err(|e| ConversionError::EngineError(e.to_string()))?;
    zip.write_all(content_types.as_bytes())?;

    let root_rels = r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>"#;
    zip.start_file("_rels/.rels", deflate)
        .map_err(|e| ConversionError::EngineError(e.to_string()))?;
    zip.write_all(root_rels.as_bytes())?;

    let mut rels_xml = String::from(
        r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">"#,
    );
    let mut body_xml = String::new();
    let mut last_sect_xml = String::new();
    let page_count = rendered_pages.len();

    for (idx, page) in rendered_pages.iter().enumerate() {
        if cancel.is_cancelled() {
            return Err(ConversionError::Cancelled);
        }
        let img_bytes = fs::read(&page.path)?;
        let (pw, ph) = read_png_dimensions(&img_bytes);
        let landscape = pw > ph;
        // Exact original PDF page dimensions: rendered at 200 DPI (1 in = 200 px = 1440 twips -> 7.2 twips/px),
        // clamped to OOXML Word's 22-inch (31680 twips) page limit so Letter/Legal/Folio/A4/slides match 1:1.
        let pg_w_twips = (((pw as f64) * 7.2).round() as u32).clamp(1440, 31680);
        let pg_h_twips = (((ph as f64) * 7.2).round() as u32).clamp(1440, 31680);
        let orient_attr = if landscape {
            r#" w:orient="landscape""#
        } else {
            ""
        };
        let sect_xml = format!(
            r#"<w:sectPr><w:pgSz w:w="{pg_w_twips}" w:h="{pg_h_twips}"{orient_attr}/><w:pgMar w:top="0" w:right="0" w:bottom="0" w:left="0" w:header="0" w:footer="0" w:gutter="0"/></w:sectPr>"#
        );

        let max_cx: u64 = (pg_w_twips as u64) * 635;
        // Leave a 140-twip (~7pt) vertical safety buffer so Word's inline paragraph box never spills a blank page
        let max_cy: u64 = (pg_h_twips.saturating_sub(140) as u64) * 635;

        let media_name = format!("media/page{}.png", idx + 1);
        let rid = format!("rId{}", idx + 1);

        zip.start_file(format!("word/{media_name}"), stored)
            .map_err(|e| ConversionError::EngineError(e.to_string()))?;
        zip.write_all(&img_bytes)?;

        rels_xml.push_str(&format!(
            r#"<Relationship Id="{rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="{media_name}"/>"#
        ));

        // Fit image proportionally inside full page bounds
        let scale_w = max_cx as f64 / pw as f64;
        let scale_h = max_cy as f64 / ph as f64;
        let scale = scale_w.min(scale_h);
        let cx = ((pw as f64) * scale).round() as u64;
        let cy = ((ph as f64) * scale).round() as u64;
        let doc_pr_id = idx + 1;

        // Per-page <w:sectPr> on pages 1..N-1 handles both page breaks and mixed portrait/landscape
        // without injecting extra trailing break paragraphs that create blank pages in Word.
        let ppr_sect = if idx + 1 < page_count {
            sect_xml.as_str()
        } else {
            last_sect_xml = sect_xml.clone();
            ""
        };

        body_xml.push_str(&format!(
            r#"<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/><w:jc w:val="center"/>{ppr_sect}</w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><wp:extent cx="{cx}" cy="{cy}"/><wp:docPr id="{doc_pr_id}" name="Page {doc_pr_id}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="{doc_pr_id}" name="page{doc_pr_id}.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="{rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="{cx}" cy="{cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>"#
        ));
    }

    rels_xml.push_str("</Relationships>");
    zip.start_file("word/_rels/document.xml.rels", deflate)
        .map_err(|e| ConversionError::EngineError(e.to_string()))?;
    zip.write_all(rels_xml.as_bytes())?;

    let document_xml = format!(
        r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <w:body>
    {body_xml}
    {last_sect_xml}
  </w:body>
</w:document>"#
    );
    zip.start_file("word/document.xml", deflate)
        .map_err(|e| ConversionError::EngineError(e.to_string()))?;
    zip.write_all(document_xml.as_bytes())?;

    zip.finish()
        .map_err(|e| ConversionError::EngineError(e.to_string()))?;
    Ok(())
}
