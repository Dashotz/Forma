export interface AndroidPdfBridgeApi {
  resolveContentUri?: (uriString: string) => string;
  resolveLocalPath?: (pathOrDisplay: string) => string;
  readLocalFileBase64?: (path: string) => string;
  deleteLocalFile?: (path: string) => boolean;
  exportToDownloads?: (srcPath: string, displayName: string) => string;
  openOrShareFile?: (pathOrDisplay: string, forceShare: boolean) => boolean;
  openDownloadsFolder?: () => boolean;
  supportsNativeScreenRecord?: () => boolean;
  startNativeScreenRecord?: (fps: number, withMic: boolean, format: string) => boolean;
  stopNativeScreenRecord?: () => boolean;
  getPageCount: (path: string) => number;
  renderPageBase64: (
    path: string,
    page1Based: number,
    maxDim: number,
    format: string
  ) => string;
}

type ImportListener = (active: boolean, label: string) => void;
const importListeners = new Set<ImportListener>();

export function subscribeFileImport(listener: ImportListener): () => void {
  importListeners.add(listener);
  return () => {
    importListeners.delete(listener);
  };
}

export function notifyFileImport(active: boolean, label = "") {
  for (const listener of importListeners) {
    listener(active, label);
  }
}

export function getAndroidPdfBridge(): AndroidPdfBridgeApi | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { FormaAndroidPdf?: AndroidPdfBridgeApi };
  return w.FormaAndroidPdf ?? null;
}

export function formatFriendlyFileError(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith("ERROR:")) {
    return trimmed.slice("ERROR:".length).trim();
  }
  if (trimmed.includes("content://")) {
    return "Could not open this file from Android storage or Google Drive. Make sure the file is 1 GB or less and downloaded locally, then try again.";
  }
  return trimmed;
}

export function resolveAndroidPath(path: string): string {
  if (!path.startsWith("content://")) return path;
  const bridge = getAndroidPdfBridge();
  if (bridge?.resolveContentUri) {
    try {
      const out = bridge.resolveContentUri(path);
      if (out && !out.startsWith("content://")) return out;
      return "ERROR:Could not open this file from Android storage or Google Drive. Make sure the file is 1 GB or less and downloaded locally, then try again.";
    } catch {
      return "ERROR:Could not open this file from Android storage or Google Drive. Make sure the file is 1 GB or less and downloaded locally, then try again.";
    }
  }
  return "ERROR:Could not open this file from Android storage or Google Drive.";
}

export function resolveAndroidPaths(paths: string[]): string[] {
  return paths.map(resolveAndroidPath);
}

