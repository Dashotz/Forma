export { getToolById, TOOLS } from "./tools";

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
  | "image-edit"
  | "pdf-protect"
  | "pdf-unlock"
  | "csv-to-excel"
  | "markdown-to-pdf"
  | "gif-extract"
  | "images-to-gif"
  | "audio-inspect"
  | "audio-generate"
  | "audio-edit"
  | "audio-to-wav"
  | "audio-join"
  | "video-frames"
  | "video-edit"
  | "video-extract-audio"
  | "media-capture"
  | "zip-studio"
  | "file-hasher"
  | "file-inspector"
  | "file-crypto"
  | "dev-json-csv"
  | "dev-diff"
  | "dev-regex"
  | "dev-encode"
  | "dev-secrets"
  | "dev-time-cron"
  | "text-studio"
  | "markdown-studio"
  | "color-studio"
  | "qr-studio"
  | "unit-calc"
  | "invoice-studio"
  | "image-mockup"
  | "image-creative"
  | "image-favicon"
  | "dev-format-curl"
  | "dev-net-sys"
  | "dev-crypto-keys"
  | "barcode-studio"
  | "time-tools"
  | "pdf-power"
  | "pdf-sign-redact"
  | "pdf-scanner"
  | "image-id-photo"
  | "subtitle-studio";

export type ToolCategory =
  | "pdf"
  | "office"
  | "images"
  | "media"
  | "files"
  | "developer"
  | "text-design"
  | "business";

export type NavSection =
  | "home"
  | "pdf"
  | "office"
  | "images"
  | "media"
  | "files"
  | "developer"
  | "text-design"
  | "business"
  | "settings";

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
  | "audio"
  | "video"
  | "archive"
  | "encrypted"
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

export interface MediaOptions {
  gifFps?: number;
  gifMaxWidth?: number;
  gifLoopCount?: number;
  genMode?: "tone" | "noise" | "sweep" | "binaural" | "dtmf" | "metronome";
  waveform?: "sine" | "square" | "sawtooth" | "triangle";
  noiseType?: "white" | "pink" | "brown";
  frequencyHz?: number;
  endFrequencyHz?: number;
  beatHz?: number;
  durationSecs?: number;
  dtmfDigits?: string;
  bpm?: number;
  beatsPerBar?: number;
  sampleRate?: number;
  trimStartSecs?: number;
  trimEndSecs?: number;
  volumeDb?: number;
  normalizePeak?: boolean;
  fadeInSecs?: number;
  fadeOutSecs?: number;
  speedFactor?: number;
  reverseAudio?: boolean;
  removeSilence?: boolean;
  silenceThresholdDb?: number;
  silenceMinSecs?: number;
  channelMode?: "keep" | "mono" | "stereo" | "swap" | "left" | "right";
  joinGapSecs?: number;
  joinCrossfadeSecs?: number;
  audioOutputFormat?: "wav" | "mp3" | "flac" | "ogg" | "m4a";
  videoFormat?: "mp4" | "webm" | "gif";
  videoCrf?: number;
  videoCropAspect?: string;
  videoMaxWidth?: number;
  videoRotate?: string;
  videoMute?: boolean;
  videoTargetMb?: number;
  frameMode?: "single" | "interval" | "sheet";
  frameTimestampSecs?: number;
  frameIntervalSecs?: number;
  sheetColumns?: number;
}

export interface FfmpegStatus {
  available: boolean;
  note: string;
}

export interface VideoSummary {
  fileName: string;
  sizeBytes: number;
  durationSecs: number;
  width: number;
  height: number;
  fps: number;
  videoCodec: string;
  audioCodec?: string | null;
  hasAudio: boolean;
}

export interface AudioSummary {
  fileName: string;
  sizeBytes: number;
  codec: string;
  sampleRate: number;
  channels: number;
  bitsPerSample?: number | null;
  durationSecs: number;
  waveformPeaks: number[];
  warnings: string[];
}

export interface FileToolOptions {
  zipMode?: "create" | "extract";
  cryptoMode?: "encrypt" | "decrypt";
  cryptoPassword?: string;
}

export interface ZipEntryInfo {
  name: string;
  compressedBytes: number;
  uncompressedBytes: number;
  isDir: boolean;
}

export interface ZipArchiveSummary {
  fileName: string;
  archiveBytes: number;
  entryCount: number;
  totalUncompressedBytes: number;
  entries: ZipEntryInfo[];
}

export interface FileHashReport {
  fileName: string;
  sizeBytes: number;
  sha256: string;
  sha512: string;
  sha1: string;
  md5: string;
}

export interface DeepFileInspection {
  fileName: string;
  path: string;
  sizeBytes: number;
  extension: string;
  detectedFormat: string;
  mimeGuess: string;
  isLikelyText: boolean;
  previewByteCount: number;
  hexLines: string[];
}

export interface ImageEditOptions {
  cropAspect?: "none" | "1:1" | "4:5" | "16:9" | "9:16";
  rotateDegrees?: 0 | 90 | 180 | 270;
  flipHorizontal?: boolean;
  flipVertical?: boolean;
  grayscale?: boolean;
  invert?: boolean;
  brightness?: number;
  contrast?: number;
  blurSigma?: number;
}

export interface PdfAdvancedReport {
  fileName: string;
  sizeBytes: number;
  version: string;
  pageCount: number;
  objectCount: number;
  firstPagePts?: [number, number] | null;
  fonts: string[];
  metadata: Array<[string, string]>;
}

export interface JobOptions {
  targetFormat?: ImageTargetFormat;
  quality?: number;
  backgroundHex?: string;
  targetSizeKb?: number;
  pageSize?: PdfPageSize;
  orientation?: PageOrientation;
  marginMm?: number;
  dpi?: number;
  splitMode?: SplitMode;
  pageRanges?: string;
  rotationDegrees?: number;
  compressionLevel?: CompressionLevel;
  watermarkText?: string;
  watermarkImagePath?: string;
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
  media?: MediaOptions;
  fileTools?: FileToolOptions;
  imageEdit?: ImageEditOptions;
  pdfToWordMode?: "editable" | "exact";
  pdfToExcelMode?: "auto" | "grid";
  pptxMergeAll?: boolean;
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
  clientOnly?: boolean;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}
