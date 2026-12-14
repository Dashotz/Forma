# Forma Roadmap

## v1.2.0 (Completed — Ready to Build)
- [x] **PDF Watermark Remover (Pure Rust)** — `crates/conversion-pdf/src/watermark_remove.rs`, wired into **PDF Power Studio** (`PdfPowerStudio.tsx`). Strips text watermarks (`DRAFT`, `CONFIDENTIAL`, custom text), `/Watermark` artifacts, and semi-transparent `/ExtGState` overlays while preserving selectable vector text.
- [x] **Image Stamp / Watermark Magic Eraser** — `src/features/images/inpaint.ts` + `MagicEraserPanel.tsx` tab in **Creative Image Studio** with touch/mouse brush inpainting, Undo, Clear, and full-res PNG export.
- [x] **Document Scanner Phase 2 (Local Library, Folders & Backup)** — IndexedDB-backed `scannerLibrary.ts` + `ScannerLibraryPanel.tsx` with folders (`General`, `Receipts`, `IDs & Docs`, `Notes`), search, re-open/re-edit, and `.json` Backup & Restore.
- [x] **Mobile UX & Performance Upgrades** — Locked whole-app pinch zoom, document-only GPU `PinchZoomViewport`, Android Open/Share intents, Back-button navigation + exit prompt, draggable Audio Editor `WaveformTrimBar`, and 1-tap `Compare Original` for faded thermal receipts.
