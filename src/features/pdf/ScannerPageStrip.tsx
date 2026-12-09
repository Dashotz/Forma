import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Download,
  FileText,
  Trash2,
} from "lucide-react";
import type { ScanPageSize } from "./scannerMath";

export interface ScannerThumbItem {
  id: string;
  thumbUrl: string;
}

interface ScannerPageStripProps {
  pages: ScannerThumbItem[];
  activeId: string;
  docName: string;
  pageSize: ScanPageSize;
  busy: boolean;
  status: string | null;
  error: string | null;
  onSelect: (id: string) => void;
  onMove: (idx: number, dir: -1 | 1) => void;
  onDelete: (id: string) => void;
  onChangeDocName: (name: string) => void;
  onChangePageSize: (size: ScanPageSize) => void;
  onExportPdf: () => void;
  onExportJpeg: () => void;
}

const PAGE_SIZES: Array<{ id: ScanPageSize; label: string }> = [
  { id: "a4", label: "A4" },
  { id: "letter", label: "Letter" },
  { id: "legal", label: "Legal" },
  { id: "fit", label: "Fit" },
];

export function ScannerPageStrip({
  pages,
  activeId,
  docName,
  pageSize,
  busy,
  status,
  error,
  onSelect,
  onMove,
  onDelete,
  onChangeDocName,
  onChangePageSize,
  onExportPdf,
  onExportJpeg,
}: ScannerPageStripProps) {
  return (
    <>
      <div className="space-y-2 border-t border-zinc-200 pt-3 dark:border-zinc-800">
        <div className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
          Pages ({pages.length}) — tap any page to re-edit crop or filter
        </div>
        <div className="flex gap-2.5 overflow-x-auto pb-1">
          {pages.map((p, idx) => (
            <div
              key={p.id}
              className={`flex w-24 shrink-0 flex-col rounded-lg border p-1.5 ${
                p.id === activeId
                  ? "border-indigo-500 bg-indigo-50/40 dark:bg-indigo-500/10"
                  : "border-zinc-200 dark:border-zinc-800"
              }`}
            >
              <button
                type="button"
                onClick={() => onSelect(p.id)}
                className="relative mb-1.5 flex h-24 w-full items-center justify-center overflow-hidden rounded bg-zinc-100 dark:bg-zinc-950"
              >
                <img
                  src={p.thumbUrl}
                  alt={`Page ${idx + 1}`}
                  className="max-h-full max-w-full object-contain"
                />
                <span className="absolute left-1 top-1 rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                  {idx + 1}
                </span>
              </button>
              <div className="flex items-center justify-between gap-1">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => onMove(idx, -1)}
                  className="rounded p-1 text-zinc-500 hover:bg-zinc-200/60 disabled:opacity-30 dark:hover:bg-zinc-800"
                  title="Move left"
                >
                  <ArrowLeft className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  disabled={idx === pages.length - 1}
                  onClick={() => onMove(idx, 1)}
                  className="rounded p-1 text-zinc-500 hover:bg-zinc-200/60 disabled:opacity-30 dark:hover:bg-zinc-800"
                  title="Move right"
                >
                  <ArrowRight className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(p.id)}
                  className="rounded p-1 text-rose-500 hover:bg-rose-500/10"
                  title="Delete page"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 border-t border-zinc-200 pt-3 sm:grid-cols-2 dark:border-zinc-800">
        <label className="space-y-1 text-xs">
          <span className="font-medium text-zinc-600 dark:text-zinc-400">Document Name</span>
          <input
            type="text"
            value={docName}
            onChange={(e) => onChangeDocName(e.target.value)}
            className="w-full rounded-md border border-zinc-200 bg-transparent px-2.5 py-1.5 text-zinc-900 dark:border-zinc-700 dark:text-zinc-100"
          />
        </label>
        <div className="space-y-1 text-xs">
          <span className="font-medium text-zinc-600 dark:text-zinc-400">PDF Page Size</span>
          <div className="flex flex-wrap gap-1.5">
            {PAGE_SIZES.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => onChangePageSize(s.id)}
                className={`rounded-md px-2.5 py-1.5 font-medium ${
                  pageSize === s.id
                    ? "bg-indigo-600 text-white"
                    : "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={onExportPdf}
          className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
        >
          <FileText className="h-4 w-4" />
          <span>{busy ? "Saving..." : `Save ${pages.length}-Page PDF`}</span>
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={onExportJpeg}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-zinc-200 px-4 py-2.5 text-sm font-semibold text-zinc-800 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-100 dark:hover:bg-zinc-800"
        >
          <Download className="h-4 w-4" />
          <span>Save Page as JPEG</span>
        </button>
      </div>

      {status && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{status}</span>
        </div>
      )}
      {error && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-300">
          {error}
        </div>
      )}
    </>
  );
}

