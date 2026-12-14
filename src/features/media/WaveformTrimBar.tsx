import { RotateCcw } from "lucide-react";
import { useRef, useState } from "react";

interface WaveformTrimBarProps {
  peaks?: number[];
  durationSecs: number;
  trimStartSecs?: number;
  trimEndSecs?: number;
  variant?: "audio" | "video";
  label?: string;
  onChangeTrim: (start: number | undefined, end: number | undefined) => void;
  onScrub?: (sec: number) => void;
}

type DragMode = "start" | "end" | "range" | null;

function fmtTime(sec: number): string {
  const s = Math.max(0, sec);
  const m = Math.floor(s / 60);
  const rem = s - m * 60;
  return `${m}:${rem < 10 ? "0" : ""}${rem.toFixed(1)}`;
}

export function WaveformTrimBar({
  peaks = [],
  durationSecs,
  trimStartSecs,
  trimEndSecs,
  variant = "audio",
  label,
  onChangeTrim,
  onScrub,
}: WaveformTrimBarProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [dragMode, setDragMode] = useState<DragMode>(null);
  const anchorSecRef = useRef<number>(0);

  const dur = Math.max(0.1, durationSecs);
  const start = Math.max(0, Math.min(dur, trimStartSecs ?? 0));
  const end = Math.max(start + 0.1, Math.min(dur, trimEndSecs ?? dur));
  const startPct = (start / dur) * 100;
  const endPct = (end / dur) * 100;
  const isTrimmed = start > 0.05 || end < dur - 0.05;

  const clientXToSec = (clientX: number): number => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return 0;
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    return Math.round(ratio * dur * 10) / 10;
  };

  const applyTime = (mode: DragMode, sec: number) => {
    if (mode === "start") {
      const nextStart = Math.max(0, Math.min(end - 0.1, sec));
      onChangeTrim(nextStart <= 0.05 ? undefined : nextStart, end >= dur - 0.05 ? undefined : end);
      onScrub?.(nextStart);
    } else if (mode === "end") {
      const nextEnd = Math.min(dur, Math.max(start + 0.1, sec));
      onChangeTrim(start <= 0.05 ? undefined : start, nextEnd >= dur - 0.05 ? undefined : nextEnd);
      onScrub?.(nextEnd);
    } else if (mode === "range") {
      const a = anchorSecRef.current;
      const lo = Math.max(0, Math.min(a, sec));
      const hi = Math.min(dur, Math.max(a, sec));
      if (hi - lo >= 0.1) {
        onChangeTrim(lo <= 0.05 ? undefined : lo, hi >= dur - 0.05 ? undefined : hi);
        onScrub?.(sec);
      }
    }
  };

  const bars = peaks.length > 0 ? peaks : Array.from({ length: 64 }, () => 0.25);
  const ticks = [0, 0.25, 0.5, 0.75, 1];

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span className="font-medium text-zinc-600 dark:text-zinc-400">
          {label ?? (variant === "video" ? "Drag markers to trim video" : "Drag markers or highlight waveform to trim")}
        </span>
        <div className="flex items-center gap-2 font-mono text-zinc-700 dark:text-zinc-300">
          <span>
            {fmtTime(start)} → {fmtTime(end)} ({(end - start).toFixed(1)}s)
          </span>
          {isTrimmed && (
            <button
              type="button"
              onClick={() => onChangeTrim(undefined, undefined)}
              className="inline-flex items-center gap-1 rounded border border-zinc-200 px-1.5 py-0.5 text-[10px] font-sans font-medium text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              <RotateCcw className="h-2.5 w-2.5" />
              Reset
            </button>
          )}
        </div>
      </div>

      <div
        ref={trackRef}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          const sec = clientXToSec(e.clientX);
          const nearStart = Math.abs(sec - start) <= dur * 0.065;
          const nearEnd = Math.abs(sec - end) <= dur * 0.065;
          if (nearStart) {
            setDragMode("start");
            applyTime("start", sec);
          } else if (nearEnd) {
            setDragMode("end");
            applyTime("end", sec);
          } else {
            anchorSecRef.current = sec;
            setDragMode("range");
          }
        }}
        onPointerMove={(e) => {
          if (!dragMode) return;
          applyTime(dragMode, clientXToSec(e.clientX));
        }}
        onPointerUp={() => setDragMode(null)}
        onPointerCancel={() => setDragMode(null)}
        className={`relative w-full cursor-crosshair select-none touch-none overflow-hidden rounded-lg border border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950 ${
          variant === "video" ? "h-16" : "h-20"
        }`}
      >
        {variant === "video" ? (
          <div className="pointer-events-none flex h-full w-full flex-col justify-between px-1.5 py-1.5">
            <div className="flex h-7 w-full items-center gap-1">
              {Array.from({ length: 16 }).map((_, i) => {
                const segPct = ((i + 0.5) / 16) * 100;
                const inside = segPct >= startPct && segPct <= endPct;
                return (
                  <div
                    key={i}
                    className={`h-full flex-1 rounded-xs transition-colors duration-75 ${
                      inside
                        ? "bg-indigo-500/35 border border-indigo-400/50 dark:bg-indigo-500/30"
                        : "bg-zinc-200/80 dark:bg-zinc-800/80"
                    }`}
                  />
                );
              })}
            </div>
            <div className="flex justify-between font-mono text-[9px] text-zinc-400 dark:text-zinc-500">
              {ticks.map((t) => (
                <span key={t}>{fmtTime(dur * t)}</span>
              ))}
            </div>
          </div>
        ) : (
          <div className="pointer-events-none flex h-full w-full items-center gap-[1px] px-1">
            {bars.map((pk, i) => {
              const barPct = ((i + 0.5) / bars.length) * 100;
              const inside = barPct >= startPct && barPct <= endPct;
              const hPct = Math.max(10, Math.min(92, Math.round(pk * 92)));
              return (
                <div
                  key={i}
                  style={{ height: `${hPct}%` }}
                  className={`flex-1 rounded-full transition-colors duration-75 ${
                    inside
                      ? "bg-indigo-500 dark:bg-indigo-400"
                      : "bg-zinc-300 dark:bg-zinc-700/70"
                  }`}
                />
              );
            })}
          </div>
        )}

        {/* Excluded left & right shaded regions */}
        <div
          style={{ width: `${startPct}%` }}
          className="pointer-events-none absolute inset-y-0 left-0 bg-zinc-950/30 dark:bg-black/55"
        />
        <div
          style={{ width: `${100 - endPct}%` }}
          className="pointer-events-none absolute inset-y-0 right-0 bg-zinc-950/30 dark:bg-black/55"
        />

        {/* Active selection top/bottom highlight borders */}
        <div
          style={{ left: `${startPct}%`, width: `${Math.max(0, endPct - startPct)}%` }}
          className="pointer-events-none absolute inset-y-0 border-y-2 border-indigo-500 bg-indigo-500/10"
        />

        {/* Left (Start) draggable handle */}
        <div
          style={{ left: `${startPct}%` }}
          onPointerDown={(e) => {
            e.stopPropagation();
            trackRef.current?.setPointerCapture(e.pointerId);
            setDragMode("start");
          }}
          className="absolute inset-y-0 -ml-3.5 flex w-7 cursor-ew-resize items-center justify-center"
          title="Drag to set trim start"
        >
          <div className="h-full w-1 bg-indigo-500" />
          <div className="absolute h-7 w-3.5 rounded-sm border border-white bg-indigo-600 shadow" />
        </div>

        {/* Right (End) draggable handle */}
        <div
          style={{ left: `${endPct}%` }}
          onPointerDown={(e) => {
            e.stopPropagation();
            trackRef.current?.setPointerCapture(e.pointerId);
            setDragMode("end");
          }}
          className="absolute inset-y-0 -ml-3.5 flex w-7 cursor-ew-resize items-center justify-center"
          title="Drag to set trim end"
        >
          <div className="h-full w-1 bg-indigo-500" />
          <div className="absolute h-7 w-3.5 rounded-sm border border-white bg-indigo-600 shadow" />
        </div>
      </div>
    </div>
  );
}

