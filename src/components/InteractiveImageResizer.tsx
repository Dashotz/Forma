import { useEffect, useRef, useState } from "react";
import { RotateCcw } from "lucide-react";
import { getFileThumbnail } from "../services/tauri";

interface InteractiveImageResizerProps {
  path: string;
  name: string;
  origWidth: number;
  origHeight: number;
  targetWidth?: number;
  targetHeight?: number;
  maintainAspectRatio: boolean;
  onChangeDimensions: (width: number, height: number) => void;
}

type DragEdge = "left" | "right" | "top" | "bottom" | "corner";

const MAX_STAGE_W = 460;
const MAX_STAGE_H = 260;

export function InteractiveImageResizer({
  path,
  name,
  origWidth,
  origHeight,
  targetWidth,
  targetHeight,
  maintainAspectRatio,
  onChangeDimensions,
}: InteractiveImageResizerProps) {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [activeEdge, setActiveEdge] = useState<DragEdge | null>(null);

  const safeOrigW = Math.max(1, origWidth);
  const safeOrigH = Math.max(1, origHeight);
  const aspect = safeOrigW / safeOrigH;

  // Resolve effective target pixel dimensions
  let curW = targetWidth ?? safeOrigW;
  let curH = targetHeight ?? safeOrigH;
  if (targetWidth && !targetHeight) {
    curH = Math.max(1, Math.round(targetWidth / aspect));
  } else if (!targetWidth && targetHeight) {
    curW = Math.max(1, Math.round(targetHeight * aspect));
  }

  useEffect(() => {
    let active = true;
    void getFileThumbnail(path, 640).then((url) => {
      if (active) setPreviewUrl(url);
    });
    return () => {
      active = false;
    };
  }, [path]);

  // Base display scale maps the original image (or current upscaled size) into the stage cleanly
  const referenceW = Math.max(safeOrigW, curW);
  const referenceH = Math.max(safeOrigH, curH);
  const baseScale = Math.min(
    MAX_STAGE_W / referenceW,
    MAX_STAGE_H / referenceH,
    1
  );

  const displayW = Math.max(32, Math.round(curW * baseScale));
  const displayH = Math.max(32, Math.round(curH * baseScale));

  const dragRef = useRef<{
    edge: DragEdge;
    startX: number;
    startY: number;
    startW: number;
    startH: number;
    pxPerDisplayPx: number;
  } | null>(null);

  const startDrag = (edge: DragEdge) => (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setActiveEdge(edge);
    dragRef.current = {
      edge,
      startX: e.clientX,
      startY: e.clientY,
      startW: curW,
      startH: curH,
      pxPerDisplayPx: 1 / Math.max(baseScale, 0.01),
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;

    const dx = (e.clientX - drag.startX) * drag.pxPerDisplayPx;
    const dy = (e.clientY - drag.startY) * drag.pxPerDisplayPx;
    const maxDim = Math.min(25000, Math.max(safeOrigW, safeOrigH) * 4);

    let nextW = drag.startW;
    let nextH = drag.startH;

    if (drag.edge === "right" || drag.edge === "left") {
      const signedDx = drag.edge === "left" ? -dx * 2 : dx * 2;
      nextW = Math.round(Math.min(maxDim, Math.max(16, drag.startW + signedDx)));
      if (maintainAspectRatio) {
        nextH = Math.max(16, Math.round(nextW / aspect));
      }
    } else if (drag.edge === "bottom" || drag.edge === "top") {
      const signedDy = drag.edge === "top" ? -dy * 2 : dy * 2;
      nextH = Math.round(Math.min(maxDim, Math.max(16, drag.startH + signedDy)));
      if (maintainAspectRatio) {
        nextW = Math.max(16, Math.round(nextH * aspect));
      }
    } else {
      // Corner drag (image is centered in stage, so delta expands symmetrically)
      const rawW = Math.min(maxDim, Math.max(16, drag.startW + dx * 2));
      const rawH = Math.min(maxDim, Math.max(16, drag.startH + dy * 2));
      if (maintainAspectRatio) {
        const scaleW = rawW / drag.startW;
        const scaleH = rawH / drag.startH;
        const avgScale = (scaleW + scaleH) / 2;
        nextW = Math.round(Math.min(maxDim, Math.max(16, drag.startW * avgScale)));
        nextH = Math.max(16, Math.round(nextW / aspect));
      } else {
        nextW = Math.round(rawW);
        nextH = Math.round(rawH);
      }
    }

    onChangeDimensions(nextW, nextH);
  };

  const endDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      dragRef.current = null;
      setActiveEdge(null);
    }
  };

  const pctW = Math.round((curW / safeOrigW) * 100);
  const pctH = Math.round((curH / safeOrigH) * 100);

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
          Drag edges or corner to resize
        </span>
        <div className="flex items-center gap-1">
          {[25, 50, 75, 100].map((pct) => (
            <button
              key={pct}
              type="button"
              onClick={() =>
                onChangeDimensions(
                  Math.max(16, Math.round((safeOrigW * pct) / 100)),
                  Math.max(16, Math.round((safeOrigH * pct) / 100))
                )
              }
              className={`rounded border px-2 py-0.5 text-[11px] font-medium transition-colors duration-150 ${
                pctW === pct && pctH === pct
                  ? "border-indigo-500 bg-indigo-50 text-indigo-700 dark:border-indigo-400/70 dark:bg-indigo-500/15 dark:text-indigo-300"
                  : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800"
              }`}
            >
              {pct}%
            </button>
          ))}
          <button
            type="button"
            onClick={() => onChangeDimensions(safeOrigW, safeOrigH)}
            title="Reset to original size"
            className="inline-flex h-6 w-6 items-center justify-center rounded border border-zinc-200 bg-white text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800"
          >
            <RotateCcw className="h-3 w-3" strokeWidth={1.75} />
          </button>
        </div>
      </div>

      {/* Interactive visual stage */}
      <div className="flex min-h-[220px] items-center justify-center overflow-hidden rounded-lg border border-zinc-200/90 bg-zinc-100/80 p-5 select-none dark:border-zinc-800 dark:bg-zinc-950/80">
        <div
          className="relative shrink-0 rounded-xs border-2 border-indigo-500/90 bg-white shadow-sm dark:bg-zinc-900"
          style={{ width: `${displayW}px`, height: `${displayH}px` }}
        >
          {previewUrl ? (
            <img
              src={previewUrl}
              alt={name}
              draggable={false}
              className="h-full w-full pointer-events-none select-none object-fill"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-[11px] text-zinc-400">
              Loading preview...
            </div>
          )}

          {/* Left edge handle (width) */}
          <div
            role="slider"
            aria-label="Drag left edge to resize width"
            aria-valuenow={curW}
            onPointerDown={startDrag("left")}
            onPointerMove={handlePointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            className="group absolute -left-2.5 top-2 bottom-2 flex w-5 cursor-ew-resize items-center justify-center touch-none"
          >
            <div
              className={`h-8 w-1.5 rounded-full transition-colors duration-150 ${
                activeEdge === "left"
                  ? "bg-indigo-600 scale-y-110"
                  : "bg-indigo-500/80 group-hover:bg-indigo-600"
              }`}
            />
          </div>

          {/* Top edge handle (height) */}
          <div
            role="slider"
            aria-label="Drag top edge to resize height"
            aria-valuenow={curH}
            onPointerDown={startDrag("top")}
            onPointerMove={handlePointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            className="group absolute -top-2.5 left-2 right-2 flex h-5 cursor-ns-resize items-center justify-center touch-none"
          >
            <div
              className={`h-1.5 w-8 rounded-full transition-colors duration-150 ${
                activeEdge === "top"
                  ? "bg-indigo-600 scale-x-110"
                  : "bg-indigo-500/80 group-hover:bg-indigo-600"
              }`}
            />
          </div>

          {/* Right edge handle (width) */}
          <div
            role="slider"
            aria-label="Drag right edge to resize width"
            aria-valuenow={curW}
            onPointerDown={startDrag("right")}
            onPointerMove={handlePointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            className="group absolute -right-2.5 top-2 bottom-2 flex w-5 cursor-ew-resize items-center justify-center touch-none"
          >
            <div
              className={`h-8 w-1.5 rounded-full transition-colors duration-150 ${
                activeEdge === "right"
                  ? "bg-indigo-600 scale-y-110"
                  : "bg-indigo-500/80 group-hover:bg-indigo-600"
              }`}
            />
          </div>

          {/* Bottom edge handle (height) */}
          <div
            role="slider"
            aria-label="Drag bottom edge to resize height"
            aria-valuenow={curH}
            onPointerDown={startDrag("bottom")}
            onPointerMove={handlePointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            className="group absolute -bottom-2.5 left-2 right-2 flex h-5 cursor-ns-resize items-center justify-center touch-none"
          >
            <div
              className={`h-1.5 w-8 rounded-full transition-colors duration-150 ${
                activeEdge === "bottom"
                  ? "bg-indigo-600 scale-x-110"
                  : "bg-indigo-500/80 group-hover:bg-indigo-600"
              }`}
            />
          </div>

          {/* Bottom-right corner handle (width + height) */}
          <div
            role="slider"
            aria-label="Drag corner to resize image"
            aria-valuenow={curW}
            onPointerDown={startDrag("corner")}
            onPointerMove={handlePointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            className="absolute -right-2.5 -bottom-2.5 flex h-5 w-5 cursor-nwse-resize items-center justify-center touch-none"
          >
            <div
              className={`h-3.5 w-3.5 rounded-full border-2 border-white shadow-sm transition-transform duration-150 dark:border-zinc-900 ${
                activeEdge === "corner"
                  ? "scale-125 bg-indigo-600"
                  : "bg-indigo-500 hover:scale-110"
              }`}
            />
          </div>
        </div>
      </div>

      {/* Live readout */}
      <div className="flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400">
        <span>
          Original: <span className="font-mono">{safeOrigW}×{safeOrigH} px</span>
        </span>
        <span>
          New:{" "}
          <span className="font-mono font-semibold text-indigo-600 dark:text-indigo-400">
            {curW}×{curH} px
          </span>{" "}
          ({pctW === pctH ? `${pctW}%` : `${pctW}% × ${pctH}%`})
        </span>
      </div>
    </div>
  );
}
