# Forma Website Build Specification

A direct, no-fluff blueprint for building the official download website for **Forma** (Windows `.exe` + Android `.apk`). Every rule below is concrete and enforceable—hand this file to a developer or AI coding agent to build a fast, sharp site that does not look like generic AI slop.

---

## 1. Product Facts (Source of Truth)

Use only these verified numbers and strings. Never invent stats, user counts, or testimonials.

| Item | Value |
| --- | --- |
| **Product Name** | Forma |
| **Domain** | `https://localforma.com` |
| **Live Release Version** | `v1.2.0` (`https://github.com/Dashotz/forma-releases/releases/tag/v1.2.0`) |
| **Core Promise** | 60 offline file, PDF, scanner, image, audio, video, and developer tools in one native app. Zero cloud uploads. Zero tracking. |
| **Tech Stack (App)** | Tauri 2, Rust, React, TypeScript, Tailwind CSS |
| **Windows 1-Click Full (Recommended)** | `Forma_1.2.0_x64-full-setup.exe` — **61.02 MiB** — Windows 10 / 11 (64-bit, FFmpeg + built-in Office fallback included, zero extra installs) |
| **Windows Full SHA-256** | `8b386d9da1626e863b848e11c8bd1abd6911c99e48fd5fe95a837b271b049efa` |
| **Windows Lite Build** | `Forma_1.2.0_x64-setup.exe` — **4.57 MiB** — Windows 10 / 11 (64-bit, minimal footprint; auto-detects local FFmpeg/Office) |
| **Windows Lite SHA-256** | `8b89aad0640052ef4df5e244ea6dce2a50eb000a87a7c3c336ef5632de3a1fa5` |
| **Android Build (Universal, Signed)** | `Forma_1.2.0_android.apk` — **80.10 MiB** — Android 7.0+ (v2/v3 signed, native PDF/Video/Screen Recorder, 1 GB file import, auto-saves to `Downloads/Forma/`) |
| **Android SHA-256** | `9efe7bb8ef208349983366bc321c1b57dbb3374cbd4eb0485859a42982e9db2b` |

### Tool Inventory (60 Tools across 8 Categories)
1. **PDF (16):** Document Scanner Studio (4-corner perspective warp, shadow-removal filters, 1-tap Compare Original for thermal receipts, multi-page PDF/JPEG, local folders & JSON Backup/Restore), Merge, Split (draggable page-range markers), Rotate (live preview + draggable page range), Organize, Compress, Watermark Text & Photo/Logo (live preview + draggable page range), Page Numbers (live preview + draggable page range), OCR Scanned PDF (300 DPI + draggable page range), Protect (AES-256), Unlock, PDF to Images (draggable page range), Images to PDF, Markdown to PDF, PDF Power Studio (Watermark Remover, Inspect, Strip Metadata, Bates, 2-Up/4-Up, Visual Diff, Strip Office Metadata), PDF Sign & Redact Studio (touch + mouse).
2. **Office (5):** Office to PDF (with built-in offline Rust fallback), PDF to Word (Editable Reflow + Exact Visual), PDF to Excel, PDF to PowerPoint (including multi-PDF merge), CSV to Excel.
3. **Images (7):** Convert Images (13 formats + Target KB), Resize (keeps animated GIFs moving), Crop & Filters Studio (live preview), Screenshot Mockup Studio, Creative Image Studio (Magic Eraser brush inpainting, BG Removal, Meme, Watermark, Pixelate Redact), Favicon & App Icon Studio, ID & Passport Photo Maker (2x2, 1x1, Passport, Visa + 4R sheet).
4. **Media (11):** GIF Maker, GIF Frame Extractor, Audio Generator, Audio Editor & Inspector (draggable waveform trim markers + Play preview + WAV/MP3/FLAC/OGG/M4A), Audio to WAV, Audio Joiner, Video Studio (draggable timeline trim markers), Video Frames & Thumbnails (draggable frame scrubber), Extract Audio from Video (draggable timeline trim), Screen & Camera Recorder (60 FPS Desktop Camera Overlay + Native Android MediaProjection H.264/VP8 Screen Recorder with silent/mic modes, status-bar Stop auto-save, Preview before Save, and `.mp4`/`.webm`/`.wav`/`.m4a`/`.png`/`.jpg`/`.webp` format picker), Subtitle Studio (SRT/VTT).
5. **Files (4):** ZIP Archive Studio, File Hasher (SHA-256/512/1/MD5), File Inspector & Hex Viewer, File Locker (AES-256-GCM `.fenc`).
6. **Developer (9):** JSON & CSV Studio, Diff Checker, Regex Tester, Encoder & JWT Studio, Passwords/UUID/PII Redactor, Timestamp & Cron Helper, Code Formatter & cURL Converter, Subnet CIDR & chmod, Key Pairs & 2FA TOTP.
7. **Text & Design (5):** Text & Social Counter, Live Markdown Studio, Color/WCAG/Gradients, QR Code Studio, Barcode & QR Scanner.
8. **Business (3):** Unit & Finance Calculators, Invoice & Receipt Studio, Pomodoro/Stopwatch/World Clocks.

---

## 2. What Forma Does & What Makes It Unique

Use these concrete engineering facts to explain *why* someone should install Forma instead of using ad-heavy web converters or 200 MB Electron apps.

### How the System Works (Plain English)
- **Pure-Rust core engines:** PDF editing, image conversion/resizing, GIF creation/extraction, audio decoding/editing (`symphonia`), ZIP archives, hashing, and AES-256-GCM encryption run natively in compiled Rust—no browser upload limits, no file-size paywalls, no internet required.
- **Native OS engines (zero bloat):** Uses Windows' built-in `Windows.Data.Pdf` & `Windows.Media.Ocr` (300 DPI with watermark suppression) on Windows, and Android's built-in `android.graphics.pdf.PdfRenderer`, `MediaProjection` H.264 screen recorder, `ContentResolver` (up to 1 GB files), and `MediaStore.Downloads` on Android.
- **Zero-setup 1-click Full Edition & built-in fallbacks:** The Windows Full Edition bundles FFmpeg locally in `bin/` so Video tools work out-of-the-box on any new PC, and Office-to-PDF includes a built-in pure-Rust `.docx`/`.xlsx`/`.pptx` fallback when neither Microsoft Office nor LibreOffice is installed.
- **Visual, direct-manipulation controls:** Instant 60 FPS live previews for PDF watermarks, page numbers, rotations, and Image Studio crops/filters, plus touch- and mouse-friendly draggable markers for audio/video trimming, video frame scrubbing, and PDF page ranges, and document-only pinch-to-zoom on mobile.

### What Makes It Unique (Core Differentiators)
1. **Low-resource, tiny footprint:**
   - **4.57 MiB** Windows Lite NSIS installer (or **61.02 MiB** 1-click Full Edition with FFmpeg bundled) vs. 150–300 MB Electron apps that bundle an entire second Chrome browser.
   - Uses the preinstalled OS WebView2 + native Rust backend: low RAM usage, fast cold start, and **zero background services, updaters, or tray daemons** running when you close the app.
   - Installs per-user (`currentUser` mode)—**no Administrator / UAC prompt required**.
2. **Windows Explorer right-click integration:**
   - Right-click any supported PDF, image, Office doc, audio, video, or archive in File Explorer and choose **Convert with Forma** to send it straight into the right tool.
   - Registered cleanly under `HKCU` (user-level registry, no admin rights), cleanly removed on uninstall, and toggleable anytime in **Settings**.
   - **Single-instance reuse:** Right-clicking another file opens inside your existing Forma window instead of spawning duplicate windows.
3. **Desktop-first workflow speed:**
   - **Universal Drop:** Drop any file onto the Home screen to jump straight to matching tools.
   - **Keyboard-driven:** `Ctrl+K` Command Palette (fuzzy search all 60 tools), `Ctrl+O` browse, `Ctrl+Enter` run, `Ctrl+V` paste clipboard images directly into studios.
   - **Batch Folder Import:** Queue up to 100 matching files from a folder in one click.
   - **In-App Preview Lightbox:** Inspect generated PDFs and images full-size with `←`/`→` page keys before leaving the app.
   - **Pinned Favorites:** Keep your daily tools pinned at the top of the workspace.

---

## 3. Security Layers (App & Website)

Present security as verifiable engineering facts—never vague "military-grade" marketing claims.

### Layer 1: App Security Architecture (Feature on the Website)
- **Zero network egress & zero telemetry:** Strict Content Security Policy (`default-src 'self'; img-src 'self' data: blob:; media-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'`). The app makes no external HTTP calls, runs no analytics, and phones home to no server.
- **Explicit file access only:** Forma reads only files you explicitly select, drag-and-drop, or open via right-click. It never indexes drives or scans folders in the background.
- **Magic-byte file verification:** Inspects actual file headers (magic bytes), not just spoofed filename extensions, before dispatching to conversion engines.
- **Archive & input safety:** Built-in **Zip Slip** (path traversal) protection and decompression-bomb limits on ZIP extraction; per-job isolated temp directories cleaned up automatically.
- **Privacy & encryption tools built in:**
  - **AES-256** PDF password protection and **AES-256-GCM** File Locker (`.fenc`) with **PBKDF2-HMAC-SHA256** key derivation.
  - Automatic **EXIF/GPS stripping** in Image Studio, plus **PDF & Office (`.docx`/`.xlsx`/`.pptx`) metadata scrubbers** and permanent vector-safe **PDF blackout redaction**.
  - Local WebCrypto RSA-2048 / ECDSA P-256 key generation and offline PII redaction.
- **Least-privilege Windows install:** `currentUser` installer + `HKCU`-only context menu (never asks for Administrator privileges or writes to system directories).

### Layer 2: Website Security & Integrity Rules (Enforce When Deploying)
- **Zero third-party scripts or trackers:** No Google Analytics, no Meta Pixel, no CDN JS embeds. Self-host fonts (or use system fonts) so the download page itself has zero third-party requests.
- **HTTP security headers** (configure in `_headers` for Cloudflare Pages / Netlify, or server config):
  ```text
  /*
    Content-Security-Policy: default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'
    X-Content-Type-Options: nosniff
    Referrer-Policy: no-referrer
    Permissions-Policy: camera=(), microphone=(), geolocation=(), interest-cohort=()
  ```
- **Verifiable downloads:** Every download link must sit directly beside its exact **SHA-256 hash**, a one-click copy button, and a link to `SHA256SUMS.txt` over HTTPS (GitHub Releases).

---

## 4. Design & Engineering Skills (Enforceable Rules)

### A. Taste Skill (Anti-Slop Guardrails)
Generic AI websites fail because they copy the same noisy SaaS template. Enforce these hard bans:

- **No purple/indigo/cyan gradient hero backgrounds or glowing orbs.**
- **No frosted-glass (`backdrop-filter`) cards stacked over floating colored blobs.**
- **No 3-column "icon inside a colored circle" feature grids.**
- **No stock illustrations, 3D cartoon renders, or fake customer logos/testimonials.**
- **No hype copy.** Ban these words completely: *revolutionary, seamless, supercharge, next-gen, unleash, empower, game-changer, effortless, all-in-one powerhouse*.
- **Write facts, not adjectives.** Write `"4.57 MiB Lite installer. Runs with Wi-Fi off."` instead of `"Blazingly fast, ultra-lightweight privacy powerhouse."`
- **Show the real product.** Use 1–2 crisp screenshots of Forma itself (e.g., Watermark Live Preview or Home Universal Drop) framed cleanly on a solid neutral surface—never tilted 3D mockups.
- **Restrained color palette:**
  - Light mode (default): `#FAF9F7` warm paper background, `#FFFFFF` elevated surface, `#141413` ink text, `#5C5B57` secondary text, `#18181B` primary button, **one** crisp functional accent (`#1D4ED8` cobalt or `#C2410C` burnt orange—pick one and stick to it).
  - Dark mode (`prefers-color-scheme: dark` + manual toggle): `#0E0E0D` background, `#171716` surface, `#F4F3EF` ink text, `#9E9C96` secondary text.

### B. Emil Kowalski Skill (Motion, Surface & Tactile Craft)
Good UI feels physical and quiet, never bouncy or slow.

- **Easing:** Use strong ease-out for anything entering or responding to the user:
  - Standard UI: `cubic-bezier(0.22, 1, 0.36, 1)`
  - Quick micro-states: `cubic-bezier(0.25, 1, 0.5, 1)`
  - Never use linear for UI motion; never use spring overshoot on buttons or dropdowns.
- **Durations:**
  - Hover / press / copy feedback: `120ms–180ms`
  - Disclosure / modal / tab indicator: `200ms–260ms`
  - Never exceed `300ms` for interactive UI.
- **GPU-only properties:** Animate only `transform` and `opacity`. Never animate `height`, `width`, `top`, `left`, or `box-shadow` directly.
- **Tactile press:** Primary download buttons and copy buttons scale down slightly on active press: `transform: scale(0.975)` (`100ms`).
- **Layered hairlines over harsh borders:** Instead of heavy `1px solid #d4d4d8` boxes, pair subtle translucent borders with soft layered elevation:
  ```css
  box-shadow:
    0 0 0 1px rgba(20, 20, 19, 0.08),
    0 1px 2px rgba(20, 20, 19, 0.04),
    0 6px 16px -4px rgba(20, 20, 19, 0.05);
  ```
- **No gratuitous scroll animations.** Content must be immediately readable on load. Never hide sections at `opacity: 0` waiting for scroll observers.
- **High-frequency controls stay instant.** Category filter buttons and search inputs respond immediately with zero sluggish fade-in delays.
- **Respect reduced motion:** Wrap all transitions/animations in `@media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation-duration: 0.01ms !important; transition-duration: 0.01ms !important; } }`.
- **Optical alignment:** Nudge icons inside buttons by `0.5px–1px` if needed so text and icons sit visually centered, not just mathematically centered.

### C. Ponytail Skill (7-Rung Minimalism Ladder)
Before adding any library, component, or line of JS, check from Rung 1 down and stop at the lowest rung that works:

1. **YAGNI:** Does the user need this to understand Forma and download the `.exe`/`.apk`? If no, cut it. (No newsletter signup, no pricing table, no blog, no cookie banner since there are no cookies/trackers.)
2. **Already in the codebase?** Reuse existing CSS classes and layout primitives.
3. **Standard library?** Use native JS (`navigator.clipboard.writeText`, `Array.prototype.filter`).
4. **Native HTML/CSS feature?** Prefer browser built-ins over custom JS widgets:
   - SmartScreen / APK install instructions → `<details>` + `<summary>` (zero JS)
   - Hash verification modal (if any) → `<dialog>`
   - Smooth anchor links → `html { scroll-behavior: smooth; }`
   - Category tabs or accordion styling → CSS `:has()` and radio inputs or tiny 15-line vanilla JS
   - Responsive grids → CSS Grid (`grid-template-columns: repeat(auto-fit, ...)`)
5. **Already installed dependency?** Keep the React stack lean: **React + TypeScript + Vite** only. Do **not** install Framer Motion, GSAP, Redux, MUI, Chakra, or icon-pack mega-bundles. Use plain CSS transitions (`cubic-bezier`), native `<details>`, and tiny inline SVGs.
6. **One line?** Keep helpers one line where clear.
7. **Minimal custom code:** Write only what's left.

**What Ponytail NEVER cuts:**
- Accessibility (semantic HTML, keyboard focus, ARIA labels, contrast).
- Honest security/verification UX (SHA-256 copy + exact install instructions).
- Mobile responsiveness (360px phone screens to 1440px+ desktops).

### D. Typography, Grid & Layout Craft
- **Font pairing (2 fonts max):**
  - UI & Headings: `Inter` or `Geist` (fallback: `system-ui, -apple-system, sans-serif`)
  - Sizes, versions, commands, SHA-256 hashes: `JetBrains Mono` or `Geist Mono` (`ui-monospace, monospace`)
- **Scale & measure:**
  - `h1`: `clamp(2rem, 4.5vw, 3.25rem)`, `line-height: 1.08`, `letter-spacing: -0.03em`, `font-weight: 650`.
  - Body: `16px`, `line-height: 1.6`, max width `62ch` for paragraphs.
  - Numbers/file sizes: `font-variant-numeric: tabular-nums`.
- **Container & rhythm:**
  - Single max-width column: `1040px`, horizontal padding `20px` (mobile) / `32px` (desktop).
  - Consistent 8px spacing scale (`8, 16, 24, 32, 48, 72, 96px`).
  - Left-aligned editorial hierarchy—avoid centering every block of text.

### E. Performance & Accessibility Checklist
- **Lean production bundle:** Zero heavy third-party UI/animation libraries; ship only React + app code via `vite build` (target `< 65 KB` gzipped JS+CSS excluding screenshots).
- **Zero CLS (layout shift):** Every `<img>` has explicit `width` and `height` attributes, `decoding="async"`, and WebP/AVIF format.
- **Contrast:** Minimum `4.5:1` for body text, `3:1` for large headings and UI controls (WCAG 2.1 AA).
- **Keyboard:** Full Tab navigation, visible `:focus-visible` outline (`2px solid var(--accent); outline-offset: 2px`), skip-to-content link.
- **Landmarks:** Proper `<header>`, `<nav>`, `<main>`, `<section>`, `<footer>`, single `<h1>`.

---

## 5. Page Architecture (6 Focused Sections)

Keep the entire site to **one clean page** with 6 focused sections. No filler.

### Section 1: Minimal Top Bar (`<header>`)
- Left: Forma wordmark + `v1.2.0` monospace tag.
- Right: 4 plain links (`Features`, `Tools`, `Security`, `Install`) + theme toggle button.
- Sticky only if subtle (`1px` bottom hairline), height `56px`.

### Section 2: Hero + Direct Download Block
- **Headline (left-aligned):** `60 file tools. Zero uploads.`
- **Subcopy (max 2 lines):** `Convert PDFs, Office docs, images, audio, and video locally on Windows and Android. 1-click offline setup, right-click File Explorer support, works with Wi-Fi off.`
- **Primary Download Row (2 side-by-side cards, stacked on mobile):**
  1. **Windows Installer (`.exe`)**
     - Primary Button: `Download for Windows (Full)` → links to `https://github.com/Dashotz/forma-releases/releases/download/v1.2.0/Forma_1.2.0_x64-full-setup.exe`
     - Secondary inline link: `Prefer Lite (4.57 MiB, no FFmpeg)?` → links to `Forma_1.2.0_x64-setup.exe`
     - Metadata line (monospace): `v1.2.0 · 61.02 MiB (Full) / 4.57 MiB (Lite) · Windows 10/11 (64-bit) · No admin needed`
     - One-click `Copy SHA-256` button (swaps label to `Copied` for 1.5s)
  2. **Android App (`.apk`)**
     - Button: `Download for Android` → links to `https://github.com/Dashotz/forma-releases/releases/download/v1.2.0/Forma_1.2.0_android.apk`
     - Metadata line (monospace): `v1.2.0 · 80.10 MiB · Android 7.0+ (Universal, Signed) · Saves to Downloads/Forma`
     - One-click `Copy SHA-256` button
- **Visual:** Directly below, embed the crisp dark-mode demo video (`forma-demo.webm`, `autoplay loop muted playsinline`, poster `forma-live-preview.png`) with the layered hairline frame. No floating badges over the video.

### Section 3: Why Forma (6-Cell Typographic Spec Grid — No Icon Circles)
A clean 3x2 hairline-bordered grid (bold title + 1-sentence concrete fact):
1. **4.57 MiB Lite, low memory** — Native Rust + OS WebView2 instead of a 200 MB Electron browser; zero background processes when closed (or 61.02 MiB Full with FFmpeg built in).
2. **Right-click in File Explorer** — Right-click any supported file on Windows to send it straight into Forma (per-user `HKCU`, no admin rights, single-instance reuse).
3. **100% offline by architecture** — Strict `default-src 'self'` CSP, zero cloud queues, zero accounts, zero telemetry.
4. **Instant live previews** — See PDF watermarks, page numbers, rotations, and image crops/filters update at 60 FPS before saving.
5. **Fast desktop workflows** — Universal Drop, `Ctrl+K` Command Palette, `Ctrl+V` clipboard paste, Batch Folder Import (up to 100 files), and full-size Output Lightbox.
6. **No bundled bloat** — Pure Rust for PDFs, images, audio, and archives; auto-detects your local Office or FFmpeg only when you use those tools.

### Section 4: Searchable 60-Tool Index
- Simple category filter pills (`All (60)`, `PDF (16)`, `Office (5)`, `Images (7)`, `Media (11)`, `Files (4)`, `Developer (9)`, `Text & Design (5)`, `Business (3)`) + a plain filter input (`Filter tools...`).
- Compact 2-column or 3-column list showing **Tool Name** + **1-line plain description** (e.g., `Watermark PDF — Stamp text or PNG logos with live preview.`).
- Implemented with ~25 lines of vanilla JS toggling `hidden` attributes—instant response, zero framework overhead.

### Section 5: Security & Privacy Guarantees (Plain Technical Breakdown)
A crisp 2-column specification table or hairline list showing verifiable protections (no marketing fluff):
- **Network:** Zero outbound connections; locked down by Tauri CSP (`default-src 'self'`).
- **Permissions:** Per-user install (`currentUser`), `HKCU`-only Explorer menu, zero Administrator/UAC elevation, reads only user-selected files.
- **File Safety:** Magic-byte header verification, Zip Slip & decompression-bomb guards, isolated per-job temp folders auto-cleaned on exit.
- **Encryption & Scrubbing:** AES-256 PDF lock, AES-256-GCM `.fenc` vault (PBKDF2-HMAC-SHA256), automatic EXIF/GPS strip, PDF/Office metadata stripper, permanent blackout redaction.

### Section 6: Install & Verify (Honest Trust Section)
Crucial for unsigned indie `.exe` and `.apk` files. Use native `<details>` blocks (open by default on desktop for Windows, or side-by-side):

1. **Windows SmartScreen Notice:**
   - Plain explanation: *"Forma is a free, independent release without a paid Microsoft Authenticode certificate, so Windows may show 'Windows protected your PC' on first launch."*
   - Exact 2 steps:
     1. In Chrome/Edge (if prompted): `⋯ → Keep → Show more → Keep anyway`.
     2. In Windows SmartScreen: `More info → Run anyway`.
2. **Android APK Install Steps:**
   - Exact 3 steps:
     1. Download `Forma_1.2.0_android.apk`.
     2. Tap the file and allow **Install unknown apps** for your browser/file manager.
     3. Tap **Install**. Converted files automatically save to `Downloads/Forma/`.
3. **Verify Your Download (SHA-256):**
   - Exact PowerShell command with a one-click Copy button:
     ```powershell
     Get-FileHash .\Forma_1.2.0_x64-full-setup.exe -Algorithm SHA256
     ```
   - Display all 3 full SHA-256 hashes in monospace + link to `SHA256SUMS.txt`.

### Footer (`<footer>`)
- Single horizontal row: `Forma v1.2.0` · `Built with Tauri 2 & Rust` · `No cookies, no analytics.` · Link to `Dashotz/forma-releases` / `SHA256SUMS.txt`.

---

## 6. File Structuring & Codebase Modularity (React + TypeScript + Vite)

Apply the same modularity discipline that Forma uses in its own repo—no 1,500-line `App.tsx`, no mixed concerns, and no fragile copy-paste updates when a new release ships.

### Stack Choice (Lean React)
- **Framework:** React 19 (or 18) + TypeScript (`strict: true`) + Vite (outputs pure static files in `dist/` for free hosting).
- **Styling:** Plain modular CSS (or CSS Modules) with custom properties—no runtime CSS-in-JS.
- **Zero extra runtime bloat:** No Framer Motion, no GSAP, no state-management libraries, no router needed for a 1-page download site.

### Modularity Rules
- **300-line hard limit per file** (target 60–200 lines). Split by responsibility before any component or stylesheet grows past 300 lines.
- **One job per file:** Layout sections, reusable UI primitives, hooks, styles, and static data stay separated.
- **Single source of truth for releases:** Store version numbers, download URLs, file sizes, and SHA-256 hashes in `src/data/releases.ts` (and the 60 tools in `src/data/tools.ts`). Shipping a new release edits **one** file, never hunting through JSX.
- **Zero inline `<style>` or `dangerouslySetInnerHTML`:** Keeps strict CSP (`script-src 'self'; style-src 'self'`) enforceable without `'unsafe-inline'`.
- **Keep components pure:** Pass typed props; isolate browser side-effects (`localStorage`, `navigator.clipboard`, `matchMedia`) into tiny hooks under `src/hooks/`.

### Recommended Directory Structure
```text
website/
├── index.html                    # Clean HTML shell, metadata, font preloads
├── package.json                  # Only react, react-dom, typescript, vite
├── tsconfig.json                 # strict: true, noUnusedLocals, noUnusedParameters
├── vite.config.ts                # Static build config (base path for Pages)
├── public/
│   ├── _headers                  # Strict HTTP security headers (CSP, nosniff, no-referrer)
│   ├── SHA256SUMS.txt            # Plaintext checksums mirrored from GitHub Release
│   ├── favicon.svg               # Crisp vector app icon
│   └── assets/
│       ├── forma-demo.webm           # Dark-mode full workflow demo video (1280x800, autoplay muted loop)
│       ├── forma-scanner-demo.webm   # Dark-mode Document Scanner Studio walkthrough video
│       ├── forma-home.png            # Real dark-mode Home screenshot (1280x800)
│       ├── forma-live-preview.png    # Real dark-mode Watermark live preview (1280x800)
│       └── forma-scanner-preview.png # Real dark-mode Document Scanner screenshot (1280x800)
└── src/
    ├── main.tsx                  # React root mount (~15 lines)
    ├── App.tsx                   # Page composition of the 6 sections (~60 lines)
    ├── styles/
    │   ├── tokens.css            # Color, typography, 8px spacing, shadow, & easing tokens
    │   ├── base.css              # Reset, fluid type scale, :focus-visible, reduced-motion
    │   ├── layout.css            # Header, 1040px container, hero, spec grid, footer
    │   └── components.css        # Download cards, filter pills, tool rows, security table
    ├── data/
    │   ├── releases.ts           # Typed release config: version, URLs, sizes, SHA-256s
    │   ├── features.ts           # Typed "Why Forma" 6-cell spec grid & security rows
    │   └── tools.ts              # Typed 60-tool catalog across 8 categories
    ├── hooks/
    │   ├── useTheme.ts           # Light/dark toggle + prefers-color-scheme + localStorage
    │   └── useClipboard.ts       # Copy SHA-256 / PowerShell with 1.5s copied state
    └── components/
        ├── TopBar.tsx            # Minimal sticky header + theme toggle
        ├── HeroDownloads.tsx     # Headline + Windows/Android cards + product screenshot
        ├── SpecGrid.tsx          # 6-cell "Why Forma" hairline typographic grid
        ├── ToolCatalog.tsx       # Category filter pills + instant search over 60 tools
        ├── SecuritySection.tsx   # Plain technical breakdown of app security layers
        ├── InstallVerify.tsx     # Native <details> SmartScreen, APK, & SHA-256 guide
        └── Footer.tsx            # Single-row footer with links & no-tracking notice
```

### Recommended Hosting & Domain (`localforma.com`)
- **Website:** Run `npm run build` and deploy `dist/` to **Cloudflare Pages** (recommended—free, automatic HTTPS, custom domain `localforma.com` + `www` redirect, and native `public/_headers` support) or **GitHub Pages**.
- **Canonical & SEO (`index.html`):** Set `<link rel="canonical" href="https://localforma.com/" />`, `og:url` to `https://localforma.com/`, and `og:image` to `https://localforma.com/assets/forma-live-preview.png`.
- **Binaries:** Host `Forma_1.2.0_x64-full-setup.exe`, `Forma_1.2.0_x64-setup.exe`, `Forma_1.2.0_android.apk`, and `SHA256SUMS.txt` on **GitHub Releases** (`https://github.com/Dashotz/forma-releases/releases/tag/v1.2.0`), and point `src/data/releases.ts` directly to those release URLs.

---

## 7. Pre-Ship QA Checklist

Before publishing, verify every box:

- [ ] No source file exceeds 300 lines; `tsc --noEmit` passes with zero errors; release metadata lives only in `src/data/releases.ts` and tool rows in `src/data/tools.ts`.
- [ ] Zero unnecessary dependencies (only React + Vite + TypeScript; no Framer Motion, GSAP, or heavy UI kits).
- [ ] Zero inline `<script>` / `<style>` blocks or `dangerouslySetInnerHTML` (passes strict `script-src 'self'; style-src 'self'` CSP).
- [ ] All download links point to `Dashotz/forma-releases` `v1.2.0` and match exact file sizes (`61.02 MiB` Full `.exe`, `4.57 MiB` Lite `.exe`, `80.10 MiB` `.apk`).
- [ ] Both SHA-256 hashes on the page match `SHA256SUMS.txt` character-for-character.
- [ ] Security section accurately states CSP, `currentUser` / `HKCU` no-admin install, magic-byte validation, Zip Slip guards, and AES-256-GCM encryption.
- [ ] Website deploys with `_headers` (strict CSP, `nosniff`, `no-referrer`) and zero third-party network requests.
- [ ] SmartScreen and Android sideload steps are visible without hunting through menus.
- [ ] Zero banned slop patterns (no purple gradients, no glass blobs, no icon-circle grids, no buzzwords).
- [ ] All animations use only `transform`/`opacity`, stay `<= 260ms`, and disable cleanly under `prefers-reduced-motion`.
- [ ] Lighthouse score: **98–100** across Performance, Accessibility, Best Practices, and SEO.
- [ ] Tested on `360px` mobile width, `1280px` laptop width, light mode, dark mode, and keyboard-only Tab navigation.

