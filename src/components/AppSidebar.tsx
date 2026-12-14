import {
  Briefcase,
  Calculator,
  ChevronRight,
  Code2,
  FileText,
  Film,
  FolderArchive,
  Home,
  Image as ImageIcon,
  Palette,
  Settings,
  Star,
} from "lucide-react";
import { useEffect, useState } from "react";
import { CATEGORY_THEME } from "../lib/categoryTheme";
import type { NavSection, ToolCategory, ToolId } from "../types/forma";
import { getToolById, TOOLS } from "../types/forma";
import { ToolIcon } from "./ToolIcon";

interface AppSidebarProps {
  activeSection: NavSection;
  activeTool: ToolId | null;
  pinnedTools: ToolId[];
  onSelectSection: (section: NavSection) => void;
  onSelectTool: (tool: ToolId) => void;
}

const CATEGORY_GROUPS: Array<{
  id: ToolCategory;
  label: string;
  icon: typeof FileText;
}> = [
  { id: "pdf", label: "PDF Tools", icon: FileText },
  { id: "office", label: "Office", icon: Briefcase },
  { id: "images", label: "Images", icon: ImageIcon },
  { id: "media", label: "Media", icon: Film },
  { id: "files", label: "Files & Archives", icon: FolderArchive },
  { id: "developer", label: "Developer & Data", icon: Code2 },
  { id: "text-design", label: "Text & Design", icon: Palette },
  { id: "business", label: "Business & Calc", icon: Calculator },
];

const MOBILE_NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  icon: typeof Home;
}> = [
  { id: "home", label: "Home", icon: Home },
  { id: "pdf", label: "PDF", icon: FileText },
  { id: "office", label: "Office", icon: Briefcase },
  { id: "images", label: "Images", icon: ImageIcon },
  { id: "media", label: "Media", icon: Film },
  { id: "settings", label: "Settings", icon: Settings },
];

export function AppSidebar({
  activeSection,
  activeTool,
  pinnedTools,
  onSelectSection,
  onSelectTool,
}: AppSidebarProps) {
  const [expanded, setExpanded] = useState<Record<ToolCategory, boolean>>({
    pdf: false,
    office: false,
    images: false,
    media: false,
    files: false,
    developer: false,
    "text-design": false,
    business: false,
  });

  // Automatically expand the branch containing the active tool (e.g., when opened from Home or Ctrl+K)
  useEffect(() => {
    if (!activeTool) return;
    const found = TOOLS.find((t) => t.id === activeTool);
    if (found) {
      setExpanded((prev) =>
        prev[found.category] ? prev : { ...prev, [found.category]: true }
      );
    }
  }, [activeTool]);

  const handleCategoryClick = (category: ToolCategory) => {
    setExpanded((prev) => {
      const nextOpen = !prev[category];
      return { ...prev, [category]: nextOpen };
    });
    onSelectSection(category);
  };

  return (
    <>
      {/* Desktop compact sidebar */}
      <aside className="hidden md:flex md:w-56 lg:w-60 shrink-0 flex-col border-r border-zinc-200/80 bg-white dark:border-zinc-800/80 dark:bg-zinc-950">
        {/* Brand mark */}
        <div className="flex h-13 items-center gap-2.5 px-4 border-b border-zinc-200/70 dark:border-zinc-800/70">
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-zinc-900 dark:bg-zinc-100">
            <svg viewBox="0 0 16 16" className="h-4 w-4" aria-hidden="true">
              <rect
                x="4"
                y="3"
                width="2.3"
                height="10"
                className="fill-white dark:fill-zinc-950"
              />
              <rect
                x="4"
                y="3"
                width="7.5"
                height="2.2"
                className="fill-white dark:fill-zinc-950"
              />
              <rect
                x="4"
                y="7.1"
                width="5.6"
                height="2.1"
                className="fill-indigo-500"
              />
            </svg>
          </div>
          <div className="flex flex-col leading-none">
            <span className="text-sm font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
              Forma
            </span>
            <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Local file utility
            </span>
          </div>
        </div>

        {/* Primary nav with collapsible tool branches */}
        <nav
          className="flex-1 overflow-y-auto px-2.5 py-3 space-y-1"
          aria-label="Primary"
        >
          {/* Home */}
          <button
            type="button"
            onClick={() => onSelectSection("home")}
            className={`flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[13px] font-medium transition-colors duration-150 ${
              activeTool === null && activeSection === "home"
                ? "bg-zinc-200/75 text-zinc-950 dark:bg-zinc-800/90 dark:text-zinc-50"
                : "text-zinc-600 hover:bg-zinc-200/45 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800/50 dark:hover:text-zinc-100"
            }`}
          >
            <Home className="h-4 w-4 shrink-0" strokeWidth={1.75} />
            <span>Home</span>
          </button>

          {/* Pinned Favorites */}
          {pinnedTools.length > 0 && (
            <div className="pt-2 space-y-0.5">
              <div className="flex items-center gap-1.5 px-2.5 pb-1 text-[11px] font-medium uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                <Star className="h-3 w-3 text-amber-500" strokeWidth={1.75} />
                <span>Pinned</span>
              </div>
              {pinnedTools.map((tid) => {
                const tool = getToolById(tid);
                const selected = activeTool === tid;
                return (
                  <button
                    key={tid}
                    type="button"
                    onClick={() => onSelectTool(tid)}
                    className={`flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-[12.5px] transition-colors duration-150 ${
                      selected
                        ? "bg-indigo-50 text-indigo-700 font-medium dark:bg-indigo-500/15 dark:text-indigo-300"
                        : "text-zinc-600 hover:bg-zinc-200/45 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800/50 dark:hover:text-zinc-100"
                    }`}
                  >
                    <ToolIcon tool={tid} className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{tool.name}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Collapsible Category Branches */}
          <div className="pt-2 space-y-0.5">
            <div className="px-2.5 pb-1 text-[11px] font-medium uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
              Tools
            </div>

            {CATEGORY_GROUPS.map(({ id, label, icon: Icon }) => {
              const groupTools = TOOLS.filter((t) => t.category === id);
              const isOpen = expanded[id];
              const isSectionSelected =
                activeTool === null && activeSection === id;

              return (
                <div key={id} className="space-y-0.5">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => handleCategoryClick(id)}
                    className={`flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-[13px] font-medium transition-colors duration-150 ${
                      isSectionSelected
                        ? "bg-zinc-200/75 text-zinc-950 dark:bg-zinc-800/90 dark:text-zinc-50"
                        : "text-zinc-600 hover:bg-zinc-200/45 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800/50 dark:hover:text-zinc-100"
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border ${CATEGORY_THEME[id].iconBox}`}
                      >
                        <Icon className="h-3 w-3" strokeWidth={2} />
                      </span>
                      <span className="truncate">{label}</span>
                    </span>
                    <span className="flex items-center gap-1 shrink-0">
                      <span className="text-[11px] tabular-nums text-zinc-400 dark:text-zinc-500">
                        {groupTools.length}
                      </span>
                      <ChevronRight
                        className={`h-3.5 w-3.5 text-zinc-400 transition-transform duration-150 motion-reduce:transition-none ${
                          isOpen ? "rotate-90 text-zinc-600 dark:text-zinc-300" : ""
                        }`}
                        strokeWidth={1.75}
                      />
                    </span>
                  </button>

                  {isOpen && (
                    <div className="ml-4 border-l border-zinc-200/90 pl-2 py-0.5 space-y-0.5 dark:border-zinc-800">
                      {groupTools.map((tool) => {
                        const selected = activeTool === tool.id;
                        return (
                          <button
                            key={tool.id}
                            type="button"
                            onClick={() => onSelectTool(tool.id)}
                            className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-[12.5px] transition-colors duration-150 ${
                              selected
                                ? "bg-indigo-50 text-indigo-700 font-medium dark:bg-indigo-500/15 dark:text-indigo-300"
                                : "text-zinc-600 hover:bg-zinc-200/45 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800/50 dark:hover:text-zinc-100"
                            }`}
                          >
                            <ToolIcon
                              tool={tool.id}
                              className="h-3.5 w-3.5 shrink-0"
                            />
                            <span className="truncate">{tool.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Settings */}
          <div className="pt-2 border-t border-zinc-200/70 dark:border-zinc-800/70">
            <button
              type="button"
              onClick={() => onSelectSection("settings")}
              className={`flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[13px] font-medium transition-colors duration-150 ${
                activeTool === null && activeSection === "settings"
                  ? "bg-zinc-200/75 text-zinc-950 dark:bg-zinc-800/90 dark:text-zinc-50"
                  : "text-zinc-600 hover:bg-zinc-200/45 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800/50 dark:hover:text-zinc-100"
              }`}
            >
              <Settings className="h-4 w-4 shrink-0" strokeWidth={1.75} />
              <span>Settings</span>
            </button>
          </div>
        </nav>
      </aside>

      {/* Mobile / narrow bottom navigation (Apple HIG touch targets >= 44px) */}
      <nav
        className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-zinc-200 bg-white/95 backdrop-blur-sm dark:border-zinc-800 dark:bg-zinc-950/95 safe-pb"
        aria-label="Mobile navigation"
      >
        <div className="grid grid-cols-6 px-2">
          {MOBILE_NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const selected = activeTool === null && activeSection === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectSection(id)}
                className={`flex min-h-12 flex-col items-center justify-center gap-1 py-1.5 text-[11px] font-medium transition-colors duration-150 ${
                  selected
                    ? "text-indigo-600 dark:text-indigo-400"
                    : "text-zinc-500 dark:text-zinc-400"
                }`}
              >
                <Icon className="h-5 w-5" strokeWidth={1.75} />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
