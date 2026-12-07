import { FileUp } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { getPdfPageThumbnail, pickFiles } from "../../services/tauri";

type DiffView = "side-by-side" | "highlight";

export function PdfDiffStudio() {
  const [pdfA, setPdfA] = useState<string | null>(null);
  const [pdfB, setPdfB] = useState<string | null>(null);
  const [pageNum, setPageNum] = useState(1);
  const [imgA, setImgA] = useState<HTMLImageElement | null>(null);
  const [imgB, setImgB] = useState<HTMLImageElement | null>(null);
  const [view, setView] = useState<DiffView>("highlight");
  const [diffPct, setDiffPct] = useState<number | null>(null);
  const diffCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const loadThumb = async (path: string, page: number, setter: (el: HTMLImageElement | null) => void) => {
    const url = await getPdfPageThumbnail(path, page, 1200).catch(() => null);
    if (!url) {
      setter(null);
      return;
    }
    const img = new Image();
    img.onload = () => setter(img);
    img.src = url;
  };

  useEffect(() => {
    if (pdfA) void loadThumb(pdfA, pageNum, setImgA);
  }, [pdfA, pageNum]);

  useEffect(() => {
    if (pdfB) void loadThumb(pdfB, pageNum, setImgB);
  }, [pdfB, pageNum]);

  useEffect(() => {
    const c = diffCanvasRef.current;
    if (!c || !imgA || !imgB) {
      setDiffPct(null);
      return;
    }
    const w = Math.max(imgA.width, imgB.width);
    const h = Math.max(imgA.height, imgB.height);
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d");
    if (!ctx) return;

    const cA = document.createElement("canvas");
    cA.width = w;
    cA.height = h;
    const ctxA = cA.getContext("2d")!;
    ctxA.fillStyle = "#ffffff";
    ctxA.fillRect(0, 0, w, h);
    ctxA.drawImage(imgA, 0, 0);

    const cB = document.createElement("canvas");
    cB.width = w;
    cB.height = h;
    const ctxB = cB.getContext("2d")!;
    ctxB.fillStyle = "#ffffff";
    ctxB.fillRect(0, 0, w, h);
    ctxB.drawImage(imgB, 0, 0);

    const dA = ctxA.getImageData(0, 0, w, h).data;
    const dB = ctxB.getImageData(0, 0, w, h).data;
    const out = ctx.createImageData(w, h);
    let changed = 0;
    const total = w * h;

    for (let i = 0; i < dA.length; i += 4) {
      const delta =
        Math.abs(dA[i] - dB[i]) +
        Math.abs(dA[i + 1] - dB[i + 1]) +
        Math.abs(dA[i + 2] - dB[i + 2]);
      if (delta > 45) {
        changed += 1;
        out.data[i] = 239;
        out.data[i + 1] = 68;
        out.data[i + 2] = 68;
        out.data[i + 3] = 255;
      } else {
        // Dim unchanged content so red changes pop clearly
        const g = Math.round((dB[i] + dB[i + 1] + dB[i + 2]) / 3);
        const muted = Math.min(255, Math.round(g * 0.45 + 140));
        out.data[i] = muted;
        out.data[i + 1] = muted;
        out.data[i + 2] = muted;
        out.data[i + 3] = 255;
      }
    }
    ctx.putImageData(out, 0, 0);
    setDiffPct((changed / Math.max(1, total)) * 100);
  }, [imgA, imgB, view]);

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-zinc-200 bg-white p-4 flex flex-wrap items-center justify-between gap-2 text-xs dark:border-zinc-800 dark:bg-zinc-900/60">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={async () => {
              const p = await pickFiles(["pdf"], false);
              if (p[0]) setPdfA(p[0]);
            }}
            className="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-3 py-1.5 font-medium text-white hover:bg-indigo-500"
          >
            <FileUp className="h-3.5 w-3.5" />
            <span>{pdfA ? `A: ${pdfA.split(/[\\/]/).pop()}` : "Choose Original PDF (A)"}</span>
          </button>
          <button
            type="button"
            onClick={async () => {
              const p = await pickFiles(["pdf"], false);
              if (p[0]) setPdfB(p[0]);
            }}
            className="inline-flex items-center gap-1.5 rounded-md border border-indigo-300 bg-indigo-50 px-3 py-1.5 font-medium text-indigo-700 hover:bg-indigo-100 dark:border-indigo-500/40 dark:bg-indigo-500/15 dark:text-indigo-300"
          >
            <FileUp className="h-3.5 w-3.5" />
            <span>{pdfB ? `B: ${pdfB.split(/[\\/]/).pop()}` : "Choose Revised PDF (B)"}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1.5">
            <span>Page</span>
            <input
              type="number"
              min={1}
              value={pageNum}
              onChange={(e) => setPageNum(Math.max(1, Number(e.target.value) || 1))}
              className="w-14 rounded border border-zinc-200 px-2 py-1 font-mono dark:border-zinc-800 dark:bg-zinc-950"
            />
          </label>
          <button
            type="button"
            onClick={() => setView("highlight")}
            className={`rounded border px-2.5 py-1 ${view === "highlight" ? "border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300" : "border-zinc-200 dark:border-zinc-800"}`}
          >
            Red Diff Overlay
          </button>
          <button
            type="button"
            onClick={() => setView("side-by-side")}
            className={`rounded border px-2.5 py-1 ${view === "side-by-side" ? "border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300" : "border-zinc-200 dark:border-zinc-800"}`}
          >
            Side-by-Side
          </button>
          {diffPct !== null && (
            <span className={`rounded-full px-2.5 py-0.5 font-mono text-[11px] font-semibold ${diffPct < 0.05 ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300" : "bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300"}`}>
              {diffPct < 0.05 ? "Identical (0%)" : `${diffPct.toFixed(2)}% changed`}
            </span>
          )}
        </div>
      </div>

      {imgA && imgB ? (
        view === "highlight" ? (
          <div className="flex justify-center rounded-lg border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-800 dark:bg-zinc-950/60">
            <canvas ref={diffCanvasRef} className="max-h-[34rem] max-w-full rounded border border-zinc-300 bg-white shadow-sm" />
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-center dark:border-zinc-800 dark:bg-zinc-950/60">
              <div className="mb-2 text-[11px] font-semibold text-zinc-500">Original (A) — Page {pageNum}</div>
              <img src={imgA.src} alt="PDF A" className="mx-auto max-h-[32rem] rounded border border-zinc-300 bg-white" />
            </div>
            <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-center dark:border-zinc-800 dark:bg-zinc-950/60">
              <div className="mb-2 text-[11px] font-semibold text-zinc-500">Revised (B) — Page {pageNum}</div>
              <img src={imgB.src} alt="PDF B" className="mx-auto max-h-[32rem] rounded border border-zinc-300 bg-white" />
            </div>
          </div>
        )
      ) : (
        <div className="flex min-h-56 items-center justify-center rounded-lg border border-dashed border-zinc-300 bg-zinc-50 p-6 text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-950/50">
          Choose two PDF files above to visually compare pages and highlight pixel differences in red.
        </div>
      )}
    </div>
  );
}

