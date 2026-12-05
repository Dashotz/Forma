# Forma × Jellykit Adaptation Documentation & Master Roadmap

> **Purpose:** Reference specification for adapting the UX patterns, information architecture, and local-first tool catalog of **[Jellykit](https://jellykit.site)** (547 browser tools across 12 functional categories) into **Forma** — a lightweight, 100% offline desktop & mobile utility built with **Tauri 2, Rust, React, TypeScript, and Tailwind CSS**.

---

## 1. Strategic Fit: Why Forma Beats Browser-Only Tools

Jellykit proves massive demand (3M+ users) for a single, zero-upload local workbench. Adapting its catalog into **Forma** gives us structural advantages a browser tab cannot match:

| Dimension | Jellykit (Web / Browser) | Forma (Tauri 2 + Rust Native) |
| :--- | :--- | :--- |
| **Execution** | Browser APIs / WASM (RAM & tab-crash limits) | Native Rust crates + OS APIs (multi-threaded, large files, zero tab limits) |
| **Offline Guarantee** | Works offline *after* initial page load | **100% offline binary** from first launch — zero network calls ever |
| **OS Integration** | Manual file picker / drag-drop only | Windows Explorer right-click menu, single-instance reuse, folder batch scan |
| **Office & OCR** | Limited (no native Office reflow or OS OCR) | Native MS Office / LibreOffice automation + `Windows.Media.Ocr` + `Windows.Data.Pdf` |
| **Binary Discipline** | N/A (code-split web chunks) | Keep core installer lightweight (**~4–6 MiB**) by using **pure TypeScript** for lightweight text/dev/calc/design tools and **Rust crates** for heavy binary/crypto/PDF/image/media jobs |

---

## 2. Core UX & Architecture Patterns to Adapt

### 2.1 Universal Drop + Auto-Routing (Top Priority UX Upgrade)
Jellykit's highest-leverage UX pattern on the Home screen is the **Universal Drop Zone**:
- **Behavior:** A single hero dropzone (`"Drop anything — we'll figure out what it is"`) accepting files via drag-and-drop, **Choose file**, or **`Ctrl+V` clipboard paste**, with inline format chips (`PDF`, `Image`, `Office`, `Audio`, `Video`, `CSV`, `JSON`, `ZIP`, `SVG`, `Text`).
- **Forma Adaptation:**
  - Leverage `conversion-core`'s existing **magic-byte file inspector** (not just file extensions) when a user drops or pastes a file on Home.
  - Instantly show a contextual **Smart Action Bar** of matching tools (e.g., dropping a `.pdf` surfaces *Compress, Merge, Split, OCR, PDF to Word, Protect*; dropping a `.png` surfaces *Convert, Resize, Compress, Remove EXIF, Watermark*; dropping a `.csv` surfaces *CSV Studio, CSV to Excel, CSV to JSON*).

### 2.2 "Studio + Spoke" Tool Consolidation
Jellykit lists **547 URLs** largely for web SEO (e.g., separate pages for *JPG to PNG*, *PNG to WebP*, *AVIF to JPG*, *Lowercase*, *Uppercase*). In a desktop app like Forma, 547 sidebar entries would clutter navigation.
- **Forma Rule:** Build **unified Studios / Multi-Mode Tools** in the sidebar (just like Forma's existing **Audio Editor**, **Audio Generator Suite**, and **Video Studio**), while exposing individual workflows as **aliases/keywords in `Ctrl+K` Command Palette**!
  - *Example:* 1 sidebar tool **Image Converter** covers all 10+ format-pair SEO tools; 1 **Case & Text Transformer** covers all 14 case-conversion tools; 1 **Unit Converter** covers Length, Weight, Temp, Speed, Area, Volume, and Bytes.

### 2.3 Sidebar, Favorites & Workspace Continuity
- **Collapsible Category Tree** (already implemented in `src/components/AppSidebar.tsx`):
  - Add **tool count badges** per category and a **Favorites / Pinned** section above `Tools` (persisted in local settings alongside `Recent`).
  - Keep **Quick Actions** (top 8–12 high-frequency tools) on the Home view.
- **Persistent Local-First Trust Badge:**
  - Add a subtle green **`● 100% Offline`** status indicator in the top bar (matching Jellykit's `● Local` pill) that opens a quick popover explaining zero uploads, zero telemetry, and local-only metadata history.
- **Category Accent System:**
  - Assign a distinct muted accent color per category (PDF, Office, Images, Media, Files, Security, Data, Developer, Text, Design, Business, Utilities) for instant visual scanning across the sidebar, Home cards, and `Ctrl+K` results.

---

## 3. Current Coverage & Gap Analysis (Forma vs. Jellykit)

Forma currently ships **31 offline tools** across **4 categories** (`PDF`, `Office`, `Images`, `Media`).

| # | Jellykit Category | Jellykit Count | Forma Current Status | Recommended Engine |
| :-: | :--- | :-: | :--- | :--- |
| 01 | **Images** | 99 | **2 tools** (Convert, Resize) — *major expansion opportunity* | Rust (`conversion-images`) + Canvas UI |
| 02 | **PDF** | 61 | **12 tools** (Strong core + unique OCR/Office) — *fill high-value gaps* | Rust (`conversion-pdf`) |
| 03 | **Media** | 41 | **11 tools** — **~90% parity already achieved!** | Rust (`conversion-media`) + FFmpeg / WebRTC |
| 04 | **Office** *(Forma unique)* | — | **5 tools** (Office↔PDF, CSV→XLSX) — *Forma advantage* | Rust (`conversion-office`) |
| 05 | **Files** | 17 | **0 tools** — *natural next Rust crate (`conversion-files`)* | Rust (`conversion-files`) |
| 06 | **Security** | 36 | **2 PDF security tools only** — *high trust synergy* | Rust (`ring`/`aes-gcm`/`sha2`) + WebCrypto |
| 07 | **Data** | 38 | **1 tool** (CSV→Excel) — *high demand for CSV/JSON Studio* | Pure TypeScript (Web Worker for huge files) |
| 08 | **Developer** | 134 | **0 tools** — *can consolidate into ~12–15 power tools* | Pure TypeScript (zero binary bloat) |
| 09 | **Text** | 68 | **1 tool** (Markdown→PDF) — *easy pure-TS wins* | Pure TypeScript |
| 10 | **Design** | 45 | **0 tools** — *great companion to Images & SVG* | Pure TypeScript + Canvas/SVG |
| 11 | **Utilities** | 91 | **0 tools** — *consolidate into ~8–10 multi-tools* | Pure TypeScript |
| 12 | **Business** | 32 | **0 tools** — *PDF Invoice/Receipt/Quote fits Forma perfectly* | Pure TypeScript + `conversion-pdf` |
| 13 | **Social** | 33 | **0 tools** — *mostly presets inside Image Resizer/Studio & Text* | Presets inside Images & Text |

> *(Note: Jellykit's 13th sidebar item, **Career**, is a sponsored link with 0 tools and is excluded.)*

---

## 4. Phased Adaptation Roadmap for Forma

To preserve Forma's **<= 500 lines/file** modularity rule (`scripts/check-quality.ps1`) and lightweight installer footprint, implement in **5 prioritized phases**:

### Phase 1 — High-Impact File, Image & PDF Completeness *(Rust-Backed Core)*
Deepen Forma's core identity as the ultimate local file utility.

1. **Expand `crates/conversion-images` + `src/features/images/`:**
   - **Image Compressor & Optimizer** (live before/after slider, target file size, WebP/JPEG/PNG quality preview)
   - **Image Crop, Rotate & Flip** (aspect ratio presets `1:1`, `4:5`, `16:9`, `9:16`, circle crop, rounded corners, batch mode)
   - **EXIF Metadata Viewer & Stripper** (inspect camera/GPS/dimensions; 1-click lossless EXIF/GPS removal)
   - **Image Watermark & Redact/Blur** (diagonal/tiled text watermark + brush/box blur & pixelate for PII redaction)
   - **Screenshot & Mockup Studio** (padding, gradient backgrounds, shadows, browser/macOS/Windows/phone frames, annotations, vertical/horizontal stitch)
   - **Image Filters & Effects** (grayscale, sepia, invert, duotone, sharpen, blur, vignette, brightness/contrast/hue)
   - **Favicon & App Icon Pack Generator** (`.ico` multi-size + iOS/Android/PWA PNG bundle from 1 logo/SVG)
   - **Background / White / Signature Extractor** (solid/white chroma removal + signature-on-paper lift to transparent PNG)
2. **Expand `crates/conversion-pdf` + `src/features/pdf/`:**
   - **PDF Sign & Annotate** (draw/type/upload signature, text boxes, highlight, flatten form fields)
   - **Secure PDF Redaction** (black out regions and rasterize/flatten so underlying text is truly destroyed)
   - **PDF Inspector & Size Analyzer** (page dimensions, font list, embedded images/attachments extractor, size breakdown by images vs. fonts)
   - **Print Imposition & Layout** (N-up 2/4/6/9 pages per sheet, Booklet Maker, Crop margins, Resize to A4/Letter, Interleave Front & Back scans, Bates Numbering)
   - **PDF Compare** (side-by-side & visual diff overlay per page)
   - **Extract Embedded PDF Images** & **PDF to Text / HTML**
3. **New Crate `crates/conversion-files` + `src/features/files/`:**
   - **File Inspector & Hex Viewer** (magic-byte type detection, MIME, metadata, hex/ASCII viewer)
   - **ZIP Studio** (Archive Browser, Selective Extractor, ZIP Creator)
   - **Batch File Renamer** (regex/prefix/suffix/numbering patterns with live preview)
   - **Duplicate File Finder** (fast SHA-256 content-hash deduplication across a folder)
   - **Folder Size Analyzer** (type breakdown & largest files in any dropped folder)
   - **File Compare** (byte-for-byte hash & diff check)

### Phase 2 — Local Security & Privacy Suite *(Rust Crypto + Zero Cloud)*
Reinforces Forma's core privacy positioning.
- **New Crate `crates/conversion-security` (or module in `conversion-core`) + `src/features/security/`:**
  - **File Encrypt / Decrypt (AES-256-GCM)** — password-protected `.enc` container for any file
  - **Text Encrypt / Decrypt** — password-protected Base64 payload
  - **File Hash & Checksum Verifier** — SHA-1, SHA-256, SHA-384, SHA-512 (drag file + paste expected hash)
  - **Password, Passphrase & Secret Key Generator** — entropy meter, 256-bit hex/Base64 keys, PINs
  - **Key Pair Generator** — Ed25519, RSA (2048–4096), ECDSA in OpenSSH (`~/.ssh`), PEM, and JWK
  - **2FA TOTP Authenticator Tester** — live codes from secret or `otpauth://` + setup QR
  - **Text PII Redactor** — auto-detect and mask emails, phone numbers, credit cards, SSNs

### Phase 3 — Data & Text Workbenches *(Pure TypeScript — Zero Binary Bloat)*
All implemented client-side in TypeScript + Web Workers (`src/features/data/`, `src/features/text/`):
- **Data (`src/features/data/`):**
  - **CSV Studio** — inspect, clean, dedupe, split/merge columns, sort/filter, missing-value report, quick charts, delimiter converter (CSV/TSV/pipe), and export to JSON, SQL `INSERT`, or `.xlsx`
  - **JSON Studio** — format, minify, validate (line/col), collapsible tree viewer, sort keys, flatten/unflatten, JSONPath tester, JSON Diff, JSON Schema inference, JSON→TypeScript interfaces, JSON↔YAML, JSON→CSV/SQL
  - **Mock Data Generator** — schema-driven synthetic users/orders to JSON, CSV, SQL, or TypeScript
- **Text (`src/features/text/`):**
  - **Markdown Studio** — live split preview, formatter, TOC generator, link extractor, HTML↔Markdown, export to PDF
  - **Text Cleaner & Line Workbench** — dedupe, sort, shuffle, reverse, remove empty lines, trim, find & replace (plain/regex), strip HTML, smart-to-straight quotes, whitespace visualizer, extractors (URLs/emails/hashtags/numbers)
  - **Text Analyzer & Diff** — word/char/sentence/paragraph/reading-time stats, duplicate word finder, side-by-side text diff
  - **Case & Unicode Transformer** — all 14 code/prose cases (`camelCase`, `snake_case`, `kebab-case`, `Title Case`, Slug, etc.) + Unicode inspector

### Phase 4 — Developer & Design Toolkits *(Pure TypeScript)*
Consolidated into high-craft multi-tools (`src/features/developer/`, `src/features/design/`):
- **Developer:**
  - **Regex Studio** (live match, capture groups, replace, pattern library, match extractor, escape)
  - **Encoders & Decoders Hub** (Base64/Base32, URL, HTML Entities, Hex, Binary/ASCII/Octal, Unicode Escape, Number Base 2–36)
  - **JWT Studio** (decode, inspect claims/expiry, verify & sign HS256/RS256/ES256/EdDSA)
  - **API & cURL Converter** (cURL ↔ `fetch`, Axios, Python, Go, PHP, HTTPie + URL/Query/UTM parser & cleaner)
  - **Code Formatters & Diff** (SQL, XML, YAML, HTML, CSS format/minify + side-by-side Diff Checker)
  - **Dev Generators & Calculators** (UUID v4/v7, Nano ID, Cron explainer, SemVer calculator, Subnet/CIDR & IPv6 calculator, `chmod` calculator, Gitignore & Conventional Commit builder, Code-to-Image screenshot)
- **Design:**
  - **Color & Palette Studio** (HEX/RGB/HSL/HSV/OKLCH picker, harmonies/scales, WCAG contrast checker, image color extractor, color blindness simulator)
  - **CSS Visual Generators** (Gradient/Mesh Gradient, Box/Text Shadow, Border Radius, Glassmorphism/Neumorphism/Neo-Brutalism, `clamp()` fluid typography, Type Scale, px⇄rem/em, 8px Grid, Golden Ratio)
  - **SVG Studio** (safe viewer, optimizer/minifier, inspector, SVG→PNG rasterizer)
  - **Font Previewer** (drop local `.ttf`/`.otf`/`.woff2` to inspect glyphs & specimens)

### Phase 5 — Utilities, Business Documents & Social Presets *(Pure TypeScript + `conversion-pdf`)*
- **Utilities (`src/features/utilities/`):**
  - **Universal Unit Converter** (Length, Mass, Temp, Speed, Area, Volume, Bytes, DPI/Resolution/Aspect Ratio)
  - **QR & Barcode Studio** (QR generator for URL/Wi-Fi/vCard as PNG/SVG, QR scanner from image/camera, Code 128/EAN-13/UPC-A barcodes)
  - **Date, Time & Timestamp Hub** (Unix/ISO 8601 converter, Time Zone / World Clock, Date Difference, Working Days, Duration calculator, Pomodoro/Stopwatch/Countdown)
  - **Calculator Suite** (Scientific Pro, Percentage/Ratio/Statistics, Financial: Compound Interest, Loan/EMI/Mortgage, VAT/Tax, Margin/ROI)
- **Business (`src/features/business/`):**
  - **Printable PDF Business Docs** (Invoice, Receipt, Quote/Estimate, Purchase Order, Expense Report, Packing Slip, Timesheet→Invoice, Credit Note — rendered cleanly via HTML/PDF or `conversion-pdf`)
  - **Business & Marketing Calculators** (Profit Margin, Markup, Break-even, Freelance Rate, ROAS/CTR/CPM/CPC, Amount in Words)
- **Social (Integrated Presets):**
  - Rather than a bloated standalone category, expose **Social Safe-Area Presets** (`IG Post 1080×1080`, `IG Story 1080×1920`, `X 1600×900`, `LinkedIn 1200×627`, `YouTube 1280×720`, `OG 1200×630`) inside **Image Resizer / Screenshot Studio**, and **Social Character Limits & Thread Splitter** inside **Text Tools**.

---

## 5. Architecture & Implementation Guidelines for Forma

1. **Strict Quality Gate Compliance:** Every new file must stay under **500 lines** (`scripts/check-quality.ps1`), pass `tsc`, Vitest, `cargo fmt`, `cargo clippy -- -D warnings`, and `cargo test`.
2. **Rust vs. TypeScript Decision Rule:**
   - **Use Rust (`crates/conversion-*`)** for binary file formats, streaming/batch I/O, compression, crypto, PDF/Office/Image/Audio/Video processing, and filesystem scanning.
   - **Use Pure TypeScript (`src/features/*`)** for text transforms, JSON/CSV/YAML/SQL/Regex, calculators, CSS/design generators, and SVG/Canvas previews so the Tauri binary stays under ~6 MiB.
3. **Command Palette Discoverability (`Ctrl+K`):**
   - Register every consolidated sub-mode as searchable `keywords` in `src/types/forma.ts` (`TOOLS` registry) so typing `"jpg to webp"`, `"bates"`, `"cron"`, `"sha256"`, or `"exif"` immediately surfaces the right Forma studio.
4. **Sidebar Scalability:**
   - Keep `AppSidebar.tsx` clean with collapsible categories + tool counts + a **Favorites** group. On mobile (`MOBILE_NAV_ITEMS`), keep the bottom tab bar to 5–6 primary slots with an **"All Tools"** drawer for secondary categories.

