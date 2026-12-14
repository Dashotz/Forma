import { RotateCcw } from "lucide-react";
import { useRef, useState } from "react";

interface PageRangeBarProps {
  pageCount?: number | null;
  value: string;
  label?: string;
  placeholder?: string;
  onChange: (next: string) => void;
}

type DragMode = "start" | "end" | "range" | null;

function parseSimpleRange(raw: string, total: number): [number, number] {
  const trimmed = raw.trim();
  if (!trimmed) return [1, total];
  const single = /^(\d+)$/.exec(trimmed);
  if (single) {
    const p = Math.max(1, Math.min(total, Number(single[1])));
    return [p, p];
  }
  const span = /^(\d+)\s*-\s*(\d+)$/.exec(trimmed);
  if (span) {
    const a = Math.max(1, Math.min(total, Number(span[1])));
    const b = Math.max(1, Math.min(total, Number(span[2])));
    return a <= b ? [a, b] : [b, a];
  }
  return [1, total];
}

function formatRange(start: number, end: number, total: number): string {
  if (start <= 1 && end >= total) return "";
  return start === end ? `${start}` : `${start}-${end}`;
}

export function PageRangeBar({
  pageCount,
  value,
  label = "Pages (optional)",
  placeholder = "All pages (e.g. 1-3, 5)",
  onChange,
}: PageRangeBarProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [dragMode, setDragMode] = useState<DragMode>(null);
  const anchorPageRef = useRef<number>(1);
  const total = pageCount && pageCount > 1 ? pageCount : 0;

  if (total <= 1) {
    return (
      <div>
        <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
          {label}
        </label>
        <input
          type="text"
          placeholder={placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-full rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-indigo-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100"
        />
      </div>
    );
  }

  const [start, end] = parseSimpleRange(value, total);
  const isCustomMulti = value.trim().includes(",");
  const isFiltered = start > 1 || end < total || isCustomMulti;
  const startPct = ((start - 1) / total) * 100;
  const endPct = (end / total) * 100;
  const segCount = Math.min(total, 24);

  const clientXToPage = (clientX: number): number => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return 1;
    const ratio = Math.max(0, Math.min(0.9999, (clientX - rect.left) / rect.width));
    return Math.max(1, Math.min(total, Math.floor(ratio * total) + 1));
  };

  const applyPage = (mode: DragMode, page: number) => {
    if (mode === "start") {
      onChange(formatRange(Math.min(page, end), end, total));
    } else if (mode === "end") {
      onChange(formatRange(start, Math.max(page, start), total));
    } else if (mode === "range") {
      const a = anchorPageRef.current;
      onChange(formatRange(Math.min(a, page), Math.max(a, page), total));
    }
  };

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span className="font-medium text-zinc-700 dark:text-zinc-300">
          {label}
        </span>
        <div className="flex items-center gap-2 font-mono text-zinc-600 dark:text-zinc-300">
          <span>
            {isCustomMulti
              ? `Custom: ${value}`
              : start === 1 && end === total
                ? `All ${total} pages`
                : start === end
                  ? `Page ${start} of ${total}`
                  : `Pages ${start}–${end} of ${total}`}
          </span>
          {isFiltered && (
            <button
              type="button"
              onClick={() => onChange("")}
              className="inline-flex items-center gap-1 rounded border border-zinc-200 px-1.5 py-0.5 text-[10px] font-sans font-medium text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              <RotateCcw className="h-2.5 w-2.5" />
              All
            </button>
          )}
        </div>
      </div>

      <div
        ref={trackRef}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          const p = clientXToPage(e.clientX);
          if (Math.abs(p - start) <= Math.max(0, Math.floor(total * 0.06))) {
            setDragMode("start");
            applyPage("start", p);
          } else if (Math.abs(p - end) <= Math.max(0, Math.floor(total * 0.06))) {
            setDragMode("end");
            applyPage("end", p);
          } else {
            anchorPageRef.current = p;
            setDragMode("range");
            applyPage("range", p);
          }
        }}
        onPointerMove={(e) => {
          if (!dragMode) return;
          applyPage(dragMode, clientXToPage(e.clientX));
        }}
        onPointerUp={() => setDragMode(null)}
        onPointerCancel={() => setDragMode(null)}
        className="relative h-12 w-full cursor-crosshair select-none touch-none overflow-hidden rounded-lg border border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950"
      >
        <div className="pointer-events-none flex h-full w-full items-center gap-0.5 px-1.5 py-2">
          {Array.from({ length: segCount }).map((_, i) => {
            const p = Math.round(((i + 0.5) / segCount) * total);
            const inside = !isCustomMulti && p >= start && p <= end;
            return (
              <div
                key={i}
                className={`flex h-full flex-1 items-center justify-center rounded-xs text-[9px] font-mono transition-colors duration-75 ${
                  inside
                    ? "bg-indigo-500/25 text-indigo-700 border border-indigo-400/50 dark:bg-indigo-500/30 dark:text-indigo-200"
                    : "bg-zinc-200/70 text-zinc-400 dark:bg-zinc-800/80 dark:text-zinc-500"
                }`}
              >
                {segCount <= 12 ? i + 1 : ""}
              </div>
            );
          })}
        </div>

        {!isCustomMulti && (
          <>
            <div
              style={{ left: `${startPct}%`, width: `${Math.max(0, endPct - startPct)}%` }}
              className="pointer-events-none absolute inset-y-0 border-y-2 border-indigo-500 bg-indigo-500/10"
            />
            <div
              style={{ left: `${startPct}%` }}
              onPointerDown={(e) => {
                e.stopPropagation();
                trackRef.current?.setPointerCapture(e.pointerId);
                setDragMode("start");
              }}
              className="absolute inset-y-0 -ml-3.5 flex w-7 cursor-ew-resize items-center justify-center"
              title="Drag to set start page"
            >
              <div className="h-full w-1 bg-indigo-500" />
              <div className="absolute h-6 w-3 rounded-sm border border-white bg-indigo-600 shadow" />
            </div>
            <div
              style={{ left: `${endPct}%` }}
              onPointerDown={(e) => {
                e.stopPropagation();
                trackRef.current?.setPointerCapture(e.pointerId);
                setDragMode("end");
              }}
              className="absolute inset-y-0 -ml-3.5 flex w-7 cursor-ew-resize items-center justify-center"
              title="Drag to set end page"
            >
              <div className="h-full w-1 bg-indigo-500" />
              <div className="absolute h-6 w-3 rounded-sm border border-white bg-indigo-600 shadow" />
            </div>
          </>
        )}
      </div>

      <input
        type="text"
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-md border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-mono text-zinc-700 placeholder:text-zinc-400 focus:border-indigo-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300"
      />
    </div>
  );
}

