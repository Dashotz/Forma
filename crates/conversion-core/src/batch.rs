use crate::errors::{ConversionError, ConversionResult};
use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};

/// Safety cap for single-folder batch imports and per-job batch size (Security §4.1).
pub const MAX_BATCH_FOLDER_FILES: usize = 100;

/// Validates a user-selected output directory in Rust: rejects `..` path traversal components,
/// verifies the target is an existing directory, and returns its canonicalized path.
pub fn validate_output_dir(dir: &Path) -> ConversionResult<PathBuf> {
    if dir
        .components()
        .any(|c| matches!(c, std::path::Component::ParentDir))
    {
        return Err(ConversionError::InvalidOptions(
            "Output directory path cannot contain '..' traversal segments.".to_string(),
        ));
    }
    if !dir.is_dir() {
        return Err(ConversionError::InvalidOptions(
            "Selected output directory does not exist or is not a folder.".to_string(),
        ));
    }
    let canonical = fs::canonicalize(dir)?;
    let s = canonical.to_string_lossy();
    Ok(PathBuf::from(s.strip_prefix(r"\\?\").unwrap_or(&s)))
}

/// Scans a single folder (top-level files only) for files matching `allowed_extensions`,
/// skipping hidden/Office-lock files, sorting deterministically, and capping at `max_files`.
pub fn list_matching_files_in_folder(
    dir: &Path,
    allowed_extensions: &[String],
    max_files: usize,
) -> ConversionResult<Vec<PathBuf>> {
    if !dir.is_dir() {
        return Err(ConversionError::FileNotFound(
            dir.to_string_lossy().to_string(),
        ));
    }

    let allowed: HashSet<String> = allowed_extensions
        .iter()
        .map(|e| e.trim().trim_start_matches('.').to_ascii_lowercase())
        .filter(|e| !e.is_empty())
        .collect();

    if allowed.is_empty() {
        return Ok(Vec::new());
    }

    let cap = max_files.clamp(1, MAX_BATCH_FOLDER_FILES);
    let mut matches: Vec<PathBuf> = Vec::new();

    for entry in fs::read_dir(dir)? {
        let Ok(entry) = entry else { continue };
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        let Some(name) = path.file_name().and_then(|n| n.to_str()) else {
            continue;
        };
        // Skip hidden files and Microsoft Office temporary lock files (~$...)
        if name.starts_with('.') || name.starts_with("~$") {
            continue;
        }
        let ext = path
            .extension()
            .and_then(|e| e.to_str())
            .map(|e| e.to_ascii_lowercase())
            .unwrap_or_default();
        if allowed.contains(&ext) {
            matches.push(path);
        }
    }

    matches.sort_by(|a, b| {
        let na = a
            .file_name()
            .map(|n| n.to_string_lossy().to_ascii_lowercase())
            .unwrap_or_default();
        let nb = b
            .file_name()
            .map(|n| n.to_string_lossy().to_ascii_lowercase())
            .unwrap_or_default();
        na.cmp(&nb)
    });
    matches.truncate(cap);
    Ok(matches)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::TempWorkspace;

    #[test]
    fn scans_matching_extensions_skips_hidden_and_respects_cap() {
        let ws = TempWorkspace::new().unwrap();
        fs::write(ws.file_path("b.png"), b"1").unwrap();
        fs::write(ws.file_path("a.JPG"), b"2").unwrap();
        fs::write(ws.file_path("c.txt"), b"3").unwrap();
        fs::write(ws.file_path(".hidden.png"), b"4").unwrap();
        fs::write(ws.file_path("~$lock.png"), b"5").unwrap();
        fs::create_dir(ws.file_path("nested")).unwrap();
        fs::write(ws.path().join("nested").join("deep.png"), b"6").unwrap();

        let found =
            list_matching_files_in_folder(ws.path(), &["png".to_string(), "jpg".to_string()], 10)
                .unwrap();
        let names: Vec<String> = found
            .iter()
            .map(|p| p.file_name().unwrap().to_string_lossy().to_string())
            .collect();
        assert_eq!(names, vec!["a.JPG", "b.png"]);

        let capped =
            list_matching_files_in_folder(ws.path(), &["png".to_string(), "jpg".to_string()], 1)
                .unwrap();
        assert_eq!(capped.len(), 1);
    }

    #[test]
    fn rejects_path_traversal_and_neutralizes_reserved_filenames() {
        let ws = TempWorkspace::new().unwrap();
        let traversal = ws.path().join("..").join("outside");
        assert!(matches!(
            validate_output_dir(&traversal),
            Err(ConversionError::InvalidOptions(_))
        ));
        assert!(validate_output_dir(ws.path()).is_ok());

        // Windows reserved device names & HTML-like strings in filenames
        assert_eq!(crate::sanitize_filename("CON"), "_CON");
        assert_eq!(crate::sanitize_filename("nul"), "_nul");
        assert_eq!(crate::sanitize_filename("com1"), "_com1");
        assert_eq!(
            crate::sanitize_filename("<script>alert(1)</script>"),
            "_script_alert(1)__script_"
        );
    }
}
