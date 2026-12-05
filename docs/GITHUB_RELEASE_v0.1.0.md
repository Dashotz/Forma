# Forma v0.1.0 — 48 Offline Tools for Windows & Android

**Forma** is a lightweight (**4.39 MiB** Windows installer), 100% offline, local-first file conversion and productivity workbench built with **Rust**, **Tauri 2**, **React**, and **TypeScript**.

Zero cloud uploads. Zero accounts. Zero telemetry.

---

## Highlights
- **48 Built-In Offline Tools** across **8 categories**:
  - **PDF Tools (13):** Merge, Split, Rotate, Visual Page Organizer, Compress, Watermark, Page Numbers, Offline OCR (`Windows.Media.Ocr`), AES-256 Protect & Unlock, PDF ↔ Images, Markdown → PDF.
  - **Office (5):** Office → PDF, PDF → Word (native reflow), PDF → Excel, PDF → PowerPoint (`.pptx`), CSV/TSV → Excel.
  - **Images (3):** Convert 13+ formats (PNG, JPG, JFIF, WebP, SVG, GIF, BMP, TIFF, ICO, QOI, TGA, PNM, HDR), Interactive Lanczos3 Resize, Image Studio (Social Crop `1:1`/`4:5`/`16:9`/`9:16`, Rotate/Flip, Filters, automatic EXIF/GPS strip).
  - **Media (11):** GIF Maker & Frame Extractor, Audio Waveform Inspector, 6 Audio Generators (Tone, Noise, Sweep, Binaural, DTMF, Metronome), Audio Editor/WAV/Joiner, auto-detected FFmpeg Video Studio / Frame Extractor / Audio Extractor, Screen/Webcam/Voice Capture Studio.
  - **Files & Archives (4):** ZIP Archive Studio (Zip Slip & bomb protected), streaming SHA-256/512/SHA-1/MD5 File Hasher, Magic-Byte & Hex Inspector, AES-256-GCM File Locker (`.fenc`).
  - **Developer & Data (6):** JSON/CSV Studio (+ TypeScript interfaces), Diff Checker, Regex Tester, Base64/URL/UTM/Hex/JWT Studio, Cryptographic Password/UUID/PII Redactor, Timestamp & Cron Helper.
  - **Text & Design (4):** Text & Social Character Counter, Live Markdown Studio, Color/WCAG 2.1 Contrast & CSS Gradient Studio, Offline QR Code Studio (URL, Wi-Fi, vCard → PNG/SVG).
  - **Business & Calc (2):** Universal Unit & Finance Calculators (Margin, Markup, Compound Interest, Loan EMI) + Printable Invoice / Receipt / Quote Studio.
- **Desktop Productivity:** Homepage Universal Drop (`Drop anything`), `Ctrl+K` Command Palette, Pinned Favorites, Batch Folder Import, In-App Output Preview Lightbox, Local History, and Windows Explorer right-click integration (`HKCU`, no admin required).

---

## Downloads & SHA-256 Checksums

| Artifact | Platform | Size | SHA-256 |
| :--- | :--- | :---: | :--- |
| `Forma_0.1.0_x64-setup.exe` | Windows 10/11 (x64 NSIS Installer) | 4.39 MiB | `19235ceaf0eb3048fd523f822f92a0c2ecbd0cd5369c141de8fdcde58d1b3114` |
| `forma.exe` | Windows 10/11 (x64 Portable) | 18.24 MB | `228395894d3a9eb806656a8f4f8cc7c55b26b75ed02ade490d16450c6f26846a` |
| `app-universal-release.aab` | Android (`aarch64` Play Store Bundle) | 8.67 MB | *(unsigned Play Store bundle)* |

### Verify Checksum on Windows (PowerShell)
```powershell
Get-FileHash -Algorithm SHA256 .\Forma_0.1.0_x64-setup.exe
```

### Optional Local Engines (Auto-Detected, Never Bundled)
- **Video Tools:** Install [FFmpeg](https://ffmpeg.org/) (`winget install Gyan.FFmpeg`) and restart Forma.
- **Office → PDF:** Uses your existing Microsoft Office or LibreOffice installation.

