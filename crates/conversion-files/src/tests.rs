use crate::{
    compute_file_hashes, create_zip_archive, decrypt_file_aes256, encrypt_file_aes256,
    extract_zip_archive, inspect_file_deep, inspect_zip_archive,
};
use conversion_core::{
    CancellationToken, ConversionError, FileToolOptions, JobOptions, ProgressReporter,
    TempWorkspace,
};
use std::fs::{self, File};
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use zip::write::SimpleFileOptions;
use zip::ZipWriter;

fn noop_reporter() -> ProgressReporter {
    Arc::new(|_, _, _| {})
}

#[test]
fn zip_create_inspect_extract_and_zip_slip_protection() {
    let ws = TempWorkspace::new().unwrap();
    let cancel = CancellationToken::new();
    let rep = noop_reporter();

    let f1 = ws.file_path("alpha.txt");
    let f2 = ws.file_path("beta.txt");
    fs::write(&f1, b"Hello Forma ZIP!").unwrap();
    fs::write(&f2, b"Second file payload").unwrap();

    let (zip_out, _) = create_zip_archive(
        &[f1, f2],
        Some(ws.path()),
        &JobOptions {
            output_name: Some("bundle".to_string()),
            ..Default::default()
        },
        &cancel,
        &rep,
    )
    .unwrap();
    assert_eq!(zip_out.len(), 1);
    let zip_path = PathBuf::from(&zip_out[0].path);

    let summary = inspect_zip_archive(&zip_path).unwrap();
    assert_eq!(summary.entry_count, 2);
    assert!(summary.total_uncompressed_bytes > 20);

    let (extracted, warnings) =
        extract_zip_archive(&[zip_path], Some(ws.path()), &cancel, &rep).unwrap();
    assert_eq!(extracted.len(), 2);
    assert!(warnings.is_empty());

    // Security test: craft a malicious ZIP with a Zip Slip traversal entry (`../evil.txt`)
    let evil_zip = ws.file_path("evil.zip");
    {
        let file = File::create(&evil_zip).unwrap();
        let mut zw = ZipWriter::new(file);
        zw.start_file("../evil_escape.txt", SimpleFileOptions::default())
            .unwrap();
        zw.write_all(b"should not escape").unwrap();
        zw.start_file("safe.txt", SimpleFileOptions::default())
            .unwrap();
        zw.write_all(b"safe content").unwrap();
        zw.finish().unwrap();
    }
    let (safe_out, slip_warnings) =
        extract_zip_archive(&[evil_zip], Some(ws.path()), &cancel, &rep).unwrap();
    assert_eq!(safe_out.len(), 1);
    assert_eq!(safe_out[0].name, "safe.txt");
    assert_eq!(slip_warnings.len(), 1);
    assert!(!ws.path().join("evil_escape.txt").exists());
}

#[test]
fn file_hashing_and_deep_inspection() {
    let ws = TempWorkspace::new().unwrap();
    let sample = ws.file_path("hello.txt");
    fs::write(&sample, b"abc").unwrap();

    let report = compute_file_hashes(&sample).unwrap();
    // Standard NIST/RFC test vectors for "abc"
    assert_eq!(
        report.sha256,
        "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
    );
    assert_eq!(report.sha1, "a9993e364706816aba3e25717850c26c9cd0d89d");
    assert_eq!(report.md5, "900150983cd24fb0d6963f7d28e17f72");
    assert_eq!(report.sha512.len(), 128);

    let deep = inspect_file_deep(&sample).unwrap();
    assert_eq!(deep.size_bytes, 3);
    assert!(deep.is_likely_text);
    assert_eq!(deep.hex_lines.len(), 1);
    assert!(deep.hex_lines[0].contains("61 62 63"));
}

#[test]
fn aes256_gcm_encrypt_decrypt_roundtrip_and_tamper_rejection() {
    let ws = TempWorkspace::new().unwrap();
    let cancel = CancellationToken::new();
    let rep = noop_reporter();

    let plain = ws.file_path("secret_notes.txt");
    let secret_bytes = b"Top-secret local Forma payload 12345!";
    fs::write(&plain, secret_bytes).unwrap();

    let opts = JobOptions {
        file_tools: Some(FileToolOptions {
            crypto_password: Some("StrongPass!2026".to_string()),
            ..Default::default()
        }),
        ..Default::default()
    };

    let (enc_out, _) =
        encrypt_file_aes256(&[plain], Some(ws.path()), &opts, &cancel, &rep).unwrap();
    assert_eq!(enc_out.len(), 1);
    assert!(enc_out[0].name.ends_with(".fenc"));
    let enc_path = PathBuf::from(&enc_out[0].path);

    // Wrong password must fail
    let wrong_opts = JobOptions {
        file_tools: Some(FileToolOptions {
            crypto_password: Some("WrongPassword".to_string()),
            ..Default::default()
        }),
        ..Default::default()
    };
    assert!(matches!(
        decrypt_file_aes256(
            std::slice::from_ref(&enc_path),
            Some(ws.path()),
            &wrong_opts,
            &cancel,
            &rep
        ),
        Err(ConversionError::InvalidOptions(_))
    ));

    // Correct password recovers exact plaintext
    let (dec_out, _) = decrypt_file_aes256(
        std::slice::from_ref(&enc_path),
        Some(ws.path()),
        &opts,
        &cancel,
        &rep,
    )
    .unwrap();
    let recovered = fs::read(Path::new(&dec_out[0].path)).unwrap();
    assert_eq!(recovered, secret_bytes);

    // Tampered ciphertext byte must fail GCM authentication tag check
    let mut tampered = fs::read(&enc_path).unwrap();
    let last = tampered.len() - 1;
    tampered[last] ^= 0xFF;
    let tampered_path = ws.file_path("tampered.fenc");
    fs::write(&tampered_path, tampered).unwrap();
    assert!(matches!(
        decrypt_file_aes256(&[tampered_path], Some(ws.path()), &opts, &cancel, &rep),
        Err(ConversionError::InvalidOptions(_))
    ));
}
