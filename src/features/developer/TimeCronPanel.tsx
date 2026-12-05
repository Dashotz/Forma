import { useState } from "react";
import { explainCronExpression } from "./diffEngine";

const CRON_PRESETS = [
  { label: "Every 5 min", expr: "*/5 * * * *" },
  { label: "Hourly", expr: "0 * * * *" },
  { label: "Daily 9:00", expr: "0 9 * * *" },
  { label: "Weekdays 9:00", expr: "0 9 * * 1-5" },
  { label: "Monthly 1st", expr: "0 0 1 * *" },
];

export function TimeCronPanel() {
  const [unixInput, setUnixInput] = useState(() =>
    String(Math.floor(Date.now() / 1000))
  );
  const [cron, setCron] = useState("0 9 * * 1-5");

  const parsedNum = Number(unixInput.trim());
  const ms = Number.isFinite(parsedNum)
    ? Math.abs(parsedNum) > 1e11
      ? parsedNum
      : parsedNum * 1000
    : NaN;
  const dateObj = Number.isFinite(ms) ? new Date(ms) : null;
  const validDate = dateObj && !Number.isNaN(dateObj.getTime()) ? dateObj : null;

  return (
    <div className="space-y-5">
      <div className="rounded-lg border border-zinc-200 bg-white p-4 space-y-3 dark:border-zinc-800 dark:bg-zinc-900/60">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
            Unix Timestamp Converter
          </h3>
          <button
            type="button"
            onClick={() => setUnixInput(String(Math.floor(Date.now() / 1000)))}
            className="rounded-md border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            Set to Now
          </button>
        </div>

        <input
          type="text"
          value={unixInput}
          onChange={(e) => setUnixInput(e.target.value)}
          placeholder="Unix seconds or milliseconds (e.g. 1764926400)"
          className="w-full rounded-md border border-zinc-200 bg-white px-3 py-1.5 font-mono text-xs text-zinc-900 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100"
        />

        {validDate ? (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 text-xs font-mono">
            <div className="rounded-md border border-zinc-200 bg-zinc-50 p-2.5 dark:border-zinc-800 dark:bg-zinc-950">
              <div className="text-[10px] font-sans uppercase text-zinc-400">ISO 8601 (UTC)</div>
              <div className="mt-0.5 text-zinc-900 dark:text-zinc-100 select-all">
                {validDate.toISOString()}
              </div>
            </div>
            <div className="rounded-md border border-zinc-200 bg-zinc-50 p-2.5 dark:border-zinc-800 dark:bg-zinc-950">
              <div className="text-[10px] font-sans uppercase text-zinc-400">Local Time</div>
              <div className="mt-0.5 text-zinc-900 dark:text-zinc-100 select-all">
                {validDate.toLocaleString()}
              </div>
            </div>
          </div>
        ) : (
          <p className="text-xs text-red-600 dark:text-red-400">
            Enter a valid numeric Unix timestamp (seconds or milliseconds).
          </p>
        )}
      </div>

      <div className="rounded-lg border border-zinc-200 bg-white p-4 space-y-3 dark:border-zinc-800 dark:bg-zinc-900/60">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
          Cron Expression Helper (5-Field)
        </h3>
        <div className="flex flex-wrap gap-1.5">
          {CRON_PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => setCron(p.expr)}
              className="rounded-md border border-zinc-200 bg-white px-2.5 py-1 text-xs text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              {p.label}
            </button>
          ))}
        </div>
        <input
          type="text"
          value={cron}
          onChange={(e) => setCron(e.target.value)}
          spellCheck={false}
          className="w-full rounded-md border border-zinc-200 bg-white px-3 py-1.5 font-mono text-xs text-zinc-900 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100"
        />
        <div className="rounded-md border border-indigo-200/80 bg-indigo-50/60 px-3 py-2 text-xs font-medium text-indigo-800 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-200">
          {explainCronExpression(cron)}
        </div>
      </div>
    </div>
  );
}

