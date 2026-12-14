import { CheckCircle2, Download, ExternalLink, FolderOpen, ImagePlus, Upload } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { openOutputFile, revealInFolder, saveCapturedMedia } from "../../services/tauri";
import type { OutputArtifact } from "../../types/forma";
import { MagicEraserPanel } from "./MagicEraserPanel";

type CreativeMode = "bg-remove" | "meme" | "watermark" | "redact" | "eraser";
type WatermarkPos = "tiled" | "center" | "bottom-right" | "top-right";

interface RectBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function CreativeImageStudio() {
  const [mode, setMode] = useState<CreativeMode>("bg-remove");
  const [imgEl, setImgEl] = useState<HTMLImageElement | null>(null);
  const [bgColor, setBgColor] = useState("#ffffff");
  const [tolerance, setTolerance] = useState(40);
  const [signatureMode, setSignatureMode] = useState(false);
  const [topText, setTopText] = useState("WHEN IT RUNS 100% OFFLINE");
  const [bottomText, setBottomText] = useState("ZERO CLOUD UPLOADS");
  const [watermarkKind, setWatermarkKind] = useState<"text" | "photo">("text");
  const [watermarkText, setWatermarkText] = useState("CONFIDENTIAL");
  const [wmImgEl, setWmImgEl] = useState<HTMLImageElement | null>(null);
  const [wmOpacity, setWmOpacity] = useState(45);
  const [wmScale, setWmScale] = useState(28);
  const [wmPos, setWmPos] = useState<WatermarkPos>("bottom-right");
  // Redact boxes stored in normalized 0..1 coordinates so preview & full-res export match 1:1
  const [redactBoxes, setRedactBoxes] = useState<RectBox[]>([]);
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);
  const [dragCurrent, setDragCurrent] = useState<{ x: number; y: number } | null>(null);
  const [saved, setSaved] = useState<OutputArtifact | null>(null);
  const [compareSplit, setCompareSplit] = useState<number | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith("image/")) {
          const f = item.getAsFile();
          if (f) {
            loadImageFile(f, (img) => {
              setImgEl(img);
              setRedactBoxes([]);
              setSaved(null);
            });
            break;
          }
        }
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, []);

  const loadImageFile = (file: File | undefined, onLoaded: (img: HTMLImageElement) => void) => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      onLoaded(img);
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  const renderToCanvas = useCallback(
    (canvas: HTMLCanvasElement, maxEdge: number, includeLivePreview: boolean) => {
      if (!imgEl) return;
      const natW = imgEl.naturalWidth || imgEl.width;
      const natH = imgEl.naturalHeight || imgEl.height;
      const scale = Math.min(1, maxEdge / Math.max(natW, natH, 1));
      canvas.width = Math.max(1, Math.round(natW * scale));
      canvas.height = Math.max(1, Math.round(natH * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(imgEl, 0, 0, canvas.width, canvas.height);

      if (mode === "bg-remove") {
        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const d = imgData.data;
        const tr = parseInt(bgColor.slice(1, 3), 16);
        const tg = parseInt(bgColor.slice(3, 5), 16);
        const tb = parseInt(bgColor.slice(5, 7), 16);
        const threshSq = (tolerance * 2.2) ** 2;
        for (let i = 0; i < d.length; i += 4) {
          const dr = d[i] - tr;
          const dg = d[i + 1] - tg;
          const db = d[i + 2] - tb;
          if (dr * dr + dg * dg + db * db <= threshSq) {
            d[i + 3] = 0;
          } else if (signatureMode) {
            d[i] = 15;
            d[i + 1] = 23;
            d[i + 2] = 42;
          }
        }
        ctx.putImageData(imgData, 0, 0);
      } else if (mode === "meme") {
        const size = Math.max(24, Math.round(canvas.width / 14));
        ctx.font = `900 ${size}px Impact, "Arial Black", sans-serif`;
        ctx.fillStyle = "#ffffff";
        ctx.strokeStyle = "#000000";
        ctx.lineWidth = Math.max(3, size / 8);
        ctx.textAlign = "center";
        const maxTextW = Math.max(40, canvas.width - 24);
        if (topText) {
          ctx.strokeText(topText.toUpperCase(), canvas.width / 2, size + 12, maxTextW);
          ctx.fillText(topText.toUpperCase(), canvas.width / 2, size + 12, maxTextW);
        }
        if (bottomText) {
          ctx.strokeText(bottomText.toUpperCase(), canvas.width / 2, canvas.height - 16, maxTextW);
          ctx.fillText(bottomText.toUpperCase(), canvas.width / 2, canvas.height - 16, maxTextW);
        }
      } else if (mode === "watermark") {
        const alpha = wmOpacity / 100;
        ctx.save();
        ctx.globalAlpha = alpha;
        if (watermarkKind === "photo" && wmImgEl) {
          const targetW = Math.max(24, Math.round((canvas.width * wmScale) / 100));
          const ratio = (wmImgEl.naturalHeight || wmImgEl.height) / Math.max(1, wmImgEl.naturalWidth || wmImgEl.width);
          const targetH = Math.max(24, Math.round(targetW * ratio));
          const pad = Math.round(Math.min(canvas.width, canvas.height) * 0.04);
          if (wmPos === "tiled") {
            const stepX = Math.round(targetW * 1.6);
            const stepY = Math.round(targetH * 1.6);
            for (let y = pad; y < canvas.height; y += stepY) {
              for (let x = pad; x < canvas.width; x += stepX) {
                ctx.drawImage(wmImgEl, x, y, targetW, targetH);
              }
            }
          } else if (wmPos === "center") {
            ctx.drawImage(wmImgEl, (canvas.width - targetW) / 2, (canvas.height - targetH) / 2, targetW, targetH);
          } else if (wmPos === "top-right") {
            ctx.drawImage(wmImgEl, canvas.width - targetW - pad, pad, targetW, targetH);
          } else {
            ctx.drawImage(wmImgEl, canvas.width - targetW - pad, canvas.height - targetH - pad, targetW, targetH);
          }
        } else if (watermarkKind === "text" && watermarkText.trim()) {
          const fontPx = Math.max(18, Math.round((canvas.width * wmScale) / 600) * 6);
          ctx.fillStyle = "#ffffff";
          ctx.strokeStyle = "rgba(0,0,0,0.45)";
          ctx.lineWidth = Math.max(1.5, fontPx / 16);
          ctx.font = `700 ${fontPx}px sans-serif`;
          if (wmPos === "tiled") {
            ctx.translate(canvas.width / 2, canvas.height / 2);
            ctx.rotate(-Math.PI / 6);
            for (let y = -canvas.height; y < canvas.height; y += fontPx * 4) {
              for (let x = -canvas.width; x < canvas.width; x += fontPx * 9) {
                ctx.fillText(watermarkText, x, y);
                ctx.strokeText(watermarkText, x, y);
              }
            }
          } else {
            const pad = Math.round(Math.min(canvas.width, canvas.height) * 0.04);
            ctx.textAlign = wmPos === "center" ? "center" : "right";
            const tx = wmPos === "center" ? canvas.width / 2 : canvas.width - pad;
            const ty = wmPos === "center" ? canvas.height / 2 : wmPos === "top-right" ? pad + fontPx : canvas.height - pad;
            ctx.strokeText(watermarkText, tx, ty);
            ctx.fillText(watermarkText, tx, ty);
          }
        }
        ctx.restore();
      } else if (mode === "redact") {
        for (const nb of redactBoxes) {
          const x1 = nb.x * canvas.width;
          const y1 = nb.y * canvas.height;
          const x2 = (nb.x + nb.w) * canvas.width;
          const y2 = (nb.y + nb.h) * canvas.height;
          const rx = Math.max(0, Math.floor(Math.min(x1, x2)));
          const ry = Math.max(0, Math.floor(Math.min(y1, y2)));
          const rw = Math.min(canvas.width, Math.ceil(Math.max(x1, x2))) - rx;
          const rh = Math.min(canvas.height, Math.ceil(Math.max(y1, y2))) - ry;
          if (rw < 4 || rh < 4) continue;
          const step = Math.max(8, Math.round(Math.min(canvas.width, canvas.height) / 60));
          const patch = ctx.getImageData(rx, ry, rw, rh);
          for (let py = 0; py < patch.height; py += step) {
            for (let px = 0; px < patch.width; px += step) {
              const idx = (py * patch.width + px) * 4;
              ctx.fillStyle = `rgb(${patch.data[idx]},${patch.data[idx + 1]},${patch.data[idx + 2]})`;
              ctx.fillRect(rx + px, ry + py, Math.min(step, patch.width - px), Math.min(step, patch.height - py));
            }
          }
        }
        // Live drag preview box so the user sees the redaction region while dragging
        if (includeLivePreview && dragStart && dragCurrent) {
          const rx = Math.min(dragStart.x, dragCurrent.x) * canvas.width;
          const ry = Math.min(dragStart.y, dragCurrent.y) * canvas.height;
          const rw = Math.abs(dragCurrent.x - dragStart.x) * canvas.width;
          const rh = Math.abs(dragCurrent.y - dragStart.y) * canvas.height;
          ctx.save();
          ctx.fillStyle = "rgba(99, 102, 241, 0.25)";
          ctx.fillRect(rx, ry, rw, rh);
          ctx.strokeStyle = "#4f46e5";
          ctx.lineWidth = 2;
          ctx.setLineDash([6, 4]);
          ctx.strokeRect(rx, ry, rw, rh);
          ctx.restore();
        }
      }
    },
    [
      imgEl,
      mode,
      bgColor,
      tolerance,
      signatureMode,
      topText,
      bottomText,
      watermarkKind,
      watermarkText,
      wmImgEl,
      wmOpacity,
      wmScale,
      wmPos,
      redactBoxes,
      dragStart,
      dragCurrent,
    ],
  );

  // Fast 900px live preview so color-picker dragging in BG Removal is 60 FPS instant!
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !imgEl) return;
    renderToCanvas(canvas, 900, true);
    if (compareSplit !== null) {
      const ctx = canvas.getContext("2d");
      if (ctx) {
        const splitX = Math.round((canvas.width * compareSplit) / 100);
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, splitX, canvas.height);
        ctx.clip();
        ctx.drawImage(imgEl, 0, 0, canvas.width, canvas.height);
        ctx.restore();
        ctx.strokeStyle = "#4f46e5";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(splitX, 0);
        ctx.lineTo(splitX, canvas.height);
        ctx.stroke();
      }
    }
  }, [imgEl, renderToCanvas, compareSplit]);

  const toNormCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = canvasRef.current!;
    const rect = c.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
  };

  // Export at full original image resolution (up to 4096px)
  const download = async () => {
    if (!imgEl) return;
    const exportCanvas = document.createElement("canvas");
    renderToCanvas(exportCanvas, 4096, false);
    const blob = await new Promise<Blob | null>((res) => exportCanvas.toBlob(res, "image/png"));
    if (!blob) return;
    const bytes = new Uint8Array(await blob.arrayBuffer());
    try {
      const art = await saveCapturedMedia(bytes, "png", `forma-${mode}`, null);
      setSaved(art);
    } catch {
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `forma-${mode}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-zinc-200 bg-white p-4 space-y-3 dark:border-zinc-800 dark:bg-zinc-900/60">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ["bg-remove", "Background & Signature"],
                ["meme", "Meme Maker"],
                ["watermark", "Image Watermark"],
                ["redact", "Pixelate Redact"],
                ["eraser", "Magic Eraser"],
              ] as const
            ).map(([m, label]) => (
              <button key={m} type="button" onClick={() => setMode(m)} className={`rounded-md border px-2.5 py-1 text-xs font-medium ${mode === m ? "border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300" : "border-zinc-200 bg-white text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400"}`}>
                {label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <label className="inline-flex shrink-0 whitespace-nowrap cursor-pointer items-center gap-1.5 rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500">
              <Upload className="h-3.5 w-3.5" />
              <span>Choose Image</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) =>
                  loadImageFile(e.target.files?.[0], (img) => {
                    setImgEl(img);
                    setRedactBoxes([]);
                    setSaved(null);
                  })
                }
              />
            </label>
            <button
              type="button"
              disabled={!imgEl}
              onClick={() => setCompareSplit((s) => (s === null ? 50 : null))}
              className={`rounded-md border px-2.5 py-1.5 text-xs font-medium disabled:opacity-40 ${compareSplit !== null ? "border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300" : "border-zinc-200 dark:border-zinc-800"}`}
            >
              {compareSplit !== null ? "Hide Split" : "Before / After"}
            </button>
            <button
              type="button"
              disabled={!imgEl}
              onClick={() => void download()}
              className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 px-3 py-1.5 text-xs font-medium disabled:opacity-40 dark:border-zinc-800"
            >
              <Download className="h-3.5 w-3.5" />
              Save Full-Res PNG
            </button>
          </div>
        </div>

        {mode === "bg-remove" && (
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <label className="flex items-center gap-1.5">
              <span>Key color:</span>
              <input type="color" value={bgColor} onChange={(e) => setBgColor(e.target.value)} className="h-7 w-10 rounded" />
            </label>
            <label className="flex items-center gap-2">
              <span>Tolerance: {tolerance}</span>
              <input type="range" min={5} max={100} value={tolerance} onChange={(e) => setTolerance(Number(e.target.value))} className="w-32 accent-indigo-600" />
            </label>
            <label className="inline-flex items-center gap-1.5">
              <input type="checkbox" checked={signatureMode} onChange={(e) => setSignatureMode(e.target.checked)} />
              Signature Ink Lift (dark crisp ink)
            </label>
          </div>
        )}

        {mode === "meme" && (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 text-xs">
            <input type="text" value={topText} onChange={(e) => setTopText(e.target.value)} placeholder="Top caption" className="rounded border border-zinc-200 px-2.5 py-1.5 dark:border-zinc-800 dark:bg-zinc-950" />
            <input type="text" value={bottomText} onChange={(e) => setBottomText(e.target.value)} placeholder="Bottom caption" className="rounded border border-zinc-200 px-2.5 py-1.5 dark:border-zinc-800 dark:bg-zinc-950" />
          </div>
        )}

        {mode === "watermark" && (
          <div className="space-y-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => setWatermarkKind("text")} className={`rounded border px-2.5 py-1 ${watermarkKind === "text" ? "border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300" : "border-zinc-200 dark:border-zinc-800"}`}>
                Text Watermark
              </button>
              <button type="button" onClick={() => setWatermarkKind("photo")} className={`rounded border px-2.5 py-1 ${watermarkKind === "photo" ? "border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300" : "border-zinc-200 dark:border-zinc-800"}`}>
                Photo / Logo Watermark
              </button>
              {watermarkKind === "photo" && (
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-indigo-300 bg-indigo-50/70 px-2.5 py-1 font-medium text-indigo-700 hover:bg-indigo-100 dark:border-indigo-500/40 dark:bg-indigo-500/15 dark:text-indigo-300">
                  <ImagePlus className="h-3.5 w-3.5" />
                  <span>{wmImgEl ? "Change Watermark Photo" : "Upload Watermark Photo"}</span>
                  <input type="file" accept="image/*" className="hidden" onChange={(e) => loadImageFile(e.target.files?.[0], setWmImgEl)} />
                </label>
              )}
              <div className="flex flex-wrap gap-1 sm:ml-auto">
                {(["bottom-right", "top-right", "center", "tiled"] as const).map((p) => (
                  <button key={p} type="button" onClick={() => setWmPos(p)} className={`rounded border px-2 py-1 capitalize ${wmPos === p ? "border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300" : "border-zinc-200 dark:border-zinc-800"}`}>
                    {p.replace("-", " ")}
                  </button>
                ))}
              </div>
            </div>
            {watermarkKind === "text" && (
              <input type="text" value={watermarkText} onChange={(e) => setWatermarkText(e.target.value)} placeholder="Watermark text" className="w-full rounded border border-zinc-200 px-2.5 py-1.5 dark:border-zinc-800 dark:bg-zinc-950" />
            )}
            <div className="flex flex-wrap items-center gap-4">
              <label className="flex items-center gap-2">
                <span>Opacity: {wmOpacity}%</span>
                <input type="range" min={10} max={100} value={wmOpacity} onChange={(e) => setWmOpacity(Number(e.target.value))} className="w-28 accent-indigo-600" />
              </label>
              <label className="flex items-center gap-2">
                <span>Size: {wmScale}%</span>
                <input type="range" min={10} max={70} value={wmScale} onChange={(e) => setWmScale(Number(e.target.value))} className="w-28 accent-indigo-600" />
              </label>
            </div>
          </div>
        )}

        {mode === "redact" && (
          <div className="flex items-center justify-between text-xs text-zinc-500">
            <span>Drag boxes directly on the image below to pixelate sensitive areas.</span>
            {redactBoxes.length > 0 && (
              <button type="button" onClick={() => setRedactBoxes([])} className="underline text-zinc-700 dark:text-zinc-300">
                Clear boxes ({redactBoxes.length})
              </button>
            )}
          </div>
        )}
        {compareSplit !== null && imgEl && (
          <div className="flex items-center gap-3 text-xs pt-1 border-t border-zinc-200 dark:border-zinc-800">
            <span className="text-zinc-500">Original</span>
            <input type="range" min={0} max={100} value={compareSplit} onChange={(e) => setCompareSplit(Number(e.target.value))} className="flex-1 accent-indigo-600" />
            <span className="text-zinc-500">Edited ({compareSplit}%)</span>
          </div>
        )}
      </div>

      {saved && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs dark:border-emerald-500/30 dark:bg-emerald-500/10">
          <span className="inline-flex min-w-0 flex-1 items-center gap-1.5 text-emerald-800 dark:text-emerald-300">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span className="truncate">Saved {saved.name}</span>
          </span>
          <div className="flex flex-wrap gap-1.5 shrink-0">
            <button type="button" onClick={() => void revealInFolder(saved.path)} className="inline-flex items-center gap-1 rounded border border-zinc-200 bg-white px-2 py-1 text-[11px] dark:border-zinc-800 dark:bg-zinc-900">
              <FolderOpen className="h-3 w-3" /> Folder
            </button>
            <button type="button" onClick={() => void openOutputFile(saved.path)} className="inline-flex items-center gap-1 rounded border border-zinc-200 bg-white px-2 py-1 text-[11px] dark:border-zinc-800 dark:bg-zinc-900">
              <ExternalLink className="h-3 w-3" /> Open
            </button>
          </div>
        </div>
      )}

      {mode === "eraser" ? (
        <MagicEraserPanel imgEl={imgEl} onSaved={setSaved} />
      ) : (
      <div className="flex min-h-64 items-center justify-center rounded-lg border border-dashed border-zinc-300 bg-zinc-50 p-4 dark:border-zinc-800 dark:bg-zinc-950/50">
        {imgEl ? (
          <canvas
            ref={canvasRef}
            onPointerDown={(e) => {
              if (mode === "redact") {
                e.currentTarget.setPointerCapture(e.pointerId);
                const p = toNormCoords(e);
                setDragStart(p);
                setDragCurrent(p);
              }
            }}
            onPointerMove={(e) => {
              if (mode === "redact" && dragStart) {
                setDragCurrent(toNormCoords(e));
              }
            }}
            onPointerUp={(e) => {
              if (mode === "redact" && dragStart) {
                const end = toNormCoords(e);
                const w = Math.abs(end.x - dragStart.x);
                const h = Math.abs(end.y - dragStart.y);
                if (w > 0.01 && h > 0.01) {
                  setRedactBoxes((prev) => [
                    ...prev,
                    {
                      x: Math.min(dragStart.x, end.x),
                      y: Math.min(dragStart.y, end.y),
                      w,
                      h,
                    },
                  ]);
                }
                setDragStart(null);
                setDragCurrent(null);
              }
            }}
            onPointerCancel={() => {
              setDragStart(null);
              setDragCurrent(null);
            }}
            className={`max-h-[28rem] max-w-full rounded shadow-sm ${mode === "redact" ? "cursor-crosshair touch-none select-none" : ""}`}
          />
        ) : (
          <p className="text-xs text-zinc-500">Choose an image above to begin editing.</p>
        )}
      </div>
      )}
    </div>
  );
}
