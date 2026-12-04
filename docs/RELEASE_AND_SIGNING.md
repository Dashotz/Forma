# Forma Release Checklist, Code Signing & Update Strategy

## 1. Pre-Release Quality Gate

Before tagging or distributing any Windows release, run the automated quality gate from the repository root:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/check-quality.ps1
```

All 5 gates must pass with exit code `0`:
1. **File-Size Modularity Audit:** `0` source files exceeding 500 lines.
2. **TypeScript Type Check:** `npx tsc --noEmit` with 0 errors.
3. **Frontend Unit Tests:** `npm test` (Vitest) — all tests passing.
4. **Rust Format & Lint:** `cargo fmt --all --check` and `cargo clippy --workspace --all-targets -- -D warnings` — 0 warnings.
5. **Rust Unit & Integration Tests:** `cargo test --workspace` — all unit tests and Section 12.1 integration fixtures (EXIF orientation, mixed-orientation PDF matrix, encryption/decryption, Markdown-to-PDF, OOXML validation, batch folder scanner) passing.

---

## 2. Building the Windows Release Installer

Ensure no running `forma.exe` instance locks the output binary, then build:

```powershell
npm run tauri build
```

Outputs:
- Portable binary: `target/release/forma.exe`
- NSIS per-user installer: `target/release/bundle/nsis/Forma_<version>_x64-setup.exe`

### NSIS Installer Hooks (`src-tauri/windows/hooks.nsh`)
- **`NSIS_HOOK_POSTINSTALL`:** Invokes `forma.exe --register-context-menu` silently to register the cascading **Forma** right-click menu under `HKCU\Software\Classes\SystemFileAssociations` (no UAC elevation required).
- **`NSIS_HOOK_PREUNINSTALL`:** Invokes `forma.exe --unregister-context-menu` silently so uninstall leaves zero stray registry keys.

---

## 3. Windows Code Signing Plan

Unsigned Windows installers trigger Microsoft Defender SmartScreen warnings. Before public distribution:

1. **Certificate Options (recommended order):**
   - **Azure Trusted Signing** (lowest friction, cloud HSM, immediate SmartScreen reputation via Microsoft).
   - **OV / EV Authenticode Code Signing Certificate** stored on a FIPS 140-2 hardware token / cloud HSM (DigiCert, Sectigo, SSL.com).
2. **Signing Configuration (`src-tauri/tauri.conf.json`):**
   - Configure `bundle.windows.certificateThumbprint` (or `signCommand` for Azure Trusted Signing / `signtool.exe`), `digestAlgorithm: "sha256"`, and an RFC-3161 timestamp server (`http://timestamp.digicert.com`).
3. **Artifacts to Sign:**
   - Both the inner `forma.exe` binary and the outer `Forma_<version>_x64-setup.exe` NSIS installer (Tauri's bundler signs both automatically when `signCommand` / thumbprint is configured).

---

## 4. Update Strategy (Offline-First)

To preserve Forma's **100% offline, zero-background-network** guarantee:
- **v0.1.x (Current):** Manual offline installer upgrades. Running a newer `Forma_<version>_x64-setup.exe` upgrades in place while preserving user preferences (`localStorage`) and re-registering any new Windows Explorer context menu entries.
- **Future Opt-In Updater (Optional):** If automatic updates are added later via `tauri-plugin-updater`, they must be **strictly opt-in** (disabled by default or triggered only by an explicit *"Check for Updates"* button in Settings), verified with Ed25519 signatures, and clearly disclosed in Settings per Privacy Requirement §8.

