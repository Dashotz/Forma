use crate::common::validate_pdf_output;
use conversion_core::{
    finalize_output, inspect_file, unique_output_path, CancellationToken, ConversionError,
    ConversionResult, JobOptions, JobState, OutputArtifact, PageOrientation, PdfPageSize,
    ProgressReporter, TempWorkspace,
};
use conversion_images::{flatten_to_rgb, load_image_oriented};
use image::codecs::jpeg::JpegEncoder;
use lopdf::content::{Content, Operation};
use lopdf::{dictionary, Document, Object, Stream};
use std::path::{Path, PathBuf};
pub fn images_to_pdf(
    input_paths: &[PathBuf],
    output_dir: Option<&Path>,
    options: &JobOptions,
    cancel: &CancellationToken,
    report: &ProgressReporter,
) -> ConversionResult<(Vec<OutputArtifact>, Vec<String>)> {
    if input_paths.is_empty() {
        return Err(ConversionError::InvalidOptions(
            "Select at least 1 image to create a PDF.".to_string(),
        ));
    }

    let page_size = options.page_size.unwrap_or(PdfPageSize::A4);
    let orientation = options.orientation.unwrap_or(PageOrientation::Auto);
    let margin_pt = (options.margin_mm.unwrap_or(10.0).clamp(0.0, 50.0)) * 2.83465; // mm to PDF points
    let quality = options.quality.unwrap_or(90).clamp(50, 100);

    report(
        JobState::Inspecting,
        5,
        format!("Inspecting {} image(s)...", input_paths.len()),
    );

    let mut doc = Document::with_version("1.5");
    let pages_id = doc.new_object_id();
    let mut page_ids = Vec::with_capacity(input_paths.len());
    let total = input_paths.len();

    for (idx, path) in input_paths.iter().enumerate() {
        if cancel.is_cancelled() {
            return Err(ConversionError::Cancelled);
        }
        let info = inspect_file(path)?;
        if !info.format.is_image() {
            return Err(ConversionError::UnsupportedFormat {
                file_name: info.name,
                detected: info.format.as_str().to_string(),
            });
        }

        let pct = 10 + ((idx * 70) / total) as u8;
        report(
            JobState::Processing,
            pct,
            format!("Embedding {} ({}/{total})...", info.name, idx + 1),
        );

        let img = load_image_oriented(path)?;
        let rgb = flatten_to_rgb(&img, [255, 255, 255]);
        let (img_w, img_h) = rgb.dimensions();

        // Encode as baseline JPEG stream for compact, universally readable PDF XObject
        let mut jpeg_bytes = Vec::new();
        {
            let mut encoder = JpegEncoder::new_with_quality(&mut jpeg_bytes, quality);
            encoder
                .encode_image(&rgb)
                .map_err(|e| ConversionError::EngineError(format!("Failed encoding image: {e}")))?;
        }

        // Compute page dimensions in PDF points (72 pt = 1 inch)
        let (page_w, page_h) = match page_size {
            PdfPageSize::Fit => (img_w as f32 * 0.75, img_h as f32 * 0.75),
            PdfPageSize::A4 => {
                let (w, h) = (595.28f32, 841.89f32);
                match orientation {
                    PageOrientation::Portrait => (w, h),
                    PageOrientation::Landscape => (h, w),
                    PageOrientation::Auto => {
                        if img_w > img_h {
                            (h, w)
                        } else {
                            (w, h)
                        }
                    }
                }
            }
            PdfPageSize::Letter => {
                let (w, h) = (612.0f32, 792.0f32);
                match orientation {
                    PageOrientation::Portrait => (w, h),
                    PageOrientation::Landscape => (h, w),
                    PageOrientation::Auto => {
                        if img_w > img_h {
                            (h, w)
                        } else {
                            (w, h)
                        }
                    }
                }
            }
        };

        let margin = if page_size == PdfPageSize::Fit {
            0.0
        } else {
            margin_pt.min(page_w * 0.25).min(page_h * 0.25)
        };
        let avail_w = (page_w - 2.0 * margin).max(1.0);
        let avail_h = (page_h - 2.0 * margin).max(1.0);

        let scale = (avail_w / img_w as f32).min(avail_h / img_h as f32);
        let draw_w = img_w as f32 * scale;
        let draw_h = img_h as f32 * scale;
        let x = (page_w - draw_w) / 2.0;
        let y = (page_h - draw_h) / 2.0;

        let image_stream = Stream::new(
            dictionary! {
                "Type" => "XObject",
                "Subtype" => "Image",
                "Width" => img_w as i64,
                "Height" => img_h as i64,
                "ColorSpace" => "DeviceRGB",
                "BitsPerComponent" => 8,
                "Filter" => "DCTDecode",
            },
            jpeg_bytes,
        );
        let image_id = doc.add_object(image_stream);

        let content = Content {
            operations: vec![
                Operation::new("q", vec![]),
                Operation::new(
                    "cm",
                    vec![
                        draw_w.into(),
                        0.into(),
                        0.into(),
                        draw_h.into(),
                        x.into(),
                        y.into(),
                    ],
                ),
                Operation::new("Do", vec![Object::Name(b"Im0".to_vec())]),
                Operation::new("Q", vec![]),
            ],
        };
        let content_id = doc.add_object(Stream::new(
            dictionary! {},
            content.encode().unwrap_or_default(),
        ));

        let resources_id = doc.add_object(dictionary! {
            "XObject" => dictionary! {
                "Im0" => image_id,
            },
        });

        let page_id = doc.add_object(dictionary! {
            "Type" => "Page",
            "Parent" => pages_id,
            "MediaBox" => vec![0.into(), 0.into(), page_w.into(), page_h.into()],
            "Resources" => resources_id,
            "Contents" => content_id,
        });
        page_ids.push(page_id);
    }

    let pages_dict = dictionary! {
        "Type" => "Pages",
        "Kids" => page_ids.iter().map(|&id| Object::Reference(id)).collect::<Vec<_>>(),
        "Count" => page_ids.len() as i64,
    };
    doc.objects.insert(pages_id, Object::Dictionary(pages_dict));

    let catalog_id = doc.add_object(dictionary! {
        "Type" => "Catalog",
        "Pages" => pages_id,
    });
    doc.trailer.set("Root", catalog_id);

    let workspace = TempWorkspace::new()?;
    let temp_out = workspace.file_path("images.pdf");
    doc.save(&temp_out)
        .map_err(|e| ConversionError::EngineError(format!("Failed to write PDF: {e}")))?;

    report(
        JobState::Finalizing,
        90,
        "Validating generated PDF...".to_string(),
    );
    validate_pdf_output(&temp_out)?;

    let dest_dir = output_dir
        .map(Path::to_path_buf)
        .or_else(|| input_paths[0].parent().map(Path::to_path_buf))
        .unwrap_or_else(|| PathBuf::from("."));
    let default_stem = if input_paths.len() == 1 {
        input_paths[0]
            .file_stem()
            .map(|s| s.to_string_lossy().to_string())
            .unwrap_or_else(|| "images".to_string())
    } else {
        "images_combined".to_string()
    };
    let stem = options
        .output_name
        .as_deref()
        .filter(|s| !s.trim().is_empty())
        .unwrap_or(&default_stem);
    let dest_path = unique_output_path(&dest_dir, stem, "pdf");

    let size_bytes = finalize_output(&temp_out, &dest_path)?;
    Ok((
        vec![OutputArtifact {
            name: dest_path
                .file_name()
                .map(|n| n.to_string_lossy().to_string())
                .unwrap_or_default(),
            path: dest_path.to_string_lossy().to_string(),
            size_bytes,
        }],
        Vec::new(),
    ))
}
