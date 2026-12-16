# Security Policy

## Supported Versions

Security patches are provided for the latest release of **Forma** (`v1.2.x`).

## Reporting a Vulnerability

If you discover a security vulnerability in Forma (such as arbitrary file access, command injection, parser crash/RCE, or privacy leakage), please report it responsibly **without opening a public issue**:

- **Contact:** Report privately via the repository's GitHub Security Advisory tab (*Security → Report a vulnerability*) or your organization's designated security contact before public release.
- **What to Include:** Affected Forma version, OS/architecture, minimal reproduction steps, and a **sanitized non-sensitive sample file** (never send confidential personal, legal, medical, or financial documents).

## Response Targets

- **Initial acknowledgment:** Within **48 hours**
- **Severity triage:** Within **5 business days**
- **Critical / High patch target** (RCE, arbitrary file access, data disclosure): Within **7 days**
- **Medium / Low patch target:** Next scheduled minor release

## Security Architecture Summary

- **100% Local-First:** Core conversion tools make zero network requests and never upload documents or metadata.
- **Defense in Depth:** Magic-byte validation, Rust-side resource caps (file size, pages, decoded pixels, batch count, timeouts), canonicalized path checks, non-destructive output naming, and isolated `TempWorkspace` cleanup.
- **Hardened External Converters:** Office automation runs with macros force-disabled (`AutomationSecurity = 3`), static scripts reading environment variables (no shell string interpolation), isolated working directories, and hard timeouts.

