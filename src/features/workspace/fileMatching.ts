import type { FileInfo, ToolDefinition, ToolId } from "../../types/forma";

const OFFICE_FORMATS = new Set(["docx", "doc", "xlsx", "xls", "pptx", "ppt"]);
const IMAGE_FORMATS = new Set([
  "jpeg",
  "png",
  "webp",
  "bmp",
  "tiff",
  "gif",
  "ico",
  "qoi",
  "pnm",
  "tga",
  "hdr",
  "svg",
]);

export function isFileValidForTool(
  info: FileInfo,
  toolDef: ToolDefinition
): boolean {
  if (toolDef.category === "files") return true;
  if (toolDef.acceptedExtensions.length === 0) return false;
  if (toolDef.id === "gif-extract") return info.format === "gif";
  if (toolDef.acceptedExtensions.includes("pdf")) return info.format === "pdf";
  if (toolDef.acceptedExtensions.includes("docx")) {
    return OFFICE_FORMATS.has(info.format);
  }
  if (toolDef.acceptedExtensions.includes("csv")) return info.format === "csv";
  if (toolDef.acceptedExtensions.includes("md")) {
    return info.format === "markdown";
  }
  if (toolDef.acceptedExtensions.includes("wav")) {
    return info.format === "audio";
  }
  if (toolDef.acceptedExtensions.includes("mp4")) {
    return info.format === "video";
  }
  return IMAGE_FORMATS.has(info.format);
}

export function inferToolForDroppedPaths(paths: string[]): ToolId {
  const first = paths[0]?.toLowerCase() ?? "";
  if (first.endsWith(".pdf")) {
    return paths.length > 1 ? "pdf-merge" : "pdf-to-images";
  }
  if (/\.(docx?|xlsx?|pptx?)$/.test(first)) return "office-to-pdf";
  if (/\.(csv|tsv)$/.test(first)) return "csv-to-excel";
  if (/\.(md|markdown|txt)$/.test(first)) return "markdown-to-pdf";
  if (/\.(wav|mp3|flac|ogg|m4a|aiff)$/.test(first)) return "audio-inspect";
  if (/\.(mp4|webm|mov|mkv|avi|flv|m4v)$/.test(first)) return "video-edit";
  if (first.endsWith(".gif") && paths.length === 1) return "gif-extract";
  if (first.endsWith(".zip")) return "zip-studio";
  if (first.endsWith(".fenc")) return "file-crypto";
  return "image-convert";
}

export function suggestToolsForFiles(
  files: FileInfo[],
  supportedTools: ToolId[]
): ToolId[] {
  if (files.length === 0) return [];
  const allowed = new Set(supportedTools);
  const first = files[0];
  const candidates: ToolId[] = [];

  if (first.format === "pdf") {
    candidates.push(
      ...(files.length > 1 ? (["pdf-merge"] as ToolId[]) : []),
      "pdf-compress",
      "pdf-split",
      "pdf-organize",
      "pdf-to-word",
      "pdf-to-excel",
      "pdf-to-images",
      "pdf-ocr",
      "pdf-protect"
    );
  } else if (OFFICE_FORMATS.has(first.format)) {
    candidates.push("office-to-pdf");
  } else if (first.format === "csv") {
    candidates.push("csv-to-excel");
  } else if (first.format === "markdown") {
    candidates.push("markdown-to-pdf");
  } else if (first.format === "audio") {
    candidates.push("audio-inspect", "audio-edit", "audio-to-wav", "audio-join");
  } else if (first.format === "video") {
    candidates.push("video-edit", "video-frames", "video-extract-audio");
  } else if (first.format === "archive") {
    candidates.push("zip-studio");
  } else if (first.format === "encrypted") {
    candidates.push("file-crypto");
  } else if (IMAGE_FORMATS.has(first.format)) {
    candidates.push(
      "image-convert",
      "image-resize",
      "image-edit",
      "images-to-pdf",
      ...(first.format === "gif" ? (["gif-extract"] as ToolId[]) : []),
      "images-to-gif"
    );
  }

  // Always offer universal file utilities at the end
  candidates.push("zip-studio", "file-hasher", "file-inspector", "file-crypto");
  return Array.from(new Set(candidates)).filter((id) => allowed.has(id)).slice(0, 8);
}

