import { describe, expect, it } from "vitest";
import type { JobResult } from "../types/forma";
import {
  appendHistoryEntry,
  parseHistoryJson,
  type HistoryEntry,
} from "./useConversionHistory";

describe("conversion history helpers", () => {
  it("parses valid JSON and safely ignores malformed input", () => {
    expect(parseHistoryJson(null)).toEqual([]);
    expect(parseHistoryJson("{invalid")).toEqual([]);
    expect(parseHistoryJson(JSON.stringify([{ bad: true }]))).toEqual([]);

    const sample: HistoryEntry[] = [
      {
        id: "job-1",
        tool: "pdf-merge",
        completedAt: "2026-12-05T00:00:00.000Z",
        durationMs: 420,
        outputs: [{ name: "merged.pdf", path: "C:\\merged.pdf", sizeBytes: 1024 }],
      },
    ];
    expect(parseHistoryJson(JSON.stringify(sample))).toEqual(sample);
  });

  it("appends completed jobs, deduplicates by jobId, and ignores failed jobs", () => {
    const failed: JobResult = {
      jobId: "job-fail",
      tool: "pdf-merge",
      state: "failed",
      outputs: [],
      warnings: [],
      durationMs: 100,
    };
    expect(appendHistoryEntry([], failed)).toEqual([]);

    const ok: JobResult = {
      jobId: "job-ok",
      tool: "image-convert",
      state: "completed",
      outputs: [{ name: "a.png", path: "C:\\a.png", sizeBytes: 2048 }],
      warnings: [],
      durationMs: 310,
    };
    const first = appendHistoryEntry([], ok);
    expect(first).toHaveLength(1);
    expect(first[0].id).toBe("job-ok");

    // Re-recording same jobId deduplicates
    const second = appendHistoryEntry(first, ok);
    expect(second).toHaveLength(1);
  });
});

