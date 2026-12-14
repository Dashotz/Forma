import { Download, Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";

type FrameStyle = "macos" | "windows" | "browser" | "phone" | "none";

const GRADIENTS = [
  { label: "Indigo", a: "#6366f1", b: "#a855f7" },
  { label: "Ocean", a: "#0ea5e9", b: "#10b981" },
  { label: "Sunset", a: "#f97316", b: "#ec4899" },
  { label: "Slate", a: "#334155", b: "#0f172a" },
  { label: "Clean", a: "#f4f4f5", b: "#e4e4e7" },
];

export function MockupStudio() {
  const [imgEl, setImgEl] = useState<HTMLImageElement | null>(null);
  const [frame, setFrame] = useState<FrameStyle>("macos");
  const [gradIdx, setGradIdx] = useState(0);
  const [padding, setPadding] = useState(48);
  const [radius, setRadius] = useState(14);
  const [title, setTitle] = useState("forma.app");
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith("image/")) {
          const f = item.getAsFile();
          if (f) {
            onFile(f);
            break;
          }
        }
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, []);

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

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !imgEl) return;
    // Preserve original screenshot resolution up to 4K (CSS scales preview cleanly)
    const natW = imgEl.naturalWidth || imgEl.width;
    const natH = imgEl.naturalHeight || imgEl.height;
    const scale = Math.min(1, 3840 / Math.max(natW, natH, 1));
    const imgW = Math.round(natW * scale);
    const imgH = Math.round(natH * scale);
    const headerH = frame === "none" || frame === "phone" ? 0 : 34;
    const bezel = frame === "phone" ? 16 : 0;

    canvas.width = imgW + padding * 2 + bezel * 2;
    canvas.height = imgH + headerH + padding * 2 + bezel * 2;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const g = GRADIENTS[gradIdx];
    const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
    grad.addColorStop(0, g.a);
    grad.addColorStop(1, g.b);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const x = padding;
    const y = padding;
    const boxW = imgW + bezel * 2;
    const boxH = imgH + headerH + bezel * 2;

    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.28)";
    ctx.shadowBlur = 32;
    ctx.shadowOffsetY = 14;
    ctx.fillStyle = frame === "phone" ? "#18181b" : "#ffffff";
    ctx.beginPath();
    ctx.roundRect(x, y, boxW, boxH, frame === "phone" ? 28 : radius);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, boxW, boxH, frame === "phone" ? 28 : radius);
    ctx.clip();

    if (headerH > 0) {
      ctx.fillStyle = "#f4f4f5";
      ctx.fillRect(x, y, boxW, headerH);
      if (frame === "macos" || frame === "browser") {
        ["#ef4444", "#f59e0b", "#22c55e"].forEach((col, i) => {
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.arc(x + 18 + i * 16, y + headerH / 2, 5, 0, Math.PI * 2);
          ctx.fill();
        });
      }
      if (frame === "windows") {
        ctx.fillStyle = "#71717a";
        ctx.font = "12px sans-serif";
        ctx.fillText("—   □   ✕", x + boxW - 68, y + 21);
      }
      if (frame === "browser") {
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.roundRect(x + 76, y + 6, Math.max(120, boxW - 152), 22, 6);
        ctx.fill();
      }
      ctx.fillStyle = "#52525b";
      ctx.font = "500 12px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(title, x + boxW / 2, y + 21);
      ctx.textAlign = "start";
    }

    ctx.drawImage(imgEl, x + bezel, y + headerH + bezel, imgW, imgH);
    ctx.restore();
  }, [imgEl, frame, gradIdx, padding, radius, title]);

  const download = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const a = document.createElement("a");
    a.href = canvas.toDataURL("image/png");
    a.download = "forma-mockup.png";
    a.click();
  };

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-zinc-200 bg-white p-4 space-y-3 dark:border-zinc-800 dark:bg-zinc-900/60">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500">
            <Upload className="h-3.5 w-3.5" />
            <span>Choose Screenshot</span>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => onFile(e.target.files?.[0])}
            />
          </label>
          <button
            type="button"
            disabled={!imgEl}
            onClick={download}
            className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
          >
            <Download className="h-3.5 w-3.5" />
            Export PNG
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {(["macos", "windows", "browser", "phone", "none"] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFrame(f)}
              className={`rounded-md border px-2.5 py-1 capitalize ${
                frame === f
                  ? "border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300"
                  : "border-zinc-200 bg-white text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400"
              }`}
            >
              {f}
            </button>
          ))}
          <div className="flex flex-wrap items-center gap-1.5 sm:ml-auto">
            {GRADIENTS.map((g, i) => (
              <button
                key={g.label}
                type="button"
                onClick={() => setGradIdx(i)}
                title={g.label}
                className={`h-6 w-6 rounded-full border-2 ${
                  gradIdx === i ? "border-zinc-900 dark:border-white" : "border-transparent"
                }`}
                style={{ background: `linear-gradient(135deg, ${g.a}, ${g.b})` }}
              />
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
          <label className="space-y-1">
            <span className="text-zinc-500">Padding: {padding}px</span>
            <input
              type="range"
              min={12}
              max={96}
              value={padding}
              onChange={(e) => setPadding(Number(e.target.value))}
              className="w-full accent-indigo-600"
            />
          </label>
          <label className="space-y-1">
            <span className="text-zinc-500">Corner Radius: {radius}px</span>
            <input
              type="range"
              min={0}
              max={28}
              value={radius}
              onChange={(e) => setRadius(Number(e.target.value))}
              className="w-full accent-indigo-600"
            />
          </label>
          <label className="space-y-1">
            <span className="text-zinc-500">Window Title</span>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded border border-zinc-200 bg-white px-2 py-1 dark:border-zinc-800 dark:bg-zinc-950"
            />
          </label>
        </div>
      </div>

      <div className="flex min-h-64 items-center justify-center rounded-lg border border-dashed border-zinc-300 bg-zinc-50 p-4 dark:border-zinc-800 dark:bg-zinc-950/50">
        {imgEl ? (
          <canvas ref={canvasRef} className="max-h-[28rem] max-w-full rounded shadow-sm" />
        ) : (
          <p className="text-xs text-zinc-500">
            Choose any screenshot or press Ctrl+V to paste from clipboard and wrap it in a macOS, Windows, Browser, or Phone frame.
          </p>
        )}
      </div>
    </div>
  );
}

