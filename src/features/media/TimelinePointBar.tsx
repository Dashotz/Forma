import { useRef, useState } from "react";

interface TimelinePointBarProps {
  durationSecs: number;
  valueSecs: number;
  label?: string;
  onChange: (sec: number) => void;
}

function fmtTime(sec: number): string {
  const s = Math.max(0, sec);
  const m = Math.floor(s / 60);
  const rem = s - m * 60;
  return `${m}:${rem < 10 ? "0" : ""}${rem.toFixed(1)}`;
}

export function TimelinePointBar({
  durationSecs,
  valueSecs,
  label = "Drag marker to pick frame timestamp",
  onChange,
}: TimelinePointBarProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [dragging, setDragging] = useState(false);

  const dur = Math.max(0.1, durationSecs);
  const clamped = Math.max(0, Math.min(dur, valueSecs));
  const pct = (clamped / dur) * 100;
  const ticks = [0, 0.25, 0.5, 0.75, 1];

  const clientXToSec = (clientX: number): number => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return 0;
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    return Math.round(ratio * dur * 10) / 10;
  };

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span className="font-medium text-zinc-600 dark:text-zinc-400">{label}</span>
        <span className="font-mono text-zinc-700 dark:text-zinc-300">
          {fmtTime(clamped)} / {fmtTime(dur)}
        </span>
      </div>

      <div
        ref={trackRef}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          setDragging(true);
          onChange(clientXToSec(e.clientX));
        }}
        onPointerMove={(e) => {
          if (!dragging) return;
          onChange(clientXToSec(e.clientX));
        }}
        onPointerUp={() => setDragging(false)}
        onPointerCancel={() => setDragging(false)}
        className="relative h-14 w-full cursor-ew-resize select-none touch-none overflow-hidden rounded-lg border border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950"
      >
        <div className="pointer-events-none flex h-full w-full flex-col justify-between px-1.5 py-1.5">
          <div className="flex h-6 w-full items-center gap-1">
            {Array.from({ length: 16 }).map((_, i) => (
              <div
                key={i}
                className="h-full flex-1 rounded-xs bg-zinc-200/80 dark:bg-zinc-800/80"
              />
            ))}
          </div>
          <div className="flex justify-between font-mono text-[9px] text-zinc-400 dark:text-zinc-500">
            {ticks.map((t) => (
              <span key={t}>{fmtTime(dur * t)}</span>
            ))}
          </div>
        </div>

        <div
          style={{ width: `${pct}%` }}
          className="pointer-events-none absolute inset-y-0 left-0 bg-indigo-500/15"
        />

        <div
          style={{ left: `${pct}%` }}
          className="pointer-events-none absolute inset-y-0 -ml-2 flex w-4 items-center justify-center"
        >
          <div className="h-full w-1 bg-indigo-500" />
          <div className="absolute h-6 w-3.5 rounded-sm border border-white bg-indigo-600 shadow" />
        </div>
      </div>
    </div>
  );
}

