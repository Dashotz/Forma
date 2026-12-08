import { Eye, Loader2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { getFileThumbnail } from "../../services/tauri";
import type { FileInfo, JobOptions } from "../../types/forma";

interface ImageEditLivePreviewProps {
  primaryFile?: FileInfo | null;
  options: JobOptions;
}

const ASPECT_RATIOS: Record<string, [number, number]> = {
  "1:1": [1, 1],
  "4:5": [4, 5],
  "16:9": [16, 9],
  "9:16": [9, 16],
};

export function ImageEditLivePreview({
  primaryFile,
  options,
}: ImageEditLivePreviewProps) {
  const [imgEl, setImgEl] = useState<HTMLImageElement | null>(null);
  const [loading, setLoading] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const filePath = primaryFile?.path ?? "";

  useEffect(() => {
    if (!filePath) {
      setImgEl(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    void getFileThumbnail(filePath, 900)
      .then((dataUrl) => {
        if (cancelled || !dataUrl) {
          if (!cancelled) setLoading(false);
          return;
        }
        const img = new Image();
        img.onload = () => {
          if (!cancelled) {
            setImgEl(img);
            setLoading(false);
          }
        };
        img.onerror = () => {
          if (!cancelled) setLoading(false);
        };
        img.src = dataUrl;
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [filePath]);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c || !imgEl) return;

    const edit = options.imageEdit ?? {};
    const rot = edit.rotateDegrees ?? 0;
    const swapped = rot === 90 || rot === 270;
    const rotW = swapped ? imgEl.height : imgEl.width;
    const rotH = swapped ? imgEl.width : imgEl.height;

    // Step 1: render rotated + flipped image onto an intermediate canvas
    const temp = document.createElement("canvas");
    temp.width = rotW;
    temp.height = rotH;
    const tctx = temp.getContext("2d");
    if (!tctx) return;

    tctx.save();
    tctx.translate(rotW / 2, rotH / 2);
    if (rot !== 0) tctx.rotate((rot * Math.PI) / 180);
    tctx.scale(edit.flipHorizontal ? -1 : 1, edit.flipVertical ? -1 : 1);
    tctx.drawImage(imgEl, -imgEl.width / 2, -imgEl.height / 2);
    tctx.restore();

    // Step 2: compute aspect crop matching crates/conversion-images/src/edit.rs
    let sx = 0;
    let sy = 0;
    let sw = rotW;
    let sh = rotH;
    const ratioPair = edit.cropAspect ? ASPECT_RATIOS[edit.cropAspect] : undefined;
    if (ratioPair) {
      const targetRatio = ratioPair[0] / ratioPair[1];
      const currentRatio = rotW / Math.max(1, rotH);
      if (currentRatio > targetRatio) {
        sw = Math.min(rotW, Math.max(1, Math.round(rotH * targetRatio)));
      } else {
        sh = Math.min(rotH, Math.max(1, Math.round(rotW / targetRatio)));
      }
      sx = Math.floor((rotW - sw) / 2);
      sy = Math.floor((rotH - sh) / 2);
    }

    c.width = sw;
    c.height = sh;
    const ctx = c.getContext("2d");
    if (!ctx) return;

    // Step 3: approximate Rust filters live via CSS Canvas filters
    const filters: string[] = [];
    if (edit.grayscale) filters.push("grayscale(100%)");
    if (edit.invert) filters.push("invert(100%)");
    if (edit.brightness) {
      const bPct = Math.max(10, Math.round(100 + edit.brightness));
      filters.push(`brightness(${bPct}%)`);
    }
    if (edit.contrast) {
      const cPct = Math.max(10, Math.round(100 + edit.contrast * 1.6));
      filters.push(`contrast(${cPct}%)`);
    }
    if (edit.blurSigma && edit.blurSigma > 0) {
      filters.push(`blur(${(edit.blurSigma * 0.7).toFixed(1)}px)`);
    }
    ctx.filter = filters.length > 0 ? filters.join(" ") : "none";
    ctx.clearRect(0, 0, sw, sh);
    ctx.drawImage(temp, sx, sy, sw, sh, 0, 0, sw, sh);
  }, [imgEl, options.imageEdit]);

  if (!primaryFile) return null;

  return (
    <div className="rounded-lg border border-zinc-200 bg-zinc-50/70 p-3 space-y-2 dark:border-zinc-800 dark:bg-zinc-950/60">
      <div className="flex items-center justify-between text-[11px] font-medium text-zinc-500">
        <span className="inline-flex items-center gap-1.5">
          <Eye className="h-3.5 w-3.5 text-indigo-500" />
          Live Preview (updates instantly before applying)
        </span>
        {primaryFile.width && primaryFile.height && (
          <span className="font-mono text-[10px]">
            {primaryFile.width}×{primaryFile.height}
          </span>
        )}
      </div>
      <div className="flex min-h-44 items-center justify-center rounded border border-zinc-200/80 bg-zinc-100/80 p-3 dark:border-zinc-800 dark:bg-zinc-900/70">
        {loading ? (
          <div className="flex items-center gap-2 text-xs text-zinc-500">
            <Loader2 className="h-4 w-4 animate-spin text-indigo-500" />
            <span>Loading preview...</span>
          </div>
        ) : imgEl ? (
          <canvas
            ref={canvasRef}
            className="max-h-72 max-w-full rounded border border-zinc-300 shadow-sm dark:border-zinc-700"
          />
        ) : (
          <span className="text-xs text-zinc-400">Preview unavailable for this image.</span>
        )}
      </div>
    </div>
  );
}

