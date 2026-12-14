import { Eye, Loader2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { PinchZoomViewport } from "../../components/PinchZoomViewport";
import { getFileThumbnail, getPdfPageThumbnail } from "../../services/tauri";
import type { FileInfo, JobOptions, ToolId } from "../../types/forma";

interface PdfLivePreviewProps {
  tool: ToolId;
  primaryFile?: FileInfo | null;
  options: JobOptions;
}

export function PdfLivePreview({
  tool,
  primaryFile,
  options,
}: PdfLivePreviewProps) {
  const [pageImg, setPageImg] = useState<HTMLImageElement | null>(null);
  const [wmImg, setWmImg] = useState<HTMLImageElement | null>(null);
  const [loading, setLoading] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const filePath = primaryFile?.path ?? "";
  const wmImgPath = tool === "pdf-watermark" ? (options.watermarkImagePath ?? "") : "";

  useEffect(() => {
    if (!filePath) {
      setPageImg(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    const previewDim = typeof window !== "undefined" && window.innerWidth < 768 ? 640 : 900;
    void getPdfPageThumbnail(filePath, 1, previewDim)
      .then((dataUrl) => {
        if (cancelled || !dataUrl) {
          if (!cancelled) setLoading(false);
          return;
        }
        const img = new Image();
        img.onload = () => {
          if (!cancelled) {
            setPageImg(img);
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
    if (!wmImgPath) {
      setWmImg(null);
      return;
    }
    let cancelled = false;
    void getFileThumbnail(wmImgPath, 600)
      .then((dataUrl) => {
        if (cancelled || !dataUrl) return;
        const img = new Image();
        img.onload = () => {
          if (!cancelled) setWmImg(img);
        };
        img.src = dataUrl;
      })
      .catch(() => {
        if (!cancelled) setWmImg(null);
      });
    return () => {
      cancelled = true;
    };
  }, [wmImgPath]);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c || !pageImg) return;

    const rot = tool === "pdf-rotate" ? (options.rotationDegrees ?? 90) % 360 : 0;
    const swapped = rot === 90 || rot === 270;
    const w = swapped ? pageImg.height : pageImg.width;
    const h = swapped ? pageImg.width : pageImg.height;
    c.width = w;
    c.height = h;

    const ctx = c.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);

    // Base page (rotated live for pdf-rotate)
    ctx.save();
    ctx.translate(w / 2, h / 2);
    if (rot !== 0) ctx.rotate((rot * Math.PI) / 180);
    ctx.drawImage(pageImg, -pageImg.width / 2, -pageImg.height / 2);
    ctx.restore();

    // Scale factor from PDF points (~595pt width) to preview pixels
    const ptScale = w / 595.28;

    if (tool === "pdf-watermark") {
      const opacity = Math.max(0.05, Math.min(0.9, options.watermarkOpacity ?? 0.25));
      const pos = options.watermarkPosition ?? "center";
      ctx.save();
      ctx.globalAlpha = opacity;

      if (wmImgPath && wmImg) {
        const ratio = wmImg.height / Math.max(1, wmImg.width);
        let dw: number;
        let dh: number;
        let tx: number;
        let ty: number;
        if (pos === "center") {
          dw = Math.min(w * 0.45, (h * 0.45) / Math.max(0.1, ratio));
          dh = dw * ratio;
          tx = (w - dw) / 2;
          ty = (h - dh) / 2;
        } else if (pos === "top-right") {
          dw = Math.max(48 * ptScale, Math.min(180 * ptScale, w * 0.22));
          dh = dw * ratio;
          tx = Math.max(16 * ptScale, w - dw - 24 * ptScale);
          ty = 24 * ptScale;
        } else {
          dw = Math.max(48 * ptScale, Math.min(200 * ptScale, w * 0.24));
          dh = dw * ratio;
          tx = (w - dw) / 2;
          ty = h - dh - 22 * ptScale;
        }
        ctx.drawImage(wmImg, tx, ty, dw, dh);
      } else {
        const text = (options.watermarkText ?? "").trim();
        if (text) {
          const rawPt = Math.max(10, Math.min(120, options.watermarkFontSize ?? 48));
          const fontPx = (pos === "center" ? rawPt : Math.min(rawPt, 28)) * ptScale;
          ctx.fillStyle = "rgb(89, 89, 89)";
          ctx.font = `700 ${fontPx}px Helvetica, Arial, sans-serif`;
          ctx.textBaseline = "alphabetic";
          if (pos === "center") {
            ctx.translate(w / 2, h / 2);
            ctx.rotate(-Math.PI / 4);
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(text, 0, 0);
          } else if (pos === "top-right") {
            ctx.textAlign = "right";
            ctx.fillText(text, w - 28 * ptScale, 24 * ptScale + fontPx);
          } else {
            ctx.textAlign = "center";
            ctx.fillText(text, w / 2, h - 24 * ptScale);
          }
        }
      }
      ctx.restore();
    }

    if (tool === "pdf-page-numbers") {
      const pos = options.pageNumberPosition ?? "bottom-center";
      const fmt = options.pageNumberFormat ?? "page-x-of-y";
      const startNum = options.startNumber ?? 1;
      const totalPages = primaryFile?.pageCount ?? 1;
      const displayTotal = startNum + Math.max(0, totalPages - 1);
      const label =
        fmt === "number-only"
          ? `${startNum}`
          : fmt === "x-slash-y"
            ? `${startNum} / ${displayTotal}`
            : `Page ${startNum} of ${displayTotal}`;

      const fontPx = 10.5 * ptScale;
      ctx.save();
      ctx.fillStyle = "rgb(64, 64, 64)";
      ctx.font = `${fontPx}px Helvetica, Arial, sans-serif`;
      if (pos === "bottom-center") {
        ctx.textAlign = "center";
        ctx.fillText(label, w / 2, h - 22 * ptScale);
      } else if (pos === "bottom-right") {
        ctx.textAlign = "right";
        ctx.fillText(label, w - 28 * ptScale, h - 22 * ptScale);
      } else if (pos === "bottom-left") {
        ctx.textAlign = "left";
        ctx.fillText(label, 28 * ptScale, h - 22 * ptScale);
      } else {
        ctx.textAlign = "right";
        ctx.fillText(label, w - 28 * ptScale, 30 * ptScale);
      }
      ctx.restore();
    }
  }, [tool, pageImg, wmImg, wmImgPath, options, primaryFile?.pageCount]);

  if (!primaryFile) return null;

  return (
    <div className="rounded-lg border border-zinc-200 bg-zinc-50/70 p-3 space-y-2 dark:border-zinc-800 dark:bg-zinc-950/60">
      <div className="flex items-center justify-between text-[11px] font-medium text-zinc-500">
        <span className="inline-flex items-center gap-1.5">
          <Eye className="h-3.5 w-3.5 text-indigo-500" />
          Live Preview — Page 1 (updates instantly before applying)
        </span>
        {primaryFile.pageCount && (
          <span className="font-mono text-[10px]">
            {primaryFile.pageCount} page{primaryFile.pageCount === 1 ? "" : "s"}
          </span>
        )}
      </div>
      <div className="flex min-h-48 items-center justify-center rounded border border-zinc-200/80 bg-zinc-100/80 p-3 dark:border-zinc-800 dark:bg-zinc-900/70">
        {loading ? (
          <div className="flex items-center gap-2 text-xs text-zinc-500">
            <Loader2 className="h-4 w-4 animate-spin text-indigo-500" />
            <span>Rendering live preview...</span>
          </div>
        ) : pageImg ? (
          <PinchZoomViewport className="w-full">
            <canvas
              ref={canvasRef}
              className="max-h-80 max-w-full rounded border border-zinc-300 bg-white shadow-sm dark:border-zinc-700"
            />
          </PinchZoomViewport>
        ) : (
          <span className="text-xs text-zinc-400">Preview unavailable for this PDF.</span>
        )}
      </div>
    </div>
  );
}

