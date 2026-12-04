use crate::common::{validate_pdf_input, validate_pdf_output};
use conversion_core::{
    detect_magic_format, finalize_output, inspect_file, unique_output_path, CancellationToken,
    ConversionError, ConversionResult, DetectedFormat, JobOptions, JobState, OutputArtifact,
    ProgressReporter, TempWorkspace,
};
use lopdf::encryption::crypt_filters::{Aes256CryptFilter, CryptFilter};
use lopdf::encryption::{EncryptionState, EncryptionVersion, Permissions};
use lopdf::Document;
use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use uuid::Uuid;

/// Encrypt one or more PDFs with a user password using PDF 2.0 AES-256 encryption.
pub fn protect_pdf(
    input_paths: &[PathBuf],
    output_dir: Option<&Path>,
    options: &JobOptions,
    cancel: &CancellationToken,
    report: &ProgressReporter,
) -> ConversionResult<(Vec<OutputArtifact>, Vec<String>)> {
    if input_paths.is_empty() {
        return Err(ConversionError::InvalidOptions(
            "Select at least 1 PDF file to protect.".to_string(),
        ));
    }

    let user_pw = options.pdf_password.as_deref().unwrap_or("");
    if user_pw.is_empty() {
        return Err(ConversionError::InvalidOptions(
            "Enter a password to protect the PDF.".to_string(),
        ));
    }
    let owner_pw = options
        .pdf_owner_password
        .as_deref()
        .filter(|s| !s.is_empty())
        .unwrap_or(user_pw);

    let workspace = TempWorkspace::new()?;
    let mut outputs = Vec::with_capacity(input_paths.len());
    let total = input_paths.len();

    for (idx, src_path) in input_paths.iter().enumerate() {
        if cancel.is_cancelled() {
            return Err(ConversionError::Cancelled);
        }
        let name = src_path
            .file_name()
            .map(|n| n.to_string_lossy().to_string())
            .unwrap_or_default();

        report(
            JobState::Inspecting,
            10 + ((idx * 15) / total) as u8,
            format!("Inspecting {name}..."),
        );
        let mut doc = validate_pdf_input(src_path)?;

        report(
            JobState::Processing,
            40 + ((idx * 40) / total) as u8,
            format!("Encrypting {name} with AES-256 ({}/{total})...", idx + 1),
        );

        let mut key = [0u8; 32];
        key[..16].copy_from_slice(Uuid::new_v4().as_bytes());
        key[16..].copy_from_slice(Uuid::new_v4().as_bytes());

        let mut filters: BTreeMap<Vec<u8>, Arc<dyn CryptFilter>> = BTreeMap::new();
        filters.insert(b"StdCF".to_vec(), Arc::new(Aes256CryptFilter));

        let version = EncryptionVersion::V5 {
            encrypt_metadata: true,
            crypt_filters: filters,
            file_encryption_key: &key,
            stream_filter: b"StdCF".to_vec(),
            string_filter: b"StdCF".to_vec(),
            owner_password: owner_pw,
            user_password: user_pw,
            permissions: Permissions::all(),
        };

        let state = EncryptionState::try_from(version)
            .map_err(|e| ConversionError::EngineError(format!("Encryption setup failed: {e}")))?;
        doc.encrypt(&state)
            .map_err(|e| ConversionError::EngineError(format!("Failed to encrypt PDF: {e}")))?;

        let temp_out = workspace.file_path(&format!("protected-{idx}.pdf"));
        doc.save(&temp_out).map_err(|e| {
            ConversionError::EngineError(format!("Failed to save protected PDF: {e}"))
        })?;

        report(
            JobState::Finalizing,
            90,
            "Verifying encrypted PDF...".to_string(),
        );
        if detect_magic_format(&temp_out)? != DetectedFormat::Pdf {
            return Err(ConversionError::OutputValidationFailed(
                "Generated file does not have a valid PDF header.".to_string(),
            ));
        }
        let mut verify = Document::load(&temp_out).map_err(|e| {
            ConversionError::OutputValidationFailed(format!(
                "Encrypted PDF failed reload check: {e}"
            ))
        })?;
        if !verify.is_encrypted() {
            return Err(ConversionError::OutputValidationFailed(
                "Output PDF is not marked as encrypted.".to_string(),
            ));
        }
        verify.decrypt(user_pw).map_err(|e| {
            ConversionError::OutputValidationFailed(format!(
                "Encrypted PDF failed password check: {e}"
            ))
        })?;

        let dest_dir = output_dir
            .map(Path::to_path_buf)
            .or_else(|| src_path.parent().map(Path::to_path_buf))
            .unwrap_or_else(|| PathBuf::from("."));
        let stem = src_path
            .file_stem()
            .map(|s| s.to_string_lossy().to_string())
            .unwrap_or_else(|| "document".to_string());
        let dest_path = unique_output_path(&dest_dir, &format!("{stem}_protected"), "pdf");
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

    Ok((outputs, Vec::new()))
}

/// Remove password protection from one or more encrypted PDFs using the supplied password.
pub fn unlock_pdf(
    input_paths: &[PathBuf],
    output_dir: Option<&Path>,
    options: &JobOptions,
    cancel: &CancellationToken,
    report: &ProgressReporter,
) -> ConversionResult<(Vec<OutputArtifact>, Vec<String>)> {
    if input_paths.is_empty() {
        return Err(ConversionError::InvalidOptions(
            "Select at least 1 encrypted PDF file to unlock.".to_string(),
        ));
    }

    let password = options.pdf_password.as_deref().unwrap_or("");
    let workspace = TempWorkspace::new()?;
    let mut outputs = Vec::with_capacity(input_paths.len());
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

        report(
            JobState::Inspecting,
            10 + ((idx * 15) / total) as u8,
            format!("Loading {}...", info.name),
        );
        let mut doc = Document::load(src_path).map_err(|e| ConversionError::MalformedFile {
            file_name: info.name.clone(),
            reason: format!("Could not read PDF: {e}"),
        })?;

        if !doc.is_encrypted() {
            return Err(ConversionError::InvalidOptions(format!(
                "'{}' is not password-protected.",
                info.name
            )));
        }

        report(
            JobState::Processing,
            45 + ((idx * 35) / total) as u8,
            format!("Unlocking {} ({}/{total})...", info.name, idx + 1),
        );
        doc.decrypt(password).map_err(|e| {
            let msg = e.to_string();
            if msg.to_lowercase().contains("incorrect") || msg.to_lowercase().contains("password") {
                ConversionError::InvalidOptions(format!(
                    "Incorrect password for '{}'. Please double-check and try again.",
                    info.name
                ))
            } else {
                ConversionError::EngineError(format!("Could not unlock '{}': {msg}", info.name))
            }
        })?;

        let temp_out = workspace.file_path(&format!("unlocked-{idx}.pdf"));
        doc.save(&temp_out).map_err(|e| {
            ConversionError::EngineError(format!("Failed to save unlocked PDF: {e}"))
        })?;

        report(
            JobState::Finalizing,
            90,
            "Validating unlocked PDF...".to_string(),
        );
        validate_pdf_output(&temp_out)?;
        let reloaded = Document::load(&temp_out).map_err(|e| {
            ConversionError::OutputValidationFailed(format!(
                "Unlocked PDF failed reload check: {e}"
            ))
        })?;
        if reloaded.is_encrypted() {
            return Err(ConversionError::OutputValidationFailed(
                "Output PDF still appears encrypted.".to_string(),
            ));
        }

        let dest_dir = output_dir
            .map(Path::to_path_buf)
            .or_else(|| src_path.parent().map(Path::to_path_buf))
            .unwrap_or_else(|| PathBuf::from("."));
        let stem = src_path
            .file_stem()
            .map(|s| s.to_string_lossy().to_string())
            .unwrap_or_else(|| "document".to_string());
        let dest_path = unique_output_path(&dest_dir, &format!("{stem}_unlocked"), "pdf");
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

    Ok((outputs, Vec::new()))
}
