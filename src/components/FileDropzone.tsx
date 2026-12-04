import { FolderOpen, FolderPlus, Upload } from "lucide-react";
import type { ToolDefinition } from "../types/forma";

interface FileDropzoneProps {
  tool: ToolDefinition;
  isDragging: boolean;
  compact?: boolean;
  isMobile?: boolean;
  onBrowse: () => void;
  onAddFolder?: () => void;
}

export function FileDropzone({
  tool,
  isDragging,
  compact = false,
  isMobile = false,
  onBrowse,
  onAddFolder,
}: FileDropzoneProps) {
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onBrowse}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onBrowse();
        }
      }}
      className={`group relative flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed text-center transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 ${
        compact ? "px-4 py-4" : "px-6 py-10 sm:py-12"
      } ${
        isDragging
          ? "border-indigo-500 bg-indigo-50/70 dark:border-indigo-400 dark:bg-indigo-500/10"
          : "border-zinc-300 bg-white hover:border-zinc-400 hover:bg-zinc-50/80 dark:border-zinc-700/90 dark:bg-zinc-900/50 dark:hover:border-zinc-600 dark:hover:bg-zinc-900"
      }`}
    >
      <div
        className={`flex items-center justify-center rounded-lg border transition-transform duration-150 ${
          compact ? "h-8 w-8 mb-2" : "h-10 w-10 mb-3"
        } ${
          isDragging
            ? "scale-105 border-indigo-300 bg-indigo-100 text-indigo-600 dark:border-indigo-500/40 dark:bg-indigo-500/20 dark:text-indigo-300"
            : "border-zinc-200 bg-zinc-50 text-zinc-600 group-hover:text-zinc-900 dark:border-zinc-800 dark:bg-zinc-800/80 dark:text-zinc-400 dark:group-hover:text-zinc-100"
        }`}
      >
        {isDragging ? (
          <Upload className="h-4 w-4" strokeWidth={1.75} />
        ) : (
          <FolderOpen className="h-4 w-4" strokeWidth={1.75} />
        )}
      </div>

      <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
        {isDragging
          ? "Drop files to add to queue"
          : isMobile
            ? compact
              ? "Tap to add more files"
              : `Tap to pick ${tool.acceptedLabel} from Files`
            : compact
              ? "Add more files or drop them here"
              : `Drop ${tool.acceptedLabel} here, or click to browse`}
      </p>
      <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
        {tool.allowMultiple
          ? `Accepts ${tool.acceptedLabel} · processed locally`
          : `Select 1 file (${tool.acceptedLabel}) · processed locally`}
      </p>

      {tool.allowMultiple && !isMobile && onAddFolder && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onAddFolder();
          }}
          className="mt-3 inline-flex h-7 items-center gap-1.5 rounded-md border border-zinc-200 bg-zinc-50 px-2.5 text-[11px] font-medium text-zinc-700 transition-colors duration-150 hover:border-zinc-300 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:bg-zinc-800"
        >
          <FolderPlus className="h-3.5 w-3.5" strokeWidth={1.75} />
          <span>Add entire folder</span>
        </button>
      )}
    </div>
  );
}

