# Jellykit (`https://jellykit.site`) — Live Inspection & Forma One-Stop-Shop Adaptation Specification

> **Inspection Source:** Live Chrome inspection of `https://jellykit.site` (all 12 active tool categories, **547 client-side tools**, UI/UX architecture, and workflows).
> **Goal:** Document everything Jellykit offers and define a clean, modular, **100% offline** adaptation plan to turn **Forma** into a true desktop & Android one-stop shop—while preserving Forma's ~4–5 MiB footprint, strict modularity (≤ 500 lines/file), and Linear/Raycast-grade UI clarity.

---

## 1. Jellykit Product & UX Architecture (Live Findings)

**Positioning:** *"Everything you need. Right in your browser."* — **547 free client-side tools** across **12 tool categories** (plus 1 sponsored Career slot), zero uploads, no sign-up, works offline once loaded.

### Standout UX Patterns Worth Adapting into Forma
| Pattern on `jellykit.site` | How It Works | How Forma Should Adapt It |
| :--- | :--- | :--- |
| **Universal Drop (`Drop anything`)** | Prominent homepage dropzone (`Choose file` + `Paste (Ctrl V)`) accepting `Image`, `PDF`, `CSV`, `JSON`, `ZIP`, `Text`, `Audio`, `Video`, `SVG`, `Font` with green `● Nothing leaves this device`. Auto-detects format and routes to matching tools. | Add a **Universal Drop Zone** at the top of Forma's Home screen powered by `conversion-core::inspect_file` (magic-byte detection + clipboard paste) that immediately surfaces matching Forma tools and opens them pre-loaded. |
| **Persistent `● Local` Trust Pill** | Green `● Local` badge in the top header + *"Only names and thumbnails are kept"* on Recent Files. | Add a subtle **`● 100% Offline`** indicator pill in Forma's top bar linking to the Legal/Privacy Notice modal. |
| **Workspace Continuity** | Collapsible sidebar (`248px`) with `Ctrl K` search, **Home**, **Recent**, **Favorites (Pinned)**, and expandable category trees with live tool-count badges + a 12-item **Quick actions** strip on Home. | Enhance Forma's `AppSidebar.tsx` with **Pinned / Favorites** and tool-count badges per collapsible category branch, plus a **Quick Actions** row on Home. |
| **Flagship Studios + Focused Spokes** | Pairs comprehensive multi-mode **Studios** (*Photo Editor, Screenshot Studio, PDF Studio, CSV Studio, JSON Studio*) with single-purpose quick tools. | Continue Forma's **Studio** pattern (*Audio Generator Suite, Audio Editor, Video Studio, Record & Capture Studio*) so 100+ capabilities stay organized into ~45–55 clean tools instead of 547 redundant pages, while indexing every sub-action in `Ctrl+K`. |

---

## 2. Exact Category Breakdown on `jellykit.site`

*(Tools can appear in multiple categories, so category sums exceed the 547 unique tools.)*

| # | Category | URL | Tool Count | Featured Flagships |
| :---: | :--- | :--- | :---: | :--- |
| 01 | **Images** | `/images/` | **99** | Photo Editor, Screenshot Studio, Image Compressor |
| 02 | **PDF** | `/pdf/` | **61** | PDF Editor, PDF Studio, Compress PDF |
| 03 | **Data** | `/data/` | **38** | CSV Studio, JSON Studio |
| 04 | **Developer** | `/developer/` | **134** | Regex Tester, Diff Checker, JWT Decoder |
| 05 | **Text** | `/text/` | **68** | Markdown Editor, Text Cleaner |
| 06 | **Design** | `/design/` | **45** | Color Picker, Gradient Generator, SVG Viewer |
| 07 | **Files** | `/files/` | **17** | File Inspector, ZIP Extractor |
| 08 | **Utilities** | `/utilities/` | **91** | Scientific Calculator Pro, Unit Converter, Compound Interest |
| 09 | **Business** | `/business/` | **32** | Invoice Generator, Receipt Generator, Quote / Estimate Generator |
| 10 | **Social** | `/social/` | **33** | Social Image Maker, Social Character Counter, Caption Formatter |
| 11 | **Security** | `/security/` | **36** | Password Generator, Text Redactor |
| 12 | **Media** | `/media/` | **41** | Audio Inspector, Audio Trimmer, Video Frame Extractor |

---

## 3. Complete Tool Catalog by Category (547 Tools Grouped by Workflow)

### 01. Images (99 tools)
- **Core Editing & Batch:** Photo Editor, Screenshot Studio, Image Compressor, Image Converter, Image Resizer, Image Cropper, Image Rotator, Image Flipper, Image Viewer, Image Compare, Image Dimensions, Batch Resize/Convert/Compress/Rotate/Crop.
- **Format Converters:** JPG/PNG/WebP/AVIF/BMP/GIF/SVG conversions, Image to ICO, Image to Base64, Image to ASCII Art.
- **Privacy & Background:** Remove Solid/White Background, Green Screen Remover, Signature Extractor, Blur & Redact, Pixelate, Image Metadata Viewer & EXIF Stripper, Image Watermark.
- **Mockups, Frames & Layouts:** Browser / macOS / Windows / Phone / Laptop Mockups, Border & Frame, Rounded Corners, Circle Crop, Vertical/Horizontal Screenshot Stitcher, Image Splitter/Combiner, Contact Sheet, Meme Generator, Add Text/Caption.
- **Filters & Effects (21+):** Grayscale, Sepia, Invert, Duotone, Posterize, B&W Threshold, Emboss, Edge Detection, Pencil Sketch, Halftone, Pixel Art, Vignette, Film Grain, Blur, Sharpen, Gamma, Hue Shift, Solarize, Color Blindness Simulator.
- **Icons & Assets:** Favicon / Letter Favicon / App Icon Generator, Sprite Sheet Generator, Placeholder Image, Color/Palette Extractor, Mesh Gradient / Pattern / Noise Texture Generators.

### 02. PDF (61 tools)
- **Studios & Core Pages:** PDF Editor, PDF Studio, PDF Viewer, Merge, Split, Extract, Delete, Reorder, Rotate, Duplicate, Reverse, Page Organizer, Extract Odd/Even, Merge Front & Back Scans (Interleave).
- **Annotate, Sign & Redact:** Annotate, Sign PDF, Redact PDF (secure flatten), Watermark, Page Numbers, Header & Footer, Add Date, Bates Numbering, Flatten Form, Compare PDFs, Presentation Mode.
- **Print & Layout:** N-up PDF, Booklet Maker, Crop PDF, Resize Pages, Add Margins.
- **Conversions:** Images/Text/Markdown/DOCX/PPTX/HTML → PDF; PDF → Images (PNG/JPG/WebP), PDF → Text/HTML, Extract Embedded Images, PDF Screenshot.
- **Security & Deep Inspection:** Compress, Protect (AES-256), Unlock, Change Password, Restrict Permissions, Remove Metadata, PDF Metadata/Size/Structure/Font/Color Space/Attachment/Word Count Inspectors.

### 03. Data (38 tools)
- **CSV Suite:** CSV Studio, Analyzer, Cleaner, Charts, Duplicate Row Finder, Missing Value Analyzer, Column Split/Merge, Sort & Filter, Validator, Formatter, Delimiter Converter, CSV ⇄ JSON, CSV ⇄ TSV, CSV → SQL INSERT.
- **JSON & YAML Suite:** JSON Studio, Formatter, Validator, Viewer, Minifier, Sort Keys, Flatten/Unflatten, Escape/Unescape, JSON Diff, JSONPath Tester, JSON Schema Generator, JSON → TypeScript, JSON → SQL INSERT, YAML ⇄ JSON.
- **Mock Data & Stats:** Mock Data / Mock CSV Generator, Statistics, Standard Deviation, Percentile Calculator.

### 04. Developer (134 tools)
- **Formatters & Playgrounds:** JSON, SQL (Format/Minify/INSERT/IN Clause), YAML, XML (Format/Validate), HTML & CSS (Format/Minify), HTML/CSS/JS Playgrounds.
- **HTTP, API & URLs:** HTTP Client, cURL Converter/Generator, `fetch()`/Axios/HTTPie Generators, HTTP Status & Headers Reference, URL Parser/Encoder/Decoder/Cleaner, UTM Cleaner & Builder, Query String Builder/Parser.
- **Encoders & Charsets:** Base64, Base32, HTML Entities, Hex, Binary/ASCII/Octal/Unicode Escape, ROT13, Morse Code, Unicode Inspector, ASCII Table, Number Base Converter, Hex Viewer.
- **Regex, Git & Cron:** Regex Tester/Library/Escape/Splitter/Extractor, Git Command Reference, `.gitignore` Generator, Conventional Commit Builder, Branch Name Generator, SemVer Calculator/Parser, Cron Expression Helper.
- **Networking & Systems:** Subnet/CIDR Calculator & Splitter, IP Range to CIDR, IPv6 Calculator, `chmod` Calculator, MIME Type Lookup, User-Agent/Browser/Keyboard Inspectors.
- **IDs & Dev Helpers:** UUID v4/v7, Nano ID, Hash/File Hash, JWT Decoder/Signer, 2FA TOTP, SSH/RSA/Ed25519 Key Pair Generators, Code to Image, Case Converters.

### 05. Text (68 tools)
- **Markdown:** Markdown Editor, Preview, MD → HTML, HTML → MD, TOC Generator, Link Extractor, Formatter, Diff, Markdown → PDF.
- **Analysis & Counters:** Text Analyzer, Word/Character/Sentence/Paragraph/Line Counters, Reading Time, Duplicate Word & Repeated Phrase Finder.
- **Line & Cleanup:** Remove Duplicate Lines, Sort/Reverse/Shuffle Lines, Remove Empty Lines, Trim/Extra Spaces, Strip HTML, Smart Quotes → Straight, Find & Replace, Line Numbers, Whitespace Visualizer, Text Diff.
- **Extractors & Styling:** Extract URLs/Emails/Hashtags/Mentions/Numbers/Phones; 13 Case Converters + Slug Generator + 8 Unicode Fancy Text styles; Text Redactor, Encrypt/Decrypt Text, Lorem Ipsum.

### 06. Design (45 tools)
- **Color & Accessibility:** Color Picker/Converter (HEX/RGB/HSL/HSV/OKLCH), Palette Generator, Image Palette Extractor, WCAG Contrast Checker, Color Blindness Simulator.
- **CSS & UI Generators:** Box Shadow, Text Shadow, Border Radius, Glassmorphism, Neumorphism, Neo-Brutalism, CSS Button/Blob/Noise, `clamp()`, Responsive Font Calculator.
- **Typography & Layout:** Type Scale, Font Pairing, Font Preview, Spacing Calculator, `px ⇄ rem/em`, Viewport Unit, 8px Grid, Golden Ratio, Aspect Ratio, DPI & Print Size.
- **SVG & Assets:** SVG Viewer, SVG Optimizer, SVG → PNG, SVG Inspector, Background/Mesh/Pattern/Noise Generators.

### 07. Files (17 tools)
- **Archives:** ZIP Creator, ZIP Extractor, Archive Browser.
- **Inspection & Organization:** File Inspector, File Type Detector, File Size Analyzer, Folder Overview, Hex Viewer, MIME Type Lookup, Batch Rename, Duplicate File Finder, File Compare, Contact Sheet.
- **Security:** File Hash / Checksum Verifier, Encrypt File (AES-256-GCM), Decrypt File.

### 08. Utilities (91 tools)
- **Unit Converters:** Length, Weight, Temperature, Speed, Area, Volume, Bytes, Number Base, Roman Numerals, Number to Words, Amount in Words (Cheque Writer).
- **Math & Finance:** Scientific Calculator Pro, Percentage & Change, Ratio, Average/Weighted Average, Prime/GCD/LCM/Factorial/Quadratic/Fraction; Compound & Simple Interest, CAGR, SIP, Loan/EMI/Mortgage, Inflation, Savings Goal, Rule of 72, Discount/Tip/Split Bill, VAT/GST, Salary, ROI, Freelance Rate.
- **Date, Time & Timers:** Unix Timestamp, ISO 8601, Time/Duration/Date Difference, Working Days, Add/Subtract Days, Time Zone Converter, World Clock, Countdown, Stopwatch, Pomodoro Timer.
- **QR, Barcodes & Everyday:** QR Generator (URL/Wi-Fi/vCard), QR Scanner, Barcode Generator (Code 128/EAN-13/UPC-A); Randomizers (Number/Color/Name/Dice/Coin); BMI, Calorie (TDEE), Age, Fuel/Electricity Cost, Running Pace.

### 09. Business (32 tools)
- **Offline PDF Document Generators:** Invoice, Receipt, Quote/Estimate, Simple Bill, Expense Report, Packing Slip, Timesheet to Invoice, Purchase Order, Proforma Invoice, Credit Note, Signature Extractor.
- **Commerce & Marketing Calculators:** Profit Margin, Markup, Break-Even, Revenue, Commission, ROI, ROAS, Conversion Rate, CTR, CPM, CPC, Freelance Rate, VAT/GST.

### 10. Social (33 tools)
- **Platform Image Makers & Safe-Area Resizers:** Social Image Maker/Resizer with exact presets (Instagram Post `1080×1080`, Story `1080×1920`, X Post `1600×900`, X Header `1500×500`, LinkedIn Post `1200×627`, Banner `1584×396`, YouTube Thumbnail `1280×720`, Banner `2560×1440`, Open Graph `1200×630`, Profile Picture Maker), Meme Generator, Code to Image.
- **Copy & Threads:** Social Character Counter (X, IG, LinkedIn, TikTok, YouTube, SEO, SMS), Caption Formatter, Line Break Formatter, Hashtag Formatter, Thread Splitter, URL/UTM Cleaner & Builder.

### 11. Security (36 tools)
- **Credentials & Keys:** Password & Passphrase Generator, Random String/Hex/Base64/PIN, 256-bit Secret Key, 2FA TOTP Generator, Key Pair Generator (Ed25519/RSA/ECDSA/SSH), UUID Generator.
- **Encryption & Integrity:** AES-256-GCM File & Text Encrypt/Decrypt, File & Text Hasher/Checksum Verifier, JWT Decoder/Signer.
- **Redaction & Hygiene:** Text Redactor, EXIF/Image Metadata Remover, Image Blur & Redact, PDF Remove Metadata, PDF Redact (flatten), PDF Protect/Unlock, URL Cleaner.

### 12. Media (41 tools)
- **Video:** Metadata Inspector, Frame Extractor, Thumbnails/Contact Sheet, Video → GIF, Extract Audio, Trim, Crop, Compress, Resize, Mute, Rotate/Flip, Speed, WebM/MP4 Converter.
- **Audio:** Inspector, Waveform, Spectrogram, Trim, Volume, Fade In/Out, Speed, Tempo (keep pitch), Pitch Shift, Reverse, Normalize, Remove Silence, Stereo ⇄ Mono, Audio → WAV, Joiner.
- **Capture & Generators:** Screen Recorder, Webcam Recorder, Voice Recorder, Webcam Photo; Tone, White/Pink/Brown Noise, Sweep, Binaural Beats, DTMF, Metronome; GIF Maker & Frame Extractor.

---

## 4. Gap Analysis: Forma Today (31 Tools) vs. Jellykit

| Domain | Forma Today (31 Tools) | Coverage | Priority Gaps to Adapt into Forma |
| :--- | :--- | :---: | :--- |
| **Office** | 5 tools (Office→PDF, PDF→Word/Excel/PPTX, CSV→Excel) | **100%+** | **Forma already beats Jellykit** (native Word Reflow, Excel grid, PowerPoint OOXML). |
| **Media** | 11 tools (All GIF, Audio Inspect/Gen/Edit/WAV/Join, Video Studio/Frames/Audio, Record/Capture) | **~90%** | Optional polish: Audio Remove Silence. |
| **PDF** | 13 tools (Merge, Split, Rotate, Organize, Compress, Watermark, Page Numbers, OCR, AES-256 Protect/Unlock, PDF↔Images, MD→PDF) | **~80%** | PDF Metadata Inspector & Stripper, PDF Interleave (front/back scans), PDF Bates/Header-Footer, PDF Redact. |
| **Images** | 2 tools (13+ Format Converter, Interactive Resizer) | **~40%** | **Image Studio** (Crop, Rotate/Flip, Filters, EXIF Inspector/Stripper, Watermark, Social Presets, Screenshot Mockup Frame). |
| **Universal Drop & UX** | Per-tool dropzone + Windows Explorer right-click | **~45%** | **Homepage Universal Drop** (`Drop anything` + `Ctrl+V` paste), **Pinned Favorites**, **Quick Actions**, `● Offline` header badge. |
| **Files & Archives** | None | **0%** | **ZIP Archive Studio**, **File Hasher & Checksum Verifier**, **File Inspector & Hex Viewer**, **AES-256-GCM File Locker**, **Batch Renamer / Duplicate Finder**. |
| **Data & Developer** | None | **0%** | **JSON / CSV / YAML Studio**, **Diff Checker**, **Regex Tester**, **Encoder/Decoder (Base64/URL/JWT)**, **Timestamp & Cron**, **Password / UUID / TOTP Generator**. |
| **Text & Social** | Markdown→PDF only | **15%** | **Text Transformer & Social Character Counter**, **Live Markdown Studio** (preview + PDF/HTML export). |
| **Design & QR** | None | **0%** | **QR & Barcode Studio** (URL/Wi-Fi/vCard → PNG/SVG), **Color & Accessibility Studio** (HEX/RGB/HSL/OKLCH, Image Palette Extractor, WCAG Contrast, CSS Gradients). |
| **Business & Utilities** | None | **0%** | **Business PDF Studio** (Invoice / Receipt / Quote / Packing Slip → PDF), **Unit & Finance Calculators** (Margin, Markup, Break-Even, Compound Interest, Loan/EMI, Percentage). |

---

## 5. Forma One-Stop-Shop Implementation Roadmap (5 Waves)

All new features will strictly obey Forma's core invariants: **0 files > 500 lines**, **100% offline / zero network calls**, **cross-platform Windows + Android**, and **Studio consolidation** (keeping the sidebar crisp while indexing every sub-tool in `Ctrl+K`).

### Wave 1 — Universal Drop + Files & Archives Studio *(High Impact, Foundation)*
- **Homepage Universal Drop & Workspace Upgrades:**
  - `Drop anything` + `Paste (Ctrl+V)` hero dropzone powered by `inspect_file` (routes PDF, Office, Image, Audio, Video, ZIP, CSV, JSON, Markdown/Text directly to matching tools).
  - **Quick Actions** strip, **Favorites (Pin any tool)**, and persistent **`● Offline`** trust pill in header.
- **New Pure-Rust Crate `crates/conversion-files`:**
  1. **ZIP Archive Studio** — Create ZIP, browse archive contents, safe extract (Zip Slip path-traversal protection + decompression bomb cap).
  2. **File Hasher & Checksum Verifier** — Streaming SHA-256, SHA-512, SHA-1, MD5, BLAKE3 + paste expected hash to verify.
  3. **File Inspector & Hex Viewer** — Magic bytes, detected format/MIME, size, and 256-byte hex/ASCII header preview.
  4. **File Encrypt / Decrypt (AES-256-GCM)** — Password-based local file encryption with Argon2id/PBKDF2 key derivation.

### Wave 2 — Developer, Data & Security Studio
- Pure client-side + optional Rust file I/O (zero latency, works offline on Desktop + Android):
  1. **JSON / CSV / YAML Studio** — Format, Validate, Minify, Flatten, CSV ⇄ JSON ⇄ TSV, JSON → TypeScript, JSON → SQL INSERT.
  2. **Diff Checker** — Side-by-side & unified line/word text & code diff.
  3. **Regex Tester** — Live match highlighting, capture groups, replace preview, common pattern presets.
  4. **Encoder & Token Studio** — Base64 (Text & File), URL Encode/Decode/UTM Cleaner, HTML Entities, Hex/Binary, JWT Local Decoder.
  5. **Password, UUID & Key Studio** — Cryptographic Password/Passphrase generator (`crypto.getRandomValues`), UUID v4/v7, Nano ID, 2FA TOTP, Text Redactor (PII/email/phone/API-key masking).
  6. **Timestamp & Cron Builder** — Unix ↔ ISO 8601/Local/UTC, human-readable Crontab builder.

### Wave 3 — Image Studio+, Design & QR/Barcode Suite
1. **Image Transform & Privacy Studio** — Crop (with Social Media safe-area presets: IG `1:1`/`4:5`/`9:16`, YouTube `16:9`, OG `1200×630`), Rotate/Flip, Filters (Grayscale/Sepia/Blur/Sharpen/Invert), EXIF Metadata Inspector & Stripper, Image Watermark.
2. **QR Code & Barcode Studio** — Generate URL, Wi-Fi, vCard, and Plain Text QR codes + Code 128/EAN-13 barcodes, export as crisp PNG or SVG.
3. **Color & Accessibility Studio** — HEX ⇄ RGB ⇄ HSL ⇄ OKLCH converter, Image Palette Extractor (pure Rust/Canvas), WCAG AA/AAA Contrast Checker, CSS Gradient & Shadow Generator.

### Wave 4 — Text, Markdown & Social Creator Studio
1. **Text Transformer & Social Counter** — Word/Char/Sentence/Reading-Time stats, live platform limit bars (X, Instagram, LinkedIn, TikTok, YouTube, SEO Meta, SMS), 10+ Case Converters, Dedupe/Sort/Trim/Clean/Extract (URLs, Emails, Hashtags), Thread Splitter.
2. **Live Markdown Studio** — Split-pane Markdown editor & live preview with 1-click export to **PDF** (via Forma's `conversion-pdf::markdown_to_pdf`) or clean HTML.

### Wave 5 — Business PDF Generators & Calculators
1. **Business PDF Studio** — Offline Invoice, Receipt, Quote/Estimate, and Packing Slip builder with line items, tax/discount math, currency symbol, and native PDF export via `crates/conversion-pdf`.
2. **Unit & Finance Calculators** — Unit Converter (Length, Mass, Temp, Area, Volume, Speed, Data Bytes) + Business/Finance Calculators (Profit Margin, Markup, Break-Even, Compound Interest, Loan/EMI, VAT/GST, Percentage, Salary).

---

## 6. Recommended Next Step

Begin with **Wave 1 (Homepage Universal Drop + Pinned Favorites + `crates/conversion-files`: ZIP Archive Studio, File Hasher & Checksum Verifier, File Inspector & Hex Viewer, AES-256-GCM File Encrypt/Decrypt)**.
