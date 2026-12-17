<div align="center">

<img src="src-tauri/icons/128x128@2x.png" alt="Forma logo" width="92" height="92" />

<h1>Forma</h1>

<p><strong>60 offline file tools in one fast, native app.</strong></p>

<p>
  Built with Tauri 2, Rust, and React. No Electron, no cloud uploads, no accounts,<br />
  and a 4.57 MiB Windows Lite installer (or 1-click Full Edition with FFmpeg).
</p>

<p>
  <a href="https://github.com/Dashotz/forma-releases/releases/latest">
    <img src="https://img.shields.io/github/v/release/Dashotz/forma-releases?style=flat-square&label=release&color=4f46e5" alt="Latest release" />
  </a>
  <a href="https://github.com/Dashotz/forma-releases/releases">
    <img src="https://img.shields.io/github/downloads/Dashotz/forma-releases/total?style=flat-square&label=downloads&color=e11d48" alt="Total downloads" />
  </a>
  <img src="https://img.shields.io/badge/platform-Windows%20%7C%20Android-3f3f46?style=flat-square" alt="Platform: Windows and Android" />
  <img src="https://img.shields.io/badge/license-MIT-52525b?style=flat-square" alt="License: MIT" />
  <img src="https://img.shields.io/badge/offline-100%25%20local-16a34a?style=flat-square" alt="100% offline" />
</p>

<p>
  <a href="https://www.localforma.com/">Website</a> ·
  <a href="#downloads-smartscreen-notice--verification-v120">Download</a> ·
  <a href="#60-offline-tools-across-8-categories">Features</a> ·
  <a href="#project-architecture">Architecture</a> ·
  <a href="#development--verification">Build from source</a> ·
  <a href="SECURITY.md">Security</a>
</p>

<br />

<img src="docs/site/assets/forma-live-preview.png" alt="Forma dark-mode workspace showing live PDF watermark preview" width="820" />

</div>

---

## 60 Offline Tools across 8 Categories

### PDF Tools (16)
- **Document Scanner Studio** — Snap or import receipts, notes, IDs, or book pages with automatic 4-corner perspective straightening, shadow-removal filters (`Document`, `Clear Color`, `B&W`, `Grayscale`, `Original`), 1-tap **Compare Original** for faded thermal paper, multi-page PDF/JPEG export, and a local folder library with JSON Backup & Restore.
- **Merge PDF** — Combine multiple PDFs in custom order while preserving inherited `/Resources`, `/MediaBox`, and page versions across large batches.
- **Split PDF** — Extract every page individually or split by draggable page-range markers or custom ranges (`1-3, 5, 7-9`).
- **Rotate PDF** — Rotate all or selected pages (draggable page range) clockwise by `90°`, `180°`, or `270°` with live preview and inherited `/Rotate` support.
- **Organize PDF** — Visual page-thumbnail grid to drag-and-drop reorder, rotate individual pages (`+90°`), or remove unwanted pages.
- **Compress PDF** — Lossless stream/object pruning (`Low`) or smart JPEG re-encoding (`Medium` / `High`) while safely preserving transparency masks and CMYK print profiles.
- **Watermark PDF** — Stamp semi-transparent **Text** or **Photo / Logo** (with PNG alpha transparency) watermarks (`Center`, `Top Right`, `Bottom Center`) with live preview, opacity, size, draggable page ranges, and full `/Rotate` + `/CropBox` coordinate accuracy.
- **Page Numbers** — Footer/header numbering (`Page 1 of N`, `1 / N`, `1`) with live preview, custom start index, draggable page ranges, and rotated-page support.
- **OCR Scanned PDF** — Make scanned PDFs searchable (`3 Tr` invisible text layer) or extract plain `.txt` offline at **300 DPI** with automatic **colored watermark/seal suppression & dark-ink sharpening** using Windows' built-in `Windows.Media.Ocr` engine.
- **Protect PDF** — Encrypt PDF documents locally with AES-256 password protection.
- **Unlock PDF** — Remove password protection from encrypted PDFs using your password.
- **PDF to Images** — Export pages to PNG, JPEG, or WebP at `96` / `150` / `300` DPI using the native OS PDF renderer (`Windows.Data.Pdf` on Windows; native `android.graphics.pdf.PdfRenderer` on Android; `PDFKit` adapter ready for iOS).
- **Images to PDF** — Combine images into a multi-page PDF with A4 / Letter / Fit sizing, orientation, and margins.
- **Markdown to PDF** — Convert `.md`, `.markdown`, and `.txt` files into clean, paginated A4/Letter PDFs with headings, lists, blockquotes, horizontal rules, and shaded code blocks.
- **PDF Power Studio** — **Remove PDF Watermarks** (pure Rust, preserves selectable vector text), inspect embedded fonts/objects/metadata, strip PDF metadata, extract plain `.txt`, stamp **Bates numbers**, generate **2-Up / 4-Up Print Sheets**, visually **Compare 2 PDFs** (Red Diff Overlay & Side-by-Side), and **Strip Office Metadata** (`.docx`/`.xlsx`/`.pptx`).
- **PDF Sign & Redact Studio** — Touch- and mouse-friendly handwritten signatures (**Blue**, **Black**, **Red** ink) or permanent blackout redaction boxes (with live drag preview) across multiple pages and **Save Multi-Page PDF** (keeping untouched pages 100% vector-intact) or flattened PNG.

### Office Conversions (5)
- **Office to PDF** — Convert `.docx`, `.doc`, `.xlsx`, `.xls`, `.pptx`, and `.ppt` to PDF locally via installed **Microsoft Office** or **LibreOffice headless**, with a **built-in pure-Rust offline fallback** when neither is installed (also works on Android).
- **PDF to Word (`.docx`)** — Two local modes: **Editable Reflow (Word)** (automatically detects scanned image-only PDFs and cleans colored watermarks at 300 DPI before Word OCR, while preserving shapes/tables on digital PDFs) and **Exact Visual Layout** (pixel-exact 1:1 per-page dimensions with zero text/seal overlap shift).
- **PDF to Excel (`.xlsx`)** — Bridges Word's reflowed tables via Filtered HTML directly into Excel (preserving merged cells `colspan`/`rowspan`, shading colors, font colors, and borders), plus an **Instant Coordinate Grid** (pure-Rust `(X, Y)` extractor for borderless tables).
- **PDF to PowerPoint (`.pptx`)** — Renders PDF pages into pixel-exact PowerPoint slides (`150` / `200` / `300` DPI) matching the original PDF's exact aspect ratio, with an option to **merge 2+ PDFs into 1 `.pptx` deck**.
- **CSV to Excel (`.xlsx`)** — RFC-4180 CSV/TSV parser (quoted commas, escaped quotes, auto-fitted columns) to clean `.xlsx` workbooks 100% offline.

### Image Tools (7)
- **Convert Images** — Convert between **PNG, JPG, JFIF, WebP, SVG, GIF, BMP, TIFF, ICO, QOI, TGA, PNM, and HDR** locally with EXIF auto-orientation, auto-disabling of matching source formats, alpha-flattening warnings, and **Target Max File Size Compression** (`< 200 KB`, `< 500 KB`, `< 1 MB`, `< 2 MB`, or custom KB).
- **Resize Images** — High-quality Lanczos3 resizing with an interactive 4-side/corner draggable preview canvas or exact pixel inputs — **preserves animated GIF frames and timing**.
- **Image Studio (Crop & Filters)** — Crop to social/aspect ratios (`1:1`, `4:5`, `16:9`, `9:16`), rotate (`90°`/`180°`/`270°`), flip, apply filters (Grayscale, Invert, Brightness, Contrast, Blur), and automatically strip EXIF/GPS metadata.
- **Screenshot Mockup Studio** — Wrap screenshots (file upload or **`Ctrl+V` clipboard paste**) in macOS, Windows, Browser, or Phone frames with gradient backdrops, padding, and corner radius up to 4K.
- **Creative Image Studio** — Instant 60 FPS **Magic Eraser** (touch/mouse brush inpainting to remove stamps/marks), **Background Removal & Signature Ink Lift**, **Meme Maker**, **Text or Photo/Logo Watermark** (with opacity, size, and position), **Pixelate Redact** (touch + mouse live drag preview), **Before / After split slider**, `Ctrl+V` paste, and full-res PNG export.
- **Favicon & App Icon Studio** — Generate crisp `16×16`, `32×32`, `180×180`, `192×192`, and `512×512` PNG icons (individual or **Save All 5 Sizes**) with live browser-tab & mobile-icon previews, padding, shape selector, and HTML `<link>` snippet.
- **ID & Passport Photo Maker** — Create **2×2 in**, **1×1 in**, **Passport (35×45 mm)**, and **Visa (50×50 mm)** photos (`Ctrl+V` paste, zoom/pan, background swatches) and export as a **Single 300 DPI PNG** or a **Printable 4R (4×6 in) Cut Sheet**.

### Media Tools (11)
- **GIF Maker** — Combine an image sequence into an animated `.gif` with aspect-preserving framing, custom FPS, max width, and loop count (100% pure Rust).
- **GIF Frame Extractor** — Unpack animated GIFs into individual PNG, JPEG, or WebP frames (100% pure Rust).
- **Audio Generator Suite** — Synthesize and live-preview Tone, Noise (White/Pink/Brown), Frequency Sweep, Binaural Beats, DTMF Keypad Tones, and Metronome clicks to `.wav`.
- **Audio Editor & Inspector** — Built-in **Play Preview**, live codec/sample-rate/channel inspection & **draggable waveform trim markers** (`symphonia`), plus Volume/Gain, Peak Normalize, Fade In/Out, Speed/Pitch, Reverse, Silence Removal, Mono/Stereo routing, and export as **WAV, MP3, FLAC, OGG, or M4A**.
- **Audio to WAV** — Convert MP3, FLAC, OGG, M4A/AAC, AIFF, and WAV to uncompressed 16-bit PCM `.wav` with optional resampling.
- **Audio Joiner** — Concatenate multiple audio tracks with configurable silence gaps or smooth crossfades and save as **WAV, MP3, FLAC, OGG, or M4A**.
- **Video Studio** — **Draggable timeline trim markers**, Crop (`1:1`, `9:16`, `4:5`, `16:9`), Resize, Rotate/Flip, Speed, Mute, Compress (CRF or **Target MB** for Discord/Email), and convert to MP4, WebM, or GIF *(bundled FFmpeg in Windows Full Edition; auto-detects local FFmpeg in Lite; native offline video engine on Android)*.
- **Video Frames & Thumbnails** — **Draggable timestamp scrubber** for single frames, interval frame snapshots, or a contact-sheet thumbnail grid *(works offline on Windows & Android)*.
- **Extract Audio from Video** — Rip audio tracks (with optional draggable timeline trim) from MP4, MKV, WebM, MOV, AVI, or FLV to `.wav` *(works offline on Windows & Android)*.
- **Record & Capture Studio** — **60 FPS / 30 FPS Screen Recorder** (Desktop: mid-record Switch Screen, Pause/Resume, Mic + System Audio mix, 4-corner Camera Overlay; Android: native `MediaProjection` H.264/VP8 Screen Recorder with silent/mic modes and notification Stop auto-save), plus Webcam/Camera Recorder, Voice Recorder (exact-duration `.wav`/`.webm`/`.m4a`), 3-second countdown Photo (`.png`/`.jpg`/`.webp`), **Preview before Save**, and **Save-as format picker**.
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

## Desktop & Android Experience
- **Universal Drop & Pinned Favorites** — Drop any file onto the Home screen to jump straight to recommended tools, and pin your most-used tools to the top.
- **Command Palette (`Ctrl+K`)** — Instant fuzzy search across all 60 tools, extensions, and theme/settings actions.
- **Keyboard Shortcuts** — `Ctrl+K` (Command Palette), `Ctrl+O` (Browse files), `Ctrl+Enter` (Run conversion), `Ctrl+V` (Paste clipboard images in studios), `Esc` (Close modal / Back).
- **Batch Folder Import** — Multi-file tools include **Add entire folder** to scan and queue up to 100 matching files in one click.
- **In-App Output Preview Lightbox** — Preview generated PDFs and images full-size inside Forma on both Windows and Android (with keyboard `←`/`→` navigation on desktop and document-only pinch-to-zoom on mobile).
- **Windows Explorer Right-Click Menu & Single-Instance Reuse** — Registered under `HKCU` on install (no admin rights required), cleanly removed on uninstall, and toggleable in **Settings**.
- **Native Android Integration** — Handles up to **1 GB** files via `ContentResolver` (local Downloads, SD card, Google Drive) with an import progress loader, auto-saves to `Downloads/Forma/`, supports native Open/Share & Open Folder, and asks before exiting on Back press.

---

## Downloads, SmartScreen Notice & Verification (`v1.2.0`)
Because Forma is an independent, free build without a paid Authenticode certificate, Windows Defender SmartScreen may display *"Windows protected your PC"* or *"Unknown publisher"* on first launch:
- In Chrome/Edge: click **`⋯` → Keep → Show more → Keep anyway**.
- In Windows SmartScreen: click **More info → Run anyway**.
- Verify integrity anytime against `SHA256SUMS.txt` using PowerShell:
  ```powershell
  Get-FileHash .\Forma_1.2.0_x64-full-setup.exe -Algorithm SHA256
  ```

| Build | File | Size | SHA-256 |
| --- | --- | --- | --- |
| **Windows 1-Click Full (Recommended)** | `Forma_1.2.0_x64-full-setup.exe` | 61.02 MiB | `8b386d9da1626e863b848e11c8bd1abd6911c99e48fd5fe95a837b271b049efa` |
| **Windows Lite** | `Forma_1.2.0_x64-setup.exe` | 4.57 MiB | `8b89aad0640052ef4df5e244ea6dce2a50eb000a87a7c3c336ef5632de3a1fa5` |
| **Android (Universal, Signed v2/v3)** | `Forma_1.2.0_android.apk` | 80.10 MiB | `9efe7bb8ef208349983366bc321c1b57dbb3374cbd4eb0485859a42982e9db2b` |

---

## Project Architecture

```text
forma/
├── crates/
│   ├── conversion-core/      # UI-agnostic models, magic-byte inspection, 1 GB limits, batch scanner, temp workspaces
│   ├── conversion-files/     # Pure-Rust ZIP (Zip Slip protected), streaming hashes, hex inspector, AES-256-GCM .fenc
│   ├── conversion-images/    # Rust image + resvg, EXIF orientation, animated GIF resize, target-size JPEG, OCR prep
│   ├── conversion-media/     # Pure-Rust GIF, Symphonia audio edit/join/gen + bundled/auto-detected FFmpeg video engine
│   ├── conversion-pdf/       # lopdf tools, Merge/Split/Organize/Compress/Watermark+Remover/OCR/Sign+Redact/N-Up/Markdown
│   └── conversion-office/    # Office -> PDF (+ pure-Rust fallback), Word Reflow + Exact Visual DOCX, Excel, PPTX merge
├── src-tauri/                # Tauri 2 shell, JobManager, CLI args, single-instance, Windows context menu, Android Kotlin bridge
│   └── windows/hooks.nsh     # NSIS post-install / pre-uninstall context menu hooks
├── src/                      # React + TypeScript + Tailwind CSS feature-first UI (strict <= 500 lines/file)
├── releases/                 # Versioned local release builds (v0.1.0, v1.0.1, v1.1.0, v1.2.0 — gitignored)
└── docs/
    └── site/assets/          # Product demo videos, banners & screenshots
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

# Run frontend typecheck & unit tests
npx tsc --noEmit
npm test

# Run Rust format, clippy, and full workspace tests
cargo fmt --all -- --check
cargo clippy --workspace -- -D warnings
cargo test --workspace

# Build Windows Lite installer
npx tauri build --bundles nsis

# Build Windows Full Edition installer (with bundled FFmpeg)
npx tauri build --bundles nsis --config src-tauri/tauri.full.conf.json

# Build Android universal APK
npx tauri android build --apk
```

### Further Documentation
- [Security Policy](SECURITY.md)
