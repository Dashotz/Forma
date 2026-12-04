import { useEffect, useMemo, useRef, useState } from "react";
import { CornerDownLeft, Search, Settings, SunMoon } from "lucide-react";
import { filterPaletteTools } from "../lib/commandSearch";
import type { NavSection, ToolDefinition, ToolId } from "../types/forma";
import { ToolIcon } from "./ToolIcon";

interface CommandPaletteProps {
  open: boolean;
  tools: ToolDefinition[];
  recentTools: ToolId[];
  onClose: () => void;
  onSelectTool: (tool: ToolId) => void;
  onSelectSection: (section: NavSection) => void;
  onCycleTheme: () => void;
}

type PaletteItem =
  | { kind: "tool"; id: string; tool: ToolDefinition }
  | { kind: "action"; id: string; label: string; hint: string; run: () => void };

export function CommandPalette({
  open,
  tools,
  recentTools,
  onClose,
  onSelectTool,
  onSelectSection,
  onCycleTheme,
}: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery("");
      setSelectedIndex(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  const items = useMemo<PaletteItem[]>(() => {
    const recentSet = new Set(recentTools);
    const matchedTools = filterPaletteTools(tools, query).sort((a, b) => {
      if (!query.trim()) {
        const aRec = recentSet.has(a.id) ? 0 : 1;
        const bRec = recentSet.has(b.id) ? 0 : 1;
        if (aRec !== bRec) return aRec - bRec;
      }
      return 0;
    });

    const list: PaletteItem[] = matchedTools.map((tool) => ({
      kind: "tool",
      id: tool.id,
      tool,
    }));

    const q = query.trim().toLowerCase();
    const actions: Array<Extract<PaletteItem, { kind: "action" }>> = [
      {
        kind: "action",
        id: "action-settings",
        label: "Open Settings & Diagnostics",
        hint: "Preferences, Windows right-click menu",
        run: () => onSelectSection("settings"),
      },
      {
        kind: "action",
        id: "action-theme",
        label: "Cycle Theme (System / Light / Dark)",
        hint: "Appearance",
        run: onCycleTheme,
      },
    ];

    for (const act of actions) {
      if (
        !q ||
        act.label.toLowerCase().includes(q) ||
        act.hint.toLowerCase().includes(q)
      ) {
        list.push(act);
      }
    }
    return list;
  }, [tools, recentTools, query, onSelectSection, onCycleTheme]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIndex((i) => (items.length ? (i + 1) % items.length : 0));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIndex((i) =>
          items.length ? (i - 1 + items.length) % items.length : 0
        );
      } else if (e.key === "Enter" && items[selectedIndex]) {
        e.preventDefault();
        const chosen = items[selectedIndex];
        if (chosen.kind === "tool") {
          onSelectTool(chosen.tool.id);
        } else {
          chosen.run();
        }
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, items, selectedIndex, onClose, onSelectTool]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-start justify-center bg-zinc-950/50 px-4 pt-[12vh] transition-opacity duration-150"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-zinc-900"
      >
        {/* Search input */}
        <div className="flex items-center gap-2.5 border-b border-zinc-200/80 px-3.5 py-2.5 dark:border-zinc-800">
          <Search
            className="h-4 w-4 text-zinc-400 shrink-0"
            strokeWidth={1.75}
          />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search tools or formats (e.g. pdf, jfif, svg, csv, ocr, lock)..."
            className="w-full bg-transparent text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none dark:text-zinc-100"
          />
          <kbd className="hidden sm:inline rounded border border-zinc-200 bg-zinc-100 px-1.5 py-0.5 font-mono text-[10px] text-zinc-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-400">
            ESC
          </kbd>
        </div>

        {/* Results */}
        <div className="max-h-80 overflow-y-auto p-1.5">
          {items.length === 0 ? (
            <div className="px-3 py-8 text-center text-xs text-zinc-500 dark:text-zinc-400">
              No matching tools for &ldquo;{query}&rdquo;.
            </div>
          ) : (
            <ul role="listbox">
              {items.map((item, idx) => {
                const active = idx === selectedIndex;
                return (
                  <li key={item.id} role="option" aria-selected={active}>
                    <button
                      type="button"
                      onMouseEnter={() => setSelectedIndex(idx)}
                      onClick={() => {
                        if (item.kind === "tool") {
                          onSelectTool(item.tool.id);
                        } else {
                          item.run();
                        }
                        onClose();
                      }}
                      className={`flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left transition-colors duration-100 ${
                        active
                          ? "bg-indigo-50 text-indigo-950 dark:bg-indigo-500/15 dark:text-zinc-100"
                          : "text-zinc-700 hover:bg-zinc-100/70 dark:text-zinc-300 dark:hover:bg-zinc-800/60"
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md border ${
                            active
                              ? "border-indigo-200 bg-white text-indigo-600 dark:border-indigo-500/40 dark:bg-zinc-900 dark:text-indigo-400"
                              : "border-zinc-200 bg-zinc-50 text-zinc-600 dark:border-zinc-800 dark:bg-zinc-800/80 dark:text-zinc-400"
                          }`}
                        >
                          {item.kind === "tool" ? (
                            <ToolIcon tool={item.tool.id} className="h-3.5 w-3.5" />
                          ) : item.id === "action-settings" ? (
                            <Settings className="h-3.5 w-3.5" strokeWidth={1.75} />
                          ) : (
                            <SunMoon className="h-3.5 w-3.5" strokeWidth={1.75} />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="truncate text-xs font-medium">
                            {item.kind === "tool" ? item.tool.name : item.label}
                          </div>
                          <div className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                            {item.kind === "tool"
                              ? item.tool.description
                              : item.hint}
                          </div>
                        </div>
                      </div>
                      {active && (
                        <CornerDownLeft
                          className="h-3.5 w-3.5 shrink-0 text-indigo-500"
                          strokeWidth={1.75}
                        />
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Footer hints */}
        <div className="flex items-center justify-between border-t border-zinc-200/70 bg-zinc-50/70 px-3.5 py-2 text-[11px] text-zinc-400 dark:border-zinc-800 dark:bg-zinc-950/60 dark:text-zinc-500">
          <span>↑↓ Navigate · Enter Open</span>
          <span>{items.length} results</span>
        </div>
      </div>
    </div>
  );
}
