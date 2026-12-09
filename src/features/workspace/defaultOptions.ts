import type { JobOptions, ToolId } from "../../types/forma";

export function defaultOptionsFor(
  tool: ToolId,
  defaultQuality: number
): JobOptions {
  switch (tool) {
    case "image-convert":
      return {
        targetFormat: "png",
        quality: defaultQuality,
        backgroundHex: "#FFFFFF",
      };
    case "images-to-pdf":
      return {
        pageSize: "a4",
        orientation: "auto",
        marginMm: 10,
        quality: defaultQuality,
      };
    case "pdf-to-images":
      return {
        targetFormat: "png",
        dpi: 150,
        quality: defaultQuality,
      };
    case "pdf-merge":
      return { outputName: "merged" };
    case "pdf-split":
      return { splitMode: "allpages", pageRanges: "" };
    case "pdf-rotate":
      return { rotationDegrees: 90, pageRanges: "" };
    case "pdf-organize":
      return { pageInstructions: [] };
    case "pdf-compress":
      return { compressionLevel: "medium" };
    case "pdf-watermark":
      return {
        watermarkText: "CONFIDENTIAL",
        watermarkPosition: "center",
        watermarkOpacity: 0.25,
        watermarkFontSize: 48,
        pageRanges: "",
      };
    case "pdf-page-numbers":
      return {
        pageNumberPosition: "bottom-center",
        pageNumberFormat: "page-x-of-y",
        startNumber: 1,
        pageRanges: "",
      };
    case "pdf-to-word":
      return { pdfToWordMode: "editable" };
    case "pdf-to-excel":
      return { pdfToExcelMode: "auto" };
    case "pdf-to-pptx":
      return { dpi: 200 };
    case "office-to-pdf":
    case "csv-to-excel":
      return {};
    case "pdf-ocr":
      return { ocrOutputMode: "searchable-pdf", pageRanges: "" };
    case "image-resize":
      return {
        resizeWidth: undefined,
        resizeHeight: undefined,
        maintainAspectRatio: true,
        quality: defaultQuality,
      };
    case "image-edit":
      return {
        targetFormat: "png",
        quality: defaultQuality,
        imageEdit: {
          cropAspect: "none",
          rotateDegrees: 0,
          flipHorizontal: false,
          flipVertical: false,
          grayscale: false,
          invert: false,
          brightness: 0,
          contrast: 0,
          blurSigma: 0,
        },
      };
    case "pdf-protect":
    case "pdf-unlock":
      return { pdfPassword: "", pdfOwnerPassword: "" };
    case "markdown-to-pdf":
      return { pageSize: "a4" };
    case "gif-extract":
      return { targetFormat: "png", quality: defaultQuality };
    case "images-to-gif":
      return {
        outputName: "animation",
        media: { gifFps: 5, gifMaxWidth: 480, gifLoopCount: 0 },
      };
    case "audio-inspect":
      return {};
    case "audio-generate":
      return {
        media: {
          genMode: "tone",
          waveform: "sine",
          noiseType: "white",
          frequencyHz: 440,
          endFrequencyHz: 2000,
          beatHz: 10,
          durationSecs: 3,
          dtmfDigits: "1234",
          bpm: 120,
          beatsPerBar: 4,
          sampleRate: 44100,
        },
      };
    case "audio-edit":
      return {
        media: {
          volumeDb: 0,
          speedFactor: 1.0,
          fadeInSecs: 0,
          fadeOutSecs: 0,
          channelMode: "keep",
          normalizePeak: false,
          reverseAudio: false,
          removeSilence: false,
        },
      };
    case "audio-to-wav":
      return { media: {} };
    case "audio-join":
      return {
        outputName: "joined_audio",
        media: { joinGapSecs: 0, joinCrossfadeSecs: 0 },
      };
    case "video-edit":
      return {
        media: {
          videoFormat: "mp4",
          videoCrf: 24,
          videoCropAspect: "none",
          videoRotate: "none",
          speedFactor: 1.0,
          videoMute: false,
        },
      };
    case "video-frames":
      return {
        media: {
          frameMode: "single",
          frameTimestampSecs: 0,
          frameIntervalSecs: 2,
          sheetColumns: 4,
        },
      };
    case "video-extract-audio":
    case "media-capture":
      return { media: {} };
    case "zip-studio":
      return { outputName: "forma_archive", fileTools: { zipMode: "create" } };
    case "file-crypto":
      return { fileTools: { cryptoMode: "encrypt", cryptoPassword: "" } };
    case "file-hasher":
    case "file-inspector":
    case "dev-json-csv":
    case "dev-diff":
    case "dev-regex":
    case "dev-encode":
    case "dev-secrets":
    case "dev-time-cron":
    case "text-studio":
    case "markdown-studio":
    case "color-studio":
    case "qr-studio":
    case "unit-calc":
    case "invoice-studio":
    case "image-mockup":
    case "image-creative":
    case "image-favicon":
    case "dev-format-curl":
    case "dev-net-sys":
    case "dev-crypto-keys":
    case "barcode-studio":
    case "time-tools":
    case "pdf-power":
    case "pdf-sign-redact":
    case "pdf-scanner":
    case "image-id-photo":
    case "subtitle-studio":
      return {};
  }
}

