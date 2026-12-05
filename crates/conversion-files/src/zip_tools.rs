use conversion_core::{
    finalize_output, sanitize_filename, unique_output_path, CancellationToken, ConversionError,
    ConversionResult, JobOptions, JobState, OutputArtifact, ProgressReporter, TempWorkspace,
};
use serde::{Deserialize, Serialize};
use std::fs::{self, File};
use std::io::{self, Read, Write};
use std::path::{Component, Path, PathBuf};
use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipArchive, ZipWriter};

const MAX_ZIP_ENTRIES: usize = 5_000;
const MAX_EXTRACT_BYTES: u64 = 1_500 * 1024 * 1024; // 1.5 GB decompression bomb cap

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ZipEntryInfo {
    pub name: String,
    pub compressed_bytes: u64,
    pub uncompressed_bytes: u64,
    pub is_dir: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ZipArchiveSummary {
    pub file_name: String,
    pub archive_bytes: u64,
    pub entry_count: usize,
    pub total_uncompressed_bytes: u64,
    pub entries: Vec<ZipEntryInfo>,
}

fn validate_safe_zip_path(raw: &str) -> Option<PathBuf> {
    let p = Path::new(raw);
    let mut clean = PathBuf::new();
    for comp in p.components() {
        match comp {
            Component::Normal(part) => {
                let s = part.to_string_lossy();
                if s.is_empty() || s.contains(':') {
                    return None;
                }
                clean.push(part);
            }
            Component::CurDir => {}
            Component::ParentDir | Component::RootDir | Component::Prefix(_) => return None,
        }
    }
    if clean.as_os_str().is_empty() {
        None
    } else {
        Some(clean)
    }
}

/// Inspects a ZIP archive without extracting it.
pub fn inspect_zip_archive(path: &Path) -> ConversionResult<ZipArchiveSummary> {
    if !path.is_file() {
        return Err(ConversionError::FileNotFound(path.display().to_string()));
    }
    let meta = fs::metadata(path)?;
    let file_name = path
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_else(|| path.display().to_string());

    let file = File::open(path)?;
    let mut archive = ZipArchive::new(file).map_err(|e| ConversionError::MalformedFile {
        file_name: file_name.clone(),
        reason: format!("Invalid ZIP archive: {e}"),
    })?;

    let entry_count = archive.len();
    let mut total_uncompressed_bytes = 0u64;
    let mut entries = Vec::with_capacity(entry_count.min(200));

    for i in 0..entry_count {
        let entry = archive
            .by_index(i)
            .map_err(|e| ConversionError::MalformedFile {
                file_name: file_name.clone(),
                reason: format!("Could not read ZIP entry #{i}: {e}"),
            })?;
        total_uncompressed_bytes = total_uncompressed_bytes.saturating_add(entry.size());
        if entries.len() < 200 {
            entries.push(ZipEntryInfo {
                name: entry.name().to_string(),
                compressed_bytes: entry.compressed_size(),
                uncompressed_bytes: entry.size(),
                is_dir: entry.is_dir(),
            });
        }
    }

    Ok(ZipArchiveSummary {
        file_name,
        archive_bytes: meta.len(),
        entry_count,
        total_uncompressed_bytes,
        entries,
    })
}

/// Compresses one or more input files into a single `.zip` archive.
pub fn create_zip_archive(
    input_paths: &[PathBuf],
    output_dir: Option<&Path>,
    options: &JobOptions,
    cancel: &CancellationToken,
    report: &ProgressReporter,
) -> ConversionResult<(Vec<OutputArtifact>, Vec<String>)> {
    if input_paths.is_empty() {
        return Err(ConversionError::InvalidOptions(
            "Select at least 1 file to pack into a ZIP archive.".to_string(),
        ));
    }
    let workspace = TempWorkspace::new()?;
    let temp_zip = workspace.file_path("archive.zip");
    let out_file = File::create(&temp_zip)?;
    let mut writer = ZipWriter::new(out_file);
    let zip_opts = SimpleFileOptions::default().compression_method(CompressionMethod::Deflated);

    let mut used_names = std::collections::HashSet::new();
    let total = input_paths.len();

    for (idx, src) in input_paths.iter().enumerate() {
        if cancel.is_cancelled() {
            return Err(ConversionError::Cancelled);
        }
        if !src.is_file() {
            return Err(ConversionError::FileNotFound(src.display().to_string()));
        }
        let base = src
            .file_name()
            .map(|n| sanitize_filename(&n.to_string_lossy()))
            .unwrap_or_else(|| format!("file_{}", idx + 1));

        let mut entry_name = base.clone();
        let mut suffix = 2u32;
        while !used_names.insert(entry_name.to_lowercase()) {
            let p = Path::new(&base);
            let stem = p.file_stem().and_then(|s| s.to_str()).unwrap_or("file");
            let ext = p.extension().and_then(|e| e.to_str()).unwrap_or("");
            entry_name = if ext.is_empty() {
                format!("{stem}_{suffix}")
            } else {
                format!("{stem}_{suffix}.{ext}")
            };
            suffix += 1;
        }

        let pct = 10 + ((idx * 80) / total) as u8;
        report(
            JobState::Processing,
            pct,
            format!("Packing {entry_name}..."),
        );

        writer
            .start_file(&entry_name, zip_opts)
            .map_err(|e| ConversionError::EngineError(format!("ZIP write error: {e}")))?;
        let mut reader = File::open(src)?;
        io::copy(&mut reader, &mut writer)?;
    }

    writer
        .finish()
        .map_err(|e| ConversionError::EngineError(format!("ZIP finalize error: {e}")))?;

    let dest_dir = output_dir
        .map(Path::to_path_buf)
        .or_else(|| input_paths[0].parent().map(Path::to_path_buf))
        .unwrap_or_else(|| PathBuf::from("."));
    let stem = options
        .output_name
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(sanitize_filename)
        .unwrap_or_else(|| "forma_archive".to_string());
    let dest = unique_output_path(&dest_dir, &stem, "zip");
    let size_bytes = finalize_output(&temp_zip, &dest)?;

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

/// Safely extracts a ZIP archive with Zip Slip path-traversal protection and decompression caps.
pub fn extract_zip_archive(
    input_paths: &[PathBuf],
    output_dir: Option<&Path>,
    cancel: &CancellationToken,
    report: &ProgressReporter,
) -> ConversionResult<(Vec<OutputArtifact>, Vec<String>)> {
    if input_paths.len() != 1 {
        return Err(ConversionError::InvalidOptions(
            "Select 1 ZIP archive to extract.".to_string(),
        ));
    }
    let src = &input_paths[0];
    if !src.is_file() {
        return Err(ConversionError::FileNotFound(src.display().to_string()));
    }
    let file_name = src
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_else(|| "archive.zip".to_string());

    let file = File::open(src)?;
    let mut archive = ZipArchive::new(file).map_err(|e| ConversionError::MalformedFile {
        file_name: file_name.clone(),
        reason: format!("Invalid ZIP archive: {e}"),
    })?;

    if archive.len() > MAX_ZIP_ENTRIES {
        return Err(ConversionError::InvalidOptions(format!(
            "Archive has {} entries, exceeding the safety limit of {MAX_ZIP_ENTRIES}.",
            archive.len()
        )));
    }

    let parent_dir = output_dir
        .map(Path::to_path_buf)
        .or_else(|| src.parent().map(Path::to_path_buf))
        .unwrap_or_else(|| PathBuf::from("."));
    let stem = src
        .file_stem()
        .map(|s| sanitize_filename(&s.to_string_lossy()))
        .unwrap_or_else(|| "extracted".to_string());
    let mut target_root = parent_dir.join(format!("{stem}_extracted"));
    let mut counter = 2u32;
    while target_root.exists() {
        target_root = parent_dir.join(format!("{stem}_extracted_{counter}"));
        counter += 1;
    }
    fs::create_dir_all(&target_root)?;

    let mut total_written = 0u64;
    let mut outputs = Vec::new();
    let mut warnings = Vec::new();
    let total = archive.len().max(1);

    for i in 0..archive.len() {
        if cancel.is_cancelled() {
            return Err(ConversionError::Cancelled);
        }
        let mut entry = archive
            .by_index(i)
            .map_err(|e| ConversionError::MalformedFile {
                file_name: file_name.clone(),
                reason: format!("Could not read entry #{i}: {e}"),
            })?;

        let raw_name = entry.name().to_string();
        let Some(rel_path) = validate_safe_zip_path(&raw_name) else {
            warnings.push(format!("Skipped unsafe archive path: {raw_name}"));
            continue;
        };

        let out_path = target_root.join(&rel_path);
        if entry.is_dir() {
            fs::create_dir_all(&out_path)?;
            continue;
        }
        if let Some(p) = out_path.parent() {
            fs::create_dir_all(p)?;
        }

        let mut out_file = File::create(&out_path)?;
        let mut buf = [0u8; 64 * 1024];
        let mut entry_bytes = 0u64;
        loop {
            let n = entry.read(&mut buf)?;
            if n == 0 {
                break;
            }
            total_written = total_written.saturating_add(n as u64);
            if total_written > MAX_EXTRACT_BYTES {
                return Err(ConversionError::InvalidOptions(
                    "Archive extraction aborted: uncompressed size exceeds 1.5 GB safety limit."
                        .to_string(),
                ));
            }
            out_file.write_all(&buf[..n])?;
            entry_bytes += n as u64;
        }

        let pct = 10 + ((i * 85) / total) as u8;
        report(JobState::Processing, pct, format!("Extracted {raw_name}"));
        if outputs.len() < 100 {
            outputs.push(OutputArtifact {
                name: rel_path.to_string_lossy().to_string(),
                path: out_path.to_string_lossy().to_string(),
                size_bytes: entry_bytes,
            });
        }
    }

    Ok((outputs, warnings))
}
