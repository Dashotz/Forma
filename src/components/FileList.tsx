import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Lock,
  Trash2,
  X,
} from "lucide-react";
import { formatBytes, type FileInfo } from "../types/forma";
import { FilePreview } from "./FilePreview";

interface FileListProps {
  files: FileInfo[];
  canReorder: boolean;
  onMove: (index: number, direction: -1 | 1) => void;
  onRemove: (index: number) => void;
  onClear: () => void;
}

export function FileList({
  files,
  canReorder,
  onMove,
  onRemove,
  onClear,
}: FileListProps) {
  if (files.length === 0) return null;

  return (
    <div className="rounded-lg border border-zinc-200/90 bg-white dark:border-zinc-800 dark:bg-zinc-900/60">
      <div className="flex items-center justify-between border-b border-zinc-200/80 px-3.5 py-2 dark:border-zinc-800">
        <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
          {files.length} {files.length === 1 ? "file" : "files"} queued
        </span>
        <button
          type="button"
          onClick={onClear}
          className="inline-flex min-h-8 items-center gap-1 rounded px-2 py-1 text-xs text-zinc-500 transition-colors duration-150 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
        >
          <Trash2 className="h-3 w-3" strokeWidth={1.75} />
          <span>Clear all</span>
        </button>
      </div>

      <ul className="divide-y divide-zinc-200/70 dark:divide-zinc-800/80">
        {files.map((file, idx) => {
          const isPdf = file.format === "pdf";
          const metaParts: string[] = [formatBytes(file.sizeBytes)];
          if (file.pageCount != null) {
            metaParts.push(
              `${file.pageCount} ${file.pageCount === 1 ? "page" : "pages"}`
            );
          }
          if (file.width != null && file.height != null) {
            metaParts.push(`${file.width}×${file.height}`);
          }
          if (file.hasAlpha) {
            metaParts.push("Alpha");
          }

          return (
            <li
              key={`${file.path}-${idx}`}
              className="flex flex-col gap-2 px-3.5 py-3 transition-colors duration-150 hover:bg-zinc-50/70 dark:hover:bg-zinc-800/30"
            >
              {/* Stacked card on mobile, compact row on sm+ */}
              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:gap-3">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <FilePreview
                    path={file.path}
                    name={file.name}
                    isPdf={isPdf}
                    size="md"
                  />

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate text-[13px] font-medium text-zinc-900 dark:text-zinc-100">
                        {file.name}
                      </span>
                      <span className="shrink-0 rounded border border-zinc-200 bg-zinc-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                        {file.format}
                      </span>
                      {file.isEncrypted && (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
                          <Lock className="h-2.5 w-2.5" strokeWidth={2} />
                          Encrypted
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                      {metaParts.join(" · ")}
                    </p>
                  </div>
                </div>

                {/* Touch-friendly 40px+ buttons on mobile, compact 28px on desktop */}
                <div className="flex items-center justify-end gap-1.5 shrink-0 border-t border-zinc-100 pt-2 sm:border-0 sm:pt-0 dark:border-zinc-800/60">
                  {canReorder && files.length > 1 && (
                    <>
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => onMove(idx, -1)}
                        className="inline-flex h-10 w-10 sm:h-7 sm:w-7 items-center justify-center rounded-md border border-zinc-200/80 sm:border-0 text-zinc-500 transition-colors duration-150 hover:bg-zinc-100 hover:text-zinc-900 disabled:opacity-30 dark:border-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                        title="Move up"
                        aria-label={`Move ${file.name} up`}
                      >
                        <ArrowUp className="h-3.5 w-3.5" strokeWidth={1.75} />
                      </button>
                      <button
                        type="button"
                        disabled={idx === files.length - 1}
                        onClick={() => onMove(idx, 1)}
                        className="inline-flex h-10 w-10 sm:h-7 sm:w-7 items-center justify-center rounded-md border border-zinc-200/80 sm:border-0 text-zinc-500 transition-colors duration-150 hover:bg-zinc-100 hover:text-zinc-900 disabled:opacity-30 dark:border-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                        title="Move down"
                        aria-label={`Move ${file.name} down`}
                      >
                        <ArrowDown className="h-3.5 w-3.5" strokeWidth={1.75} />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => onRemove(idx)}
                    className="inline-flex h-10 w-10 sm:h-7 sm:w-7 items-center justify-center rounded-md border border-zinc-200/80 sm:border-0 text-zinc-400 transition-colors duration-150 hover:bg-red-50 hover:text-red-600 dark:border-zinc-800 dark:hover:bg-red-500/10 dark:hover:text-red-400"
                    title="Remove file"
                    aria-label={`Remove ${file.name}`}
                  >
                    <X className="h-3.5 w-3.5" strokeWidth={1.75} />
                  </button>
                </div>
              </div>

              {file.warnings.length > 0 && (
                <div className="sm:ml-13 space-y-1">
                  {file.warnings.map((w, wIdx) => (
                    <div
                      key={wIdx}
                      className="flex items-start gap-1.5 text-xs text-amber-700 dark:text-amber-400"
                    >
                      <AlertTriangle
                        className="h-3.5 w-3.5 mt-0.5 shrink-0"
                        strokeWidth={1.75}
                      />
                      <span>{w}</span>
                    </div>
                  ))}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
