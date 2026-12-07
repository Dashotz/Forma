import { ArrowRight, Star } from "lucide-react";
import { useState } from "react";
import { ToolIcon } from "../../components/ToolIcon";
import type { HistoryEntry } from "../../hooks/useConversionHistory";
import { CATEGORY_THEME } from "../../lib/categoryTheme";
import {
  getToolById,
  type FileInfo,
  type NavSection,
  type OutputArtifact,
  type ToolCategory,
  type ToolDefinition,
  type ToolId,
} from "../../types/forma";
import { RecentJobsPanel } from "../history/RecentJobsPanel";
import { UniversalDropCard } from "./UniversalDropCard";

const HOME_FILTERS: Array<{ id: "all" | ToolCategory; label: string }> = [
  { id: "all", label: "All" },
  { id: "pdf", label: "PDF" },
  { id: "office", label: "Office" },
  { id: "images", label: "Images" },
  { id: "media", label: "Media" },
  { id: "files", label: "Files" },
  { id: "developer", label: "Developer" },
  { id: "text-design", label: "Text & Design" },
  { id: "business", label: "Business" },
];

interface HomeGridProps {
  activeSection: NavSection;
  recentTools: ToolId[];
  pinnedTools: ToolId[];
  visibleTools: ToolDefinition[];
  stagedFiles: FileInfo[];
  suggestedTools: ToolId[];
  history: HistoryEntry[];
  supportsRevealInFolder: boolean;
  onSelectTool: (tool: ToolId) => void;
  onTogglePin: (tool: ToolId) => void;
  onPickAnyFile: () => void;
  onRouteStagedToTool: (tool: ToolId) => void;
  onClearStaged: () => void;
  onPreviewOutput: (artifact: OutputArtifact) => void;
  onOpenOutput: (path: string) => void;
  onRevealOutput: (path: string) => void;
  onClearHistory: () => void;
}

export function HomeGrid({
  activeSection,
  recentTools,
  pinnedTools,
  visibleTools,
  stagedFiles,
  suggestedTools,
  history,
  supportsRevealInFolder,
  onSelectTool,
  onTogglePin,
  onPickAnyFile,
  onRouteStagedToTool,
  onClearStaged,
  onPreviewOutput,
  onOpenOutput,
  onRevealOutput,
  onClearHistory,
}: HomeGridProps) {
  const [homeCategory, setHomeCategory] = useState<"all" | ToolCategory>("all");
  const displayedTools =
    activeSection === "home" && homeCategory !== "all"
      ? visibleTools.filter((t) => t.category === homeCategory)
      : visibleTools;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {activeSection === "home" && (
        <UniversalDropCard
          stagedFiles={stagedFiles}
          suggestedTools={suggestedTools}
          onPickAnyFile={onPickAnyFile}
          onRouteToTool={onRouteStagedToTool}
          onClearStaged={onClearStaged}
        />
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
                    className={`h-3.5 w-3.5 ${CATEGORY_THEME[t.category].iconText}`}
                  />
                  <span>{t.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {activeSection === "home" && (
        <div className="flex flex-wrap items-center gap-1.5">
          {HOME_FILTERS.map((f) => {
            const active = homeCategory === f.id;
            const activeClass =
              f.id === "all"
                ? "border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-500/40 dark:bg-indigo-500/15 dark:text-indigo-300"
                : CATEGORY_THEME[f.id].activePill;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setHomeCategory(f.id)}
                className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors duration-150 ${
                  active
                    ? activeClass
                    : "border-zinc-200/90 bg-white text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800"
                }`}
              >
                {f.id !== "all" && (
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${CATEGORY_THEME[f.id].dot}`}
                  />
                )}
                <span>{f.label}</span>
              </button>
            );
          })}
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {displayedTools.map((tool) => {
          const pinned = pinnedTools.includes(tool.id);
          const theme = CATEGORY_THEME[tool.category];
          return (
            <div
              key={tool.id}
              onClick={() => onSelectTool(tool.id)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelectTool(tool.id);
                }
              }}
              className={`group flex cursor-pointer flex-col items-start rounded-lg border border-zinc-200/85 bg-white p-4 text-left shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-all duration-150 hover:shadow-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/40 dark:border-zinc-800/90 dark:bg-zinc-900/75 dark:hover:bg-zinc-900 ${theme.hoverBorder}`}
            >
              <div className="flex w-full items-center justify-between">
                <div
                  className={`flex h-8 w-8 items-center justify-center rounded-md border transition-transform duration-150 group-hover:scale-[1.03] ${theme.iconBox}`}
                >
                  <ToolIcon tool={tool.id} className="h-4 w-4" />
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onTogglePin(tool.id);
                    }}
                    className={`inline-flex h-6 w-6 items-center justify-center rounded transition-colors ${
                      pinned
                        ? "text-amber-500"
                        : "text-zinc-300 opacity-0 group-hover:opacity-100 hover:text-amber-500 dark:text-zinc-600"
                    }`}
                    title={pinned ? "Unpin tool" : "Pin to sidebar"}
                    aria-label={pinned ? `Unpin ${tool.name}` : `Pin ${tool.name}`}
                  >
                    <Star
                      className="h-3.5 w-3.5"
                      strokeWidth={1.75}
                      fill={pinned ? "currentColor" : "none"}
                    />
                  </button>
                  <ArrowRight
                    className="h-3.5 w-3.5 text-zinc-400 opacity-0 -translate-x-1 transition-all duration-150 group-hover:opacity-100 group-hover:translate-x-0"
                    strokeWidth={1.75}
                  />
                </div>
              </div>
              <h3 className="mt-3 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                {tool.name}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                {tool.description}
              </p>
            </div>
          );
        })}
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

