use crate::ooxml::{extract_pages_text, xml_escape};
use crate::pptx_templates::{
    app_props_xml, CORE_PROPS_XML, PRES_PROPS_XML, ROOT_RELS_XML, SLIDE_LAYOUT_RELS_XML,
    SLIDE_LAYOUT_XML, SLIDE_MASTER_RELS_XML, SLIDE_MASTER_XML, TABLE_STYLES_XML, THEME_XML,
    VIEW_PROPS_XML,
};
use conversion_core::{
    detect_magic_format, finalize_output, inspect_file, unique_output_path, CancellationToken,
    ConversionError, ConversionResult, DetectedFormat, JobOptions, JobState, OutputArtifact,
    ProgressReporter, TempWorkspace,
};
use std::fs::File;
use std::io::Write;
use std::path::{Path, PathBuf};
use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipWriter};

const SLIDE_W_LANDSCAPE_EMU: u64 = 12_192_000; // 13.333 in (16:9 widescreen)
const SLIDE_H_LANDSCAPE_EMU: u64 = 6_858_000; // 7.5 in
const SLIDE_W_PORTRAIT_EMU: u64 = 6_858_000; // 7.5 in
const SLIDE_H_PORTRAIT_EMU: u64 = 9_144_000; // 10.0 in

enum SlideContent {
    Image {
        png_bytes: Vec<u8>,
        px_w: u32,
        px_h: u32,
    },
    Text(String),
}

fn png_dimensions(bytes: &[u8]) -> Option<(u32, u32)> {
    if bytes.len() < 24 || &bytes[0..8] != b"\x89PNG\r\n\x1a\n" {
        return None;
    }
    let w = u32::from_be_bytes([bytes[16], bytes[17], bytes[18], bytes[19]]);
    let h = u32::from_be_bytes([bytes[20], bytes[21], bytes[22], bytes[23]]);
    if w == 0 || h == 0 {
        None
    } else {
        Some((w, h))
    }
}

fn fit_rect_emu(img_w: u32, img_h: u32, slide_w: u64, slide_h: u64) -> (u64, u64, u64, u64) {
    let scale_x = slide_w as f64 / img_w.max(1) as f64;
    let scale_y = slide_h as f64 / img_h.max(1) as f64;
    let scale = scale_x.min(scale_y);
    let cx = ((img_w as f64) * scale).round().clamp(1.0, slide_w as f64) as u64;
    let cy = ((img_h as f64) * scale).round().clamp(1.0, slide_h as f64) as u64;
    let x = (slide_w.saturating_sub(cx)) / 2;
    let y = (slide_h.saturating_sub(cy)) / 2;
    (x, y, cx, cy)
}

fn build_content_types(slide_count: usize) -> String {
    let mut overrides = String::new();
    for i in 1..=slide_count {
        overrides.push_str(&format!(
            r#"<Override PartName="/ppt/slides/slide{i}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>"#
        ));
    }
    format!(
        r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Default Extension="png" ContentType="image/png"/>
  <Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>
  <Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>
  <Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>
  <Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>
  <Override PartName="/ppt/presProps.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presProps+xml"/>
  <Override PartName="/ppt/viewProps.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.viewProps+xml"/>
  <Override PartName="/ppt/tableStyles.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.tableStyles+xml"/>
  <Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
  <Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>
  {overrides}
</Types>"#
    )
}

fn build_presentation_xml(slide_count: usize, slide_w: u64, slide_h: u64) -> String {
    let mut sld_ids = String::new();
    for i in 1..=slide_count {
        // rId1=slideMaster, rId2=presProps, rId3=viewProps, rId4=tableStyles, slides start at rId5
        sld_ids.push_str(&format!(
            r#"<p:sldId id="{}" r:id="rId{}"/>"#,
            255 + i,
            i + 4
        ));
    }
    format!(
        r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" saveSubsetFonts="1">
  <p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>
  <p:sldIdLst>{sld_ids}</p:sldIdLst>
  <p:sldSz cx="{slide_w}" cy="{slide_h}"/>
  <p:notesSz cx="6858000" cy="9144000"/>
  <p:defaultTextStyle><a:defPPr><a:defRPr lang="en-US"/></a:defPPr></p:defaultTextStyle>
</p:presentation>"#
    )
}

fn build_presentation_rels(slide_count: usize) -> String {
    let mut slide_rels = String::new();
    for i in 1..=slide_count {
        slide_rels.push_str(&format!(
            r#"<Relationship Id="rId{}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide{i}.xml"/>"#,
            i + 4
        ));
    }
    format!(
        r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/presProps" Target="presProps.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/viewProps" Target="viewProps.xml"/>
  <Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/tableStyles" Target="tableStyles.xml"/>
  {slide_rels}
</Relationships>"#
    )
}

fn build_image_slide_xml(x: u64, y: u64, cx: u64, cy: u64, idx: usize) -> String {
    format!(
        r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld>
    <p:spTree>
      <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
      <p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>
      <p:pic>
        <p:nvPicPr><p:cNvPr id="2" name="Page {idx}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr>
        <p:blipFill><a:blip r:embed="rId2"/><a:stretch><a:fillRect/></a:stretch></p:blipFill>
        <p:spPr><a:xfrm><a:off x="{x}" y="{y}"/><a:ext cx="{cx}" cy="{cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>
      </p:pic>
    </p:spTree>
  </p:cSld>
  <p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>
</p:sld>"#
    )
}

fn build_text_slide_xml(text: &str, slide_w: u64, slide_h: u64, idx: usize) -> String {
    let margin = 457_200u64; // 0.5 in
    let box_w = slide_w.saturating_sub(margin * 2);
    let box_h = slide_h.saturating_sub(margin * 2);
    let mut paragraphs = String::new();
    for line in text.lines() {
        let trimmed = line.trim();
        if trimmed.is_empty() {
            continue;
        }
        paragraphs.push_str(&format!(
            r#"<a:p><a:r><a:rPr lang="en-US" sz="1600"/><a:t>{}</a:t></a:r></a:p>"#,
            xml_escape(trimmed)
        ));
    }
    if paragraphs.is_empty() {
        paragraphs.push_str(&format!(
            r#"<a:p><a:r><a:rPr lang="en-US" sz="1400"/><a:t>Page {idx} (no extractable text)</a:t></a:r></a:p>"#
        ));
    }
    format!(
        r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld>
    <p:spTree>
      <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
      <p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>
      <p:sp>
        <p:nvSpPr><p:cNvPr id="2" name="Page {idx} Text"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr>
        <p:spPr><a:xfrm><a:off x="{margin}" y="{margin}"/><a:ext cx="{box_w}" cy="{box_h}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>
        <p:txBody><a:bodyPr wrap="square"/><a:lstStyle/>{paragraphs}</p:txBody>
      </p:sp>
    </p:spTree>
  </p:cSld>
  <p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>
</p:sld>"#
    )
}

fn write_zip_xml(
    zip: &mut ZipWriter<File>,
    opts: SimpleFileOptions,
    name: &str,
    content: &str,
) -> ConversionResult<()> {
    zip.start_file(name, opts)
        .map_err(|e| ConversionError::EngineError(e.to_string()))?;
    zip.write_all(content.as_bytes())?;
    Ok(())
}

fn write_pptx(path: &Path, slides: &[SlideContent]) -> ConversionResult<()> {
    let (slide_w, slide_h) = match slides.first() {
        Some(SlideContent::Image { px_w, px_h, .. }) if px_h > px_w => {
            (SLIDE_W_PORTRAIT_EMU, SLIDE_H_PORTRAIT_EMU)
        }
        _ => (SLIDE_W_LANDSCAPE_EMU, SLIDE_H_LANDSCAPE_EMU),
    };

    let file = File::create(path)?;
    let mut zip = ZipWriter::new(file);
    let opts = SimpleFileOptions::default().compression_method(CompressionMethod::Deflated);
    let stored = SimpleFileOptions::default().compression_method(CompressionMethod::Stored);

    write_zip_xml(
        &mut zip,
        opts,
        "[Content_Types].xml",
        &build_content_types(slides.len()),
    )?;
    write_zip_xml(&mut zip, opts, "_rels/.rels", ROOT_RELS_XML)?;
    write_zip_xml(&mut zip, opts, "docProps/core.xml", CORE_PROPS_XML)?;
    write_zip_xml(
        &mut zip,
        opts,
        "docProps/app.xml",
        &app_props_xml(slides.len()),
    )?;
    write_zip_xml(
        &mut zip,
        opts,
        "ppt/presentation.xml",
        &build_presentation_xml(slides.len(), slide_w, slide_h),
    )?;
    write_zip_xml(
        &mut zip,
        opts,
        "ppt/_rels/presentation.xml.rels",
        &build_presentation_rels(slides.len()),
    )?;
    write_zip_xml(&mut zip, opts, "ppt/presProps.xml", PRES_PROPS_XML)?;
    write_zip_xml(&mut zip, opts, "ppt/viewProps.xml", VIEW_PROPS_XML)?;
    write_zip_xml(&mut zip, opts, "ppt/tableStyles.xml", TABLE_STYLES_XML)?;
    write_zip_xml(&mut zip, opts, "ppt/theme/theme1.xml", THEME_XML)?;
    write_zip_xml(
        &mut zip,
        opts,
        "ppt/slideMasters/slideMaster1.xml",
        SLIDE_MASTER_XML,
    )?;
    write_zip_xml(
        &mut zip,
        opts,
        "ppt/slideMasters/_rels/slideMaster1.xml.rels",
        SLIDE_MASTER_RELS_XML,
    )?;
    write_zip_xml(
        &mut zip,
        opts,
        "ppt/slideLayouts/slideLayout1.xml",
        SLIDE_LAYOUT_XML,
    )?;
    write_zip_xml(
        &mut zip,
        opts,
        "ppt/slideLayouts/_rels/slideLayout1.xml.rels",
        SLIDE_LAYOUT_RELS_XML,
    )?;

    for (idx, slide) in slides.iter().enumerate() {
        let num = idx + 1;
        match slide {
            SlideContent::Image {
                png_bytes,
                px_w,
                px_h,
            } => {
                let (x, y, cx, cy) = fit_rect_emu(*px_w, *px_h, slide_w, slide_h);
                write_zip_xml(
                    &mut zip,
                    opts,
                    &format!("ppt/slides/slide{num}.xml"),
                    &build_image_slide_xml(x, y, cx, cy, num),
                )?;
                write_zip_xml(
                    &mut zip,
                    opts,
                    &format!("ppt/slides/_rels/slide{num}.xml.rels"),
                    &format!(
                        r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/image{num}.png"/>
</Relationships>"#
                    ),
                )?;
                zip.start_file(format!("ppt/media/image{num}.png"), stored)
                    .map_err(|e| ConversionError::EngineError(e.to_string()))?;
                zip.write_all(png_bytes)?;
            }
            SlideContent::Text(text) => {
                write_zip_xml(
                    &mut zip,
                    opts,
                    &format!("ppt/slides/slide{num}.xml"),
                    &build_text_slide_xml(text, slide_w, slide_h, num),
                )?;
                write_zip_xml(
                    &mut zip,
                    opts,
                    &format!("ppt/slides/_rels/slide{num}.xml.rels"),
                    r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>
</Relationships>"#,
                )?;
            }
        }
    }

    zip.finish()
        .map_err(|e| ConversionError::EngineError(format!("Failed finalizing .pptx: {e}")))?;
    Ok(())
}

/// Convert PDF documents into PowerPoint (.pptx) presentations offline.
pub fn pdf_to_pptx(
    input_paths: &[PathBuf],
    output_dir: Option<&Path>,
    _options: &JobOptions,
    cancel: &CancellationToken,
    report: &ProgressReporter,
) -> ConversionResult<(Vec<OutputArtifact>, Vec<String>)> {
    if input_paths.is_empty() {
        return Err(ConversionError::InvalidOptions(
            "Select at least 1 PDF file to convert to PowerPoint.".to_string(),
        ));
    }

    let workspace = TempWorkspace::new()?;
    let mut outputs = Vec::with_capacity(input_paths.len());
    let mut warnings = Vec::new();
    let total = input_paths.len();

    for (idx, src_path) in input_paths.iter().enumerate() {
        if cancel.is_cancelled() {
            return Err(ConversionError::Cancelled);
        }
        let info = inspect_file(src_path)?;
        if info.format != DetectedFormat::Pdf {
            return Err(ConversionError::UnsupportedFormat {
                file_name: info.name,
                detected: info.format.as_str().to_string(),
            });
        }
        if info.is_encrypted {
            return Err(ConversionError::EncryptedPdf(info.name));
        }

        let page_count = info.page_count.unwrap_or(0) as usize;
        if page_count == 0 {
            return Err(ConversionError::MalformedFile {
                file_name: info.name,
                reason: "PDF contains 0 pages.".to_string(),
            });
        }

        report(
            JobState::Inspecting,
            10 + ((idx * 15) / total) as u8,
            format!("Preparing {} ({page_count} pages)...", info.name),
        );

        let mut slides: Vec<SlideContent> = Vec::with_capacity(page_count);
        let mut used_text_fallback = false;
        let mut fallback_pages: Option<Vec<String>> = None;

        for p in 1..=page_count {
            if cancel.is_cancelled() {
                return Err(ConversionError::Cancelled);
            }
            let pct = 20 + (((idx * page_count + p) * 65) / (total * page_count).max(1)) as u8;
            report(
                JobState::Processing,
                pct.min(85),
                format!("Building slide {p} of {page_count}..."),
            );

            match conversion_pdf::create_pdf_page_thumbnail_png_bytes(src_path, p as u32, 1600) {
                Ok(png_bytes) => {
                    if let Some((px_w, px_h)) = png_dimensions(&png_bytes) {
                        slides.push(SlideContent::Image {
                            png_bytes,
                            px_w,
                            px_h,
                        });
                        continue;
                    }
                }
                Err(_) => {
                    used_text_fallback = true;
                }
            }

            if fallback_pages.is_none() {
                fallback_pages = extract_pages_text(src_path).ok().map(|(pages, _)| pages);
            }
            let text = fallback_pages
                .as_ref()
                .and_then(|pages| pages.get(p - 1))
                .cloned()
                .unwrap_or_default();
            slides.push(SlideContent::Text(text));
        }

        if used_text_fallback {
            warnings.push(format!(
                "'{}': Converted using text-slide fallback (page rasterizer unavailable).",
                info.name
            ));
        }

        let temp_out = workspace.file_path(&format!("deck-{idx}.pptx"));
        write_pptx(&temp_out, &slides)?;

        report(
            JobState::Finalizing,
            90,
            "Validating generated PowerPoint presentation...".to_string(),
        );
        if detect_magic_format(&temp_out)? != DetectedFormat::Pptx {
            return Err(ConversionError::OutputValidationFailed(
                "Generated .pptx failed OOXML validation.".to_string(),
            ));
        }

        let dest_dir = output_dir
            .map(Path::to_path_buf)
            .or_else(|| src_path.parent().map(Path::to_path_buf))
            .unwrap_or_else(|| PathBuf::from("."));
        let stem = src_path
            .file_stem()
            .map(|s| s.to_string_lossy().to_string())
            .unwrap_or_else(|| "presentation".to_string());
        let dest_path = unique_output_path(&dest_dir, &stem, "pptx");
        let size_bytes = finalize_output(&temp_out, &dest_path)?;

        outputs.push(OutputArtifact {
            name: dest_path
                .file_name()
                .map(|n| n.to_string_lossy().to_string())
                .unwrap_or_default(),
            path: dest_path.to_string_lossy().to_string(),
            size_bytes,
        });
    }

    Ok((outputs, warnings))
}
