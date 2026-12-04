import {
  ChevronLeft,
  ChevronRight,
  FileText,
  GripVertical,
  RotateCcw,
  RotateCw,
  Trash2,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { getPdfPageThumbnail } from "../../services/tauri";
import type { FileInfo, PageInstruction } from "../../types/forma";

interface PdfPageOrganizerProps {
  primaryFile?: FileInfo | null;
  instructions: PageInstruction[];
  onChange: (next: PageInstruction[]) => void;
}

function buildDefaultInstructions(pageCount: number): PageInstruction[] {
  return Array.from({ length: pageCount }, (_, i) => ({
    page: i + 1,
    rotationDelta: 0,
  }));
}

export function PdfPageOrganizer({
  primaryFile,
  instructions,
  onChange,
}: PdfPageOrganizerProps) {
  const pageCount = primaryFile?.pageCount ?? 0;
  const filePath = primaryFile?.path ?? "";

  const [thumbnails, setThumbnails] = useState<Record<number, string | null>>({});
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dropIndex, setDropIndex] = useState<number | null>(null);
  const initializedPathRef = useRef<string>("");

  // Initialize instructions whenever a new PDF is selected
  useEffect(() => {
    if (!filePath || pageCount <= 0) {
      initializedPathRef.current = "";
      return;
    }
    if (initializedPathRef.current !== filePath) {
      initializedPathRef.current = filePath;
      onChange(buildDefaultInstructions(pageCount));
    }
  }, [filePath, pageCount, onChange]);

  // Load page thumbnails with bounded concurrency so large PDFs stay responsive
  useEffect(() => {
    if (!filePath || pageCount <= 0) {
      setThumbnails({});
      return;
    }

    let cancelled = false;
    setThumbnails({});

    const pagesToLoad = Array.from({ length: pageCount }, (_, i) => i + 1);
    let cursor = 0;
    const concurrency = 4;

    const worker = async () => {
      while (!cancelled) {
        const idx = cursor++;
        if (idx >= pagesToLoad.length) break;
        const pageNum = pagesToLoad[idx];
        const dataUrl = await getPdfPageThumbnail(filePath, pageNum, 180);
        if (!cancelled) {
          setThumbnails((prev) => ({ ...prev, [pageNum]: dataUrl }));
        }
      }
    };

    void Promise.all(
      Array.from({ length: Math.min(concurrency, pageCount) }, () => worker())
    );

    return () => {
      cancelled = true;
    };
  }, [filePath, pageCount]);

  const isModified = useMemo(() => {
    if (pageCount <= 0) return false;
    if (instructions.length !== pageCount) return true;
    return instructions.some(
      (item, idx) => item.page !== idx + 1 || item.rotationDelta !== 0
    );
  }, [instructions, pageCount]);

  const moveItem = (from: number, to: number) => {
    if (to < 0 || to >= instructions.length || from === to) return;
    const next = [...instructions];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    onChange(next);
  };

  const rotateItem = (index: number) => {
    const next = instructions.map((item, i) =>
      i === index
        ? { ...item, rotationDelta: (item.rotationDelta + 90) % 360 }
        : item
    );
    onChange(next);
  };

  const deleteItem = (index: number) => {
    if (instructions.length <= 1) return;
    onChange(instructions.filter((_, i) => i !== index));
  };

  const resetAll = () => {
    if (pageCount <= 0) return;
    onChange(buildDefaultInstructions(pageCount));
  };

  if (!primaryFile || primaryFile.format !== "pdf") {
    return (
      <p className="text-xs text-zinc-500 dark:text-zinc-400">
        Select a PDF file above to preview, reorder, rotate, or remove individual pages.
      </p>
    );
  }

  if (pageCount <= 0) {
    return (
      <p className="text-xs text-zinc-500 dark:text-zinc-400">
        Could not read page count from this PDF.
      </p>
    );
  }

  const deletedCount = Math.max(0, pageCount - instructions.length);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs text-zinc-600 dark:text-zinc-400">
          Showing{" "}
          <span className="font-medium text-zinc-900 dark:text-zinc-100">
            {instructions.length}
          </span>{" "}
          of {pageCount} page{pageCount === 1 ? "" : "s"}
          {deletedCount > 0 && (
            <span className="ml-1.5 text-zinc-500 dark:text-zinc-400">
              ({deletedCount} removed)
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={resetAll}
          disabled={!isModified}
          className="inline-flex h-7 items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-700 transition-colors duration-150 hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
        >
          <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
          <span>Reset all</span>
        </button>
      </div>

      <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
        Drag pages to reorder, or use the controls on each page to move, rotate +90°, or delete.
      </p>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 max-h-[420px] overflow-y-auto pr-1">
        {instructions.map((item, idx) => {
          const thumb = thumbnails[item.page];
          const isLoading = !(item.page in thumbnails);
          const isDragging = dragIndex === idx;
          const isDropTarget = dropIndex === idx && dragIndex !== null && dragIndex !== idx;

          return (
            <div
              key={`${item.page}-${idx}`}
              draggable
              onDragStart={(e) => {
                setDragIndex(idx);
                e.dataTransfer.effectAllowed = "move";
                e.dataTransfer.setData("text/plain", String(idx));
              }}
              onDragOver={(e) => {
                e.preventDefault();
                e.dataTransfer.dropEffect = "move";
                if (dropIndex !== idx) setDropIndex(idx);
              }}
              onDragLeave={() => {
                if (dropIndex === idx) setDropIndex(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                if (dragIndex !== null && dragIndex !== idx) {
                  moveItem(dragIndex, idx);
                }
                setDragIndex(null);
                setDropIndex(null);
              }}
              onDragEnd={() => {
                setDragIndex(null);
                setDropIndex(null);
              }}
              className={`group flex flex-col rounded-lg border bg-zinc-50/70 p-2 transition-all duration-150 motion-reduce:transition-none dark:bg-zinc-950/70 ${
                isDropTarget
                  ? "border-indigo-500 ring-2 ring-indigo-500/20 dark:border-indigo-400"
                  : "border-zinc-200 hover:border-zinc-300 dark:border-zinc-800 dark:hover:border-zinc-700"
              } ${isDragging ? "opacity-50" : "opacity-100"}`}
            >
              {/* Card header */}
              <div className="mb-1.5 flex items-center justify-between gap-1 text-[11px]">
                <div className="flex items-center gap-1 text-zinc-500 dark:text-zinc-400 cursor-grab active:cursor-grabbing">
                  <GripVertical className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                  <span className="font-medium text-zinc-800 dark:text-zinc-200">
                    #{idx + 1}
                  </span>
                  {item.page !== idx + 1 && (
                    <span className="text-[10px] text-zinc-400 dark:text-zinc-500">
                      (p.{item.page})
                    </span>
                  )}
                </div>
                {item.rotationDelta !== 0 && (
                  <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
                    +{item.rotationDelta}°
                  </span>
                )}
              </div>

              {/* Thumbnail preview */}
              <div className="relative flex aspect-[3/4] w-full items-center justify-center overflow-hidden rounded border border-zinc-200/80 bg-white dark:border-zinc-800 dark:bg-zinc-900">
                {isLoading ? (
                  <div className="h-full w-full animate-pulse bg-zinc-100 dark:bg-zinc-800/60" />
                ) : thumb ? (
                  <img
                    src={thumb}
                    alt={`Page ${item.page}`}
                    draggable={false}
                    style={{ transform: `rotate(${item.rotationDelta}deg)` }}
                    className="max-h-full max-w-full object-contain transition-transform duration-150 motion-reduce:transition-none"
                  />
                ) : (
                  <div
                    style={{ transform: `rotate(${item.rotationDelta}deg)` }}
                    className="flex flex-col items-center gap-1 text-zinc-400 transition-transform duration-150 motion-reduce:transition-none"
                  >
                    <FileText className="h-6 w-6" strokeWidth={1.75} />
                    <span className="text-[10px]">Page {item.page}</span>
                  </div>
                )}
              </div>

              {/* Per-page controls */}
              <div className="mt-2 flex items-center justify-between gap-1">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => moveItem(idx, idx - 1)}
                    disabled={idx === 0}
                    title="Move left"
                    aria-label={`Move page ${item.page} left`}
                    className="inline-flex h-6 w-6 items-center justify-center rounded border border-zinc-200 bg-white text-zinc-600 transition-colors duration-150 hover:bg-zinc-100 hover:text-zinc-900 disabled:cursor-not-allowed disabled:opacity-35 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" strokeWidth={1.75} />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveItem(idx, idx + 1)}
                    disabled={idx === instructions.length - 1}
                    title="Move right"
                    aria-label={`Move page ${item.page} right`}
                    className="inline-flex h-6 w-6 items-center justify-center rounded border border-zinc-200 bg-white text-zinc-600 transition-colors duration-150 hover:bg-zinc-100 hover:text-zinc-900 disabled:cursor-not-allowed disabled:opacity-35 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                  >
                    <ChevronRight className="h-3.5 w-3.5" strokeWidth={1.75} />
                  </button>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => rotateItem(idx)}
                    title="Rotate 90° clockwise"
                    aria-label={`Rotate page ${item.page} 90 degrees clockwise`}
                    className="inline-flex h-6 w-6 items-center justify-center rounded border border-zinc-200 bg-white text-zinc-600 transition-colors duration-150 hover:bg-zinc-100 hover:text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                  >
                    <RotateCw className="h-3.5 w-3.5" strokeWidth={1.75} />
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteItem(idx)}
                    disabled={instructions.length <= 1}
                    title={
                      instructions.length <= 1
                        ? "Keep at least 1 page"
                        : "Remove page"
                    }
                    aria-label={`Remove page ${item.page}`}
                    className="inline-flex h-6 w-6 items-center justify-center rounded border border-zinc-200 bg-white text-zinc-500 transition-colors duration-150 hover:border-red-300 hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-35 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:border-red-900/60 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

