export const CURRENT_EULA_VERSION = "1.0";
export const LEGAL_LAST_UPDATED = "05 December 2026";

export type LegalTabId =
  | "privacy"
  | "terms"
  | "eula"
  | "cookies"
  | "licenses"
  | "uninstall";

export interface LegalSection {
  heading: string;
  body: string[];
}

export interface LegalDocument {
  id: LegalTabId;
  title: string;
  shortTitle: string;
  subtitle: string;
  sections: LegalSection[];
}

export interface OpenSourceComponent {
  name: string;
  version: string;
  license: string;
  purpose: string;
}

export const OPEN_SOURCE_COMPONENTS: OpenSourceComponent[] = [
  { name: "Tauri", version: "2.x", license: "MIT / Apache-2.0", purpose: "Desktop & mobile application shell and IPC runtime" },
  { name: "React", version: "19.x", license: "MIT", purpose: "User interface rendering library" },
  { name: "TypeScript", version: "5.x", license: "Apache-2.0", purpose: "Static type checking for frontend code" },
  { name: "Tailwind CSS", version: "4.x", license: "MIT", purpose: "Utility-first styling and design tokens" },
  { name: "Lucide Icons", version: "0.x", license: "ISC", purpose: "Uniform 1.75px stroke interface iconography" },
  { name: "lopdf", version: "0.36", license: "MIT", purpose: "Pure-Rust PDF manipulation, AES-256 encryption, and generation" },
  { name: "image", version: "0.25", license: "MIT / Apache-2.0", purpose: "Pure-Rust raster image decoding, encoding, EXIF, and resizing" },
  { name: "resvg", version: "0.45", license: "MPL-2.0", purpose: "Pure-Rust vector SVG rasterization" },
  { name: "symphonia", version: "0.5", license: "MPL-2.0", purpose: "Pure-Rust audio container probing and decoding (WAV, MP3, FLAC, OGG, M4A, AIFF)" },
  { name: "zip", version: "2.x", license: "MIT", purpose: "ZIP Archive Studio and OOXML (.docx, .xlsx, .pptx) archive reading and writing" },
  { name: "RustCrypto (aes-gcm, pbkdf2, sha2, sha1, md-5)", version: "0.10–0.12", license: "MIT / Apache-2.0", purpose: "Pure-Rust AES-256-GCM File Locker and streaming SHA-256/512/SHA-1/MD5 file hashing" },
  { name: "qrcode", version: "1.x", license: "MIT", purpose: "Offline client-side QR code generation (PNG & SVG)" },
  { name: "windows-rs", version: "0.61", license: "MIT / Apache-2.0", purpose: "Native Windows.Data.Pdf rendering and Windows.Media.Ocr" },
  { name: "winreg", version: "0.55", license: "MIT", purpose: "Per-user HKCU Windows Explorer right-click menu registration" },
  { name: "serde / tokio / uuid", version: "1.x", license: "MIT / Apache-2.0", purpose: "Serialization, async job scheduling, and unique workspace IDs" },
];

export const LEGAL_DOCUMENTS: LegalDocument[] = [
  {
    id: "privacy",
    title: "Privacy Policy",
    shortTitle: "Privacy",
    subtitle: "Notice explaining Forma's 100% local-first data practices (not a consent form).",
    sections: [
      {
        heading: "1. Local-First Processing",
        body: [
          "Forma processes all 48 built-in tools locally on your device. Selected files, filenames, document contents, and converted outputs remain on your device and are never uploaded to Forma servers.",
          "Forma includes zero telemetry, zero advertising SDKs, and zero background network requests. If a future version introduces an optional online feature, Forma will show a separate just-in-time notice and ask for your explicit consent before transmitting any data.",
        ],
      },
      {
        heading: "2. Information Processed Locally",
        body: [
          "Selected files and conversion options are processed strictly in memory and in private per-job temporary workspaces (%TEMP%\\forma-workspaces) to fulfill the operation you request, and cleaned up automatically when the job ends.",
          "Preferences (theme, default output folder, default quality, pinned tools), EULA acceptance version/timestamp, and optional recent conversion metadata (tool, output filename, size, duration) are stored locally on your device and can be cleared at any time.",
          "Passwords entered for Protect PDF, Unlock PDF, or File Locker (AES-256-GCM) are never logged, transmitted, or stored in localStorage.",
        ],
      },
      {
        heading: "3. Diagnostics & Support",
        body: [
          "Diagnostics export in Settings is strictly user-initiated and shows a full JSON preview before copying. It includes only app version, OS/architecture, and engine summary—never document contents or user file paths.",
        ],
      },
      {
        heading: "4. Privacy Rights (Philippine Data Privacy Act of 2012 / RA 10173)",
        body: [
          "Subject to applicable law, you have the right to be informed, access, correct, object to or restrict processing, request erasure, withdraw consent where applicable, and lodge a complaint with the National Privacy Commission (https://privacy.gov.ph/).",
          "Publisher / Privacy Contact: Forma (Manila, Philippines) — https://github.com/Dashotz",
        ],
      },
    ],
  },
  {
    id: "terms",
    title: "Terms of Use",
    shortTitle: "Terms",
    subtitle: "Terms governing your use of the Forma desktop and mobile application.",
    sections: [
      {
        heading: "1. Your Files & Intellectual Property",
        body: [
          "You retain full ownership and rights in the files you select and the outputs you create. You grant Forma only the limited technical permission needed to process your selected files locally and save the output you request. Forma does not claim ownership of your documents.",
        ],
      },
      {
        heading: "2. User Responsibilities & Backups",
        body: [
          "You are responsible for having the legal right to access, convert, and modify the files you process, and for verifying that converted outputs are complete, accurate, and suitable for your intended use.",
          "Forma never overwrites source files by default, but you should always keep separate backups of important documents. Forma is a utility, not a substitute for legal, medical, financial, or regulated archival review.",
        ],
      },
      {
        heading: "3. Prohibited Use & Disclaimer",
        body: [
          "You must not use Forma to process files unlawfully, distribute malware, or infringe third-party rights. To the extent permitted by applicable law, Forma is provided 'as is' and 'as available', without limiting any non-waivable statutory consumer rights.",
          "Governing law: Republic of the Philippines (Manila, Philippines, subject to mandatory consumer-protection rules). Support & contact: https://github.com/Dashotz",
        ],
      },
    ],
  },
  {
    id: "eula",
    title: "End User License Agreement (EULA)",
    shortTitle: "EULA",
    subtitle: `License Version ${CURRENT_EULA_VERSION} — governs installation and local use of Forma.`,
    sections: [
      {
        heading: "1. License Grant",
        body: [
          "Subject to this EULA, the publisher grants you a limited, non-exclusive, non-transferable, revocable license to install and use the released version of Forma on devices you own or control for personal or internal business use.",
        ],
      },
      {
        heading: "2. Restrictions & Open-Source Precedence",
        body: [
          "You may not sell, rent, sublicense, redistribute modified copies as official Forma builds, or remove required notices. Third-party open-source components are governed by their own licenses, which take precedence over this EULA for those components.",
        ],
      },
      {
        heading: "3. Acceptance Record & Termination",
        body: [
          "Forma stores only the minimum local record of EULA acceptance (EULA version and acceptance timestamp) on your device. You may stop using and uninstall Forma at any time.",
        ],
      },
    ],
  },
  {
    id: "cookies",
    title: "Cookie & Local Storage Notice",
    shortTitle: "Cookies",
    subtitle: "Accurate disclosure for the Forma desktop application.",
    sections: [
      {
        heading: "Desktop Application Statement",
        body: [
          "The Forma desktop application does not use browser cookies for its local file-conversion functions. The application uses local configuration and preference storage (WebView2 localStorage) strictly needed to operate—such as theme preference, default output folder, EULA version acceptance, and clearable recent conversion metadata. These local settings are not browser cookies and are never transmitted to any server.",
        ],
      },
    ],
  },
  {
    id: "licenses",
    title: "Open Source Licenses",
    shortTitle: "OSS Licenses",
    subtitle: "Third-party open-source components bundled in this build.",
    sections: [
      {
        heading: "Third-Party Attribution",
        body: [
          "Forma is built with open-source software licensed under permissive and weak-copyleft licenses (MIT, Apache-2.0, ISC, and MPL-2.0 for resvg). Nothing in the Forma EULA restricts rights granted to you by these open-source licenses.",
        ],
      },
    ],
  },
  {
    id: "uninstall",
    title: "Uninstall & Data Deletion",
    shortTitle: "Uninstall",
    subtitle: "Verified Windows file locations and safe manual cleanup instructions.",
    sections: [
      {
        heading: "What Uninstalling Removes",
        body: [
          "Uninstalling Forma via Windows Settings → Installed Apps removes the application files (%LOCALAPPDATA%\\Forma\\) and automatically unregisters all HKCU Windows Explorer right-click menu entries (HKCU\\Software\\Classes\\SystemFileAssociations\\<ext>\\shell\\Forma).",
          "Uninstalling does NOT delete your converted output files, source documents, or backups in your chosen folders.",
        ],
      },
      {
        heading: "Verified Local Storage Locations (Windows)",
        body: [
          "Temporary conversion workspaces: %TEMP%\\forma-workspaces\\ (automatically deleted after every job and swept on startup; also removable via Settings → Clean now).",
          "Local preferences, EULA record & recent history: %LOCALAPPDATA%\\com.forma.converter\\EBWebView\\ (delete this folder after uninstalling if you want to remove all local app settings).",
          "Note: Standard file deletion does not guarantee forensic erasure on SSDs or systems with snapshots/backups.",
        ],
      },
    ],
  },
];

