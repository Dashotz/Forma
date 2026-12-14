import { CheckCircle2, Download, ExternalLink, FileCheck2, FileUp, FolderOpen, PenTool, Square, Undo2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  getPdfPageThumbnail,
  openOutputFile,
  pickFiles,
  revealInFolder,
  saveCapturedMedia,
  saveSignedPdf,
} from "../../services/tauri";
import type { OutputArtifact } from "../../types/forma";

type DrawTool = "sign" | "redact";

interface InkStroke {
  color: string;
  points: Array<{ x: number; y: number }>;
}

const INK_COLORS = [
  { id: "blue", label: "Blue", hex: "#1e3a8a" },
  { id: "black", label: "Black", hex: "#111827" },
  { id: "red", label: "Red", hex: "#dc2626" },
] as const;

export function PdfSignRedactStudio() {
  const [pdfPath, setPdfPath] = useState<string | null>(null);
  const [pageNum, setPageNum] = useState(1);
  const [pageImg, setPageImg] = useState<HTMLImageElement | null>(null);
  const [drawTool, setDrawTool] = useState<DrawTool>("sign");
  const [inkColor, setInkColor] = useState<string>("#1e3a8a");
  const [strokes, setStrokes] = useState<InkStroke[]>([]);
  const [boxes, setBoxes] = useState<Array<{ x: number; y: number; w: number; h: number }>>([]);
  const [pageEdits, setPageEdits] = useState<
    Record<number, { strokes: InkStroke[]; boxes: Array<{ x: number; y: number; w: number; h: number }> }>
  >({});
  const [savingPdf, setSavingPdf] = useState(false);
  const [drawing, setDrawing] = useState(false);
  const [boxStart, setBoxStart] = useState<{ x: number; y: number } | null>(null);
  const [boxCurrent, setBoxCurrent] = useState<{ x: number; y: number } | null>(null);
  const [saved, setSaved] = useState<OutputArtifact | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const loadPage = async (path: string, page: number) => {
    const dataUrl = await getPdfPageThumbnail(path, page, 2100);
    if (!dataUrl) return;
    const img = new Image();
    img.onload = () => setPageImg(img);
    img.src = dataUrl;
  };

  const choosePdf = async () => {
    const picked = await pickFiles(["pdf"], false);
    if (!picked[0]) return;
    setPdfPath(picked[0]);
    setPageNum(1);
    setStrokes([]);
    setBoxes([]);
    setPageEdits({});
    setSaved(null);
    await loadPage(picked[0], 1);
  };

  const renderPageToPngBytes = async (
    path: string,
    page: number,
    pageStrokes: InkStroke[],
    pageBoxes: Array<{ x: number; y: number; w: number; h: number }>
  ): Promise<number[] | null> => {
    const dataUrl = await getPdfPageThumbnail(path, page, 2100);
    if (!dataUrl) return null;
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const el = new Image();
      el.onload = () => res(el);
      el.onerror = rej;
      el.src = dataUrl;
    });
    const c = document.createElement("canvas");
    c.width = img.width;
    c.height = img.height;
    const ctx = c.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0);
    ctx.fillStyle = "#000000";
    for (const b of pageBoxes) ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.lineWidth = Math.max(3, Math.round(c.width / 400));
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const s of pageStrokes) {
      if (s.points.length < 2) continue;
      ctx.strokeStyle = s.color;
      ctx.beginPath();
      ctx.moveTo(s.points[0].x, s.points[0].y);
      for (let i = 1; i < s.points.length; i++) ctx.lineTo(s.points[i].x, s.points[i].y);
      ctx.stroke();
    }
    const blob = await new Promise<Blob | null>((res) => c.toBlob(res, "image/png"));
    if (!blob) return null;
    return Array.from(new Uint8Array(await blob.arrayBuffer()));
  };

  const exportMultiPagePdf = async () => {
    if (!pdfPath) return;
    const allEdits: Record<number, { strokes: InkStroke[]; boxes: Array<{ x: number; y: number; w: number; h: number }> }> = {
      ...pageEdits,
      [pageNum]: { strokes, boxes },
    };
    const entries = Object.entries(allEdits).filter(
      ([, v]) => v.strokes.length > 0 || v.boxes.length > 0
    );
    if (entries.length === 0) return;
    setSavingPdf(true);
    try {
      const payload: Array<[number, number[]]> = [];
      for (const [pStr, ed] of entries) {
        const p = Number(pStr);
        const bytes = await renderPageToPngBytes(pdfPath, p, ed.strokes, ed.boxes);
        if (bytes) payload.push([p, bytes]);
      }
      if (payload.length > 0) {
        const art = await saveSignedPdf(pdfPath, payload);
        if (art) setSaved(art);
      }
    } finally {
      setSavingPdf(false);
    }
  };

  useEffect(() => {
    const c = canvasRef.current;
    if (!c || !pageImg) return;
    c.width = pageImg.width;
    c.height = pageImg.height;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(pageImg, 0, 0);

    // Permanent solid blackout boxes (flattened into rasterized output)
    ctx.fillStyle = "#000000";
    for (const b of boxes) {
      ctx.fillRect(b.x, b.y, b.w, b.h);
    }

    // Live drag preview for redaction box so user sees exact coverage while dragging
    if (drawing && drawTool === "redact" && boxStart && boxCurrent) {
      const rx = Math.min(boxStart.x, boxCurrent.x);
      const ry = Math.min(boxStart.y, boxCurrent.y);
      const rw = Math.abs(boxCurrent.x - boxStart.x);
      const rh = Math.abs(boxCurrent.y - boxStart.y);
      ctx.save();
      ctx.fillStyle = "rgba(0, 0, 0, 0.55)";
      ctx.fillRect(rx, ry, rw, rh);
      ctx.strokeStyle = "#ef4444";
      ctx.lineWidth = Math.max(2, Math.round(c.width / 450));
      ctx.setLineDash([8, 6]);
      ctx.strokeRect(rx, ry, rw, rh);
      ctx.restore();
    }

    // Ink signature strokes (per-stroke color)
    ctx.lineWidth = Math.max(3, Math.round(c.width / 400));
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const s of strokes) {
      if (s.points.length < 2) continue;
      ctx.strokeStyle = s.color;
      ctx.beginPath();
      ctx.moveTo(s.points[0].x, s.points[0].y);
      for (let i = 1; i < s.points.length; i++) ctx.lineTo(s.points[i].x, s.points[i].y);
      ctx.stroke();
    }
  }, [pageImg, strokes, boxes, drawing, drawTool, boxStart, boxCurrent]);

  const pt = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = canvasRef.current!;
    const r = c.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(c.width, ((e.clientX - r.left) / r.width) * c.width)),
      y: Math.max(0, Math.min(c.height, ((e.clientY - r.top) / r.height) * c.height)),
    };
  };

  const commitBox = (end: { x: number; y: number }) => {
    if (!boxStart) return;
    const w = end.x - boxStart.x;
    const h = end.y - boxStart.y;
    if (Math.abs(w) >= 4 && Math.abs(h) >= 4) {
      setBoxes((prev) => [...prev, { x: boxStart.x, y: boxStart.y, w, h }]);
    }
    setBoxStart(null);
    setBoxCurrent(null);
  };

  const exportFlattened = async () => {
    const c = canvasRef.current;
    if (!c) return;
    const blob = await new Promise<Blob | null>((res) => c.toBlob(res, "image/png"));
    if (!blob) return;
    const bytes = new Uint8Array(await blob.arrayBuffer());
    try {
      const art = await saveCapturedMedia(bytes, "png", `forma-page-${pageNum}-${drawTool}`, null);
      setSaved(art);
    } catch {
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `forma-page-${pageNum}-${drawTool}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-zinc-200 bg-white p-4 flex flex-wrap items-center justify-between gap-2 dark:border-zinc-800 dark:bg-zinc-900/60">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void choosePdf()}
            className="inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500"
          >
            <FileUp className="h-3.5 w-3.5" />
            Choose PDF
          </button>
          <button
            type="button"
            onClick={() => setDrawTool("sign")}
            className={`inline-flex shrink-0 whitespace-nowrap items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-medium ${
              drawTool === "sign"
                ? "border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300"
                : "border-zinc-200 dark:border-zinc-800"
            }`}
          >
            <PenTool className="h-3.5 w-3.5" />
            Draw Signature
          </button>
          <button
            type="button"
            onClick={() => setDrawTool("redact")}
            className={`inline-flex shrink-0 whitespace-nowrap items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-medium ${
              drawTool === "redact"
                ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950"
                : "border-zinc-200 dark:border-zinc-800"
            }`}
          >
            <Square className="h-3.5 w-3.5" />
            Permanent Redact Box
          </button>

          {drawTool === "sign" && (
            <div className="flex items-center gap-1.5 pl-1 border-l border-zinc-200 dark:border-zinc-800">
              <span className="text-[11px] text-zinc-500">Ink:</span>
              {INK_COLORS.map((col) => (
                <button
                  key={col.id}
                  type="button"
                  title={col.label}
                  onClick={() => setInkColor(col.hex)}
                  className={`h-5 w-5 rounded-full border-2 transition-transform ${
                    inkColor === col.hex
                      ? "scale-110 border-indigo-500 ring-2 ring-indigo-500/30"
                      : "border-zinc-300 dark:border-zinc-700"
                  }`}
                  style={{ backgroundColor: col.hex }}
                />
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {pdfPath && (
            <label className="flex items-center gap-1.5 shrink-0">
              <span>Page</span>
              <input
                type="number"
                min={1}
                value={pageNum}
                onChange={(e) => {
                  const nextP = Math.max(1, Number(e.target.value) || 1);
                  setPageEdits((prev) => ({ ...prev, [pageNum]: { strokes, boxes } }));
                  const existing = pageEdits[nextP];
                  setPageNum(nextP);
                  setStrokes(existing?.strokes ?? []);
                  setBoxes(existing?.boxes ?? []);
                  void loadPage(pdfPath, nextP);
                }}
                className="w-14 rounded border border-zinc-200 px-2 py-1 font-mono dark:border-zinc-800 dark:bg-zinc-950"
              />
            </label>
          )}
          <button
            type="button"
            disabled={strokes.length === 0 && boxes.length === 0}
            onClick={() => {
              if (drawTool === "redact" && boxes.length > 0) {
                setBoxes((b) => b.slice(0, -1));
              } else if (strokes.length > 0) {
                setStrokes((s) => s.slice(0, -1));
              } else if (boxes.length > 0) {
                setBoxes((b) => b.slice(0, -1));
              }
            }}
            className="inline-flex shrink-0 items-center gap-1 rounded border border-zinc-200 px-2 py-1.5 disabled:opacity-40 dark:border-zinc-800"
            title="Undo last"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setStrokes([]);
              setBoxes([]);
            }}
            className="shrink-0 whitespace-nowrap rounded border border-zinc-200 px-2.5 py-1.5 dark:border-zinc-800"
          >
            Clear
          </button>
          <button
            type="button"
            disabled={!pageImg || savingPdf}
            onClick={() => void exportMultiPagePdf()}
            className="inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-md bg-indigo-600 px-3 py-1.5 font-medium text-white hover:bg-indigo-500 disabled:opacity-40"
          >
            <FileCheck2 className="h-3.5 w-3.5" />
            {savingPdf ? "Saving PDF..." : "Save Multi-Page PDF"}
          </button>
          <button
            type="button"
            disabled={!pageImg}
            onClick={() => void exportFlattened()}
            className="inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-3 py-1.5 font-medium disabled:opacity-40 dark:border-zinc-800 dark:bg-zinc-900"
          >
            <Download className="h-3.5 w-3.5" />
            Page PNG
          </button>
        </div>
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

      <div className="flex min-h-72 items-center justify-center rounded-lg border border-dashed border-zinc-300 bg-zinc-50 p-4 dark:border-zinc-800 dark:bg-zinc-950/50">
        {pageImg ? (
          <canvas
            ref={canvasRef}
            onPointerDown={(e) => {
              e.preventDefault();
              e.currentTarget.setPointerCapture(e.pointerId);
              const p = pt(e);
              setDrawing(true);
              if (drawTool === "sign") {
                setStrokes((prev) => [...prev, { color: inkColor, points: [p] }]);
              } else {
                setBoxStart(p);
                setBoxCurrent(p);
              }
            }}
            onPointerMove={(e) => {
              if (!drawing) return;
              e.preventDefault();
              const p = pt(e);
              if (drawTool === "sign") {
                setStrokes((prev) => {
                  const next = [...prev];
                  const last = next[next.length - 1];
                  if (last) next[next.length - 1] = { ...last, points: [...last.points, p] };
                  return next;
                });
              } else {
                setBoxCurrent(p);
              }
            }}
            onPointerUp={(e) => {
              if (!drawing) return;
              setDrawing(false);
              if (drawTool === "redact") {
                commitBox(pt(e));
              }
            }}
            onPointerCancel={() => {
              if (drawing && drawTool === "redact" && boxCurrent) {
                setDrawing(false);
                commitBox(boxCurrent);
              } else if (drawing) {
                setDrawing(false);
              }
            }}
            className="max-h-[34rem] max-w-full cursor-crosshair touch-none select-none rounded border border-zinc-300 bg-white shadow-sm"
          />
        ) : (
          <p className="text-xs text-zinc-500">
            Choose a PDF page to sign with freehand ink (Blue, Black, or Red) or permanently black out sensitive text.
          </p>
        )}
      </div>
    </div>
  );
}
