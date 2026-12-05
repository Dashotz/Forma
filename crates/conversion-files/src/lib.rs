mod file_crypto;
mod file_inspect;
mod hash_tools;
mod zip_tools;

#[cfg(test)]
mod tests;

pub use file_crypto::{decrypt_file_aes256, encrypt_file_aes256};
pub use file_inspect::{inspect_file_deep, DeepFileInspection};
pub use hash_tools::{compute_file_hashes, FileHashReport};
pub use zip_tools::{
    create_zip_archive, extract_zip_archive, inspect_zip_archive, ZipArchiveSummary, ZipEntryInfo,
};
