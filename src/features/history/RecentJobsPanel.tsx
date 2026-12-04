import { Clock, ExternalLink, Eye, FolderOpen, Trash2 } from "lucide-react";
import { isPreviewableOutput } from "../../components/OutputPreviewModal";
import { ToolIcon } from "../../components/ToolIcon";
import type { HistoryEntry } from "../../hooks/useConversionHistory";
import { formatBytes, getToolById, type OutputArtifact } from "../../types/forma";

interface RecentJobsPanelProps {
  history: HistoryEntry[];
  supportsRevealInFolder?: boolean;
  onPreviewOutput?: (artifact: OutputArtifact) => void;
  onOpenOutput: (path: string) => void;
  onRevealOutput: (path: string) => void;
  onClearHistory: () => void;
}

function formatRelativeTime(iso: string): string {
  const diffSec = Math.max(
    0,
    Math.floor((Date.now() - new Date(iso).getTime()) / 1000)
  );
  if (diffSec < 60) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  return `${diffDays}d ago`;
}

export function RecentJobsPanel({
  history,
  supportsRevealInFolder = true,
  onPreviewOutput,
  onOpenOutput,
  onRevealOutput,
  onClearHistory,
}: RecentJobsPanelProps) {
  if (history.length === 0) return null;

  return (
    <section className="space-y-2.5 pt-2">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
          <Clock className="h-3.5 w-3.5" strokeWidth={1.75} />
          <span>Recent conversions</span>
        </div>
        <button
          type="button"
          onClick={onClearHistory}
          className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-zinc-500 transition-colors duration-150 hover:bg-zinc-200/70 hover:text-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
        >
          <Trash2 className="h-3 w-3" strokeWidth={1.75} />
          <span>Clear</span>
        </button>
      </div>

      <div className="divide-y divide-zinc-200/80 rounded-lg border border-zinc-200/90 bg-white dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-900/60">
        {history.slice(0, 6).map((entry) => {
          const tool = getToolById(entry.tool);
          const first = entry.outputs[0];
          const totalBytes = entry.outputs.reduce(
            (sum, item) => sum + item.sizeBytes,
            0
          );
          const extraCount = entry.outputs.length - 1;

          return (
            <div
              key={entry.id}
              className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 px-3.5 py-2.5"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-zinc-200 bg-zinc-50 text-zinc-600 dark:border-zinc-800 dark:bg-zinc-800/80 dark:text-zinc-300">
                  <ToolIcon tool={entry.tool} className="h-3.5 w-3.5" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <p className="truncate text-xs font-medium text-zinc-900 dark:text-zinc-100">
                      {first?.name ?? tool.name}
                    </p>
                    {extraCount > 0 && (
                      <span className="shrink-0 rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
                        +{extraCount} more
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    {tool.shortName} · {formatBytes(totalBytes)} ·{" "}
                    {(entry.durationMs / 1000).toFixed(1)}s ·{" "}
                    {formatRelativeTime(entry.completedAt)}
                  </p>
                </div>
              </div>

              {first && (
                <div className="flex shrink-0 items-center gap-1.5">
                  {onPreviewOutput && isPreviewableOutput(first.name) && (
                    <button
                      type="button"
                      onClick={() => onPreviewOutput(first)}
                      className="inline-flex h-7 items-center gap-1 rounded border border-zinc-200 bg-zinc-50 px-2 text-[11px] font-medium text-zinc-700 transition-colors duration-150 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
                    >
                      <Eye className="h-3 w-3" strokeWidth={1.75} />
                      <span>Preview</span>
                    </button>
                  )}
                  {supportsRevealInFolder && (
                    <button
                      type="button"
                      onClick={() => onRevealOutput(first.path)}
                      className="inline-flex h-7 items-center gap-1 rounded border border-zinc-200 bg-zinc-50 px-2 text-[11px] font-medium text-zinc-700 transition-colors duration-150 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
                    >
                      <FolderOpen className="h-3 w-3" strokeWidth={1.75} />
                      <span>Folder</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onOpenOutput(first.path)}
                    className="inline-flex h-7 items-center gap-1 rounded border border-zinc-200 bg-zinc-50 px-2 text-[11px] font-medium text-zinc-700 transition-colors duration-150 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
                  >
                    <ExternalLink className="h-3 w-3" strokeWidth={1.75} />
                    <span>Open</span>
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

