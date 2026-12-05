import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { contrastRatio, hexToRgb, rgbToHsl } from "./colorUtils";

export function ColorStudio() {
  const [fg, setFg] = useState("#4f46e5");
  const [bg, setBg] = useState("#ffffff");
  const [gradA, setGradA] = useState("#4f46e5");
  const [gradB, setGradB] = useState("#06b6d4");
  const [angle, setAngle] = useState(135);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const rgb = hexToRgb(fg);
  const hsl = rgb ? rgbToHsl(rgb) : null;
  const ratio = contrastRatio(fg, bg);
  const cssGrad = `linear-gradient(${angle}deg, ${gradA}, ${gradB})`;

  const copy = async (k: string, val: string) => {
    await navigator.clipboard.writeText(val).catch(() => {});
    setCopiedKey(k);
    setTimeout(() => setCopiedKey(null), 1500);
  };

  return (
    <div className="space-y-5">
      {/* Color Converter + WCAG Contrast */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-lg border border-zinc-200 bg-white p-4 space-y-3 dark:border-zinc-800 dark:bg-zinc-900/60">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
            Color Converter (HEX · RGB · HSL)
          </h3>
          <div className="flex items-center gap-3">
            <input
              type="color"
              value={rgb ? fg : "#4f46e5"}
              onChange={(e) => setFg(e.target.value)}
              className="h-10 w-14 cursor-pointer rounded border border-zinc-200 bg-transparent"
            />
            <input
              type="text"
              value={fg}
              onChange={(e) => setFg(e.target.value)}
              className="flex-1 rounded-md border border-zinc-200 bg-white px-3 py-1.5 font-mono text-xs dark:border-zinc-800 dark:bg-zinc-950"
            />
          </div>
          {rgb && hsl && (
            <div className="space-y-1.5 font-mono text-xs">
              {[
                { k: "hex", v: fg.toUpperCase() },
                { k: "rgb", v: `rgb(${rgb.r}, ${rgb.g}, ${rgb.b})` },
                { k: "hsl", v: `hsl(${hsl.h}, ${hsl.s}%, ${hsl.l}%)` },
              ].map((row) => (
                <div
                  key={row.k}
                  className="flex items-center justify-between rounded bg-zinc-50 px-2.5 py-1.5 dark:bg-zinc-950"
                >
                  <span>{row.v}</span>
                  <button
                    type="button"
                    onClick={() => void copy(row.k, row.v)}
                    className="inline-flex items-center gap-1 text-[11px] text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
                  >
                    {copiedKey === row.k ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-lg border border-zinc-200 bg-white p-4 space-y-3 dark:border-zinc-800 dark:bg-zinc-900/60">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
            WCAG 2.1 Contrast Checker
          </h3>
          <div className="flex items-center gap-3">
            <label className="text-xs text-zinc-600 dark:text-zinc-400">Background</label>
            <input
              type="color"
              value={hexToRgb(bg) ? bg : "#ffffff"}
              onChange={(e) => setBg(e.target.value)}
              className="h-8 w-12 cursor-pointer rounded border border-zinc-200 bg-transparent"
            />
            <input
              type="text"
              value={bg}
              onChange={(e) => setBg(e.target.value)}
              className="w-28 rounded-md border border-zinc-200 bg-white px-2.5 py-1 font-mono text-xs dark:border-zinc-800 dark:bg-zinc-950"
            />
          </div>
          <div
            className="rounded-lg border border-zinc-200 p-4 text-center"
            style={{ backgroundColor: bg, color: fg }}
          >
            <div className="text-base font-semibold">Sample Heading Text</div>
            <div className="text-xs mt-1">
              Normal body text preview against background
            </div>
          </div>
          {ratio !== null && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-mono font-semibold text-zinc-900 dark:text-zinc-100">
                Ratio: {ratio.toFixed(2)} : 1
              </span>
              <span className={`rounded px-2 py-0.5 font-medium ${ratio >= 4.5 ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300" : "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300"}`}>
                AA Normal {ratio >= 4.5 ? "PASS" : "FAIL"}
              </span>
              <span className={`rounded px-2 py-0.5 font-medium ${ratio >= 7 ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300" : "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400"}`}>
                AAA {ratio >= 7 ? "PASS" : "FAIL"}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* CSS Gradient Builder */}
      <div className="rounded-lg border border-zinc-200 bg-white p-4 space-y-3 dark:border-zinc-800 dark:bg-zinc-900/60">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
            CSS Gradient Builder
          </h3>
          <button
            type="button"
            onClick={() => void copy("grad", `background: ${cssGrad};`)}
            className="inline-flex items-center gap-1 rounded border border-zinc-200 px-2 py-0.5 text-xs dark:border-zinc-800"
          >
            {copiedKey === "grad" ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copiedKey === "grad" ? "Copied CSS" : "Copy CSS"}</span>
          </button>
        </div>
        <div className="h-24 w-full rounded-lg border border-zinc-200 dark:border-zinc-800" style={{ background: cssGrad }} />
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <label className="flex items-center gap-1.5">
            <span>From</span>
            <input type="color" value={gradA} onChange={(e) => setGradA(e.target.value)} className="h-7 w-10 rounded" />
          </label>
          <label className="flex items-center gap-1.5">
            <span>To</span>
            <input type="color" value={gradB} onChange={(e) => setGradB(e.target.value)} className="h-7 w-10 rounded" />
          </label>
          <label className="flex items-center gap-2">
            <span>Angle: {angle}°</span>
            <input
              type="range"
              min={0}
              max={360}
              value={angle}
              onChange={(e) => setAngle(Number(e.target.value))}
              className="w-32 accent-indigo-600"
            />
          </label>
        </div>
        <div className="rounded bg-zinc-50 px-3 py-2 font-mono text-xs text-zinc-700 dark:bg-zinc-950 dark:text-zinc-300 select-all">
          background: {cssGrad};
        </div>
      </div>
    </div>
  );
}

