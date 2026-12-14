use conversion_core::{CancellationToken, ConversionError, ConversionResult};
#[cfg(windows)]
use std::path::Path;
use std::path::PathBuf;
use std::process::Command;

#[cfg(windows)]
use std::os::windows::process::CommandExt;

#[cfg(windows)]
pub(crate) const CREATE_NO_WINDOW: u32 = 0x0800_0000;
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum OfficeEngine {
    LibreOffice(PathBuf),
    MicrosoftOffice,
    None,
}

pub fn find_libreoffice() -> Option<PathBuf> {
    let candidates = [
        r"C:\Program Files\LibreOffice\program\soffice.exe",
        r"C:\Program Files (x86)\LibreOffice\program\soffice.exe",
        "/Applications/LibreOffice.app/Contents/MacOS/soffice",
        "/usr/bin/soffice",
        "/usr/local/bin/soffice",
    ];
    for c in candidates {
        let p = PathBuf::from(c);
        if p.is_file() {
            return Some(p);
        }
    }
    None
}

#[cfg(windows)]
fn has_microsoft_office() -> bool {
    let roots = [
        r"C:\Program Files\Microsoft Office\root\Office16",
        r"C:\Program Files (x86)\Microsoft Office\root\Office16",
        r"C:\Program Files\Microsoft Office\Office16",
        r"C:\Program Files (x86)\Microsoft Office\Office16",
    ];
    roots.iter().any(|r| {
        let p = Path::new(r);
        p.join("WINWORD.EXE").is_file()
            || p.join("EXCEL.EXE").is_file()
            || p.join("POWERPNT.EXE").is_file()
    })
}

#[cfg(not(windows))]
fn has_microsoft_office() -> bool {
    false
}

pub fn detect_office_engine() -> OfficeEngine {
    if let Some(lo) = find_libreoffice() {
        return OfficeEngine::LibreOffice(lo);
    }
    if has_microsoft_office() {
        return OfficeEngine::MicrosoftOffice;
    }
    OfficeEngine::None
}

#[cfg(windows)]
pub(crate) fn has_microsoft_word() -> bool {
    let roots = [
        r"C:\Program Files\Microsoft Office\root\Office16",
        r"C:\Program Files (x86)\Microsoft Office\root\Office16",
        r"C:\Program Files\Microsoft Office\Office16",
        r"C:\Program Files (x86)\Microsoft Office\Office16",
    ];
    roots
        .iter()
        .any(|r| Path::new(r).join("WINWORD.EXE").is_file())
}

#[cfg(not(windows))]
pub(crate) fn has_microsoft_word() -> bool {
    false
}

pub(crate) fn run_command_with_timeout(
    cmd: &mut Command,
    timeout_secs: u64,
    cancel: &CancellationToken,
    engine_label: &str,
) -> ConversionResult<()> {
    use std::time::{Duration, Instant};

    cmd.stdout(std::process::Stdio::piped());
    cmd.stderr(std::process::Stdio::piped());

    let mut child = cmd.spawn().map_err(|e| {
        ConversionError::EngineError(format!("Failed to launch {engine_label}: {e}"))
    })?;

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
                    return Err(ConversionError::EngineError(format!(
                        "{engine_label} conversion failed: {}",
                        stderr.trim()
                    )));
                }
                return Ok(());
            }
            Ok(None) => {
                if Instant::now() >= deadline {
                    let _ = child.kill();
                    let _ = child.wait();
                    return Err(ConversionError::EngineError(format!(
                        "{engine_label} conversion timed out after {timeout_secs}s."
                    )));
                }
                std::thread::sleep(Duration::from_millis(100));
            }
            Err(e) => {
                let _ = child.kill();
                return Err(ConversionError::EngineError(e.to_string()));
            }
        }
    }
}

#[cfg(windows)]
fn fixed_powershell_exe() -> PathBuf {
    if let Ok(root) = std::env::var("SystemRoot") {
        let candidate = PathBuf::from(root)
            .join("System32")
            .join("WindowsPowerShell")
            .join("v1.0")
            .join("powershell.exe");
        if candidate.is_file() {
            return candidate;
        }
    }
    PathBuf::from("powershell.exe")
}

#[cfg(windows)]
pub(crate) fn run_powershell_with_timeout(
    static_script: &str,
    env_vars: &[(&str, &str)],
    working_dir: &Path,
    timeout_secs: u64,
    cancel: &CancellationToken,
) -> ConversionResult<()> {
    let mut cmd = Command::new(fixed_powershell_exe());
    cmd.args([
        "-NoProfile",
        "-NonInteractive",
        "-ExecutionPolicy",
        "Bypass",
        "-Command",
        static_script,
    ]);
    cmd.current_dir(working_dir);
    for (k, v) in env_vars {
        cmd.env(k, v);
    }
    cmd.creation_flags(CREATE_NO_WINDOW);
    run_command_with_timeout(&mut cmd, timeout_secs, cancel, "Microsoft Office")
}

#[cfg(windows)]
pub(crate) fn has_microsoft_excel() -> bool {
    let roots = [
        r"C:\Program Files\Microsoft Office\root\Office16",
        r"C:\Program Files (x86)\Microsoft Office\root\Office16",
        r"C:\Program Files\Microsoft Office\Office16",
        r"C:\Program Files (x86)\Microsoft Office\Office16",
    ];
    roots
        .iter()
        .any(|r| Path::new(r).join("EXCEL.EXE").is_file())
}

#[cfg(not(windows))]
pub(crate) fn has_microsoft_excel() -> bool {
    false
}

pub fn office_engine_summary() -> String {
    match detect_office_engine() {
        OfficeEngine::LibreOffice(_) => {
            if has_microsoft_word() {
                "LibreOffice headless + Microsoft Office native PDF Reflow (high-fidelity PDF → Word/Excel)".to_string()
            } else {
                "LibreOffice headless (Office → PDF) + Pure-Rust OOXML (PDF → Word/Excel)".to_string()
            }
        }
        OfficeEngine::MicrosoftOffice => {
            "Microsoft Office native engine (Office → PDF & high-fidelity PDF → Word/Excel)".to_string()
        }
        OfficeEngine::None => {
            "Pure-Rust OOXML (PDF → Word/Excel); install Microsoft Office or LibreOffice for full layout fidelity".to_string()
        }
    }
}
