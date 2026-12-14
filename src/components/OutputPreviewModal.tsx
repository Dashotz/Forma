import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileWarning,
  FolderOpen,
  Loader2,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import {
  getFileThumbnail,
  getPdfPageThumbnail,
  inspectFiles,
} from "../services/tauri";
import { formatBytes, type OutputArtifact } from "../types/forma";
import { PinchZoomViewport } from "./PinchZoomViewport";

const PREVIEWABLE_EXTS = new Set([
  "pdf",
  "png",
  "jpg",
  "jpeg",
  "jfif",
  "webp",
  "bmp",
  "tif",
  "tiff",
  "gif",
  "ico",
  "qoi",
  "tga",
  "svg",
]);

export function isPreviewableOutput(fileName: string): boolean {
  const dot = fileName.lastIndexOf(".");
  if (dot < 0) return false;
  return PREVIEWABLE_EXTS.has(fileName.slice(dot + 1).toLowerCase());
}

interface OutputPreviewModalProps {
  artifact: OutputArtifact | null;
  supportsRevealInFolder?: boolean;
  onClose: () => void;
  onOpen: (path: string) => void;
  onReveal: (path: string) => void;
}

export function OutputPreviewModal({
  artifact,
  supportsRevealInFolder = true,
  onClose,
  onOpen,
  onReveal,
}: OutputPreviewModalProps) {
  const [page, setPage] = useState(1);
  const [pageCount, setPageCount] = useState<number>(1);
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const isPdf = artifact?.name.toLowerCase().endsWith(".pdf") ?? false;
  const path = artifact?.path ?? "";

  // Reset page & detect PDF page count whenever a new artifact is opened
  useEffect(() => {
    if (!path) return;
    setPage(1);
    setPageCount(1);
    if (!isPdf) return;

    let cancelled = false;
    void inspectFiles([path]).then((results) => {
      if (cancelled) return;
      const info = results[0]?.Ok;
      if (info?.pageCount && info.pageCount > 0) {
        setPageCount(info.pageCount);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [path, isPdf]);

  // Load high-resolution preview image for current artifact / PDF page
  useEffect(() => {
    if (!path) {
      setDataUrl(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setDataUrl(null);

    const fetchPreview = isPdf
      ? getPdfPageThumbnail(path, page, 1400)
      : getFileThumbnail(path, 1400);

    void fetchPreview.then((url) => {
      if (!cancelled) {
        setDataUrl(url);
        setLoading(false);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [path, isPdf, page]);

  // Keyboard navigation: Escape closes, Left/Right flips PDF pages
  useEffect(() => {
    if (!artifact) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (isPdf && e.key === "ArrowLeft" && page > 1) {
        e.preventDefault();
        setPage((p) => Math.max(1, p - 1));
      } else if (isPdf && e.key === "ArrowRight" && page < pageCount) {
        e.preventDefault();
        setPage((p) => Math.min(pageCount, p + 1));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [artifact, isPdf, page, pageCount, onClose]);

  if (!artifact) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/65 p-4 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Preview ${artifact.name}`}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-xl dark:border-zinc-800 dark:bg-zinc-950"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              {artifact.name}
            </h3>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              {formatBytes(artifact.sizeBytes)}
              {isPdf && ` · Page ${page} of ${pageCount}`}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {supportsRevealInFolder && (
              <button
                type="button"
                onClick={() => onReveal(artifact.path)}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-700 transition-colors duration-150 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                <FolderOpen className="h-3.5 w-3.5" strokeWidth={1.75} />
                <span>Folder</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onOpen(artifact.path)}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-700 transition-colors duration-150 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>Open</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close preview"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-zinc-200 bg-white text-zinc-500 transition-colors duration-150 hover:bg-zinc-100 hover:text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
            >
              <X className="h-4 w-4" strokeWidth={1.75} />
            </button>
          </div>
        </div>

        {/* Viewport */}
        <div className="relative flex min-h-[320px] flex-1 items-center justify-center overflow-auto bg-zinc-100/80 p-4 dark:bg-zinc-900/60">
          {loading ? (
            <div className="flex flex-col items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
              <Loader2 className="h-5 w-5 animate-spin text-indigo-600 dark:text-indigo-400" />
              <span>Rendering local preview...</span>
            </div>
          ) : dataUrl ? (
            <PinchZoomViewport className="h-full w-full">
              <img
                src={dataUrl}
                alt={artifact.name}
                draggable={false}
                className="max-h-[70vh] max-w-full rounded border border-zinc-200/80 bg-white object-contain shadow-xs dark:border-zinc-800"
              />
            </PinchZoomViewport>
          ) : (
            <div className="flex flex-col items-center gap-2 text-center text-xs text-zinc-500 dark:text-zinc-400">
              <FileWarning className="h-6 w-6" strokeWidth={1.75} />
              <p>Preview is unavailable for this file.</p>
            </div>
          )}
        </div>

        {/* PDF page navigation footer */}
        {isPdf && pageCount > 1 && (
          <div className="flex items-center justify-between border-t border-zinc-200 px-4 py-2.5 dark:border-zinc-800">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex h-8 items-center gap-1 rounded-md border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-700 transition-colors duration-150 hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              <ChevronLeft className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>Previous</span>
            </button>
            <span className="text-xs tabular-nums text-zinc-600 dark:text-zinc-400">
              Page {page} of {pageCount}
            </span>
            <button
              type="button"
              disabled={page >= pageCount}
              onClick={() => setPage((p) => Math.min(pageCount, p + 1))}
              className="inline-flex h-8 items-center gap-1 rounded-md border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-700 transition-colors duration-150 hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              <span>Next</span>
              <ChevronRight className="h-3.5 w-3.5" strokeWidth={1.75} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

