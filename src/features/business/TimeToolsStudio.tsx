import { Pause, Play, RotateCcw } from "lucide-react";
import { useEffect, useState } from "react";

const ZONES = [
  { label: "Manila (PH)", tz: "Asia/Manila" },
  { label: "UTC", tz: "UTC" },
  { label: "New York", tz: "America/New_York" },
  { label: "San Francisco", tz: "America/Los_Angeles" },
  { label: "London", tz: "Europe/London" },
  { label: "Tokyo", tz: "Asia/Tokyo" },
  { label: "Singapore", tz: "Asia/Singapore" },
  { label: "Sydney", tz: "Australia/Sydney" },
];

function fmtClock(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function TimeToolsStudio() {
  const [pomoSec, setPomoSec] = useState(25 * 60);
  const [pomoRunning, setPomoRunning] = useState(false);

  const [swMs, setSwMs] = useState(0);
  const [swRunning, setSwRunning] = useState(false);
  const [laps, setLaps] = useState<number[]>([]);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (!pomoRunning) return;
    const id = setInterval(() => {
      setPomoSec((s) => {
        if (s <= 1) {
          setPomoRunning(false);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [pomoRunning]);

  useEffect(() => {
    if (!swRunning) return;
    const id = setInterval(() => setSwMs((m) => m + 100), 100);
    return () => clearInterval(id);
  }, [swRunning]);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Pomodoro */}
        <div className="rounded-lg border border-zinc-200 bg-white p-4 space-y-3 dark:border-zinc-800 dark:bg-zinc-900/60">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
            Pomodoro Focus Timer
          </h3>
          <div className="flex flex-wrap gap-1.5 text-xs">
            {[
              ["Focus 25m", 25 * 60],
              ["Short 5m", 5 * 60],
              ["Long 15m", 15 * 60],
            ].map(([lbl, sec]) => (
              <button
                key={lbl as string}
                type="button"
                onClick={() => {
                  setPomoRunning(false);
                  setPomoSec(sec as number);
                }}
                className="rounded border border-zinc-200 px-2 py-1 hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-800"
              >
                {lbl}
              </button>
            ))}
          </div>
          <div className="font-mono text-4xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
            {fmtClock(pomoSec)}
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setPomoRunning((r) => !r)}
              className="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500"
            >
              {pomoRunning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {pomoRunning ? "Pause" : "Start"}
            </button>
            <button
              type="button"
              onClick={() => {
                setPomoRunning(false);
                setPomoSec(25 * 60);
              }}
              className="inline-flex items-center gap-1 rounded-md border border-zinc-200 px-2.5 py-1.5 text-xs dark:border-zinc-800"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
          </div>
        </div>

        {/* Stopwatch */}
        <div className="rounded-lg border border-zinc-200 bg-white p-4 space-y-3 dark:border-zinc-800 dark:bg-zinc-900/60">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
            Stopwatch &amp; Laps
          </h3>
          <div className="font-mono text-4xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
            {fmtClock(Math.floor(swMs / 1000))}.{Math.floor((swMs % 1000) / 100)}
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setSwRunning((r) => !r)}
              className="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500"
            >
              {swRunning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {swRunning ? "Stop" : "Start"}
            </button>
            <button
              type="button"
              disabled={!swRunning}
              onClick={() => setLaps((prev) => [swMs, ...prev].slice(0, 8))}
              className="rounded-md border border-zinc-200 px-2.5 py-1.5 text-xs disabled:opacity-40 dark:border-zinc-800"
            >
              Lap
            </button>
            <button
              type="button"
              onClick={() => {
                setSwRunning(false);
                setSwMs(0);
                setLaps([]);
              }}
              className="rounded-md border border-zinc-200 px-2.5 py-1.5 text-xs dark:border-zinc-800"
            >
              Clear
            </button>
          </div>
          {laps.length > 0 && (
            <div className="flex flex-wrap gap-1.5 font-mono text-[11px] text-zinc-600 dark:text-zinc-400">
              {laps.map((ms, i) => (
                <span key={i} className="rounded bg-zinc-100 px-2 py-0.5 dark:bg-zinc-800">
                  #{laps.length - i}: {fmtClock(Math.floor(ms / 1000))}.{Math.floor((ms % 1000) / 100)}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* World Clocks */}
      <div className="rounded-lg border border-zinc-200 bg-white p-4 space-y-3 dark:border-zinc-800 dark:bg-zinc-900/60">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
          World Time Zones
        </h3>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {ZONES.map((z) => (
            <div key={z.tz} className="rounded-md border border-zinc-200 bg-zinc-50 p-2.5 dark:border-zinc-800 dark:bg-zinc-950">
              <div className="text-[11px] text-zinc-500">{z.label}</div>
              <div className="mt-0.5 font-mono text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                {now.toLocaleTimeString([], { timeZone: z.tz, hour: "2-digit", minute: "2-digit", second: "2-digit" })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

