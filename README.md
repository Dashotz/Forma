# Forma

A lightweight (**~4.53 MiB** Windows installer), local-first, privacy-focused desktop & Android utility workbench built with **Tauri 2**, **Rust**, **React**, **TypeScript**, and **Tailwind CSS**—engineered to run **100% offline** with zero cloud uploads and zero telemetry.

---

## 59 Offline Tools across 8 Categories

### PDF Tools (15)
- **Merge PDF** — Combine multiple PDFs in custom order while preserving page sizes.
- **Split PDF** — Extract every page individually or split by custom ranges (`1-3, 5, 7-9`).
- **Rotate PDF** — Rotate all or selected pages clockwise by `90°`, `180°`, or `270°` (respecting inherited `/Rotate`).
- **Organize PDF** — Visual page-thumbnail grid to drag-and-drop reorder, rotate individual pages (`+90°`), or remove unwanted pages.
- **Compress PDF** — Lossless stream/object pruning (`Low`) or smart JPEG re-encoding (`Medium` / `High`) while safely preserving transparency masks and CMYK print profiles.
- **Watermark PDF** — Stamp semi-transparent **Text** or **Photo / Logo** (with PNG alpha transparency) watermarks (`Center`, `Top Right`, `Bottom Center`) with opacity, size, page ranges, and full `/Rotate` + `/CropBox` coordinate accuracy.
- **Page Numbers** — Footer/header numbering (`Page 1 of N`, `1 / N`, `1`) with custom start index, page ranges, and rotated-page support.
- **OCR Scanned PDF** — Make scanned PDFs searchable (`3 Tr` invisible text layer) or extract plain `.txt` offline at **300 DPI** with automatic **colored watermark/seal suppression & dark-ink sharpening** using Windows' built-in `Windows.Media.Ocr` engine.
- **Protect PDF** — Encrypt PDF documents locally with AES-256 password protection.
- **Unlock PDF** — Remove password protection from encrypted PDFs using your password.
- **PDF to Images** — Export pages to PNG, JPEG, or WebP at `96` / `150` / `300` DPI using the native OS PDF renderer (`Windows.Data.Pdf` on Windows; `PDFKit` adapter ready for iOS).
- **Images to PDF** — Combine images into a multi-page PDF with A4 / Letter / Fit sizing, orientation, and margins.
- **Markdown to PDF** — Convert `.md`, `.markdown`, and `.txt` files into clean, paginated A4/Letter PDFs with headings, lists, blockquotes, horizontal rules, and shaded code blocks.
- **PDF Power Studio** — Inspect embedded fonts/objects/metadata, strip PDF metadata, extract plain `.txt`, stamp **Bates numbers**, generate **2-Up / 4-Up Print Sheets**, visually **Compare 2 PDFs** (Red Diff Overlay & Side-by-Side), and **Strip Office Metadata** (`.docx`/`.xlsx`/`.pptx`).
- **PDF Sign & Redact Studio** — Draw handwritten signatures (**Blue**, **Black**, **Red** ink) or permanent blackout redaction boxes (with live drag preview) across multiple pages and **Save Multi-Page PDF** (keeping untouched pages 100% vector-intact) or flattened PNG.

### Office Conversions (5)
- **Office to PDF** — Convert `.docx`, `.doc`, `.xlsx`, `.xls`, `.pptx`, and `.ppt` to PDF locally via installed **Microsoft Office** or **LibreOffice headless**.
- **PDF to Word (`.docx`)** — Two local modes: **Editable Reflow (Word)** (automatically detects scanned image-only PDFs and cleans colored watermarks at 300 DPI before Word OCR, while preserving shapes/tables on digital PDFs) and **Exact Visual Layout** (pixel-exact 1:1 per-page dimensions with zero text/seal overlap shift).
- **PDF to Excel (`.xlsx`)** — Bridges Word's reflowed tables via Filtered HTML directly into Excel (preserving merged cells `colspan`/`rowspan`, shading colors, font colors, and borders), plus an **Instant Coordinate Grid** (pure-Rust `(X, Y)` extractor for borderless tables).
- **PDF to PowerPoint (`.pptx`)** — Renders PDF pages into pixel-exact PowerPoint slides (`150` / `200` / `300` DPI) matching the original PDF's exact aspect ratio, with an option to **merge 2+ PDFs into 1 `.pptx` deck**.
- **CSV to Excel (`.xlsx`)** — RFC-4180 CSV/TSV parser (quoted commas, escaped quotes, auto-fitted columns) to clean `.xlsx` workbooks 100% offline.

### Image Tools (7)
- **Convert Images** — Convert between **PNG, JPG, JFIF, WebP, SVG, GIF, BMP, TIFF, ICO, QOI, TGA, PNM, and HDR** locally with EXIF auto-orientation, auto-disabling of matching source formats, alpha-flattening warnings, and **Target Max File Size Compression** (`< 200 KB`, `< 500 KB`, `< 1 MB`, `< 2 MB`, or custom KB).
- **Resize Images** — High-quality Lanczos3 resizing with an interactive 4-side/corner draggable preview canvas or exact pixel inputs — **preserves animated GIF frames and timing**.
- **Image Studio (Crop & Filters)** — Crop to social/aspect ratios (`1:1`, `4:5`, `16:9`, `9:16`), rotate (`90°`/`180°`/`270°`), flip, apply filters (Grayscale, Invert, Brightness, Contrast, Blur), and automatically strip EXIF/GPS metadata.
- **Screenshot Mockup Studio** — Wrap screenshots (file upload or **`Ctrl+V` clipboard paste**) in macOS, Windows, Browser, or Phone frames with gradient backdrops, padding, and corner radius up to 4K.
- **Creative Image Studio** — Instant 60 FPS **Background Removal & Signature Ink Lift**, **Meme Maker**, **Text or Photo/Logo Watermark** (with opacity, size, and position), **Pixelate Redact** (live drag preview), **Before / After split slider**, `Ctrl+V` paste, and full-res PNG export.
- **Favicon & App Icon Studio** — Generate crisp `16×16`, `32×32`, `180×180`, `192×192`, and `512×512` PNG icons (individual or **Save All 5 Sizes**) with live browser-tab & mobile-icon previews, padding, shape selector, and HTML `<link>` snippet.
- **ID & Passport Photo Maker** — Create **2×2 in**, **1×1 in**, **Passport (35×45 mm)**, and **Visa (50×50 mm)** photos (`Ctrl+V` paste, zoom/pan, background swatches) and export as a **Single 300 DPI PNG** or a **Printable 4R (4×6 in) Cut Sheet**.

### Media Tools (11)
- **GIF Maker** — Combine an image sequence into an animated `.gif` with aspect-preserving framing, custom FPS, max width, and loop count (100% pure Rust).
- **GIF Frame Extractor** — Unpack animated GIFs into individual PNG, JPEG, or WebP frames (100% pure Rust).
- **Audio Generator Suite** — Synthesize and live-preview Tone, Noise (White/Pink/Brown), Frequency Sweep, Binaural Beats, DTMF Keypad Tones, and Metronome clicks to `.wav`.
- **Audio Editor & Inspector** — Built-in **Play Preview**, live codec/sample-rate/channel inspection & waveform canvas (`symphonia`), plus Trim, Volume/Gain, Peak Normalize, Fade In/Out, Speed/Pitch, Reverse, Silence Removal, Mono/Stereo routing, and export as **WAV, MP3, FLAC, OGG, or M4A**.
- **Audio to WAV** — Convert MP3, FLAC, OGG, M4A/AAC, AIFF, and WAV to uncompressed 16-bit PCM `.wav` with optional resampling.
- **Audio Joiner** — Concatenate multiple audio tracks with configurable silence gaps or smooth crossfades and save as **WAV, MP3, FLAC, OGG, or M4A**.
- **Video Studio** — Trim, Crop (`1:1`, `9:16`, `4:5`, `16:9`), Resize, Rotate/Flip, Speed, Mute, Compress (CRF or **Target MB** for Discord/Email), and convert to MP4, WebM, or GIF *(auto-detects user-installed FFmpeg across PATH, WinGet, Scoop, and Chocolatey; never bundled)*.
- **Video Frames & Thumbnails** — Extract a single frame, interval frame snapshots, or a contact-sheet thumbnail grid *(uses local FFmpeg)*.
- **Extract Audio from Video** — Rip audio tracks from MP4, MKV, WebM, MOV, AVI, or FLV to `.wav` *(uses local FFmpeg)*.
- **Record & Capture Studio** — Stable **60 FPS / 30 FPS Screen Recorder** (with mid-record **Switch Screen**, **Pause / Resume**, **Mic + System Audio mix**, and 4-corner **Camera PiP**), plus Webcam Recorder, Voice Recorder, and 3-second countdown Webcam Photo.
- **Subtitle Studio (`.srt` / `.vtt`)** — Convert **SRT ↔ WebVTT ↔ Plain Transcript** and shift out-of-sync subtitle timestamps by `±` seconds locally.

### Files & Archives (4)
- **ZIP Archive Studio** — Create ZIP archives, inspect contents live, or safely extract with Zip Slip & decompression bomb protection.
- **File Hasher & Checksum Verifier** — Stream SHA-256, SHA-512, SHA-1, and MD5 digests and verify expected hashes.
- **File Inspector & Hex Viewer** — Detect true file type via magic bytes, MIME guess, and 256-byte hex/ASCII dump.
- **File Locker (AES-256-GCM)** — Authenticated local file encryption/decryption (`.fenc`) with PBKDF2-HMAC-SHA256.

### Developer & Data (9)
- **JSON & CSV Studio** — Format, minify, sort keys, flatten JSON, CSV ↔ JSON, and JSON → TypeScript interfaces.
- **Diff Checker** — Side-by-side inputs with LCS unified line diff.
- **Regex Tester** — Live matching, capture indices, replacement preview, and common presets.
- **Encoder & JWT Studio** — Base64, URL & UTM tracking stripper, HTML Entities, Hex, and local JWT decoder.
- **Passwords, UUID & PII Redactor** — Cryptographic passwords, UUID v4 batches, 256-bit hex keys, and local PII masking.
- **Timestamp & Cron Helper** — Unix ↔ ISO 8601/local dates and 5-field Cron explainer.
- **Code Formatter & cURL Converter** — Format SQL/XML/HTML/CSS and convert `curl` commands into Fetch, Axios, Python, or Rust snippets.
- **Subnet CIDR & chmod** — IPv4 CIDR network/host calculator and interactive Unix `chmod` octal/symbolic builder.
- **Key Pairs & 2FA TOTP** — Local WebCrypto RSA-2048 & ECDSA P-256 PEM key generation and live 6-digit RFC 6238 TOTP codes.

### Text & Design (5)
- **Text & Social Counter** — Word/character/reading-time stats, live X/IG/LinkedIn/YouTube/SEO limit bars, 8 case converters, line cleanup, extractors, Undo history, and live feedback.
- **Live Markdown Studio** — Split-pane safe Markdown editor & `.md` export.
- **Color, WCAG & Gradients** — HEX/RGB/HSL converter, WCAG 2.1 AA/AAA contrast checker, and CSS gradient builder.
- **QR Code Studio** — URL, Text, Wi-Fi, and Contact vCard QR codes exported as PNG or SVG.
- **Barcode & QR Scanner** — Vector Code 39 barcode SVG generator and local image QR/barcode scanner.

### Business & Calc (3)
- **Unit & Finance Calculators** — Length, mass, temperature, data bytes, speed + Profit Margin, Markup, Compound Interest, and Loan EMI.
- **Invoice & Receipt Studio** — Printable Invoices, Receipts, Quotes, Purchase Orders, Packing Slips, and Expense Reports with tax math and PDF print export.
- **Pomodoro, Stopwatch & World Clocks** — Focus timer, lap stopwatch, and live world time zone board.

---

## Desktop Experience & Productivity
- **Universal Drop & Pinned Favorites** — Drop any file onto the Home screen to jump straight to recommended tools, and pin your most-used tools to the top.
- **Command Palette (`Ctrl+K`)** — Instant fuzzy search across all 59 tools, extensions, and theme/settings actions.
- **Keyboard Shortcuts** — `Ctrl+K` (Command Palette), `Ctrl+O` (Browse files), `Ctrl+Enter` (Run conversion), `Ctrl+V` (Paste clipboard images in studios), `Esc` (Close modal / Back).
- **Batch Folder Import** — Multi-file tools include **Add entire folder** to scan and queue up to 100 matching files in one click.
- **In-App Output Preview Lightbox** — Preview generated PDFs and images full-size inside Forma with keyboard `←`/`→` multi-page navigation.
- **Windows Explorer Right-Click Menu & Single-Instance Reuse** — Registered under `HKCU` on install (no admin rights required), cleanly removed on uninstall, and toggleable in **Settings**.

---

## Windows SmartScreen Notice & Verification
Because Forma is an independent, free desktop build without a paid Authenticode certificate, Windows Defender SmartScreen may display *"Windows protected your PC"* or *"Unknown publisher"* on first launch:
- In Chrome/Edge: click **`⋯` → Keep → Show more → Keep anyway**.
- In Windows SmartScreen: click **More info → Run anyway**.
- Verify installer integrity anytime against `SHA256SUMS.txt` using PowerShell:
  ```powershell
  Get-FileHash .\Forma_0.1.0_x64-setup.exe -Algorithm SHA256
  ```

---

## Project Architecture

```text
forma/
├── crates/
│   ├── conversion-core/      # UI-agnostic models, magic-byte inspection, limits, batch scanner, temp workspaces
│   ├── conversion-files/     # Pure-Rust ZIP (Zip Slip protected), streaming hashes, hex inspector, AES-256-GCM .fenc
│   ├── conversion-images/    # Rust image + resvg, EXIF orientation, animated GIF resize, target-size JPEG, OCR prep
│   ├── conversion-media/     # Pure-Rust GIF, Symphonia audio edit/join/gen + auto-detected FFmpeg video engine
│   ├── conversion-pdf/       # lopdf tools, Organize/Compress/Text+Photo Watermark/OCR/Sign+Redact/N-Up/Markdown
│   └── conversion-office/    # Office -> PDF, Word Reflow + Exact Visual DOCX, HTML-bridge Excel, PPTX merge, Metadata strip
├── src-tauri/                # Tauri 2 shell, JobManager, CLI args, single-instance, Windows context menu
│   └── windows/hooks.nsh     # NSIS post-install / pre-uninstall context menu hooks
├── src/                      # React + TypeScript + Tailwind CSS feature-first UI (8 semantic color categories)
├── scripts/
│   └── check-quality.ps1     # Strict quality gate (<= 500 lines, tsc, 23 Vitest, rustfmt, clippy -D warnings, 46 cargo tests)
└── docs/
    ├── ARCHITECTURE.md       # System layers, license matrix, security invariants, modularity rules
    ├── RELEASE_AND_SIGNING.md # Release gate, NSIS packaging, code signing & update strategy
    ├── ANDROID_BUILD_GUIDE.md # Android APK/AAB build & keystore signing guide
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
- `src-tauri/gen/android/app/build/outputs/apk/universal/release/` (Android APK)

### Further Documentation
- [Architecture, Security & License Matrix](docs/ARCHITECTURE.md)
- [Release Checklist, Code Signing & Updates](docs/RELEASE_AND_SIGNING.md)
- [Building Forma for Android & Google Play Store](docs/ANDROID_BUILD_GUIDE.md)
- [Building Forma for iOS (macOS + Xcode)](docs/IOS_BUILD_GUIDE.md)
