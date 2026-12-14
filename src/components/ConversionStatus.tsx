import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Eye,
  FolderOpen,
  Loader2,
  XCircle,
} from "lucide-react";
import { formatBytes, type JobEvent, type OutputArtifact } from "../types/forma";
import { FilePreview } from "./FilePreview";
import { isPreviewableOutput } from "./OutputPreviewModal";

interface ConversionStatusProps {
  event: JobEvent | null;
  supportsRevealInFolder?: boolean;
  onCancel: (jobId: string) => void;
  onPreview?: (artifact: OutputArtifact) => void;
  onReveal: (path: string) => void;
  onOpen: (path: string) => void;
  onDismiss: () => void;
}

export function ConversionStatus({
  event,
  supportsRevealInFolder = true,
  onCancel,
  onPreview,
  onReveal,
  onOpen,
  onDismiss,
}: ConversionStatusProps) {
  if (!event) return null;

  const isRunning =
    event.state === "queued" ||
    event.state === "inspecting" ||
    event.state === "processing" ||
    event.state === "finalizing";

  if (isRunning) {
    return (
      <div className="rounded-lg border border-indigo-200/80 bg-indigo-50/40 p-4 dark:border-indigo-500/30 dark:bg-indigo-500/10">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Loader2
              className="h-4 w-4 animate-spin text-indigo-600 dark:text-indigo-400 shrink-0"
              strokeWidth={2}
            />
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-zinc-900 dark:text-zinc-100">
                {event.message}
              </p>
              <p className="text-[11px] capitalize text-zinc-500 dark:text-zinc-400">
                {event.state} · {event.progress}%
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onCancel(event.jobId)}
            className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md border border-zinc-300 bg-white px-2.5 text-xs font-medium text-zinc-700 transition-colors duration-150 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            <XCircle className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span>Cancel</span>
          </button>
        </div>

        <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
          <div
            className="h-full rounded-full bg-indigo-600 transition-all duration-200 dark:bg-indigo-400"
            style={{ width: `${Math.max(4, event.progress)}%` }}
          />
        </div>
      </div>
    );
  }

  if (event.state === "failed" || event.state === "cancelled") {
    const isCancelled = event.state === "cancelled";
    return (
      <div
        className={`rounded-lg border p-4 ${
          isCancelled
            ? "border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900/60"
            : "border-red-200 bg-red-50/70 dark:border-red-500/30 dark:bg-red-500/10"
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <AlertCircle
              className={`h-4 w-4 mt-0.5 shrink-0 ${
                isCancelled
                  ? "text-zinc-500 dark:text-zinc-400"
                  : "text-red-600 dark:text-red-400"
              }`}
              strokeWidth={1.75}
            />
            <div>
              <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                {isCancelled ? "Conversion cancelled" : "Conversion failed"}
              </p>
              <p className="mt-0.5 text-xs text-zinc-600 dark:text-zinc-300">
                {event.message}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onDismiss}
            className="text-xs text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
          >
            Dismiss
          </button>
        </div>
      </div>
    );
  }

  const result = event.result;
  return (
    <div className="rounded-lg border border-emerald-200/90 bg-emerald-50/50 p-4 space-y-3 dark:border-emerald-500/30 dark:bg-emerald-500/10">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <CheckCircle2
            className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0"
            strokeWidth={2}
          />
          <div>
            <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              {event.message}
            </p>
            {result && (
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Finished in {(result.durationMs / 1000).toFixed(2)}s · verified
                locally
              </p>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          className="text-xs text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
        >
          Dismiss
        </button>
      </div>

      {result && result.warnings.length > 0 && (
        <div className="space-y-1 rounded-md border border-amber-200/80 bg-amber-50/80 p-2.5 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
          {result.warnings.map((w, idx) => (
            <div key={idx} className="flex items-start gap-1.5">
              <AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0" strokeWidth={1.75} />
              <span>{w}</span>
            </div>
          ))}
        </div>
      )}

      {result && result.outputs.length > 0 && (
        <ul className="divide-y divide-zinc-200/70 rounded-md border border-zinc-200/80 bg-white dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-950">
          {result.outputs.map((out) => (
            <li
              key={out.path}
              className="flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3"
            >
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                <FilePreview
                  path={out.path}
                  name={out.name}
                  isPdf={out.name.toLowerCase().endsWith(".pdf")}
                  size="sm"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-medium text-zinc-900 dark:text-zinc-100">
                    {out.name}
                  </p>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    {formatBytes(out.sizeBytes)}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-1.5 shrink-0">
                {onPreview && isPreviewableOutput(out.name) && (
                  <button
                    type="button"
                    onClick={() => onPreview(out)}
                    className="inline-flex h-8 sm:h-7 items-center gap-1 rounded border border-zinc-200 bg-zinc-50 px-2.5 sm:px-2 text-[11px] font-medium text-zinc-700 transition-colors duration-150 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
                  >
                    <Eye className="h-3 w-3" strokeWidth={1.75} />
                    <span>Preview</span>
                  </button>
                )}
                {supportsRevealInFolder && (
                  <button
                    type="button"
                    onClick={() => onReveal(out.path)}
                    className="inline-flex h-8 sm:h-7 items-center gap-1 rounded border border-zinc-200 bg-zinc-50 px-2.5 sm:px-2 text-[11px] font-medium text-zinc-700 transition-colors duration-150 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
                  >
                    <FolderOpen className="h-3 w-3" strokeWidth={1.75} />
                    <span>Folder</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onOpen(out.path)}
                  className="inline-flex h-8 sm:h-7 items-center gap-1 rounded border border-zinc-200 bg-zinc-50 px-2.5 sm:px-2 text-[11px] font-medium text-zinc-700 transition-colors duration-150 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
                >
                  <ExternalLink className="h-3 w-3" strokeWidth={1.75} />
                  <span>{supportsRevealInFolder ? "Open" : "Open / Share"}</span>
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

