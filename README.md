# Forma

A lightweight (~3.8 MiB), local-first, privacy-focused file conversion desktop application built with **Tauri 2**, **Rust**, **React**, **TypeScript**, and **Tailwind CSS**—inspired by the simplicity of iLovePDF, engineered to run **100% offline** on Windows with an iOS-ready Rust core.

---

## 20 Offline Tools

### PDF Tools (12)
- **Merge PDF** — Combine multiple PDFs in custom order while preserving page sizes.
- **Split PDF** — Extract every page individually or split by custom ranges (`1-3, 5, 7-9`).
- **Rotate PDF** — Rotate all or selected pages clockwise by `90°`, `180°`, or `270°`.
- **Organize PDF** — Visual page-thumbnail grid to drag-and-drop reorder, rotate individual pages (`+90°`), or remove unwanted pages.
- **Compress PDF** — Lossless stream/object pruning (`Low`) or smart JPEG re-encoding (`Medium` / `High`) with size-reduction feedback.
- **Watermark PDF** — Semi-transparent text watermarks (`Center 45°`, `Top Right`, `Bottom Center`) with opacity, font size, and page range options.
- **Page Numbers** — Footer/header numbering (`Page 1 of N`, `1 / N`, `1`) with custom start index and page ranges.
- **OCR Scanned PDF** — Make scanned PDFs searchable (`3 Tr` invisible text layer) or extract plain `.txt` offline using Windows' built-in `Windows.Media.Ocr` engine.
- **Protect PDF** — Encrypt PDF documents locally with AES-256 password protection.
- **Unlock PDF** — Remove password protection from encrypted PDFs using your password.
- **PDF to Images** — Export pages to PNG, JPEG, or WebP at `96` / `150` / `300` DPI using the native OS PDF renderer (`Windows.Data.Pdf` on Windows; `PDFKit` adapter ready for iOS).
- **Images to PDF** — Combine images into a multi-page PDF with A4 / Letter / Fit sizing, orientation, and margins.
- **Markdown to PDF** — Convert `.md`, `.markdown`, and `.txt` files into clean, paginated A4/Letter PDFs with headings, lists, blockquotes, horizontal rules, and shaded code blocks.

### Office Conversions (5)
- **Office to PDF** — Convert `.docx`, `.doc`, `.xlsx`, `.xls`, `.pptx`, and `.ppt` to PDF locally via installed **Microsoft Office** or **LibreOffice headless**.
- **PDF to Word (`.docx`)** — Uses Microsoft Word's native PDF Reflow engine offline on Windows (with automatic original-page-count fitting), falling back to pure-Rust OOXML extraction elsewhere.
- **PDF to Excel (`.xlsx`)** — Extracts bordered tables via Office automation and uses a pure-Rust `(X, Y)` PDF coordinate grid extractor for borderless tables (preserving empty columns without shifting).
- **PDF to PowerPoint (`.pptx`)** — Turns PDF pages into crisp PowerPoint slides (auto-detecting 16:9 widescreen vs. portrait) with PowerPoint-strict OOXML packaging.
- **CSV to Excel (`.xlsx`)** — RFC-4180 CSV/TSV parser (quoted commas, escaped quotes, auto-fitted columns) to clean `.xlsx` workbooks 100% offline.

### Image Tools (2)
- **Convert Images** — Convert between **PNG, JPG, JFIF, WebP, SVG, GIF, BMP, TIFF, ICO, QOI, TGA, PNM, and HDR** locally (writing PNG, JPG, WebP, BMP, TIFF, GIF, ICO, QOI) with EXIF auto-orientation, quality control, and alpha-flattening warnings.
- **Resize Images** — High-quality Lanczos3 resizing with an interactive 4-side/corner draggable preview canvas or exact pixel inputs.

---

## Desktop Experience & Productivity
- **Command Palette (`Ctrl+K`)** — Instant Raycast-style fuzzy search across all 20 tools, accepted extensions (`jfif`, `svg`, `ocr`, `pptx`), and theme/settings actions.
- **Keyboard Shortcuts** — `Ctrl+K` (Command Palette), `Ctrl+O` (Browse files), `Ctrl+Enter` (Run conversion), `Esc` (Close modal / Back).
- **Batch Folder Import** — Multi-file tools include **Add entire folder** to scan and queue up to 100 matching files in one click (skipping hidden and Office lock files).
- **In-App Output Preview Lightbox** — Click **Preview** on any generated PDF or image to inspect it full-size right inside Forma (with keyboard `←`/`→` multi-page PDF navigation).
- **Local Conversion History** — Quick access to recent completed outputs on the Home screen (local metadata only, never document contents) with 1-click **Open**, **Preview**, **Folder**, and **Clear**.
- **Windows Explorer Right-Click Menu** — Automatically registered under `HKCU` during NSIS install (no admin rights needed), cleanly removed on uninstall, and toggleable live in **Settings**.
- **Single-Instance Window Reuse** — Right-clicking additional files focuses the existing Forma window and loads/appends them automatically.

---

## Project Architecture

```text
forma/
├── crates/
│   ├── conversion-core/      # UI-agnostic models, magic-byte inspection, limits, batch scanner, temp workspaces
│   ├── conversion-images/    # Rust image + resvg decoding/encoding, EXIF orientation, Lanczos3 resize, thumbnails
│   ├── conversion-pdf/       # lopdf manipulation, Organize/Compress/Watermark/Numbers/OCR/AES-256/Markdown, PdfRenderer
│   └── conversion-office/    # Office -> PDF, Word PDF Reflow, (X,Y) grid Excel, PowerPoint .pptx, CSV -> Excel
├── src-tauri/                # Tauri 2 shell, JobManager, CLI args, single-instance, Windows context menu
│   └── windows/hooks.nsh     # NSIS post-install / pre-uninstall context menu hooks
├── src/                      # React + TypeScript + Tailwind CSS feature-first UI
│   ├── components/           # Shared UI primitives (Dropzone, FileList, PreviewModal, CommandPalette, Resizer)
│   ├── features/             # Feature modules (home, history, images, office, pdf, workspace)
│   ├── hooks/                # Settings & local conversion history hooks
│   ├── services/             # Typed Tauri IPC wrappers
│   └── types/                # Domain models & tool registry
├── scripts/
│   └── check-quality.ps1     # Strict quality gate (<= 500 lines, tsc, Vitest, rustfmt, clippy -D warnings, cargo test)
└── docs/
    ├── ARCHITECTURE.md       # System layers, license matrix, security invariants, modularity rules
    ├── RELEASE_AND_SIGNING.md # Release gate, NSIS packaging, code signing & update strategy
    └── IOS_BUILD_GUIDE.md    # macOS + Xcode iOS build & PDFKit integration guide
```

---

## Development & Verification

### Prerequisites (Windows)
- [Rust](https://rustup.rs/) (`stable-x86_64-pc-windows-msvc`)
- [Node.js LTS](https://nodejs.org/)
- Microsoft C++ Build Tools (*Desktop development with C++* workload)
- Microsoft Edge WebView2 Runtime (preinstalled on Windows 10/11)

### Common Commands
```powershell
# Install frontend dependencies
npm install

# Run in development mode (hot reload)
npm run tauri dev

# Run the full strict quality gate (file-size audit, tsc, Vitest, cargo fmt, clippy -D warnings, cargo test)
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/check-quality.ps1

# Build production Windows .exe and NSIS installer
npm run tauri build
```

Release artifacts are written to:
- `target/release/forma.exe`
- `target/release/bundle/nsis/Forma_0.1.0_x64-setup.exe`

### Further Documentation
- [Architecture, Security & License Matrix](docs/ARCHITECTURE.md)
- [Release Checklist, Code Signing & Updates](docs/RELEASE_AND_SIGNING.md)
- [Building Forma for iOS (macOS + Xcode)](docs/IOS_BUILD_GUIDE.md)
