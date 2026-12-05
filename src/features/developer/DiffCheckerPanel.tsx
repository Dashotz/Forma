import { useMemo, useState } from "react";
import { computeLineDiff } from "./diffEngine";

export function DiffCheckerPanel() {
  const [left, setLeft] = useState("const app = 'Forma';\nconst mode = 'online';\nconst tools = 31;");
  const [right, setRight] = useState("const app = 'Forma';\nconst mode = 'offline';\nconst tools = 41;");
  const [ignoreWs, setIgnoreWs] = useState(false);

  const lines = useMemo(
    () => computeLineDiff(left, right, ignoreWs),
    [left, right, ignoreWs]
  );
  const added = lines.filter((l) => l.kind === "added").length;
  const removed = lines.filter((l) => l.kind === "removed").length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="inline-flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-300">
          <input
            type="checkbox"
            checked={ignoreWs}
            onChange={(e) => setIgnoreWs(e.target.checked)}
            className="rounded border-zinc-300 text-indigo-600"
          />
          Ignore extra whitespace
        </label>
        <div className="flex items-center gap-3 text-xs font-mono">
          <span className="text-emerald-600 dark:text-emerald-400">+{added} added</span>
          <span className="text-red-600 dark:text-red-400">-{removed} removed</span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <div className="space-y-1">
          <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
            Original
          </label>
          <textarea
            value={left}
            onChange={(e) => setLeft(e.target.value)}
            rows={8}
            spellCheck={false}
            className="w-full rounded-lg border border-zinc-200 bg-white p-3 font-mono text-xs text-zinc-900 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100"
          />
        </div>
        <div className="space-y-1">
          <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
            Modified
          </label>
          <textarea
            value={right}
            onChange={(e) => setRight(e.target.value)}
            rows={8}
            spellCheck={false}
            className="w-full rounded-lg border border-zinc-200 bg-white p-3 font-mono text-xs text-zinc-900 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100"
          />
        </div>
      </div>

      <div className="overflow-x-auto rounded-lg border border-zinc-200 bg-white font-mono text-xs dark:border-zinc-800 dark:bg-zinc-950">
        {lines.map((line, idx) => (
          <div
            key={idx}
            className={`px-3 py-1 whitespace-pre-wrap ${
              line.kind === "added"
                ? "bg-emerald-50 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200"
                : line.kind === "removed"
                  ? "bg-red-50 text-red-900 dark:bg-red-950/40 dark:text-red-200"
                  : "text-zinc-700 dark:text-zinc-300"
            }`}
          >
            <span className="inline-block w-5 select-none opacity-60">
              {line.kind === "added" ? "+" : line.kind === "removed" ? "-" : " "}
            </span>
            {line.text || " "}
          </div>
        ))}
      </div>
    </div>
  );
}

