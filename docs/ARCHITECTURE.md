# Forma Architecture, Security & License Matrix

## 1. Layered Architecture

Forma enforces a strict separation between UI presentation, desktop/mobile shell wiring, and pure-Rust file conversion engines:

```text
React + TypeScript + Tailwind UI (src/)
        │  Typed IPC (src/services/tauri.ts)
        ▼
Tauri 2 Shell & JobManager (src-tauri/)
        │  Bounded Semaphore (max 2 concurrent jobs) + spawn_blocking
        ▼
UI-Agnostic Rust Conversion Crates (crates/)
  ├── conversion-core    (models, magic-byte inspection, limits, batch scanner, TempWorkspace)
  ├── conversion-images  (image + resvg, EXIF auto-orientation, Lanczos3 resize)
  ├── conversion-pdf     (lopdf, Organize/Compress/Watermark/OCR/AES-256/Markdown, PdfRenderer)
  └── conversion-office  (Office COM / LibreOffice, Word Reflow, (X,Y) Excel, PPTX, CSV)
```

### Crate Dependency Rules
- `conversion-core` has **zero** UI, Tauri, or platform-shell dependencies.
- `conversion-images` depends only on `conversion-core`.
- `conversion-pdf` depends only on `conversion-core` and `conversion-images`.
- `conversion-office` depends only on `conversion-core` and `conversion-pdf`.
- `src-tauri` is a thin adapter: command handlers delegate immediately to the crates and `JobManager`.

---

## 2. Privacy & Security Invariants

1. **100% Local Processing:** Zero telemetry, zero accounts, zero network uploads. Strict Content Security Policy (`default-src 'self'; img-src 'self' data: blob:`).
2. **Magic-Byte Validation:** File types are verified by binary signatures (`%PDF-`, PNG/JPEG/WebP/GIF/BMP/TIFF/ICO/QOI/HDR headers, OOXML ZIP internal entries, OLE2 signatures, UTF-8 text checks)—never trusting extensions alone.
3. **Resource & DoS Caps:**
   - Maximum file size: `500 MB` (`MAX_FILE_SIZE_BYTES`)
   - Maximum image dimensions: `25,000 × 25,000` (`MAX_IMAGE_DIMENSION`)
   - Maximum image decode allocation: `512 MiB` (`MAX_DECODE_ALLOC_BYTES`)
   - Maximum PDF page count: `5,000` (`MAX_PDF_PAGES`)
   - Maximum single-folder batch import: `100` files (`MAX_BATCH_FOLDER_FILES`)
4. **Non-Destructive Output:** Source files are never overwritten. Output filenames use `unique_output_path` (`name (1).ext`, `name (2).ext`, ...) and are validated before being finalized out of an isolated `TempWorkspace`.
5. **Safe Output Opening:** `open_output_file` enforces a strict allowlist of known safe document/image extensions—refusing executables or scripts.
6. **Automatic Temp Cleanup:** `TempWorkspace` deletes its directory on `Drop` (success, failure, or cancellation), and `cleanup_stale_workspaces()` sweeps any interrupted workspaces on next launch.
7. **Sanitized Diagnostics:** Diagnostics export contains app version, OS/arch, and engine summaries only—never user file paths or document contents.

---

## 3. Engine & Open-Source License Matrix

| Component | Engine / Crate | License | Notes |
| --- | --- | --- | --- |
| Desktop & Mobile Shell | Tauri 2 (`tauri`, `tauri-plugin-dialog`, `tauri-plugin-opener`, `tauri-plugin-single-instance`) | MIT / Apache-2.0 | Uses OS WebView2 on Windows, WKWebView on iOS. |
| Frontend UI | React 19, TypeScript, Tailwind CSS v4, Lucide Icons | MIT / ISC | Neutral zinc palette, restrained indigo accent, `1.75` icon stroke. |
| PDF Structure & Security | `lopdf` 0.36 | MIT | Pure Rust; AES-256 encryption/decryption, merge/split/rotate/organize/compress/watermark/numbering/markdown. |
| PDF Rasterization & OCR (Windows) | `windows` (`Windows.Data.Pdf`, `Windows.Media.Ocr`) | MIT / Apache-2.0 | Built into Windows 10/11; zero external DLL bloat. |
| PDF Rasterization (iOS) | `PdfRenderer` trait (`ios_renderer.rs`) | Apple SDK | Ready to bind `PDFKit` on macOS/Xcode. |
| Raster Images | `image` 0.25 | MIT / Apache-2.0 | PNG, JPG, JFIF, WebP, GIF, BMP, TIFF, ICO, QOI, TGA, PNM, HDR + EXIF orientation. |
| Vector SVG | `resvg` 0.45 | MPL-2.0 | Pure-Rust SVG rasterizer with HD scaling. |
| OOXML Packaging | `zip` | MIT | Pure-Rust `.docx`, `.xlsx`, `.pptx` container creation and inspection. |
| Windows Registry | `winreg` | MIT | `HKCU` Explorer context menu registration (no elevation required). |
| Office → PDF | Local Microsoft Office COM or LibreOffice headless | User-installed | Auto-detected offline; never bundled into the installer. |

---

## 4. Codebase Modularity Standard

Enforced automatically by [scripts/check-quality.ps1](../scripts/check-quality.ps1):
- **Hard limit:** `0` source files over **500 lines** (build gate fails if exceeded).
- **Review threshold:** Files between `301–500` lines are flagged for review; target size is `150–300` lines.
- **Zero-warning policy:** `tsc --noEmit`, `cargo fmt --all --check`, and `cargo clippy --workspace --all-targets -- -D warnings` must all pass cleanly.

