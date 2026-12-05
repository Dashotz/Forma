import { useEffect, useState } from "react";
import { inspectFileDeep } from "../../services/tauri";
import {
  formatBytes,
  type DeepFileInspection,
  type FileInfo,
} from "../../types/forma";

interface FileInspectorPanelProps {
  primaryFile?: FileInfo | null;
}

export function FileInspectorPanel({ primaryFile }: FileInspectorPanelProps) {
  const [data, setData] = useState<DeepFileInspection | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!primaryFile) {
      setData(null);
      setError(null);
      return;
    }
    let cancelled = false;
    void inspectFileDeep(primaryFile.path)
      .then((res) => {
        if (!cancelled) {
          setData(res);
          setError(null);
        }
      })
      .catch((e: unknown) => {
        if (!cancelled) {
          setData(null);
          setError(e instanceof Error ? e.message : String(e));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [primaryFile]);

  if (!primaryFile) {
    return (
      <p className="text-xs text-zinc-500 dark:text-zinc-400">
        Select any file above to inspect its magic-byte signature, MIME guess, and
        256-byte hex/ASCII header dump.
      </p>
    );
  }

  if (error) {
    return (
      <div className="rounded-md border border-red-200 bg-red-50/70 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300">
        {error}
      </div>
    );
  }

  if (!data) return null;

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="rounded-md border border-zinc-200 bg-zinc-50/70 p-2.5 dark:border-zinc-800 dark:bg-zinc-950/60">
          <div className="text-[10px] uppercase tracking-wider text-zinc-400">
            Detected Type
          </div>
          <div className="mt-0.5 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
            {data.detectedFormat}
          </div>
        </div>
        <div className="rounded-md border border-zinc-200 bg-zinc-50/70 p-2.5 dark:border-zinc-800 dark:bg-zinc-950/60">
          <div className="text-[10px] uppercase tracking-wider text-zinc-400">
            Size
          </div>
          <div className="mt-0.5 text-xs font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
            {formatBytes(data.sizeBytes)}
          </div>
        </div>
        <div className="rounded-md border border-zinc-200 bg-zinc-50/70 p-2.5 dark:border-zinc-800 dark:bg-zinc-950/60">
          <div className="text-[10px] uppercase tracking-wider text-zinc-400">
            Kind
          </div>
          <div className="mt-0.5 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
            {data.isLikelyText ? "UTF-8 Text" : "Binary"}
          </div>
        </div>
        <div className="rounded-md border border-zinc-200 bg-zinc-50/70 p-2.5 dark:border-zinc-800 dark:bg-zinc-950/60">
          <div className="text-[10px] uppercase tracking-wider text-zinc-400">
            Extension
          </div>
          <div className="mt-0.5 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
            {data.extension ? `.${data.extension}` : "(none)"}
          </div>
        </div>
      </div>

      <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
        MIME guess:{" "}
        <span className="font-mono text-zinc-800 dark:text-zinc-200">
          {data.mimeGuess}
        </span>
      </div>

      <div>
        <div className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
          Header Hex Dump (first {data.previewByteCount} bytes)
        </div>
        <pre className="overflow-x-auto rounded-md border border-zinc-200 bg-zinc-950 p-3 font-mono text-[11px] leading-relaxed text-zinc-200 dark:border-zinc-800">
          {data.hexLines.join("\n")}
        </pre>
      </div>
    </div>
  );
}

