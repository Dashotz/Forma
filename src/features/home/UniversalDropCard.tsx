import { FolderUp, X } from "lucide-react";
import { ToolIcon } from "../../components/ToolIcon";
import {
  formatBytes,
  getToolById,
  type FileInfo,
  type ToolId,
} from "../../types/forma";

interface UniversalDropCardProps {
  stagedFiles: FileInfo[];
  suggestedTools: ToolId[];
  onPickAnyFile: () => void;
  onRouteToTool: (toolId: ToolId) => void;
  onClearStaged: () => void;
}

const FORMAT_CHIPS = [
  "PDF",
  "Office",
  "Image",
  "Audio",
  "Video",
  "GIF",
  "ZIP",
  "CSV",
  "Markdown",
  ".fenc",
];

export function UniversalDropCard({
  stagedFiles,
  suggestedTools,
  onPickAnyFile,
  onRouteToTool,
  onClearStaged,
}: UniversalDropCardProps) {
  return (
    <div className="rounded-xl border border-indigo-200/80 bg-gradient-to-br from-indigo-50/65 via-white to-violet-50/45 p-5 shadow-xs dark:border-indigo-500/25 dark:from-indigo-950/35 dark:via-zinc-900/95 dark:to-violet-950/20">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="space-y-1.5">
          <h2 className="text-base font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            Drop anything — we&apos;ll figure out what it is.
          </h2>
          <div className="flex flex-wrap gap-1.5 pt-0.5">
            {FORMAT_CHIPS.map((chip) => (
              <span
                key={chip}
                className="rounded border border-indigo-200/60 bg-white/90 px-1.5 py-0.5 font-mono text-[10px] text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950/80 dark:text-zinc-400"
              >
                {chip}
              </span>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={onPickAnyFile}
          className="inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-md bg-indigo-600 px-4 text-xs font-medium text-white shadow-xs transition-colors duration-150 hover:bg-indigo-500 dark:bg-indigo-500 dark:hover:bg-indigo-400"
        >
          <FolderUp className="h-3.5 w-3.5" strokeWidth={1.75} />
          <span>Choose any file</span>
        </button>
      </div>

      {stagedFiles.length > 0 && (
        <div className="mt-4 border-t border-zinc-200/80 pt-3.5 space-y-2.5 dark:border-zinc-800">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-zinc-600 dark:text-zinc-300 truncate">
              Detected{" "}
              <strong className="font-semibold text-zinc-900 dark:text-zinc-100">
                {stagedFiles[0].name}
              </strong>
              {stagedFiles.length > 1 ? ` + ${stagedFiles.length - 1} more` : ""}{" "}
              <span className="text-zinc-400">
                ({stagedFiles[0].format.toUpperCase()} ·{" "}
                {formatBytes(stagedFiles[0].sizeBytes)})
              </span>
            </span>
            <button
              type="button"
              onClick={onClearStaged}
              className="inline-flex h-6 w-6 items-center justify-center rounded text-zinc-400 hover:bg-zinc-200/60 hover:text-zinc-700 dark:hover:bg-zinc-800"
              aria-label="Clear staged files"
            >
              <X className="h-3.5 w-3.5" strokeWidth={1.75} />
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {suggestedTools.map((tid) => {
              const t = getToolById(tid);
              return (
                <button
                  key={tid}
                  type="button"
                  onClick={() => onRouteToTool(tid)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-indigo-200 bg-indigo-50/70 px-2.5 py-1 text-xs font-medium text-indigo-700 transition-colors duration-150 hover:bg-indigo-100 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-300 dark:hover:bg-indigo-500/25"
                >
                  <ToolIcon tool={tid} className="h-3.5 w-3.5" />
                  <span>{t.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

