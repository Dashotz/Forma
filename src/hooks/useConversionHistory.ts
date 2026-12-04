import { useCallback, useState } from "react";
import type { JobResult, OutputArtifact, ToolId } from "../types/forma";

export interface HistoryEntry {
  id: string;
  tool: ToolId;
  completedAt: string;
  durationMs: number;
  outputs: OutputArtifact[];
}

const HISTORY_KEY = "forma.history.v1";
const MAX_HISTORY_ITEMS = 15;

export function parseHistoryJson(raw: string | null): HistoryEntry[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is HistoryEntry =>
          item &&
          typeof item.id === "string" &&
          typeof item.tool === "string" &&
          typeof item.completedAt === "string" &&
          typeof item.durationMs === "number" &&
          Array.isArray(item.outputs)
      )
      .slice(0, MAX_HISTORY_ITEMS);
  } catch {
    return [];
  }
}

export function appendHistoryEntry(
  current: HistoryEntry[],
  result: JobResult
): HistoryEntry[] {
  if (result.state !== "completed" || result.outputs.length === 0) {
    return current;
  }
  const entry: HistoryEntry = {
    id: result.jobId,
    tool: result.tool,
    completedAt: new Date().toISOString(),
    durationMs: result.durationMs,
    outputs: result.outputs,
  };
  const deduped = current.filter((item) => item.id !== entry.id);
  return [entry, ...deduped].slice(0, MAX_HISTORY_ITEMS);
}

export function useConversionHistory() {
  const [history, setHistory] = useState<HistoryEntry[]>(() =>
    parseHistoryJson(localStorage.getItem(HISTORY_KEY))
  );

  const recordCompletedJob = useCallback((result: JobResult) => {
    setHistory((prev) => {
      const next = appendHistoryEntry(prev, result);
      if (next !== prev) {
        try {
          localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
        } catch {
          // ignore storage quota errors
        }
      }
      return next;
    });
  }, []);

  const clearHistory = useCallback(() => {
    setHistory([]);
    try {
      localStorage.removeItem(HISTORY_KEY);
    } catch {
      // ignore
    }
  }, []);

  return {
    history,
    recordCompletedJob,
    clearHistory,
  };
}

