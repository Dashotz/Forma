# Building Forma for iOS (macOS + Xcode Guide)

Forma's processing core (`crates/conversion-core`, `conversion-images`, `conversion-pdf`, `conversion-office`) is UI-agnostic Rust, and the Tauri 2 shell exposes `get_platform_capabilities` so the UI automatically adapts for iOS (bottom navigation bar, Apple HIG touch targets, Files-app copy, hiding desktop-only features such as Windows Explorer context menus and desktop Office → PDF).

> **Requirement:** Compiling, signing, and running an iOS build requires a **Mac with Xcode** (Windows cannot compile or sign iOS apps).

---

## 1. macOS Prerequisites

```bash
# 1. Install Xcode from the Mac App Store and accept the license
sudo xcodebuild -license accept

# 2. Install Rust iOS targets
rustup target add aarch64-apple-ios aarch64-apple-ios-sim x86_64-apple-ios

# 3. Install CocoaPods (if required by Xcode project setup)
brew install cocoapods

# 4. Install Node dependencies
npm install
```

---

## 2. Initialize & Run the iOS Project

From the repository root on your Mac:

```bash
# Generate the Xcode project under src-tauri/gen/apple
npm run tauri ios init

# Run on an iOS Simulator
npm run tauri ios dev

# Run on a connected physical iPhone / iPad
npm run tauri ios dev -- --open
```

---

## 3. Supported Tools on iOS (18 of 20 Ready in Pure Rust)

| Tool | iOS Status | Notes |
| --- | --- | --- |
| Merge / Split / Rotate / Organize / Compress / Watermark / Page Numbers | **Ready** | 100% pure Rust (`lopdf`), zero native dependencies. |
| Protect PDF / Unlock PDF (AES-256) | **Ready** | 100% pure Rust (`lopdf 0.36`). |
| Markdown / Text → PDF | **Ready** | 100% pure Rust (`lopdf`). |
| Convert Images & Resize Images (PNG, JPG, JFIF, WebP, SVG, GIF, BMP, TIFF, ICO, QOI, TGA, PNM, HDR) | **Ready** | 100% pure Rust (`image` + `resvg`). |
| Images → PDF | **Ready** | 100% pure Rust (`lopdf` + `image`). |
| PDF → Word / PDF → Excel / PDF → PowerPoint / CSV → Excel | **Ready** | Pure-Rust OOXML, `(X, Y)` spatial grid, and text-slide fallback. |
| PDF → Images & PDF Thumbnails | **Adapter ready** | Link `PDFKit` in `crates/conversion-pdf/src/ios_renderer.rs`. |
| OCR Scanned PDF | **Hidden on iOS** | Uses `Windows.Media.Ocr` on Windows (can later bind Apple `Vision` framework). |
| Office → PDF | **Hidden on iOS** | Desktop-only (requires Microsoft Office or LibreOffice). |

---

## 4. Linking Apple's `PDFKit` for PDF → Images & Thumbnails (Optional)

`crates/conversion-pdf/src/ios_renderer.rs` already implements the `PdfRenderer` trait behind `#[cfg(target_os = "ios")]`. To enable native PDF-to-Images rendering and per-page PDF thumbnails on iOS without increasing app binary size:

1. Add `objc2-pdf-kit` (or a small Swift/Obj-C `extern "C"` bridge calling `PDFDocument` + `UIGraphicsImageRenderer`) to `crates/conversion-pdf/Cargo.toml` under `[target.'cfg(target_os = "ios")'.dependencies]`.
2. Implement `IosPdfRenderer::render_pages` and `render_page_thumbnail_png` in `crates/conversion-pdf/src/ios_renderer.rs`.
3. No changes are needed in `conversion-core`, `src-tauri/src/jobs.rs`, or the React UI.

---

## 5. Production Archive & App Store

```bash
npm run tauri ios build
```

Then open `src-tauri/gen/apple/forma.xcodeproj` in Xcode to configure your **Apple Developer Team**, signing certificates, `Info.plist` document-picker / file-sharing keys (`UIFileSharingEnabled`, `LSSupportsOpeningDocumentsInPlace`), and archive for TestFlight or App Store submission.
