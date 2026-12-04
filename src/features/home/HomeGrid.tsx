import { ArrowRight } from "lucide-react";
import { ToolIcon } from "../../components/ToolIcon";
import type { HistoryEntry } from "../../hooks/useConversionHistory";
import {
  getToolById,
  type NavSection,
  type OutputArtifact,
  type ToolDefinition,
  type ToolId,
} from "../../types/forma";
import { RecentJobsPanel } from "../history/RecentJobsPanel";

interface HomeGridProps {
  activeSection: NavSection;
  recentTools: ToolId[];
  visibleTools: ToolDefinition[];
  history: HistoryEntry[];
  supportsRevealInFolder: boolean;
  onSelectTool: (tool: ToolId) => void;
  onPreviewOutput: (artifact: OutputArtifact) => void;
  onOpenOutput: (path: string) => void;
  onRevealOutput: (path: string) => void;
  onClearHistory: () => void;
}

export function HomeGrid({
  activeSection,
  recentTools,
  visibleTools,
  history,
  supportsRevealInFolder,
  onSelectTool,
  onPreviewOutput,
  onOpenOutput,
  onRevealOutput,
  onClearHistory,
}: HomeGridProps) {
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {activeSection === "home" && (
        <div className="space-y-1">
          <h2 className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            What would you like to convert?
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Choose a tool below or drop any PDF or image anywhere in the window.
            Everything runs locally on your machine.
          </p>
        </div>
      )}

      {activeSection === "home" && recentTools.length > 0 && (
        <div className="space-y-2">
          <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
            Recently used
          </div>
          <div className="flex flex-wrap gap-2">
            {recentTools.map((tid) => {
              const t = getToolById(tid);
              return (
                <button
                  key={tid}
                  type="button"
                  onClick={() => onSelectTool(tid)}
                  className="inline-flex items-center gap-2 rounded-md border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 transition-colors duration-150 hover:border-zinc-300 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:bg-zinc-800/80"
                >
                  <ToolIcon
                    tool={tid}
                    className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400"
                  />
                  <span>{t.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {visibleTools.map((tool) => (
          <button
            key={tool.id}
            type="button"
            onClick={() => onSelectTool(tool.id)}
            className="group flex flex-col items-start rounded-lg border border-zinc-200/90 bg-white p-4 text-left transition-all duration-150 hover:border-zinc-300 hover:shadow-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/40 dark:border-zinc-800 dark:bg-zinc-900/60 dark:hover:border-zinc-700 dark:hover:bg-zinc-900"
          >
            <div className="flex w-full items-center justify-between">
              <div className="flex h-8 w-8 items-center justify-center rounded-md border border-zinc-200 bg-zinc-50 text-zinc-700 transition-colors duration-150 group-hover:border-indigo-200 group-hover:bg-indigo-50 group-hover:text-indigo-600 dark:border-zinc-800 dark:bg-zinc-800/80 dark:text-zinc-300 dark:group-hover:border-indigo-500/30 dark:group-hover:bg-indigo-500/15 dark:group-hover:text-indigo-400">
                <ToolIcon tool={tool.id} className="h-4 w-4" />
              </div>
              <ArrowRight
                className="h-3.5 w-3.5 text-zinc-400 opacity-0 -translate-x-1 transition-all duration-150 group-hover:opacity-100 group-hover:translate-x-0"
                strokeWidth={1.75}
              />
            </div>
            <h3 className="mt-3 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              {tool.name}
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
              {tool.description}
            </p>
          </button>
        ))}
      </div>

      {activeSection === "home" && (
        <RecentJobsPanel
          history={history}
          supportsRevealInFolder={supportsRevealInFolder}
          onPreviewOutput={onPreviewOutput}
          onOpenOutput={onOpenOutput}
          onRevealOutput={onRevealOutput}
          onClearHistory={onClearHistory}
        />
      )}
    </div>
  );
}

