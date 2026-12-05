use conversion_core::{ConversionError, ConversionResult};
use md5::{Digest as Md5Digest, Md5};
use serde::{Deserialize, Serialize};
use sha1::Sha1;
use sha2::{Sha256, Sha512};
use std::fs::{self, File};
use std::io::Read;
use std::path::Path;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FileHashReport {
    pub file_name: String,
    pub size_bytes: u64,
    pub sha256: String,
    pub sha512: String,
    pub sha1: String,
    pub md5: String,
}

fn to_hex(bytes: &[u8]) -> String {
    let mut s = String::with_capacity(bytes.len() * 2);
    for b in bytes {
        use std::fmt::Write;
        let _ = write!(&mut s, "{b:02x}");
    }
    s
}

/// Streams a local file in 64 KB chunks and computes SHA-256, SHA-512, SHA-1, and MD5 digests.
pub fn compute_file_hashes(path: &Path) -> ConversionResult<FileHashReport> {
    if !path.is_file() {
        return Err(ConversionError::FileNotFound(path.display().to_string()));
    }
    let meta = fs::metadata(path)?;
    let file_name = path
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_else(|| path.display().to_string());

    let mut file = File::open(path)?;
    let mut sha256 = Sha256::new();
    let mut sha512 = Sha512::new();
    let mut sha1 = Sha1::new();
    let mut md5 = Md5::new();
    let mut buf = [0u8; 64 * 1024];

    loop {
        let n = file.read(&mut buf)?;
        if n == 0 {
            break;
        }
        let chunk = &buf[..n];
        sha256.update(chunk);
        sha512.update(chunk);
        sha1.update(chunk);
        md5.update(chunk);
    }

    Ok(FileHashReport {
        file_name,
        size_bytes: meta.len(),
        sha256: to_hex(&sha256.finalize()),
        sha512: to_hex(&sha512.finalize()),
        sha1: to_hex(&sha1.finalize()),
        md5: to_hex(&md5.finalize()),
    })
}
