import { ArrowLeft, Monitor, Moon, Search, Sun } from "lucide-react";
import type { NavSection, ThemeMode, ToolDefinition } from "../types/forma";

interface AppHeaderProps {
  activeSection: NavSection;
  activeTool: ToolDefinition | null;
  theme: ThemeMode;
  onBack: () => void;
  onCycleTheme: () => void;
  onOpenCommandPalette: () => void;
}

const SECTION_TITLES: Record<NavSection, string> = {
  home: "Workspace",
  pdf: "PDF Tools",
  office: "Office Conversions",
  images: "Image Tools",
  media: "Media Tools",
  files: "Files & Archives",
  developer: "Developer & Data",
  "text-design": "Text & Design",
  business: "Business & Calc",
  settings: "Settings & Diagnostics",
};

export function AppHeader({
  activeSection,
  activeTool,
  theme,
  onBack,
  onCycleTheme,
  onOpenCommandPalette,
}: AppHeaderProps) {
  const ThemeIcon = theme === "dark" ? Moon : theme === "light" ? Sun : Monitor;

  return (
    <header className="flex h-13 shrink-0 items-center justify-between gap-2 border-b border-zinc-200/80 bg-white/80 px-5 md:px-6 dark:border-zinc-800/80 dark:bg-zinc-950/80">
      <div className="flex items-center gap-2.5 min-w-0">
        {activeTool && (
          <button
            type="button"
            onClick={onBack}
            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200 bg-white text-zinc-600 transition-colors duration-150 hover:bg-zinc-100 hover:text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
            title="Back to tools (Esc)"
            aria-label="Back to tools"
          >
            <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.75} />
          </button>
        )}
        <div className="min-w-0">
          <h1 className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            {activeTool ? activeTool.name : SECTION_TITLES[activeSection]}
          </h1>
          {activeTool && (
            <p className="hidden sm:block truncate text-xs text-zinc-500 dark:text-zinc-400">
              {activeTool.description}
            </p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onOpenCommandPalette}
          className="inline-flex h-8 items-center gap-2 rounded-md border border-zinc-200 bg-zinc-50/80 px-2.5 text-xs text-zinc-500 transition-colors duration-150 hover:border-zinc-300 hover:bg-zinc-100 hover:text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900/80 dark:text-zinc-400 dark:hover:border-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          title="Quick search tools (Ctrl+K)"
          aria-label="Open command palette"
        >
          <Search className="h-3.5 w-3.5" strokeWidth={1.75} />
          <span className="hidden sm:inline">Search tools...</span>
          <kbd className="hidden md:inline rounded border border-zinc-200 bg-white px-1.5 py-0.5 font-mono text-[10px] text-zinc-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-400">
            Ctrl+K
          </kbd>
        </button>

        {activeTool && (
          <div className="hidden lg:flex items-center gap-1.5 text-[11px] text-zinc-400 dark:text-zinc-500 mr-2">
            <kbd className="rounded border border-zinc-200 bg-zinc-100 px-1.5 py-0.5 font-mono text-[10px] text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
              Ctrl+O
            </kbd>
            <span>Add</span>
            <span className="mx-0.5">·</span>
            <kbd className="rounded border border-zinc-200 bg-zinc-100 px-1.5 py-0.5 font-mono text-[10px] text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
              Ctrl+Enter
            </kbd>
            <span>Run</span>
          </div>
        )}

        <button
          type="button"
          onClick={onCycleTheme}
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-700 transition-colors duration-150 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
          title={`Theme: ${theme}`}
          aria-label={`Switch theme (current: ${theme})`}
        >
          <ThemeIcon className="h-3.5 w-3.5" strokeWidth={1.75} />
          <span className="capitalize hidden sm:inline">{theme}</span>
        </button>
      </div>
    </header>
  );
}

