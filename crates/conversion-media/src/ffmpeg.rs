use conversion_core::{CancellationToken, ConversionError, ConversionResult};
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::time::{Duration, Instant};

#[cfg(windows)]
use std::os::windows::process::CommandExt;

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FfmpegStatus {
    pub available: bool,
    pub note: String,
}

fn find_binary(name: &str) -> Option<PathBuf> {
    let exe_name = if cfg!(windows) {
        format!("{name}.exe")
    } else {
        name.to_string()
    };

    // 1. Highest priority: bundled FFmpeg shipped with Forma Full Edition
    if let Ok(exe_path) = std::env::current_exe() {
        if let Some(exe_dir) = exe_path.parent() {
            for candidate in [
                exe_dir.join("bin").join(&exe_name),
                exe_dir.join("resources").join("bin").join(&exe_name),
                exe_dir.join(&exe_name),
            ] {
                if candidate.is_file() {
                    return Some(candidate);
                }
            }
        }
    }

    if let Ok(path_var) = std::env::var("PATH") {
        for dir in std::env::split_paths(&path_var) {
            let candidate = dir.join(&exe_name);
            if candidate.is_file() {
                return Some(candidate);
            }
        }
    }

    #[cfg(windows)]
    {
        let mut extras = vec![
            PathBuf::from(r"C:\ffmpeg\bin").join(&exe_name),
            PathBuf::from(r"C:\Program Files\ffmpeg\bin").join(&exe_name),
            PathBuf::from(r"C:\Program Files (x86)\ffmpeg\bin").join(&exe_name),
            PathBuf::from(r"C:\ProgramData\chocolatey\bin").join(&exe_name),
        ];
        if let Ok(profile) = std::env::var("USERPROFILE") {
            extras.push(PathBuf::from(&profile).join(r"scoop\shims").join(&exe_name));
        }
        if let Ok(local) = std::env::var("LOCALAPPDATA") {
            let local_pb = PathBuf::from(&local);
            extras.push(local_pb.join(r"Microsoft\WinGet\Links").join(&exe_name));
            // Also scan WinGet Packages\Gyan.FFmpeg*\ffmpeg*\bin in case Links wasn't refreshed yet
            let pkg_root = local_pb.join(r"Microsoft\WinGet\Packages");
            if let Ok(entries) = std::fs::read_dir(&pkg_root) {
                for entry in entries.flatten() {
                    let fname = entry.file_name().to_string_lossy().to_ascii_lowercase();
                    if fname.contains("ffmpeg") {
                        let p = entry.path();
                        extras.push(p.join("bin").join(&exe_name));
                        if let Ok(sub) = std::fs::read_dir(&p) {
                            for s in sub.flatten() {
                                extras.push(s.path().join("bin").join(&exe_name));
                            }
                        }
                    }
                }
            }
        }
        for c in extras {
            if c.is_file() {
                return Some(c);
            }
        }
    }

    #[cfg(not(windows))]
    {
        for dir in ["/usr/bin", "/usr/local/bin", "/opt/homebrew/bin"] {
            let c = Path::new(dir).join(&exe_name);
            if c.is_file() {
                return Some(c);
            }
        }
    }

    None
}

pub fn find_ffmpeg() -> Option<PathBuf> {
    find_binary("ffmpeg")
}

pub fn find_ffprobe() -> Option<PathBuf> {
    find_binary("ffprobe")
}

pub fn ffmpeg_status() -> FfmpegStatus {
    if find_ffmpeg().is_some() {
        FfmpegStatus {
            available: true,
            note: "Local FFmpeg detected. All Video tools run 100% offline.".to_string(),
        }
    } else {
        FfmpegStatus {
            available: false,
            note: "FFmpeg not found on this machine. Install it offline via `winget install Gyan.FFmpeg` (then restart Forma) to enable Video tools."
                .to_string(),
        }
    }
}

/// Runs a fixed FFmpeg/FFprobe binary with structured args (no shell), isolated working dir,
/// hard timeout, and immediate child termination on cancellation (Security §7.1).
pub(crate) fn run_ffmpeg_with_timeout(
    binary: &Path,
    args: &[String],
    working_dir: &Path,
    timeout_secs: u64,
    cancel: &CancellationToken,
) -> ConversionResult<Vec<u8>> {
    let mut cmd = Command::new(binary);
    cmd.args(args)
        .current_dir(working_dir)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());

    #[cfg(windows)]
    cmd.creation_flags(CREATE_NO_WINDOW);

    let mut child = cmd
        .spawn()
        .map_err(|e| ConversionError::EngineError(format!("Failed launching FFmpeg: {e}")))?;

    let deadline = Instant::now() + Duration::from_secs(timeout_secs);
    loop {
        if cancel.is_cancelled() {
            let _ = child.kill();
            let _ = child.wait();
            return Err(ConversionError::Cancelled);
        }
        match child.try_wait() {
            Ok(Some(_)) => {
                let output = child.wait_with_output()?;
                if !output.status.success() {
                    let stderr = String::from_utf8_lossy(&output.stderr);
                    let tail: String = stderr
                        .lines()
                        .rev()
                        .take(3)
                        .collect::<Vec<_>>()
                        .into_iter()
                        .rev()
                        .collect::<Vec<_>>()
                        .join(" ");
                    return Err(ConversionError::EngineError(format!(
                        "FFmpeg failed: {}",
                        tail.trim()
                    )));
                }
                return Ok(output.stdout);
            }
            Ok(None) => {
                if Instant::now() >= deadline {
                    let _ = child.kill();
                    let _ = child.wait();
                    return Err(ConversionError::EngineError(format!(
                        "FFmpeg operation timed out after {timeout_secs}s."
                    )));
                }
                std::thread::sleep(Duration::from_millis(80));
            }
            Err(e) => {
                let _ = child.kill();
                return Err(ConversionError::EngineError(e.to_string()));
            }
        }
    }
}
