import { useEffect, useRef, useState } from "react";

interface AudioWaveformCanvasProps {
  peaks: number[];
  durationSecs: number;
}

function formatTime(secs: number): string {
  const safe = Math.max(0, secs);
  const mins = Math.floor(safe / 60);
  const rem = safe - mins * 60;
  return `${mins}:${rem.toFixed(1).padStart(4, "0")}`;
}

export function AudioWaveformCanvas({
  peaks,
  durationSecs,
}: AudioWaveformCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || peaks.length === 0) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth || 600;
    const h = canvas.clientHeight || 112;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.scale(dpr, dpr);

    ctx.clearRect(0, 0, w, h);

    // Center axis line
    ctx.strokeStyle = "rgba(161, 161, 170, 0.25)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();

    const step = w / peaks.length;
    const barW = Math.max(1.5, step * 0.68);
    const maxAmp = (h - 14) / 2;

    peaks.forEach((peak, idx) => {
      const amp = Math.max(2, Math.min(1, peak) * maxAmp);
      const x = idx * step + (step - barW) / 2;
      const y = h / 2 - amp;
      ctx.fillStyle =
        hoverIdx === idx ? "#4f46e5" : "rgba(99, 102, 241, 0.72)";
      ctx.fillRect(x, y, barW, amp * 2);
    });
  }, [peaks, hoverIdx]);

  const hoverTime =
    hoverIdx !== null && peaks.length > 0
      ? (hoverIdx / peaks.length) * durationSecs
      : null;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400">
        <span>Waveform ({peaks.length} buckets)</span>
        <span className="tabular-nums">
          {hoverTime !== null
            ? `Cursor: ${formatTime(hoverTime)} / ${formatTime(durationSecs)}`
            : `Duration: ${formatTime(durationSecs)}`}
        </span>
      </div>
      <div className="overflow-hidden rounded-lg border border-zinc-200 bg-zinc-50/80 p-2 dark:border-zinc-800 dark:bg-zinc-950">
        <canvas
          ref={canvasRef}
          className="h-28 w-full cursor-crosshair block"
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const rel = Math.max(
              0,
              Math.min(0.999, (e.clientX - rect.left) / Math.max(1, rect.width))
            );
            setHoverIdx(Math.floor(rel * peaks.length));
          }}
          onMouseLeave={() => setHoverIdx(null)}
        />
      </div>
    </div>
  );
}

