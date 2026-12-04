export type ToolId =
  | "image-convert"
  | "images-to-pdf"
  | "pdf-to-images"
  | "pdf-merge"
  | "pdf-split"
  | "pdf-rotate"
  | "pdf-organize"
  | "pdf-compress"
  | "pdf-watermark"
  | "pdf-page-numbers"
  | "office-to-pdf"
  | "pdf-to-word"
  | "pdf-to-excel"
  | "pdf-to-pptx"
  | "pdf-ocr"
  | "image-resize"
  | "pdf-protect"
  | "pdf-unlock"
  | "csv-to-excel"
  | "markdown-to-pdf";

export type ToolCategory = "pdf" | "office" | "images";

export type NavSection = "home" | "pdf" | "office" | "images" | "settings";

export type DetectedFormat =
  | "pdf"
  | "jpeg"
  | "png"
  | "webp"
  | "bmp"
  | "tiff"
  | "gif"
  | "ico"
  | "qoi"
  | "pnm"
  | "tga"
  | "hdr"
  | "svg"
  | "csv"
  | "markdown"
  | "docx"
  | "xlsx"
  | "pptx"
  | "doc"
  | "xls"
  | "ppt"
  | "unknown";

export type JobState =
  | "queued"
  | "inspecting"
  | "processing"
  | "finalizing"
  | "completed"
  | "failed"
  | "cancelled";

export type ImageTargetFormat =
  | "png"
  | "jpg"
  | "webp"
  | "bmp"
  | "tiff"
  | "gif"
  | "ico"
  | "qoi";
export type PdfPageSize = "a4" | "letter" | "fit";
export type PageOrientation = "auto" | "portrait" | "landscape";
export type SplitMode = "allpages" | "ranges";
export type CompressionLevel = "low" | "medium" | "high";
export type WatermarkPosition = "center" | "top-right" | "bottom-center";
export type PageNumberPosition =
  | "bottom-center"
  | "bottom-right"
  | "bottom-left"
  | "top-right";
export type PageNumberFormat = "number-only" | "page-x-of-y" | "x-slash-y";
export type OcrOutputMode = "searchable-pdf" | "text-file";
export type ThemeMode = "system" | "light" | "dark";

export interface FileInfo {
  path: string;
  name: string;
  sizeBytes: number;
  format: DetectedFormat;
  width?: number | null;
  height?: number | null;
  pageCount?: number | null;
  hasAlpha: boolean;
  isEncrypted: boolean;
  warnings: string[];
}

export interface PageInstruction {
  page: number;
  rotationDelta: number;
}

export interface JobOptions {
  targetFormat?: ImageTargetFormat;
  quality?: number;
  backgroundHex?: string;
  pageSize?: PdfPageSize;
  orientation?: PageOrientation;
  marginMm?: number;
  dpi?: number;
  splitMode?: SplitMode;
  pageRanges?: string;
  rotationDegrees?: number;
  compressionLevel?: CompressionLevel;
  watermarkText?: string;
  watermarkPosition?: WatermarkPosition;
  watermarkOpacity?: number;
  watermarkFontSize?: number;
  pageNumberPosition?: PageNumberPosition;
  pageNumberFormat?: PageNumberFormat;
  startNumber?: number;
  ocrOutputMode?: OcrOutputMode;
  resizeWidth?: number;
  resizeHeight?: number;
  maintainAspectRatio?: boolean;
  pdfPassword?: string;
  pdfOwnerPassword?: string;
  pageInstructions?: PageInstruction[];
  outputName?: string;
}

export interface JobRequest {
  tool: ToolId;
  inputPaths: string[];
  outputDir: string | null;
  options: JobOptions;
}

export interface OutputArtifact {
  path: string;
  name: string;
  sizeBytes: number;
}

export interface ConversionErrorPayload {
  code: string;
  details?: unknown;
}

export interface JobResult {
  jobId: string;
  tool: ToolId;
  state: JobState;
  outputs: OutputArtifact[];
  warnings: string[];
  durationMs: number;
  error?: ConversionErrorPayload | null;
}

export interface JobEvent {
  jobId: string;
  state: JobState;
  progress: number;
  message: string;
  result?: JobResult | null;
}

export interface LaunchContext {
  tool?: ToolId | null;
  files: string[];
}

export interface ContextMenuStatus {
  supported: boolean;
  enabled: boolean;
  note: string;
}

export interface PlatformCapabilities {
  isMobile: boolean;
  os: string;
  supportsContextMenu: boolean;
  supportsRevealInFolder: boolean;
  supportsDragAndDrop: boolean;
  supportedTools: ToolId[];
}

export interface DiagnosticsInfo {
  appVersion: string;
  os: string;
  arch: string;
  pdfEngine: string;
  imageEngine: string;
  officeEngine: string;
  staleWorkspacesCleanedOnBoot: number;
}

export interface AppSettings {
  theme: ThemeMode;
  defaultOutputDir: string | null;
  defaultQuality: number;
}

export interface ToolDefinition {
  id: ToolId;
  name: string;
  shortName: string;
  description: string;
  category: ToolCategory;
  acceptedExtensions: string[];
  acceptedLabel: string;
  allowMultiple: boolean;
  minFiles: number;
  actionLabel: string;
}

export const TOOLS: ToolDefinition[] = [
  {
    id: "pdf-merge",
    name: "Merge PDF",
    shortName: "Merge",
    description: "Combine multiple PDF documents in the exact order you choose.",
    category: "pdf",
    acceptedExtensions: ["pdf"],
    acceptedLabel: "PDF files",
    allowMultiple: true,
    minFiles: 2,
    actionLabel: "Merge PDFs",
  },
  {
    id: "pdf-split",
    name: "Split PDF",
    shortName: "Split",
    description: "Extract individual pages or custom ranges into separate PDF files.",
    category: "pdf",
    acceptedExtensions: ["pdf"],
    acceptedLabel: "Single PDF file",
    allowMultiple: false,
    minFiles: 1,
    actionLabel: "Split PDF",
  },
  {
    id: "pdf-rotate",
    name: "Rotate PDF",
    shortName: "Rotate",
    description: "Rotate all pages or selected page ranges clockwise by 90°, 180°, or 270°.",
    category: "pdf",
    acceptedExtensions: ["pdf"],
    acceptedLabel: "PDF files",
    allowMultiple: true,
    minFiles: 1,
    actionLabel: "Rotate PDF",
  },
  {
    id: "pdf-organize",
    name: "Organize PDF",
    shortName: "Organize",
    description: "Visually reorder, rotate, or delete individual pages from a PDF document.",
    category: "pdf",
    acceptedExtensions: ["pdf"],
    acceptedLabel: "Single PDF file",
    allowMultiple: false,
    minFiles: 1,
    actionLabel: "Save Organized PDF",
  },
  {
    id: "pdf-compress",
    name: "Compress PDF",
    shortName: "Compress",
    description: "Reduce PDF file size using lossless stream optimization or image re-encoding.",
    category: "pdf",
    acceptedExtensions: ["pdf"],
    acceptedLabel: "PDF files",
    allowMultiple: true,
    minFiles: 1,
    actionLabel: "Compress PDF",
  },
  {
    id: "pdf-watermark",
    name: "Watermark PDF",
    shortName: "Watermark",
    description: "Stamp clean semi-transparent text watermarks across all or selected pages.",
    category: "pdf",
    acceptedExtensions: ["pdf"],
    acceptedLabel: "PDF files",
    allowMultiple: true,
    minFiles: 1,
    actionLabel: "Apply Watermark",
  },
  {
    id: "pdf-page-numbers",
    name: "Page Numbers",
    shortName: "Numbering",
    description: "Add formatted page numbers to footers or headers with custom starting index.",
    category: "pdf",
    acceptedExtensions: ["pdf"],
    acceptedLabel: "PDF files",
    allowMultiple: true,
    minFiles: 1,
    actionLabel: "Add Page Numbers",
  },
  {
    id: "pdf-ocr",
    name: "OCR Scanned PDF",
    shortName: "OCR",
    description: "Make scanned PDFs searchable or extract text locally using Windows built-in OCR.",
    category: "pdf",
    acceptedExtensions: ["pdf"],
    acceptedLabel: "Single PDF file",
    allowMultiple: false,
    minFiles: 1,
    actionLabel: "Run Offline OCR",
  },
  {
    id: "pdf-protect",
    name: "Protect PDF",
    shortName: "Protect",
    description: "Encrypt PDF documents with a password using AES-256 encryption locally.",
    category: "pdf",
    acceptedExtensions: ["pdf"],
    acceptedLabel: "PDF files",
    allowMultiple: true,
    minFiles: 1,
    actionLabel: "Protect PDF",
  },
  {
    id: "pdf-unlock",
    name: "Unlock PDF",
    shortName: "Unlock",
    description: "Remove password protection from encrypted PDF files using your password.",
    category: "pdf",
    acceptedExtensions: ["pdf"],
    acceptedLabel: "Encrypted PDF files",
    allowMultiple: true,
    minFiles: 1,
    actionLabel: "Unlock PDF",
  },
  {
    id: "pdf-to-images",
    name: "PDF to Images",
    shortName: "PDF → Img",
    description: "Render PDF pages as crisp PNG, JPEG, or WebP images at custom DPI.",
    category: "pdf",
    acceptedExtensions: ["pdf"],
    acceptedLabel: "Single PDF file",
    allowMultiple: false,
    minFiles: 1,
    actionLabel: "Export Images",
  },
  {
    id: "images-to-pdf",
    name: "Images to PDF",
    shortName: "Img → PDF",
    description: "Turn one or more images (PNG, JPG, JFIF, WebP, GIF, BMP, TIFF, ICO, QOI, TGA) into a clean PDF.",
    category: "pdf",
    acceptedExtensions: [
      "png", "jpg", "jpeg", "jfif", "webp", "svg", "gif", "bmp", "tif", "tiff", "ico", "tga", "qoi", "pnm", "ppm", "pgm", "pbm", "hdr",
    ],
    acceptedLabel: "PNG, JPG, JFIF, WebP, SVG, GIF, BMP, TIFF, ICO, QOI, TGA, PNM, HDR",
    allowMultiple: true,
    minFiles: 1,
    actionLabel: "Create PDF",
  },
  {
    id: "markdown-to-pdf",
    name: "Markdown to PDF",
    shortName: "MD → PDF",
    description: "Convert Markdown (.md) and plain text (.txt) documents into clean, paginated PDFs offline.",
    category: "pdf",
    acceptedExtensions: ["md", "markdown", "txt"],
    acceptedLabel: "Markdown (.md), Text (.txt)",
    allowMultiple: true,
    minFiles: 1,
    actionLabel: "Create PDF",
  },
  {
    id: "image-convert",
    name: "Convert Images",
    shortName: "Convert",
    description: "Convert between PNG, JPG, JFIF, WebP, GIF, BMP, TIFF, ICO, QOI, TGA, PNM, and HDR locally.",
    category: "images",
    acceptedExtensions: [
      "png", "jpg", "jpeg", "jfif", "webp", "svg", "gif", "bmp", "tif", "tiff", "ico", "tga", "qoi", "pnm", "ppm", "pgm", "pbm", "hdr",
    ],
    acceptedLabel: "PNG, JPG, JFIF, WebP, SVG, GIF, BMP, TIFF, ICO, QOI, TGA, PNM, HDR",
    allowMultiple: true,
    minFiles: 1,
    actionLabel: "Convert Images",
  },
  {
    id: "image-resize",
    name: "Resize Images",
    shortName: "Resize",
    description: "Resize images interactively by dragging sides or entering exact pixel dimensions.",
    category: "images",
    acceptedExtensions: [
      "png", "jpg", "jpeg", "jfif", "webp", "svg", "gif", "bmp", "tif", "tiff", "ico", "tga", "qoi", "pnm", "ppm", "pgm", "pbm", "hdr",
    ],
    acceptedLabel: "PNG, JPG, JFIF, WebP, SVG, GIF, BMP, TIFF, ICO, QOI, TGA, PNM, HDR",
    allowMultiple: true,
    minFiles: 1,
    actionLabel: "Resize Images",
  },
  {
    id: "office-to-pdf",
    name: "Office to PDF",
    shortName: "Office → PDF",
    description: "Convert Word, Excel, and PowerPoint documents to PDF using your local Office engine.",
    category: "office",
    acceptedExtensions: ["docx", "doc", "xlsx", "xls", "pptx", "ppt"],
    acceptedLabel: "DOCX, DOC, XLSX, XLS, PPTX, PPT",
    allowMultiple: true,
    minFiles: 1,
    actionLabel: "Convert to PDF",
  },
  {
    id: "pdf-to-word",
    name: "PDF to Word",
    shortName: "PDF → Word",
    description: "Extract PDF text into an editable Word (.docx) document offline (best-effort).",
    category: "office",
    acceptedExtensions: ["pdf"],
    acceptedLabel: "PDF files",
    allowMultiple: true,
    minFiles: 1,
    actionLabel: "Convert to Word",
  },
  {
    id: "pdf-to-excel",
    name: "PDF to Excel",
    shortName: "PDF → Excel",
    description: "Extract PDF text and tabular rows into an Excel (.xlsx) workbook offline (best-effort).",
    category: "office",
    acceptedExtensions: ["pdf"],
    acceptedLabel: "PDF files",
    allowMultiple: true,
    minFiles: 1,
    actionLabel: "Convert to Excel",
  },
  {
    id: "pdf-to-pptx",
    name: "PDF to PowerPoint",
    shortName: "PDF → PPTX",
    description: "Turn PDF pages into crisp PowerPoint (.pptx) presentation slides offline.",
    category: "office",
    acceptedExtensions: ["pdf"],
    acceptedLabel: "PDF files",
    allowMultiple: true,
    minFiles: 1,
    actionLabel: "Convert to PowerPoint",
  },
  {
    id: "csv-to-excel",
    name: "CSV to Excel",
    shortName: "CSV → Excel",
    description: "Convert CSV and TSV spreadsheets into clean, auto-fitted Excel (.xlsx) workbooks offline.",
    category: "office",
    acceptedExtensions: ["csv", "tsv"],
    acceptedLabel: "CSV, TSV files",
    allowMultiple: true,
    minFiles: 1,
    actionLabel: "Convert to Excel",
  },
];

export function getToolById(id: ToolId): ToolDefinition {
  return TOOLS.find((t) => t.id === id) ?? TOOLS[0];
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

