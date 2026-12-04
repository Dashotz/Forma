use serde::{Deserialize, Serialize};
use thiserror::Error;

#[derive(Debug, Error, Clone, Serialize, Deserialize)]
#[serde(tag = "code", content = "details")]
pub enum ConversionError {
    #[error("File not found: {0}")]
    FileNotFound(String),

    #[error("Unsupported file format for '{file_name}': detected {detected}.")]
    UnsupportedFormat { file_name: String, detected: String },

    #[error("Could not read '{file_name}': {reason}")]
    MalformedFile { file_name: String, reason: String },

    #[error("'{0}' is password-protected or encrypted. Unlock the PDF before processing.")]
    EncryptedPdf(String),

    #[error("Safety limit exceeded: {0}")]
    LimitExceeded(String),

    #[error("Invalid option: {0}")]
    InvalidOptions(String),

    #[error("Operation was cancelled.")]
    Cancelled,

    #[error("Output validation failed: {0}")]
    OutputValidationFailed(String),

    #[error("Filesystem error: {0}")]
    Io(String),

    #[error("Conversion engine error: {0}")]
    EngineError(String),
}

impl From<std::io::Error> for ConversionError {
    fn from(err: std::io::Error) -> Self {
        ConversionError::Io(err.to_string())
    }
}

pub type ConversionResult<T> = Result<T, ConversionError>;
