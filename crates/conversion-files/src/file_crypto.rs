use aes_gcm::aead::{Aead, KeyInit};
use aes_gcm::{Aes256Gcm, Nonce};
use conversion_core::{
    finalize_output, sanitize_filename, unique_output_path, CancellationToken, ConversionError,
    ConversionResult, JobOptions, JobState, OutputArtifact, ProgressReporter, TempWorkspace,
};
use hmac::Hmac;
use pbkdf2::pbkdf2;
use rand::RngCore;
use sha2::Sha256;
use std::fs;
use std::path::{Path, PathBuf};

const MAGIC: &[u8; 8] = b"FRMAENC1";
const SALT_LEN: usize = 16;
const NONCE_LEN: usize = 12;
const PBKDF2_ITERS: u32 = 200_000;
const MAX_CRYPTO_FILE_BYTES: u64 = 200 * 1024 * 1024; // 200 MB cap for in-memory AEAD

fn derive_key(password: &str, salt: &[u8]) -> [u8; 32] {
    let mut key = [0u8; 32];
    let _ = pbkdf2::<Hmac<Sha256>>(password.as_bytes(), salt, PBKDF2_ITERS, &mut key);
    key
}

/// Encrypts a local file using authenticated AES-256-GCM with PBKDF2-HMAC-SHA256 key derivation.
pub fn encrypt_file_aes256(
    input_paths: &[PathBuf],
    output_dir: Option<&Path>,
    options: &JobOptions,
    cancel: &CancellationToken,
    report: &ProgressReporter,
) -> ConversionResult<(Vec<OutputArtifact>, Vec<String>)> {
    if input_paths.len() != 1 {
        return Err(ConversionError::InvalidOptions(
            "Select 1 file to encrypt.".to_string(),
        ));
    }
    let password = options
        .file_tools
        .as_ref()
        .and_then(|f| f.crypto_password.as_deref())
        .unwrap_or("");
    if password.len() < 4 {
        return Err(ConversionError::InvalidOptions(
            "Enter a password of at least 4 characters to encrypt this file.".to_string(),
        ));
    }

    let src = &input_paths[0];
    if !src.is_file() {
        return Err(ConversionError::FileNotFound(src.display().to_string()));
    }
    let meta = fs::metadata(src)?;
    if meta.len() > MAX_CRYPTO_FILE_BYTES {
        return Err(ConversionError::InvalidOptions(
            "File exceeds the 200 MB safety cap for local AES-256-GCM encryption.".to_string(),
        ));
    }
    if cancel.is_cancelled() {
        return Err(ConversionError::Cancelled);
    }

    report(
        JobState::Processing,
        25,
        "Deriving AES-256 key (PBKDF2-HMAC-SHA256)...".to_string(),
    );
    let mut salt = [0u8; SALT_LEN];
    let mut nonce_bytes = [0u8; NONCE_LEN];
    rand::thread_rng().fill_bytes(&mut salt);
    rand::thread_rng().fill_bytes(&mut nonce_bytes);

    let key = derive_key(password, &salt);
    let cipher = Aes256Gcm::new_from_slice(&key)
        .map_err(|e| ConversionError::EngineError(format!("Cipher init failed: {e}")))?;

    let plaintext = fs::read(src)?;
    if cancel.is_cancelled() {
        return Err(ConversionError::Cancelled);
    }

    report(
        JobState::Processing,
        65,
        "Encrypting with AES-256-GCM...".to_string(),
    );
    let ciphertext = cipher
        .encrypt(Nonce::from_slice(&nonce_bytes), plaintext.as_ref())
        .map_err(|_| ConversionError::EngineError("AES-256-GCM encryption failed.".to_string()))?;

    let orig_name = src
        .file_name()
        .map(|n| sanitize_filename(&n.to_string_lossy()))
        .unwrap_or_else(|| "file".to_string());
    let workspace = TempWorkspace::new()?;
    let temp_out = workspace.file_path("encrypted.fenc");

    let mut payload = Vec::with_capacity(8 + SALT_LEN + NONCE_LEN + ciphertext.len());
    payload.extend_from_slice(MAGIC);
    payload.extend_from_slice(&salt);
    payload.extend_from_slice(&nonce_bytes);
    payload.extend_from_slice(&ciphertext);
    fs::write(&temp_out, payload)?;

    let dest_dir = output_dir
        .map(Path::to_path_buf)
        .or_else(|| src.parent().map(Path::to_path_buf))
        .unwrap_or_else(|| PathBuf::from("."));
    let dest = unique_output_path(&dest_dir, &orig_name, "fenc");
    let size_bytes = finalize_output(&temp_out, &dest)?;

    Ok((
        vec![OutputArtifact {
            name: dest
                .file_name()
                .unwrap_or_default()
                .to_string_lossy()
                .to_string(),
            path: dest.to_string_lossy().to_string(),
            size_bytes,
        }],
        Vec::new(),
    ))
}

/// Decrypts a Forma `.fenc` AES-256-GCM file back to its original bytes.
pub fn decrypt_file_aes256(
    input_paths: &[PathBuf],
    output_dir: Option<&Path>,
    options: &JobOptions,
    cancel: &CancellationToken,
    report: &ProgressReporter,
) -> ConversionResult<(Vec<OutputArtifact>, Vec<String>)> {
    if input_paths.len() != 1 {
        return Err(ConversionError::InvalidOptions(
            "Select 1 encrypted .fenc file to decrypt.".to_string(),
        ));
    }
    let password = options
        .file_tools
        .as_ref()
        .and_then(|f| f.crypto_password.as_deref())
        .unwrap_or("");
    if password.is_empty() {
        return Err(ConversionError::InvalidOptions(
            "Enter the password used to encrypt this file.".to_string(),
        ));
    }

    let src = &input_paths[0];
    if !src.is_file() {
        return Err(ConversionError::FileNotFound(src.display().to_string()));
    }
    let raw = fs::read(src)?;
    let header_len = MAGIC.len() + SALT_LEN + NONCE_LEN;
    if raw.len() <= header_len || &raw[..MAGIC.len()] != MAGIC {
        return Err(ConversionError::MalformedFile {
            file_name: src
                .file_name()
                .unwrap_or_default()
                .to_string_lossy()
                .to_string(),
            reason: "Not a valid Forma AES-256-GCM (.fenc) encrypted file.".to_string(),
        });
    }
    if cancel.is_cancelled() {
        return Err(ConversionError::Cancelled);
    }

    report(
        JobState::Processing,
        35,
        "Deriving key and verifying authentication tag...".to_string(),
    );
    let salt = &raw[MAGIC.len()..MAGIC.len() + SALT_LEN];
    let nonce_bytes = &raw[MAGIC.len() + SALT_LEN..header_len];
    let ciphertext = &raw[header_len..];

    let key = derive_key(password, salt);
    let cipher = Aes256Gcm::new_from_slice(&key)
        .map_err(|e| ConversionError::EngineError(format!("Cipher init failed: {e}")))?;

    let plaintext = cipher
        .decrypt(Nonce::from_slice(nonce_bytes), ciphertext)
        .map_err(|_| {
            ConversionError::InvalidOptions(
                "Decryption failed: incorrect password or tampered file.".to_string(),
            )
        })?;

    let workspace = TempWorkspace::new()?;
    let temp_out = workspace.file_path("decrypted.bin");
    fs::write(&temp_out, plaintext)?;

    let dest_dir = output_dir
        .map(Path::to_path_buf)
        .or_else(|| src.parent().map(Path::to_path_buf))
        .unwrap_or_else(|| PathBuf::from("."));
    let stem_with_orig_ext = src
        .file_stem()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| "decrypted".to_string());
    let orig_path = Path::new(&stem_with_orig_ext);
    let (base_stem, out_ext) = match (orig_path.file_stem(), orig_path.extension()) {
        (Some(s), Some(e)) => (
            sanitize_filename(&s.to_string_lossy()),
            e.to_string_lossy().to_string(),
        ),
        _ => (sanitize_filename(&stem_with_orig_ext), "bin".to_string()),
    };
    let dest = unique_output_path(&dest_dir, &format!("{base_stem}_decrypted"), &out_ext);
    let size_bytes = finalize_output(&temp_out, &dest)?;

    Ok((
        vec![OutputArtifact {
            name: dest
                .file_name()
                .unwrap_or_default()
                .to_string_lossy()
                .to_string(),
            path: dest.to_string_lossy().to_string(),
            size_bytes,
        }],
        Vec::new(),
    ))
}
