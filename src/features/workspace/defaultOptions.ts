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
    case "office-to-pdf":
    case "pdf-to-word":
    case "pdf-to-excel":
    case "pdf-to-pptx":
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
    case "pdf-protect":
    case "pdf-unlock":
      return { pdfPassword: "", pdfOwnerPassword: "" };
    case "markdown-to-pdf":
      return { pageSize: "a4" };
  }
}

