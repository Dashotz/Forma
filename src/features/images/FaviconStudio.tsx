import { Check, CheckCircle2, Copy, Download, ExternalLink, FolderOpen, Globe, Package, Smartphone, Upload } from "lucide-react";
import { useMemo, useState } from "react";
import { openOutputFile, revealInFolder, saveCapturedMedia } from "../../services/tauri";
import type { OutputArtifact } from "../../types/forma";

const SIZES = [
  { size: 16, stem: "favicon-16x16", label: "Browser Tab", desc: "16×16 px" },
  { size: 32, stem: "favicon-32x32", label: "Standard Favicon", desc: "32×32 px" },
  { size: 180, stem: "apple-touch-icon", label: "Apple Touch", desc: "180×180 px" },
  { size: 192, stem: "android-chrome-192x192", label: "Android Icon", desc: "192×192 px" },
  { size: 512, stem: "android-chrome-512x512", label: "PWA / Store", desc: "512×512 px" },
] as const;

const HTML_SNIPPET = `<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">
<link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png">
<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">`;

type IconShape = "rounded" | "circle" | "square";

export function FaviconStudio() {
  const [imgEl, setImgEl] = useState<HTMLImageElement | null>(null);
  const [letter, setLetter] = useState("F");
  const [bg, setBg] = useState("#4f46e5");
  const [fg, setFg] = useState("#ffffff");
  const [shape, setShape] = useState<IconShape>("rounded");
  const [padPct, setPadPct] = useState(10);
  const [copied, setCopied] = useState(false);
  const [savedList, setSavedList] = useState<OutputArtifact[]>([]);
  const [savingAll, setSavingAll] = useState(false);

  const onFile = (file?: File) => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      setImgEl(img);
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  const renderCanvas = (size: number): HTMLCanvasElement => {
    const c = document.createElement("canvas");
    c.width = size;
    c.height = size;
    const ctx = c.getContext("2d");
    if (!ctx) return c;

    ctx.save();
    if (shape === "rounded") {
      ctx.beginPath();
      ctx.roundRect(0, 0, size, size, size * 0.22);
      ctx.clip();
    } else if (shape === "circle") {
      ctx.beginPath();
      ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
      ctx.clip();
    }

    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, size, size);

    const pad = Math.round((size * padPct) / 100);
    const inner = Math.max(1, size - pad * 2);

    if (imgEl) {
      const iw = imgEl.naturalWidth || imgEl.width;
      const ih = imgEl.naturalHeight || imgEl.height;
      const scale = Math.min(inner / iw, inner / ih);
      const dw = iw * scale;
      const dh = ih * scale;
      ctx.drawImage(imgEl, (size - dw) / 2, (size - dh) / 2, dw, dh);
    } else {
      ctx.fillStyle = fg;
      ctx.font = `700 ${Math.round(inner * 0.68)}px system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(letter.slice(0, 2) || "F", size / 2, size / 2 + size * 0.03);
    }
    ctx.restore();
    return c;
  };

  const previewUrl = useMemo(
    () => renderCanvas(128).toDataURL("image/png"),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [imgEl, letter, bg, fg, shape, padPct],
  );

  const saveOneSize = async (size: number, stem: string): Promise<OutputArtifact | null> => {
    const c = renderCanvas(size);
    const blob = await new Promise<Blob | null>((res) => c.toBlob(res, "image/png"));
    if (!blob) return null;
    const bytes = new Uint8Array(await blob.arrayBuffer());
    try {
      const art = await saveCapturedMedia(bytes, "png", stem, null);
      return art;
    } catch {
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${stem}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      return null;
    }
  };

  const handleDownloadOne = async (size: number, stem: string) => {
    const art = await saveOneSize(size, stem);
    if (art) setSavedList([art]);
  };

  const handleDownloadAll = async () => {
    setSavingAll(true);
    const out: OutputArtifact[] = [];
    for (const s of SIZES) {
      const art = await saveOneSize(s.size, s.stem);
      if (art) out.push(art);
    }
    if (out.length > 0) setSavedList(out);
    setSavingAll(false);
  };

  return (
    <div className="space-y-4">
      {/* Controls + Live Context Previews */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2 rounded-lg border border-zinc-200 bg-white p-4 space-y-3.5 dark:border-zinc-800 dark:bg-zinc-900/60">
          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-indigo-600 px-3 py-1.5 font-medium text-white hover:bg-indigo-500">
              <Upload className="h-3.5 w-3.5" />
              <span>{imgEl ? "Change Logo" : "Upload Logo"}</span>
              <input type="file" accept="image/*" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
            </label>
            {imgEl && (
              <button type="button" onClick={() => setImgEl(null)} className="rounded-md border border-zinc-200 px-2.5 py-1.5 hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-800">
                Use Letter / Emoji
              </button>
            )}
            <button
              type="button"
              disabled={savingAll}
              onClick={() => void handleDownloadAll()}
              className="sm:ml-auto shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 rounded-md border border-indigo-300 bg-indigo-50 px-3 py-1.5 font-medium text-indigo-700 hover:bg-indigo-100 disabled:opacity-50 dark:border-indigo-500/40 dark:bg-indigo-500/15 dark:text-indigo-300"
            >
              <Package className="h-3.5 w-3.5" />
              <span>{savingAll ? "Saving..." : "Save All 5 Sizes"}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs">
            {!imgEl && (
              <label className="flex items-center gap-1.5">
                <span className="text-zinc-500">Text</span>
                <input
                  type="text"
                  value={letter}
                  maxLength={2}
                  onChange={(e) => setLetter(e.target.value)}
                  className="w-14 rounded border border-zinc-200 px-2 py-1 text-center font-bold dark:border-zinc-800 dark:bg-zinc-950"
                />
              </label>
            )}
            <label className="flex items-center gap-1.5">
              <span className="text-zinc-500">Background</span>
              <input type="color" value={bg} onChange={(e) => setBg(e.target.value)} className="h-7 w-9 cursor-pointer rounded" />
            </label>
            {!imgEl && (
              <label className="flex items-center gap-1.5">
                <span className="text-zinc-500">Ink</span>
                <input type="color" value={fg} onChange={(e) => setFg(e.target.value)} className="h-7 w-9 cursor-pointer rounded" />
              </label>
            )}
            <label className="flex items-center gap-2">
              <span className="text-zinc-500">Padding: {padPct}%</span>
              <input type="range" min={0} max={28} value={padPct} onChange={(e) => setPadPct(Number(e.target.value))} className="w-24 accent-indigo-600" />
            </label>
          </div>

          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-zinc-500 mr-1">Shape:</span>
            {(["rounded", "circle", "square"] as const).map((sh) => (
              <button
                key={sh}
                type="button"
                onClick={() => setShape(sh)}
                className={`rounded-md border px-2.5 py-1 capitalize ${
                  shape === sh
                    ? "border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300"
                    : "border-zinc-200 text-zinc-600 dark:border-zinc-800 dark:text-zinc-400"
                }`}
              >
                {sh}
              </button>
            ))}
          </div>
        </div>

        {/* Real-world preview card */}
        <div className="rounded-lg border border-zinc-200 bg-zinc-50/70 p-4 space-y-3 dark:border-zinc-800 dark:bg-zinc-950/60">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
            Live Preview
          </div>
          <div className="rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 flex items-center gap-2 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
            <Globe className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
            <img src={previewUrl} alt="Browser tab" className="h-4 w-4 shrink-0" />
            <span className="truncate text-xs font-medium text-zinc-700 dark:text-zinc-300">
              My App — Browser Tab
            </span>
          </div>
          <div className="flex items-center gap-3 pt-1">
            <div className="flex flex-col items-center gap-1">
              <img src={previewUrl} alt="Home screen icon" className="h-14 w-14 shadow-sm" />
              <span className="inline-flex items-center gap-1 text-[10px] text-zinc-500">
                <Smartphone className="h-3 w-3" /> Mobile App
              </span>
            </div>
            <p className="text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400">
              Click any size card below or <strong>Save All 5 Sizes</strong> to export crisp PNG icons directly to your Downloads folder.
            </p>
          </div>
        </div>
      </div>

      {savedList.length > 0 && (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs dark:border-emerald-500/30 dark:bg-emerald-500/10">
          <span className="inline-flex items-center gap-1.5 text-emerald-800 dark:text-emerald-300 truncate">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            Saved {savedList.length === 1 ? savedList[0].name : `${savedList.length} icon files`}
          </span>
          <div className="flex gap-1.5 shrink-0">
            <button type="button" onClick={() => void revealInFolder(savedList[0].path)} className="inline-flex items-center gap-1 rounded border border-zinc-200 bg-white px-2 py-1 text-[11px] dark:border-zinc-800 dark:bg-zinc-900">
              <FolderOpen className="h-3 w-3" /> Open Folder
            </button>
            <button type="button" onClick={() => void openOutputFile(savedList[0].path)} className="inline-flex items-center gap-1 rounded border border-zinc-200 bg-white px-2 py-1 text-[11px] dark:border-zinc-800 dark:bg-zinc-900">
              <ExternalLink className="h-3 w-3" /> Open
            </button>
          </div>
        </div>
      )}

      {/* Size cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {SIZES.map((s) => (
          <div
            key={s.size}
            className="flex flex-col items-center justify-between rounded-lg border border-zinc-200 bg-white p-3.5 space-y-2.5 transition-colors hover:border-indigo-300 dark:border-zinc-800 dark:bg-zinc-900/60 dark:hover:border-indigo-500/40"
          >
            <img src={previewUrl} alt={s.label} className="h-12 w-12 object-contain" />
            <div className="text-center">
              <div className="text-xs font-medium text-zinc-800 dark:text-zinc-200">{s.label}</div>
              <div className="text-[11px] font-mono text-zinc-400">{s.desc}</div>
            </div>
            <button
              type="button"
              onClick={() => void handleDownloadOne(s.size, s.stem)}
              className="w-full inline-flex items-center justify-center gap-1 rounded-md border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-[11px] font-medium text-zinc-700 hover:bg-indigo-50 hover:border-indigo-300 hover:text-indigo-700 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:bg-indigo-500/15"
            >
              <Download className="h-3 w-3" />
              Save PNG
            </button>
          </div>
        ))}
      </div>

      {/* HTML snippet */}
      <div className="rounded-lg border border-zinc-200 bg-white p-4 space-y-2 dark:border-zinc-800 dark:bg-zinc-900/60">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
            HTML Head Snippet
          </span>
          <button
            type="button"
            onClick={async () => {
              await navigator.clipboard.writeText(HTML_SNIPPET).catch(() => {});
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
            className="inline-flex items-center gap-1 rounded border border-zinc-200 px-2 py-0.5 text-xs dark:border-zinc-800"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? "Copied" : "Copy"}</span>
          </button>
        </div>
        <pre className="overflow-x-auto rounded bg-zinc-50 p-2.5 font-mono text-[11px] text-zinc-700 dark:bg-zinc-950 dark:text-zinc-300">
          {HTML_SNIPPET}
        </pre>
      </div>
    </div>
  );
}
