import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { open } from "@tauri-apps/plugin-dialog";
import type {
  AudioSummary,
  ContextMenuStatus,
  DeepFileInspection,
  DiagnosticsInfo,
  FfmpegStatus,
  FileHashReport,
  FileInfo,
  JobEvent,
  JobRequest,
  LaunchContext,
  OutputArtifact,
  PdfAdvancedReport,
  PlatformCapabilities,
  VideoSummary,
  ZipArchiveSummary,
} from "../types/forma";
import { TOOLS } from "../types/forma";
import {
  formatFriendlyFileError,
  getAndroidPdfBridge,
  notifyFileImport,
  resolveAndroidPath,
  resolveAndroidPaths,
  subscribeFileImport,
  type AndroidPdfBridgeApi,
} from "./androidBridge";

export {
  formatFriendlyFileError,
  getAndroidPdfBridge,
  resolveAndroidPath,
  resolveAndroidPaths,
  subscribeFileImport,
  type AndroidPdfBridgeApi,
};

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export async function getLaunchContext(): Promise<LaunchContext> {
  if (!isTauriRuntime()) return { tool: null, files: [] };
  return invoke<LaunchContext>("get_launch_context");
}

export async function inspectFiles(
  paths: string[]
): Promise<Array<{ Ok?: FileInfo; Err?: string }>> {
  if (!isTauriRuntime()) return [];
  const resolved = resolveAndroidPaths(paths);
  const results: Array<{ Ok?: FileInfo; Err?: string }> = new Array(resolved.length);
  const validIndices: number[] = [];
  const validPaths: string[] = [];

  resolved.forEach((p, idx) => {
    if (p.startsWith("ERROR:") || p.startsWith("content://")) {
      results[idx] = { Err: formatFriendlyFileError(p) };
    } else {
      validIndices.push(idx);
      validPaths.push(p);
    }
  });

  if (validPaths.length > 0) {
    const inspected = await invoke<Array<{ Ok?: FileInfo; Err?: string }>>(
      "inspect_files",
      { paths: validPaths }
    );
    validIndices.forEach((origIdx, i) => {
      const entry = inspected[i];
      if (entry?.Err) {
        results[origIdx] = { Err: formatFriendlyFileError(entry.Err) };
      } else {
        results[origIdx] = entry ?? { Err: "Could not read selected file." };
      }
    });
  }
  return results;
}

export async function inspectAudio(
  path: string,
  peakBuckets = 120
): Promise<AudioSummary | null> {
  if (!isTauriRuntime()) return null;
  return invoke<AudioSummary>("inspect_audio", { path, peakBuckets });
}

export async function getFfmpegStatus(): Promise<FfmpegStatus> {
  if (!isTauriRuntime()) {
    return { available: false, note: "Run Forma as a desktop app to use local FFmpeg." };
  }
  return invoke<FfmpegStatus>("get_ffmpeg_status");
}

export async function inspectVideo(path: string): Promise<VideoSummary | null> {
  if (!isTauriRuntime()) return null;
  return invoke<VideoSummary>("inspect_video", { path });
}

export async function saveCapturedMedia(
  bytes: Uint8Array,
  ext: string,
  stem: string,
  outputDir: string | null
): Promise<OutputArtifact> {
  const artifact = await invoke<OutputArtifact>("save_captured_media", {
    bytes: Array.from(bytes),
    ext,
    stem,
    outputDir,
  });
  const bridge = getAndroidPdfBridge();
  if (bridge?.exportToDownloads) {
    try {
      const exported = bridge.exportToDownloads(artifact.path, artifact.name);
      if (exported) {
        return { ...artifact, path: exported };
      }
    } catch {
      // keep local artifact path if MediaStore export fails
    }
  }
  return artifact;
}

export async function listFolderFiles(
  folderPath: string,
  allowedExtensions: string[]
): Promise<string[]> {
  if (!isTauriRuntime()) return [];
  return invoke<string[]>("list_folder_files", {
    folderPath,
    allowedExtensions,
  });
}

export async function startJob(request: JobRequest): Promise<string> {
  const resolvedRequest: JobRequest = {
    ...request,
    inputPaths: resolveAndroidPaths(request.inputPaths),
  };
  return invoke<string>("start_job", { request: resolvedRequest });
}

export async function cancelJob(jobId: string): Promise<boolean> {
  return invoke<boolean>("cancel_job", { jobId });
}

export async function getContextMenuStatus(): Promise<ContextMenuStatus> {
  if (!isTauriRuntime()) {
    return {
      supported: false,
      enabled: false,
      note: "Run Forma as a desktop app to manage Windows Explorer integration.",
    };
  }
  return invoke<ContextMenuStatus>("get_context_menu_status");
}

export async function setContextMenuEnabled(
  enabled: boolean
): Promise<ContextMenuStatus> {
  return invoke<ContextMenuStatus>("set_context_menu_enabled", { enabled });
}

export async function cleanupTempFiles(): Promise<number> {
  if (!isTauriRuntime()) return 0;
  return invoke<number>("cleanup_temp_files");
}

export async function exitApp(): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke("exit_app");
}

export async function revealInFolder(path: string): Promise<void> {
  if (!isTauriRuntime()) return;
  const bridge = getAndroidPdfBridge();
  if (bridge?.openDownloadsFolder) {
    if (bridge.openDownloadsFolder()) return;
  }
  if (bridge?.openOrShareFile) {
    if (bridge.openOrShareFile(path, true)) return;
  }
  await invoke("reveal_in_folder", { path });
}

export async function openOutputFile(path: string): Promise<void> {
  if (!isTauriRuntime()) return;
  const bridge = getAndroidPdfBridge();
  if (bridge?.openOrShareFile) {
    const ok = bridge.openOrShareFile(path, false);
    if (ok) return;
  }
  await invoke("open_output_file", { path });
}

const thumbnailCache = new Map<string, string | null>();

export async function getFileThumbnail(
  path: string,
  maxDim = 160
): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  const key = `${path}::${maxDim}`;
  if (thumbnailCache.has(key)) return thumbnailCache.get(key) ?? null;
  try {
    const bridge = getAndroidPdfBridge();
    const realPath = bridge?.resolveLocalPath?.(path) || path;
    const dataUrl = await invoke<string | null>("get_file_thumbnail", {
      path: realPath,
      maxDim,
    });
    thumbnailCache.set(key, dataUrl);
    return dataUrl;
  } catch {
    thumbnailCache.set(key, null);
    return null;
  }
}

export async function getPdfPageThumbnail(
  path: string,
  page: number,
  maxDim = 180
): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  const key = `${path}::p${page}::${maxDim}`;
  if (thumbnailCache.has(key)) return thumbnailCache.get(key) ?? null;
  const androidBridge = getAndroidPdfBridge();
  if (androidBridge) {
    try {
      const realPath = androidBridge.resolveLocalPath?.(path) || path;
      const b64 = androidBridge.renderPageBase64(realPath, page, maxDim, "png");
      const val = b64 || null;
      thumbnailCache.set(key, val);
      return val;
    } catch {
      thumbnailCache.set(key, null);
      return null;
    }
  }
  try {
    const dataUrl = await invoke<string | null>("get_pdf_page_thumbnail", {
      path,
      page,
      maxDim,
    });
    thumbnailCache.set(key, dataUrl);
    return dataUrl;
  } catch {
    thumbnailCache.set(key, null);
    return null;
  }
}

export async function getPlatformCapabilities(): Promise<PlatformCapabilities> {
  if (!isTauriRuntime()) {
    return {
      isMobile: false,
      os: "browser-preview",
      supportsContextMenu: false,
      supportsRevealInFolder: true,
      supportsDragAndDrop: true,
      supportedTools: TOOLS.map((t) => t.id),
    };
  }
  return invoke<PlatformCapabilities>("get_platform_capabilities");
}

export async function getDiagnostics(): Promise<DiagnosticsInfo> {
  if (!isTauriRuntime()) {
    return {
      appVersion: "1.2.0",
      os: "browser-preview",
      arch: "unknown",
      pdfEngine: "Preview mode",
      imageEngine: "Preview mode",
      officeEngine: "Preview mode",
      staleWorkspacesCleanedOnBoot: 0,
    };
  }
  return invoke<DiagnosticsInfo>("get_diagnostics");
}

export async function pickFiles(
  extensions: string[],
  multiple: boolean
): Promise<string[]> {
  if (!isTauriRuntime()) return [];
  const selected = await open({
    multiple,
    directory: false,
    filters:
      extensions.length > 0
        ? [{ name: "Supported files", extensions }]
        : undefined,
  });
  if (!selected) return [];
  const raw = Array.isArray(selected) ? selected : [selected];
  const hasContentUri = raw.some((p) => p.startsWith("content://"));
  if (hasContentUri) {
    notifyFileImport(
      true,
      raw.length > 1 ? `Importing ${raw.length} files...` : "Importing file from device..."
    );
    // Yield a frame so the loading overlay renders before synchronous ContentResolver streaming
    await new Promise((r) => setTimeout(r, 40));
  }
  try {
    return resolveAndroidPaths(raw);
  } finally {
    if (hasContentUri) notifyFileImport(false);
  }
}

export async function inspectZip(path: string): Promise<ZipArchiveSummary | null> {
  if (!isTauriRuntime()) return null;
  return invoke<ZipArchiveSummary>("inspect_zip", { path });
}

export async function computeHashes(path: string): Promise<FileHashReport | null> {
  if (!isTauriRuntime()) return null;
  return invoke<FileHashReport>("compute_hashes", { path });
}

export async function inspectFileDeep(
  path: string
): Promise<DeepFileInspection | null> {
  if (!isTauriRuntime()) return null;
  return invoke<DeepFileInspection>("inspect_file_deep_cmd", { path });
}

export async function inspectPdfAdvanced(
  path: string
): Promise<PdfAdvancedReport | null> {
  if (!isTauriRuntime()) return null;
  return invoke<PdfAdvancedReport>("inspect_pdf_advanced_cmd", { path });
}

export async function stripPdfMetadata(
  path: string
): Promise<OutputArtifact | null> {
  if (!isTauriRuntime()) return null;
  return invoke<OutputArtifact>("strip_pdf_metadata_cmd", { path });
}

export async function pdfToText(path: string): Promise<OutputArtifact | null> {
  if (!isTauriRuntime()) return null;
  return invoke<OutputArtifact>("pdf_to_text_cmd", { path });
}

export async function batesNumberPdf(
  path: string,
  prefix: string,
  startNum: number,
  padDigits: number
): Promise<OutputArtifact | null> {
  if (!isTauriRuntime()) return null;
  return invoke<OutputArtifact>("bates_number_pdf_cmd", {
    path,
    prefix,
    startNum,
    padDigits,
  });
}

export async function readAudioPreviewDataUrl(
  path: string
): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  return invoke<string>("read_audio_preview_data_url", { path });
}

export async function saveSignedPdf(
  path: string,
  editedPages: Array<[number, number[]]>
): Promise<OutputArtifact | null> {
  if (!isTauriRuntime()) return null;
  return invoke<OutputArtifact>("save_signed_pdf_cmd", {
    path,
    editedPages,
  });
}

export async function nupPdf(
  path: string,
  pagesPerSheet: 2 | 4
): Promise<OutputArtifact | null> {
  if (!isTauriRuntime()) return null;
  return invoke<OutputArtifact>("nup_pdf_cmd", {
    path,
    pagesPerSheet,
  });
}

export async function stripOfficeMetadata(
  path: string
): Promise<OutputArtifact | null> {
  if (!isTauriRuntime()) return null;
  return invoke<OutputArtifact>("strip_office_metadata_cmd", { path });
}

export async function pickFolder(): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  const selected = await open({
    multiple: false,
    directory: true,
  });
  if (!selected || Array.isArray(selected)) return null;
  return selected;
}

export async function listenJobEvents(
  handler: (event: JobEvent) => void
): Promise<UnlistenFn> {
  if (!isTauriRuntime()) return () => {};
  return listen<JobEvent>("forma://job-event", (ev) => {
    const payload = ev.payload;
    if (payload.state === "completed" && payload.result?.outputs?.length) {
      const bridge = getAndroidPdfBridge();
      if (bridge?.exportToDownloads) {
        for (const out of payload.result.outputs) {
          try {
            const exported = bridge.exportToDownloads(out.path, out.name);
            if (exported) {
              out.path = exported;
            }
          } catch {
            // keep local output path if MediaStore export fails
          }
        }
      }
    }
    handler(payload);
  });
}

export async function listenLaunchContext(
  handler: (ctx: LaunchContext) => void
): Promise<UnlistenFn> {
  if (!isTauriRuntime()) return () => {};
  return listen<LaunchContext>("forma://launch-context", (ev) =>
    handler(ev.payload)
  );
}

export async function listenDragDrop(handlers: {
  onEnter: () => void;
  onLeave: () => void;
  onDrop: (paths: string[]) => void;
}): Promise<UnlistenFn> {
  if (!isTauriRuntime()) return () => {};
  return getCurrentWebview().onDragDropEvent((event) => {
    const type = event.payload.type;
    if (type === "enter" || type === "over") {
      handlers.onEnter();
    } else if (type === "leave") {
      handlers.onLeave();
    } else if (type === "drop") {
      handlers.onLeave();
      handlers.onDrop(event.payload.paths);
    }
  });
}


export async function removePdfWatermark(
  path: string,
  targetText: string,
  removeTransparentOverlays: boolean
): Promise<OutputArtifact> {
  return invoke<OutputArtifact>("remove_pdf_watermark_cmd", {
    path: resolveAndroidPath(path),
    targetText: targetText.trim() ? targetText.trim() : null,
    removeTransparentOverlays,
  });
}
