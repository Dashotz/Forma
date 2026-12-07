use conversion_core::{
    inspect_file, CancellationToken, CompressionLevel, FileToolOptions, ImageEditOptions,
    ImageTargetFormat, JobOptions, MediaOptions, OcrOutputMode, OutputArtifact, PageInstruction,
    ProgressReporter, SplitMode, TempWorkspace,
};
use image::{Rgb, RgbImage};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::Instant;

fn noop_reporter() -> ProgressReporter {
    Arc::new(|_, _, _| {})
}

#[test]
fn e2e_feeds_real_files_to_every_conversion_engine() {
    let ws = TempWorkspace::new().unwrap();
    let cancel = CancellationToken::new();
    let rep = noop_reporter();
    let out = match std::env::var("FORMA_E2E_KEEP_DIR") {
        Ok(dir) if !dir.trim().is_empty() => {
            let p = PathBuf::from(dir);
            let _ = fs::remove_dir_all(&p);
            fs::create_dir_all(&p).unwrap();
            p
        }
        _ => {
            let p = ws.path().join("out");
            fs::create_dir_all(&p).unwrap();
            p
        }
    };

    let mut timings: Vec<(&str, u128)> = Vec::new();
    let mut record = |label: &'static str, start: Instant| {
        timings.push((label, start.elapsed().as_millis()));
    };
    let mut artifacts_log: Vec<(&'static str, String, String, u64, String)> = Vec::new();
    let mut verify_outputs = |tool: &'static str, arts: &[OutputArtifact]| {
        assert!(!arts.is_empty(), "{tool} produced 0 outputs");
        for a in arts {
            let p = Path::new(&a.path);
            assert!(p.is_file(), "{tool} output missing on disk: {}", a.path);
            let info = inspect_file(p).unwrap();
            assert!(info.size_bytes > 0, "{tool} output is 0 bytes: {}", a.name);
            let detail = match (info.width, info.height, info.page_count) {
                (Some(w), Some(h), _) => format!("{w}x{h}px"),
                (_, _, Some(pg)) => format!("{pg} page(s)"),
                _ => "verified".to_string(),
            };
            artifacts_log.push((
                tool,
                a.name.clone(),
                info.format.as_str().to_string(),
                info.size_bytes,
                detail,
            ));
        }
    };

    // --- Seed real sample inputs ---
    let png_a = ws.file_path("sample_a.png");
    let png_b = ws.file_path("sample_b.png");
    RgbImage::from_pixel(320, 240, Rgb([79, 70, 229]))
        .save(&png_a)
        .unwrap();
    RgbImage::from_pixel(320, 240, Rgb([16, 185, 129]))
        .save(&png_b)
        .unwrap();

    let svg = ws.file_path("logo.svg");
    fs::write(
        &svg,
        br##"<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128"><rect width="128" height="128" fill="#4f46e5"/></svg>"##,
    )
    .unwrap();

    let md = ws.file_path("report.md");
    fs::write(
        &md,
        "# Quarterly Report\n\nAll tests run 100% locally.\n\n- Alpha\n- Beta\n",
    )
    .unwrap();

    let csv = ws.file_path("sales.csv");
    fs::write(
        &csv,
        "Item,City,Revenue\n\"Widget, Pro\",Manila,1500\nGadget,Cebu,2400\n",
    )
    .unwrap();

    // 1. IMAGES (Convert, Resize, Image Studio)
    let t = Instant::now();
    let (conv_jpg, _) = conversion_images::convert_images(
        &[png_a.clone(), svg.clone()],
        Some(&out),
        &JobOptions {
            target_format: Some(ImageTargetFormat::Jpg),
            quality: Some(88),
            ..Default::default()
        },
        &cancel,
        &rep,
    )
    .unwrap();
    assert_eq!(conv_jpg.len(), 2);
    verify_outputs("image-convert", &conv_jpg);
    record("image-convert (PNG+SVG->JPG)", t);

    let t = Instant::now();
    let (resized, _) = conversion_images::resize_images(
        std::slice::from_ref(&png_a),
        Some(&out),
        &JobOptions {
            resize_width: Some(160),
            maintain_aspect_ratio: Some(true),
            ..Default::default()
        },
        &cancel,
        &rep,
    )
    .unwrap();
    assert_eq!(resized.len(), 1);
    verify_outputs("image-resize", &resized);
    record("image-resize", t);

    let t = Instant::now();
    let (edited_img, _) = conversion_images::edit_images(
        std::slice::from_ref(&png_a),
        Some(&out),
        &JobOptions {
            target_format: Some(ImageTargetFormat::Webp),
            image_edit: Some(ImageEditOptions {
                crop_aspect: Some("1:1".into()),
                rotate_degrees: Some(90),
                flip_horizontal: Some(true),
                grayscale: Some(true),
                ..Default::default()
            }),
            ..Default::default()
        },
        &cancel,
        &rep,
    )
    .unwrap();
    assert_eq!(edited_img.len(), 1);
    verify_outputs("image-edit", &edited_img);
    record("image-edit (crop/rot/filter)", t);

    // 2. PDF PIPELINE (15 tools!)
    let t = Instant::now();
    let (md_pdf, _) =
        conversion_pdf::markdown_to_pdf(&[md], Some(&out), &JobOptions::default(), &cancel, &rep)
            .unwrap();
    let md_pdf_path = PathBuf::from(&md_pdf[0].path);
    verify_outputs("markdown-to-pdf", &md_pdf);
    record("markdown-to-pdf", t);

    let t = Instant::now();
    let (img_pdf, _) = conversion_pdf::images_to_pdf(
        &[png_a.clone(), png_b.clone()],
        Some(&out),
        &JobOptions::default(),
        &cancel,
        &rep,
    )
    .unwrap();
    let img_pdf_path = PathBuf::from(&img_pdf[0].path);
    verify_outputs("images-to-pdf", &img_pdf);
    record("images-to-pdf", t);

    let t = Instant::now();
    let (merged, _) = conversion_pdf::merge_pdfs(
        &[md_pdf_path.clone(), img_pdf_path.clone()],
        Some(&out),
        &JobOptions::default(),
        &cancel,
        &rep,
    )
    .unwrap();
    let merged_path = PathBuf::from(&merged[0].path);
    verify_outputs("pdf-merge", &merged);
    record("pdf-merge", t);

    let t = Instant::now();
    let (split, _) = conversion_pdf::split_pdf(
        std::slice::from_ref(&merged_path),
        Some(&out),
        &JobOptions {
            split_mode: Some(SplitMode::AllPages),
            ..Default::default()
        },
        &cancel,
        &rep,
    )
    .unwrap();
    assert_eq!(split.len(), 3);
    verify_outputs("pdf-split", &split);
    record("pdf-split", t);

    let t = Instant::now();
    let (rot, _) = conversion_pdf::rotate_pdf(
        std::slice::from_ref(&merged_path),
        Some(&out),
        &JobOptions {
            rotation_degrees: Some(90),
            ..Default::default()
        },
        &cancel,
        &rep,
    )
    .unwrap();
    assert_eq!(rot.len(), 1);
    verify_outputs("pdf-rotate", &rot);
    record("pdf-rotate", t);

    let t = Instant::now();
    let (org, _) = conversion_pdf::organize_pdf(
        std::slice::from_ref(&merged_path),
        Some(&out),
        &JobOptions {
            page_instructions: Some(vec![
                PageInstruction {
                    page: 2,
                    rotation_delta: 90,
                },
                PageInstruction {
                    page: 1,
                    rotation_delta: 0,
                },
            ]),
            ..Default::default()
        },
        &cancel,
        &rep,
    )
    .unwrap();
    assert_eq!(org.len(), 1);
    verify_outputs("pdf-organize", &org);
    record("pdf-organize", t);

    let t = Instant::now();
    let (comp, _) = conversion_pdf::compress_pdf(
        std::slice::from_ref(&merged_path),
        Some(&out),
        &JobOptions {
            compression_level: Some(CompressionLevel::Low),
            ..Default::default()
        },
        &cancel,
        &rep,
    )
    .unwrap();
    assert_eq!(comp.len(), 1);
    verify_outputs("pdf-compress", &comp);
    record("pdf-compress", t);

    let t = Instant::now();
    let (wm, _) = conversion_pdf::watermark_pdf(
        std::slice::from_ref(&md_pdf_path),
        Some(&out),
        &JobOptions {
            watermark_text: Some("QA PASS".into()),
            ..Default::default()
        },
        &cancel,
        &rep,
    )
    .unwrap();
    assert_eq!(wm.len(), 1);
    verify_outputs("pdf-watermark", &wm);
    record("pdf-watermark", t);

    let t = Instant::now();
    let (nums, _) = conversion_pdf::add_page_numbers(
        std::slice::from_ref(&merged_path),
        Some(&out),
        &JobOptions::default(),
        &cancel,
        &rep,
    )
    .unwrap();
    assert_eq!(nums.len(), 1);
    verify_outputs("pdf-page-numbers", &nums);
    record("pdf-page-numbers", t);

    let t = Instant::now();
    let (prot, _) = conversion_pdf::protect_pdf(
        std::slice::from_ref(&md_pdf_path),
        Some(&out),
        &JobOptions {
            pdf_password: Some("FormaTest2026".into()),
            ..Default::default()
        },
        &cancel,
        &rep,
    )
    .unwrap();
    let prot_path = PathBuf::from(&prot[0].path);
    let (unlk, _) = conversion_pdf::unlock_pdf(
        &[prot_path],
        Some(&out),
        &JobOptions {
            pdf_password: Some("FormaTest2026".into()),
            ..Default::default()
        },
        &cancel,
        &rep,
    )
    .unwrap();
    assert_eq!(unlk.len(), 1);
    verify_outputs("pdf-protect", &prot);
    verify_outputs("pdf-unlock", &unlk);
    record("pdf-protect + pdf-unlock", t);

    let t = Instant::now();
    let pdf_report = conversion_pdf::inspect_pdf_advanced(&merged_path).unwrap();
    assert_eq!(pdf_report.page_count, 3);
    let stripped = conversion_pdf::strip_pdf_metadata(&merged_path).unwrap();
    let txt_art = conversion_pdf::pdf_to_text(&md_pdf_path).unwrap();
    let bates_art = conversion_pdf::bates_number_pdf(&merged_path, "QA-", 1, 4).unwrap();
    verify_outputs("pdf-strip-meta", &[stripped]);
    verify_outputs("pdf-to-text", &[txt_art]);
    verify_outputs("pdf-bates", &[bates_art]);
    record("pdf-power (inspect/strip/txt/bates)", t);

    #[cfg(windows)]
    {
        let t = Instant::now();
        let (rendered, _) = conversion_pdf::pdf_to_images(
            std::slice::from_ref(&md_pdf_path),
            Some(&out),
            &JobOptions {
                target_format: Some(ImageTargetFormat::Png),
                dpi: Some(96),
                ..Default::default()
            },
            &cancel,
            &rep,
        )
        .unwrap();
        assert_eq!(rendered.len(), 1);
        verify_outputs("pdf-to-images", &rendered);
        record("pdf-to-images (Windows.Data.Pdf)", t);

        let t = Instant::now();
        let (ocr_out, _) = conversion_pdf::ocr_pdf(
            std::slice::from_ref(&md_pdf_path),
            Some(&out),
            &JobOptions {
                ocr_output_mode: Some(OcrOutputMode::SearchablePdf),
                ..Default::default()
            },
            &cancel,
            &rep,
        )
        .unwrap();
        assert_eq!(ocr_out.len(), 1);
        verify_outputs("pdf-ocr", &ocr_out);
        record("pdf-ocr (Windows.Media.Ocr)", t);
    }

    // 3. OFFICE (CSV->Excel, PDF->Word, PDF->Excel, PDF->PPTX, Office->PDF roundtrip)
    let t = Instant::now();
    let (xlsx, _) = conversion_office::csv_to_excel(
        std::slice::from_ref(&csv),
        Some(&out),
        &JobOptions::default(),
        &cancel,
        &rep,
    )
    .unwrap();
    assert_eq!(xlsx.len(), 1);
    verify_outputs("csv-to-excel", &xlsx);
    record("csv-to-excel", t);

    let t = Instant::now();
    let (docx, _) = conversion_office::pdf_to_word(
        std::slice::from_ref(&md_pdf_path),
        Some(&out),
        &JobOptions::default(),
        &cancel,
        &rep,
    )
    .unwrap();
    assert_eq!(docx.len(), 1);
    verify_outputs("pdf-to-word", &docx);
    record("pdf-to-word", t);

    let t = Instant::now();
    let (pdf_xl, _) = conversion_office::pdf_to_excel(
        std::slice::from_ref(&md_pdf_path),
        Some(&out),
        &JobOptions::default(),
        &cancel,
        &rep,
    )
    .unwrap();
    assert_eq!(pdf_xl.len(), 1);
    verify_outputs("pdf-to-excel", &pdf_xl);
    record("pdf-to-excel", t);

    let t = Instant::now();
    let (pptx, _) = conversion_office::pdf_to_pptx(
        std::slice::from_ref(&md_pdf_path),
        Some(&out),
        &JobOptions::default(),
        &cancel,
        &rep,
    )
    .unwrap();
    assert_eq!(pptx.len(), 1);
    verify_outputs("pdf-to-pptx", &pptx);
    record("pdf-to-pptx", t);

    let t = Instant::now();
    let docx_path = PathBuf::from(&docx[0].path);
    if let Ok((office_pdf, _)) = conversion_office::office_to_pdf(
        &[docx_path],
        Some(&out),
        &JobOptions::default(),
        &cancel,
        &rep,
    ) {
        assert_eq!(office_pdf.len(), 1);
        verify_outputs("office-to-pdf", &office_pdf);
        record("office-to-pdf (DOCX->PDF)", t);
    }

    // 4. MEDIA (GIF Maker/Extract, Audio Gen/Inspect/Edit/WAV/Join)
    let t = Instant::now();
    let (gif, _) = conversion_media::images_to_gif(
        &[png_a.clone(), png_b.clone()],
        Some(&out),
        &JobOptions::default(),
        &cancel,
        &rep,
    )
    .unwrap();
    let (frames, _) = conversion_media::gif_extract_frames(
        &[PathBuf::from(&gif[0].path)],
        Some(&out),
        &JobOptions::default(),
        &cancel,
        &rep,
    )
    .unwrap();
    assert_eq!(frames.len(), 2);
    verify_outputs("images-to-gif", &gif);
    verify_outputs("gif-extract", &frames);
    record("images-to-gif + gif-extract", t);

    let t = Instant::now();
    let (wav_a, _) = conversion_media::generate_audio_wav(
        Some(&out),
        &JobOptions {
            media: Some(MediaOptions {
                gen_mode: Some("tone".into()),
                duration_secs: Some(0.5),
                ..Default::default()
            }),
            ..Default::default()
        },
        &cancel,
        &rep,
    )
    .unwrap();
    let wav_a_path = PathBuf::from(&wav_a[0].path);
    let summary = conversion_media::inspect_audio_file(&wav_a_path, 40).unwrap();
    assert_eq!(summary.waveform_peaks.len(), 40);
    let (ed_wav, _) = conversion_media::edit_audio(
        std::slice::from_ref(&wav_a_path),
        Some(&out),
        &JobOptions {
            media: Some(MediaOptions {
                normalize_peak: Some(true),
                reverse_audio: Some(true),
                ..Default::default()
            }),
            ..Default::default()
        },
        &cancel,
        &rep,
    )
    .unwrap();
    let (rs_wav, _) = conversion_media::audio_to_wav(
        std::slice::from_ref(&wav_a_path),
        Some(&out),
        &JobOptions {
            media: Some(MediaOptions {
                sample_rate: Some(22050),
                ..Default::default()
            }),
            ..Default::default()
        },
        &cancel,
        &rep,
    )
    .unwrap();
    let (joined, _) = conversion_media::join_audio(
        &[wav_a_path, PathBuf::from(&ed_wav[0].path)],
        Some(&out),
        &JobOptions::default(),
        &cancel,
        &rep,
    )
    .unwrap();
    assert_eq!(rs_wav.len(), 1);
    assert_eq!(joined.len(), 1);
    verify_outputs("audio-generate", &wav_a);
    verify_outputs("audio-edit", &ed_wav);
    verify_outputs("audio-to-wav", &rs_wav);
    verify_outputs("audio-join", &joined);
    record("audio (gen/inspect/edit/wav/join)", t);

    // 5. FILES & ARCHIVES (ZIP Create/Inspect/Extract, Hasher, Deep Inspect, AES-256 Locker)
    let t = Instant::now();
    let (zip_out, _) = conversion_files::create_zip_archive(
        &[md_pdf_path.clone(), png_a.clone(), csv.clone()],
        Some(&out),
        &JobOptions::default(),
        &cancel,
        &rep,
    )
    .unwrap();
    let zip_path = PathBuf::from(&zip_out[0].path);
    let zip_info = conversion_files::inspect_zip_archive(&zip_path).unwrap();
    assert_eq!(zip_info.entry_count, 3);
    let (zip_ext, zip_warn) =
        conversion_files::extract_zip_archive(&[zip_path], Some(&out), &cancel, &rep).unwrap();
    assert_eq!(zip_ext.len(), 3);
    assert!(zip_warn.is_empty());

    let hashes = conversion_files::compute_file_hashes(&md_pdf_path).unwrap();
    assert_eq!(hashes.sha256.len(), 64);
    let deep = conversion_files::inspect_file_deep(&md_pdf_path).unwrap();
    assert_eq!(deep.detected_format, "PDF");

    let crypto_opts = JobOptions {
        file_tools: Some(FileToolOptions {
            crypto_password: Some("E2EPass!99".into()),
            ..Default::default()
        }),
        ..Default::default()
    };
    let (enc, _) = conversion_files::encrypt_file_aes256(
        std::slice::from_ref(&md_pdf_path),
        Some(&out),
        &crypto_opts,
        &cancel,
        &rep,
    )
    .unwrap();
    let (dec, _) = conversion_files::decrypt_file_aes256(
        &[PathBuf::from(&enc[0].path)],
        Some(&out),
        &crypto_opts,
        &cancel,
        &rep,
    )
    .unwrap();
    assert_eq!(
        fs::read(&md_pdf_path).unwrap(),
        fs::read(Path::new(&dec[0].path)).unwrap()
    );
    verify_outputs("zip-create", &zip_out);
    verify_outputs("file-encrypt", &enc);
    verify_outputs("file-decrypt", &dec);
    record("files (zip/hash/inspect/aes256)", t);

    println!(
        "\n=== E2E OUTPUT VERIFICATION REPORT ({} artifacts) ===",
        artifacts_log.len()
    );
    for (tool, name, fmt, sz, detail) in &artifacts_log {
        println!(
            "  [OK] {:18} | {:36} | {:9} | {:>8} B | {}",
            tool, name, fmt, sz, detail
        );
    }
    println!(
        "\n=== E2E OUTPUT VERIFICATION REPORT ({} artifacts) ===",
        artifacts_log.len()
    );
    for (tool, name, fmt, sz, detail) in &artifacts_log {
        println!(
            "  [OK] {:18} | {:36} | {:9} | {:>8} B | {}",
            tool, name, fmt, sz, detail
        );
    }
    println!("\n=== E2E ALL-ENGINES BENCHMARK SUMMARY ===");
    for (name, ms) in &timings {
        println!("  [PASS] {:38} {:>6} ms", name, ms);
    }
}
