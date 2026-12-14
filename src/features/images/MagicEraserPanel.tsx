import { Download, Eraser, RotateCcw, Undo2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { saveCapturedMedia } from "../../services/tauri";
import type { OutputArtifact } from "../../types/forma";
import { inpaintStrokes, type BrushStroke } from "./inpaint";

interface MagicEraserPanelProps {
  imgEl: HTMLImageElement | null;
  onSaved: (artifact: OutputArtifact) => void;
}

export function MagicEraserPanel({ imgEl, onSaved }: MagicEraserPanelProps) {
  const [strokes, setStrokes] = useState<BrushStroke[]>([]);
  const [activeStroke, setActiveStroke] = useState<BrushStroke | null>(null);
  const [brushPx, setBrushPx] = useState(26);
  const [busy, setBusy] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const renderToCanvas = useCallback(
    (canvas: HTMLCanvasElement, maxDim: number, showLiveMask: boolean) => {
      if (!imgEl) return;
      const scale = Math.min(1, maxDim / Math.max(imgEl.naturalWidth, imgEl.naturalHeight));
      const w = Math.max(1, Math.round(imgEl.naturalWidth * scale));
      const h = Math.max(1, Math.round(imgEl.naturalHeight * scale));
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) return;
      ctx.drawImage(imgEl, 0, 0, w, h);

      if (strokes.length > 0) {
        const imgData = ctx.getImageData(0, 0, w, h);
        inpaintStrokes(imgData.data, w, h, strokes);
        ctx.putImageData(imgData, 0, 0);
      }

      if (showLiveMask && activeStroke && activeStroke.points.length > 0) {
        ctx.save();
        ctx.strokeStyle = "rgba(244, 63, 94, 0.72)";
        ctx.fillStyle = "rgba(244, 63, 94, 0.72)";
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        const r = Math.max(2, activeStroke.radius * Math.max(w, h));
        ctx.lineWidth = r * 2;
        ctx.beginPath();
        activeStroke.points.forEach((pt, idx) => {
          const px = pt.x * w;
          const py = pt.y * h;
          if (idx === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        ctx.stroke();
        ctx.restore();
      }
    },
    [imgEl, strokes, activeStroke]
  );

  useEffect(() => {
    const c = canvasRef.current;
    if (!c || !imgEl) return;
    const previewDim = typeof window !== "undefined" && window.innerWidth < 768 ? 640 : 900;
    renderToCanvas(c, previewDim, true);
  }, [imgEl, renderToCanvas]);

  const toNorm = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
  };

  const exportFullRes = async () => {
    if (!imgEl) return;
    setBusy(true);
    try {
      const out = document.createElement("canvas");
      renderToCanvas(out, 2400, false);
      const blob = await new Promise<Blob | null>((res) => out.toBlob(res, "image/png"));
      if (!blob) return;
      const art = await saveCapturedMedia(
        new Uint8Array(await blob.arrayBuffer()),
        "png",
        "forma_erased",
        null
      );
      onSaved(art);
    } finally {
      setBusy(false);
    }
  };

  if (!imgEl) {
    return (
      <div className="rounded-lg border border-dashed border-zinc-300 bg-zinc-50/70 p-8 text-center text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-950/60">
        Choose an image above to paint over unwanted date stamps, corner logos, or blemishes offline.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <label className="flex items-center gap-2 text-zinc-600 dark:text-zinc-300">
          <Eraser className="h-3.5 w-3.5 text-rose-500" />
          <span>Brush: {brushPx}px</span>
          <input
            type="range"
            min={8}
            max={64}
            value={brushPx}
            onChange={(e) => setBrushPx(Number(e.target.value))}
            className="w-28 accent-rose-500"
          />
        </label>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={strokes.length === 0}
            onClick={() => setStrokes((s) => s.slice(0, -1))}
            className="inline-flex items-center gap-1 rounded border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-700 disabled:opacity-40 dark:border-zinc-700 dark:text-zinc-300"
          >
            <Undo2 className="h-3.5 w-3.5" /> Undo
          </button>
          <button
            type="button"
            disabled={strokes.length === 0}
            onClick={() => setStrokes([])}
            className="inline-flex items-center gap-1 rounded border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-700 disabled:opacity-40 dark:border-zinc-700 dark:text-zinc-300"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Clear
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void exportFullRes()}
            className="inline-flex items-center gap-1 rounded bg-indigo-600 px-3 py-1 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            {busy ? "Saving..." : "Save PNG"}
          </button>
        </div>
      </div>

      <div className="flex justify-center rounded-lg border border-zinc-200 bg-zinc-100/80 p-3 dark:border-zinc-800 dark:bg-zinc-950">
        <canvas
          ref={canvasRef}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            const pt = toNorm(e);
            const rect = e.currentTarget.getBoundingClientRect();
            const normRadius = (brushPx * 0.5) / Math.max(rect.width, rect.height, 1);
            setActiveStroke({ points: [pt], radius: normRadius });
          }}
          onPointerMove={(e) => {
            if (!activeStroke) return;
            const pt = toNorm(e);
            setActiveStroke((prev) =>
              prev ? { ...prev, points: [...prev.points, pt] } : null
            );
          }}
          onPointerUp={() => {
            if (activeStroke) {
              setStrokes((prev) => [...prev, activeStroke]);
              setActiveStroke(null);
            }
          }}
          onPointerCancel={() => setActiveStroke(null)}
          className="max-h-[28rem] max-w-full cursor-crosshair touch-none select-none rounded shadow-sm"
        />
      </div>
    </div>
  );
}

