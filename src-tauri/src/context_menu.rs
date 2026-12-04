use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ContextMenuStatus {
    pub supported: bool,
    pub enabled: bool,
    pub note: String,
}

#[cfg(windows)]
mod imp {
    use super::ContextMenuStatus;
    use winreg::enums::{HKEY_CURRENT_USER, KEY_READ, KEY_WRITE};
    use winreg::RegKey;

    const PDF_ACTIONS: &[(&str, &str, &str)] = &[
        ("01_pdf_to_word", "Convert to Word (.docx)", "pdf-to-word"),
        (
            "02_pdf_to_excel",
            "Convert to Excel (.xlsx)",
            "pdf-to-excel",
        ),
        (
            "02b_pdf_to_pptx",
            "Convert to PowerPoint (.pptx)",
            "pdf-to-pptx",
        ),
        ("03_pdf_to_images", "Convert PDF to Images", "pdf-to-images"),
        ("04_pdf_merge", "Merge PDF...", "pdf-merge"),
        ("05_pdf_split", "Split PDF...", "pdf-split"),
        ("06_pdf_rotate", "Rotate PDF...", "pdf-rotate"),
        ("07_pdf_compress", "Compress PDF...", "pdf-compress"),
        ("08_pdf_watermark", "Add Watermark...", "pdf-watermark"),
        (
            "09_pdf_page_numbers",
            "Add Page Numbers...",
            "pdf-page-numbers",
        ),
        ("10_pdf_ocr", "OCR Scanned PDF...", "pdf-ocr"),
        ("11_pdf_protect", "Protect PDF...", "pdf-protect"),
        ("12_pdf_unlock", "Unlock PDF...", "pdf-unlock"),
        ("13_pdf_organize", "Organize PDF Pages...", "pdf-organize"),
    ];

    const IMAGE_ACTIONS: &[(&str, &str, &str)] = &[
        (
            "01_image_convert",
            "Convert Image Format...",
            "image-convert",
        ),
        ("02_image_resize", "Resize Images...", "image-resize"),
        ("03_images_to_pdf", "Convert to PDF...", "images-to-pdf"),
    ];

    const OFFICE_ACTIONS: &[(&str, &str, &str)] =
        &[("01_office_to_pdf", "Convert to PDF...", "office-to-pdf")];

    const CSV_ACTIONS: &[(&str, &str, &str)] = &[(
        "01_csv_to_excel",
        "Convert to Excel (.xlsx)",
        "csv-to-excel",
    )];

    const MD_ACTIONS: &[(&str, &str, &str)] =
        &[("01_md_to_pdf", "Convert to PDF...", "markdown-to-pdf")];

    const IMAGE_EXTS: &[&str] = &[
        ".png", ".jpg", ".jpeg", ".jfif", ".webp", ".svg", ".gif", ".bmp", ".tif", ".tiff", ".ico",
        ".tga", ".qoi",
    ];
    const OFFICE_EXTS: &[&str] = &[".docx", ".doc", ".xlsx", ".xls", ".pptx", ".ppt"];
    const CSV_EXTS: &[&str] = &[".csv", ".tsv"];
    const MD_EXTS: &[&str] = &[".md", ".markdown", ".txt"];

    fn menu_key_path(ext: &str) -> String {
        format!(r"Software\Classes\SystemFileAssociations\{ext}\shell\Forma")
    }

    pub fn get_status() -> ContextMenuStatus {
        let hkcu = RegKey::predef(HKEY_CURRENT_USER);
        let enabled = hkcu
            .open_subkey_with_flags(menu_key_path(".pdf"), KEY_READ)
            .is_ok();
        ContextMenuStatus {
            supported: true,
            enabled,
            note: "Adds a 'Forma' cascading menu when right-clicking PDF, Office (Word/Excel/PowerPoint), and image files in Windows Explorer (under 'Show more options' on Windows 11).".to_string(),
        }
    }

    pub fn set_enabled(enabled: bool) -> Result<ContextMenuStatus, String> {
        let hkcu = RegKey::predef(HKEY_CURRENT_USER);
        if !enabled {
            let _ = hkcu.delete_subkey_all(menu_key_path(".pdf"));
            for ext in IMAGE_EXTS {
                let _ = hkcu.delete_subkey_all(menu_key_path(ext));
            }
            for ext in OFFICE_EXTS {
                let _ = hkcu.delete_subkey_all(menu_key_path(ext));
            }
            for ext in CSV_EXTS {
                let _ = hkcu.delete_subkey_all(menu_key_path(ext));
            }
            for ext in MD_EXTS {
                let _ = hkcu.delete_subkey_all(menu_key_path(ext));
            }
            return Ok(get_status());
        }

        let exe = std::env::current_exe()
            .map_err(|e| format!("Could not resolve Forma executable path: {e}"))?;
        let exe_str = exe.to_string_lossy().to_string();

        register_extension(&hkcu, ".pdf", &exe_str, PDF_ACTIONS)?;
        for ext in IMAGE_EXTS {
            register_extension(&hkcu, ext, &exe_str, IMAGE_ACTIONS)?;
        }
        for ext in OFFICE_EXTS {
            register_extension(&hkcu, ext, &exe_str, OFFICE_ACTIONS)?;
        }
        for ext in CSV_EXTS {
            register_extension(&hkcu, ext, &exe_str, CSV_ACTIONS)?;
        }
        for ext in MD_EXTS {
            register_extension(&hkcu, ext, &exe_str, MD_ACTIONS)?;
        }

        Ok(get_status())
    }

    fn register_extension(
        hkcu: &RegKey,
        ext: &str,
        exe_str: &str,
        actions: &[(&str, &str, &str)],
    ) -> Result<(), String> {
        let root_path = menu_key_path(ext);
        let (root_key, _) = hkcu
            .create_subkey_with_flags(&root_path, KEY_WRITE)
            .map_err(|e| format!("Failed writing registry key for {ext}: {e}"))?;
        root_key
            .set_value("MUIVerb", &"Forma")
            .map_err(|e| e.to_string())?;
        root_key
            .set_value("Icon", &format!("{exe_str},0"))
            .map_err(|e| e.to_string())?;
        root_key
            .set_value("SubCommands", &"")
            .map_err(|e| e.to_string())?;

        for (sub_id, label, tool_slug) in actions {
            let item_path = format!(r"{root_path}\shell\{sub_id}");
            let (item_key, _) = hkcu
                .create_subkey_with_flags(&item_path, KEY_WRITE)
                .map_err(|e| e.to_string())?;
            item_key
                .set_value("MUIVerb", label)
                .map_err(|e| e.to_string())?;

            let cmd_path = format!(r"{item_path}\command");
            let (cmd_key, _) = hkcu
                .create_subkey_with_flags(&cmd_path, KEY_WRITE)
                .map_err(|e| e.to_string())?;
            let command = format!("\"{exe_str}\" --tool {tool_slug} \"%1\"");
            cmd_key.set_value("", &command).map_err(|e| e.to_string())?;
        }
        Ok(())
    }
}

#[cfg(not(windows))]
mod imp {
    use super::ContextMenuStatus;

    pub fn get_status() -> ContextMenuStatus {
        ContextMenuStatus {
            supported: false,
            enabled: false,
            note: "Windows Explorer context menu integration is only available on Windows."
                .to_string(),
        }
    }

    pub fn set_enabled(_enabled: bool) -> Result<ContextMenuStatus, String> {
        Ok(get_status())
    }
}

pub use imp::{get_status, set_enabled};
