import { CheckCircle2, Download, ExternalLink, FolderOpen, Grid2x2, Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { openOutputFile, revealInFolder, saveCapturedMedia } from "../../services/tauri";
import type { OutputArtifact } from "../../types/forma";

const PRESETS = [
  { id: "2x2", label: "2×2 in (PH Resume/PDS)", w: 600, h: 600 },
  { id: "1x1", label: "1×1 in (ID)", w: 300, h: 300 },
  { id: "passport", label: "Passport (35×45 mm)", w: 413, h: 531 },
  { id: "visa", label: "Visa (50×50 mm)", w: 591, h: 591 },
] as const;

const BG_SWATCHES = [
  { label: "White", hex: "#ffffff" },
  { label: "Light Blue", hex: "#dbeafe" },
  { label: "Royal Blue", hex: "#1d4ed8" },
] as const;

export function IdPhotoStudio() {
  const [imgEl, setImgEl] = useState<HTMLImageElement | null>(null);
  const [presetIdx, setPresetIdx] = useState(0);
  const [bgHex, setBgHex] = useState("#ffffff");
  const [zoom, setZoom] = useState(1.1);
  const [offsetX, setOffsetX] = useState(0);
  const [offsetY, setOffsetY] = useState(0);
  const [saved, setSaved] = useState<OutputArtifact | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const preset = PRESETS[presetIdx];

  const loadFile = (file?: File) => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      setImgEl(img);
      setSaved(null);
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  // Clipboard Ctrl+V paste support
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith("image/")) {
          const f = item.getAsFile();
          if (f) {
            loadFile(f);
            break;
          }
        }
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, []);

  const drawSingle = (canvas: HTMLCanvasElement) => {
    canvas.width = preset.w;
    canvas.height = preset.h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (!imgEl) return;

    const iw = imgEl.naturalWidth || imgEl.width;
    const ih = imgEl.naturalHeight || imgEl.height;
    const baseScale = Math.max(canvas.width / iw, canvas.height / ih) * zoom;
    const dw = iw * baseScale;
    const dh = ih * baseScale;
    const dx = (canvas.width - dw) / 2 + (offsetX / 100) * canvas.width;
    const dy = (canvas.height - dh) / 2 + (offsetY / 100) * canvas.height;
    ctx.drawImage(imgEl, dx, dy, dw, dh);
  };

  useEffect(() => {
    if (canvasRef.current) drawSingle(canvasRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [imgEl, presetIdx, bgHex, zoom, offsetX, offsetY]);

  const saveCanvas = async (canvas: HTMLCanvasElement, stem: string) => {
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/png"));
    if (!blob) return;
    const bytes = new Uint8Array(await blob.arrayBuffer());
    try {
      const art = await saveCapturedMedia(bytes, "png", stem, null);
      setSaved(art);
    } catch {
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${stem}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  };

  const exportSingle = () => {
    if (!canvasRef.current) return;
    void saveCanvas(canvasRef.current, `id_photo_${preset.id}`);
  };

  const export4RSheet = () => {
    if (!canvasRef.current) return;
    // 4R photo paper = 6x4 inches @ 300 DPI = 1800 x 1200 px
    const sheet = document.createElement("canvas");
    sheet.width = 1800;
    sheet.height = 1200;
    const ctx = sheet.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, sheet.width, sheet.height);

    const gap = 24;
    const cols = Math.max(1, Math.floor((sheet.width - gap) / (preset.w + gap)));
    const rows = Math.max(1, Math.floor((sheet.height - gap) / (preset.h + gap)));
    const startX = Math.floor((sheet.width - (cols * preset.w + (cols - 1) * gap)) / 2);
    const startY = Math.floor((sheet.height - (rows * preset.h + (rows - 1) * gap)) / 2);

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = startX + c * (preset.w + gap);
        const y = startY + r * (preset.h + gap);
        ctx.drawImage(canvasRef.current, x, y);
        ctx.strokeStyle = "#cbd5e1";
        ctx.lineWidth = 2;
        ctx.strokeRect(x, y, preset.w, preset.h);
      }
    }
    void saveCanvas(sheet, `id_photo_${preset.id}_4R_sheet`);
  };

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-zinc-200 bg-white p-4 space-y-3 text-xs dark:border-zinc-800 dark:bg-zinc-900/60">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {PRESETS.map((p, i) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPresetIdx(i)}
                className={`rounded-md border px-2.5 py-1 font-medium ${
                  presetIdx === i
                    ? "border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300"
                    : "border-zinc-200 text-zinc-600 dark:border-zinc-800 dark:text-zinc-400"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-indigo-600 px-3 py-1.5 font-medium text-white hover:bg-indigo-500">
            <Upload className="h-3.5 w-3.5" />
            <span>Choose Photo (or Ctrl+V)</span>
            <input type="file" accept="image/*" className="hidden" onChange={(e) => loadFile(e.target.files?.[0])} />
          </label>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <label className="space-y-1">
            <span className="text-zinc-500">Zoom: {zoom.toFixed(2)}×</span>
            <input type="range" min={0.6} max={2.5} step={0.05} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="w-full accent-indigo-600" />
          </label>
          <label className="space-y-1">
            <span className="text-zinc-500">Shift Left / Right: {offsetX}%</span>
            <input type="range" min={-40} max={40} value={offsetX} onChange={(e) => setOffsetX(Number(e.target.value))} className="w-full accent-indigo-600" />
          </label>
          <label className="space-y-1">
            <span className="text-zinc-500">Shift Up / Down: {offsetY}%</span>
            <input type="range" min={-40} max={40} value={offsetY} onChange={(e) => setOffsetY(Number(e.target.value))} className="w-full accent-indigo-600" />
          </label>
          <div className="space-y-1">
            <span className="text-zinc-500 block">Background</span>
            <div className="flex items-center gap-1.5">
              {BG_SWATCHES.map((s) => (
                <button
                  key={s.hex}
                  type="button"
                  title={s.label}
                  onClick={() => setBgHex(s.hex)}
                  className={`h-6 w-6 rounded-full border-2 ${bgHex === s.hex ? "border-indigo-600" : "border-zinc-300"}`}
                  style={{ backgroundColor: s.hex }}
                />
              ))}
              <input type="color" value={bgHex} onChange={(e) => setBgHex(e.target.value)} className="h-6 w-8 rounded" />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 pt-1">
          <button type="button" disabled={!imgEl} onClick={exportSingle} className="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-3 py-1.5 font-medium text-white hover:bg-indigo-500 disabled:opacity-40">
            <Download className="h-3.5 w-3.5" />
            Save Single 300 DPI PNG
          </button>
          <button type="button" disabled={!imgEl} onClick={export4RSheet} className="inline-flex items-center gap-1.5 rounded-md border border-indigo-300 bg-indigo-50 px-3 py-1.5 font-medium text-indigo-700 hover:bg-indigo-100 disabled:opacity-40 dark:border-indigo-500/40 dark:bg-indigo-500/15 dark:text-indigo-300">
            <Grid2x2 className="h-3.5 w-3.5" />
            Save Printable 4R Cut Sheet (4×6 in)
          </button>
        </div>
      </div>

      {saved && (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs dark:border-emerald-500/30 dark:bg-emerald-500/10">
          <span className="inline-flex items-center gap-1.5 text-emerald-800 dark:text-emerald-300 truncate">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            Saved {saved.name}
          </span>
          <div className="flex gap-1.5 shrink-0">
            <button type="button" onClick={() => void revealInFolder(saved.path)} className="inline-flex items-center gap-1 rounded border border-zinc-200 bg-white px-2 py-1 text-[11px] dark:border-zinc-800 dark:bg-zinc-900">
              <FolderOpen className="h-3 w-3" /> Folder
            </button>
            <button type="button" onClick={() => void openOutputFile(saved.path)} className="inline-flex items-center gap-1 rounded border border-zinc-200 bg-white px-2 py-1 text-[11px] dark:border-zinc-800 dark:bg-zinc-900">
              <ExternalLink className="h-3 w-3" /> Open
            </button>
          </div>
        </div>
      )}

      <div className="flex min-h-72 items-center justify-center rounded-lg border border-dashed border-zinc-300 bg-zinc-50 p-6 dark:border-zinc-800 dark:bg-zinc-950/50">
        {imgEl ? (
          <canvas ref={canvasRef} className="max-h-80 rounded border border-zinc-300 shadow-sm" />
        ) : (
          <p className="text-xs text-zinc-500">Upload a portrait or press Ctrl+V to paste from clipboard.</p>
        )}
      </div>
    </div>
  );
}

