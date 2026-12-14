import { CheckCircle2, ExternalLink, FileImage, FolderOpen, Upload } from "lucide-react";
import { useState } from "react";
import {
  formatFriendlyFileError,
  getAndroidPdfBridge,
  openOutputFile,
  pickFiles,
  revealInFolder,
  saveCapturedMedia,
} from "../../services/tauri";

interface MobilePdfToImagesProps {
  outputDir?: string | null;
}

type OutFormat = "png" | "jpg" | "webp";
type DpiPreset = 96 | 150 | 300;

function dataUrlToBytes(dataUrl: string): Uint8Array {
  const b64 = dataUrl.split(",")[1] ?? "";
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

export function MobilePdfToImages({ outputDir = null }: MobilePdfToImagesProps) {
  const [pdfPath, setPdfPath] = useState<string | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [format, setFormat] = useState<OutFormat>("png");
  const [dpi, setDpi] = useState<DpiPreset>(150);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [lastSavedPath, setLastSavedPath] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const pickPdf = async () => {
    setError(null);
    setStatus(null);
    const picked = await pickFiles(["pdf"], false);
    const p = picked[0];
    if (!p) return;
    if (p.startsWith("ERROR:") || p.startsWith("content://")) {
      setError(formatFriendlyFileError(p));
      return;
    }
    const bridge = getAndroidPdfBridge();
    if (!bridge) {
      setError("Native Android PDF renderer unavailable on this device.");
      return;
    }
    const count = bridge.getPageCount(p);
    if (count <= 0) {
      setError("Could not read PDF pages (it may be encrypted or invalid).");
      return;
    }
    setPdfPath(p);
    setPageCount(count);
    const thumb = bridge.renderPageBase64(p, 1, 900, "png");
    setPreviewUrl(thumb || null);
  };

  const runExport = async () => {
    if (!pdfPath || pageCount <= 0) return;
    const bridge = getAndroidPdfBridge();
    if (!bridge) return;
    setBusy(true);
    setError(null);
    const maxDim = dpi === 96 ? 1050 : dpi === 150 ? 1750 : 2800;
    const baseName = (pdfPath.split(/[\\/]/).pop() ?? "document").replace(/\.pdf$/i, "");
    try {
      let savedCount = 0;
      let firstPath: string | null = null;
      for (let page = 1; page <= pageCount; page++) {
        setStatus(`Rendering page ${page} of ${pageCount} (${dpi} DPI)...`);
        const dataUrl = bridge.renderPageBase64(pdfPath, page, maxDim, format);
        if (!dataUrl) continue;
        const bytes = dataUrlToBytes(dataUrl);
        const art = await saveCapturedMedia(bytes, format, `${baseName}_page_${page}`, outputDir);
        if (!firstPath) firstPath = art.path;
        savedCount++;
      }
      setLastSavedPath(firstPath);
      setStatus(`Saved ${savedCount} ${format.toUpperCase()} image(s) to Downloads/Forma.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "PDF to Images export failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <button
        type="button"
        onClick={() => void pickPdf()}
        className="flex w-full flex-col items-center justify-center rounded-xl border border-dashed border-zinc-300 bg-white p-6 text-center transition hover:border-indigo-400 dark:border-zinc-700 dark:bg-zinc-900"
      >
        <Upload className="mb-2 h-6 w-6 text-indigo-500" />
        <span className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
          {pdfPath ? pdfPath.split(/[\\/]/).pop() : "Tap to pick a PDF from your device"}
        </span>
        <span className="mt-1 text-xs text-zinc-500">
          {pageCount > 0 ? `${pageCount} page(s) · Android native PdfRenderer` : "100% offline · PNG, JPEG, or WebP"}
        </span>
      </button>

      {pdfPath && (
        <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
          {previewUrl && (
            <div className="flex justify-center rounded-lg bg-zinc-100 p-3 dark:bg-zinc-950">
              <img src={previewUrl} alt="PDF Page 1 preview" className="max-h-72 rounded shadow" />
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap gap-1.5">
              {(["png", "jpg", "webp"] as OutFormat[]).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFormat(f)}
                  className={`rounded-md px-3 py-1.5 font-medium ${format === f ? "bg-indigo-600 text-white" : "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"}`}
                >
                  {f.toUpperCase()}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {([96, 150, 300] as DpiPreset[]).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDpi(d)}
                  className={`rounded-md px-3 py-1.5 font-medium ${dpi === d ? "bg-indigo-600 text-white" : "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"}`}
                >
                  {d} DPI
                </button>
              ))}
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => void runExport()}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
          >
            <FileImage className="h-4 w-4" />
            {busy ? "Exporting..." : `Export ${pageCount} Page(s) as ${format.toUpperCase()}`}
          </button>
          {status && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
              <div className="flex items-center gap-2 min-w-0">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span className="min-w-0 break-words">{status}</span>
              </div>
              {lastSavedPath && !busy && (
                <div className="flex items-center gap-1.5 shrink-0">
                  <button type="button" onClick={() => void revealInFolder(lastSavedPath)} className="inline-flex h-7 items-center gap-1 rounded border border-emerald-400/40 bg-white/80 px-2 text-[11px] font-medium text-emerald-800 dark:bg-zinc-900 dark:text-emerald-200">
                    <FolderOpen className="h-3 w-3" />
                    <span>Folder</span>
                  </button>
                  <button type="button" onClick={() => void openOutputFile(lastSavedPath)} className="inline-flex h-7 items-center gap-1 rounded border border-emerald-400/40 bg-white/80 px-2 text-[11px] font-medium text-emerald-800 dark:bg-zinc-900 dark:text-emerald-200">
                    <ExternalLink className="h-3 w-3" />
                    <span>Open</span>
                  </button>
                </div>
              )}
            </div>
          )}
          {error && (
            <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-300">
              {error}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

