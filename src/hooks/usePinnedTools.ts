import { useCallback, useState } from "react";
import type { ToolId } from "../types/forma";

const STORAGE_KEY = "forma.pinnedTools.v1";

function loadPinned(): ToolId[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ToolId[]) : [];
  } catch {
    return [];
  }
}

export function usePinnedTools() {
  const [pinnedTools, setPinnedTools] = useState<ToolId[]>(loadPinned);

  const togglePin = useCallback((toolId: ToolId) => {
    setPinnedTools((prev) => {
      const next = prev.includes(toolId)
        ? prev.filter((id) => id !== toolId)
        : [toolId, ...prev].slice(0, 12);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  }, []);

  const isPinned = useCallback(
    (toolId: ToolId) => pinnedTools.includes(toolId),
    [pinnedTools]
  );

  return { pinnedTools, togglePin, isPinned };
}

