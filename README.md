# Forma

A lightweight (~4.2 MiB), local-first, privacy-focused file conversion desktop & Android application built with **Tauri 2**, **Rust**, **React**, **TypeScript**, and **Tailwind CSS**—engineered to run **100% offline** with zero cloud uploads and zero telemetry.

---

## 48 Offline Tools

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

### Image Tools (3)
- **Convert Images** — Convert between **PNG, JPG, JFIF, WebP, SVG, GIF, BMP, TIFF, ICO, QOI, TGA, PNM, and HDR** locally (writing PNG, JPG, WebP, BMP, TIFF, GIF, ICO, QOI) with EXIF auto-orientation, quality control, and alpha-flattening warnings.
- **Resize Images** — High-quality Lanczos3 resizing with an interactive 4-side/corner draggable preview canvas or exact pixel inputs.
- **Image Studio (Crop & Filters)** — Crop to social/aspect ratios (`1:1`, `4:5`, `16:9`, `9:16`), rotate (`90°`/`180°`/`270°`), flip, apply filters (Grayscale, Invert, Brightness, Contrast, Blur), and automatically strip EXIF/GPS metadata.

### Media Tools (11)
- **GIF Maker** — Combine a sequence of images into an animated `.gif` with custom FPS, max width, and loop count (100% pure Rust).
- **GIF Frame Extractor** — Unpack animated GIFs into individual PNG, JPEG, or WebP frames (100% pure Rust).
- **Audio Inspector & Waveform** — Inspect codec, sample rate, channels, duration, and render a live waveform canvas (`symphonia` pure Rust).
- **Audio Generator Suite** — Synthesize Tone, Noise (White/Pink/Brown), Frequency Sweep, Binaural Beats, DTMF Keypad Tones, and Metronome clicks to `.wav`.
- **Audio Editor** — Trim, Volume / Gain, Peak Normalize, Fade In/Out, Speed/Pitch, Reverse, and Mono/Stereo channel mixing to `.wav`.
- **Audio to WAV** — Convert MP3, FLAC, OGG, M4A/AAC, and WAV to uncompressed 16-bit PCM `.wav` with optional resampling.
- **Audio Joiner** — Concatenate multiple audio tracks into a single `.wav` with configurable silence gaps.
- **Video Studio** — Trim, Crop (`1:1`, `9:16`, `4:5`, `16:9`), Resize, Rotate/Flip, Speed, Mute, Compress (CRF), and convert to MP4, WebM, or GIF *(auto-detects user-installed FFmpeg; never bundled)*.
- **Video Frames & Thumbnails** — Extract a single frame, interval frame snapshots, or a contact-sheet thumbnail grid *(auto-detects user-installed FFmpeg)*.
- **Extract Audio from Video** — Rip audio tracks from MP4, MKV, WebM, MOV, AVI, or FLV to `.wav` *(auto-detects user-installed FFmpeg)*.
- **Record & Capture Studio** — Offline Screen Recorder, Webcam Recorder, Voice Recorder, and Webcam Photo with 3-second countdown and local disk save.

### Files & Archives (4)
- **ZIP Archive Studio** — Create ZIP archives, inspect contents live, or safely extract with Zip Slip & decompression bomb protection.
- **File Hasher & Checksum Verifier** — Stream SHA-256, SHA-512, SHA-1, and MD5 digests and verify expected hashes.
- **File Inspector & Hex Viewer** — Detect true file type via magic bytes, MIME guess, and 256-byte hex/ASCII dump.
- **File Locker (AES-256-GCM)** — Authenticated local file encryption/decryption (`.fenc`) with PBKDF2-HMAC-SHA256.

### Developer & Data (6)
- **JSON & CSV Studio** — Format, minify, sort keys, flatten JSON, CSV ↔ JSON, and JSON → TypeScript interfaces.
- **Diff Checker** — Side-by-side inputs with LCS unified line diff.
- **Regex Tester** — Live matching, capture indices, replacement preview, and common presets.
- **Encoder & JWT Studio** — Base64, URL & UTM tracking stripper, HTML Entities, Hex, and local JWT decoder.
- **Passwords, UUID & PII Redactor** — Cryptographic passwords, UUID v4 batches, 256-bit hex keys, and local PII masking.
- **Timestamp & Cron Helper** — Unix ↔ ISO 8601/local dates and 5-field Cron explainer.

### Text & Design (4)
- **Text & Social Counter** — Word/character/reading-time stats, live X/IG/LinkedIn/YouTube/SEO limit bars, 8 case converters, line cleanup, and extractors.
- **Live Markdown Studio** — Split-pane safe Markdown editor & `.md` export.
- **Color, WCAG & Gradients** — HEX/RGB/HSL converter, WCAG 2.1 AA/AAA contrast checker, and CSS gradient builder.
- **QR Code Studio** — URL, Text, Wi-Fi, and Contact vCard QR codes exported as PNG or SVG.

### Business & Calc (2)
- **Unit & Finance Calculators** — Length, mass, temperature, data bytes, speed + Profit Margin, Markup, Compound Interest, and Loan EMI.
- **Invoice & Receipt Studio** — Printable Invoices, Receipts, and Quotes with line items, tax math, currency selector, and PDF print export.

---

## Desktop Experience & Productivity
- **Command Palette (`Ctrl+K`)** — Instant Raycast-style fuzzy search across all 31 tools, accepted extensions (`jfif`, `svg`, `ocr`, `pptx`, `mp4`, `mp3`, `gif`), and theme/settings actions.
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
│   ├── conversion-media/     # Pure-Rust GIF, Symphonia audio inspect/edit/join/gen + auto-detected FFmpeg video engine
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
- [Building Forma for Android & Google Play Store](docs/ANDROID_BUILD_GUIDE.md)
- [Building Forma for iOS (macOS + Xcode)](docs/IOS_BUILD_GUIDE.md)
