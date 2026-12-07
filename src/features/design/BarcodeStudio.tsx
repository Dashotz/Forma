import { Download, ScanLine } from "lucide-react";
import { useState } from "react";

// Standard Code 39 bar/space width patterns (w = wide 3x, n = narrow 1x)
const CODE39: Record<string, string> = {
  "0": "nnnwwnwnn", "1": "wnnwnnnnw", "2": "nnwwnnnnw", "3": "wnwwnnnnn",
  "4": "nnnwwnnnw", "5": "wnnwwnnnn", "6": "nnwwwnnnn", "7": "nnnwnnwnw",
  "8": "wnnwnnwnn", "9": "nnwwnnwnn", A: "wnnnnwnnw", B: "nnwnnwnnw",
  C: "wnwnnwnnn", D: "nnnnwwnnw", E: "wnnnwwnnn", F: "nnwnwwnnn",
  G: "nnnnnwwnw", H: "wnnnnwwnn", I: "nnwnnwwnn", J: "nnnnwwwnn",
  K: "wnnnnnnww", L: "nnwnnnnww", M: "wnwnnnnwn", N: "nnnnwnnww",
  O: "wnnnwnnwn", P: "nnwnwnnwn", Q: "nnnnnnwww", R: "wnnnnnwwn",
  S: "nnwnnnwwn", T: "nnnnwnwwn", U: "wwnnnnnnw", V: "nwwnnnnnw",
  W: "wwwnnnnnn", X: "nwnnwnnnw", Y: "wwnnwnnnn", Z: "nwwnwnnnn",
  "-": "nwnnnnwnw", ".": "wwnnnnwnn", " ": "nwwnnnwnn", "$": "nwnwnwnnn",
  "/": "nwnwnnnwn", "+": "nwnnnwnwn", "%": "nnnwnwnwn", "*": "nwnnwnwnn",
};

function buildCode39Bars(raw: string): Array<{ x: number; w: number }> {
  const clean = `*${raw.toUpperCase().replace(/[^0-9A-Z\- .$/+%]/g, "") || "FORMA"}*`;
  const bars: Array<{ x: number; w: number }> = [];
  let cursor = 16;
  for (const ch of clean) {
    const pat = CODE39[ch] ?? CODE39[" "];
    for (let i = 0; i < pat.length; i++) {
      const w = pat[i] === "w" ? 6 : 2;
      if (i % 2 === 0) bars.push({ x: cursor, w });
      cursor += w;
    }
    cursor += 2; // inter-character narrow gap
  }
  return bars;
}

export function BarcodeStudio() {
  const [value, setValue] = useState("FORMA-2026");
  const [scanResult, setScanResult] = useState<string | null>(null);
  const [scanErr, setScanErr] = useState<string | null>(null);

  const bars = buildCode39Bars(value);
  const last = bars[bars.length - 1];
  const svgW = (last ? last.x + last.w : 200) + 16;
  const svgH = 110;

  const svgMarkup = `<svg xmlns="http://www.w3.org/2000/svg" width="${svgW}" height="${svgH}" viewBox="0 0 ${svgW} ${svgH}">
  <rect width="100%" height="100%" fill="#ffffff"/>
  ${bars.map((b) => `<rect x="${b.x}" y="12" width="${b.w}" height="70" fill="#09090b"/>`).join("")}
  <text x="${svgW / 2}" y="99" text-anchor="middle" font-family="monospace" font-size="13" fill="#09090b">${value.toUpperCase().replace(/[<>&"]/g, "")}</text>
</svg>`;

  const downloadSvg = () => {
    const blob = new Blob([svgMarkup], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "forma-barcode.svg";
    a.click();
    URL.revokeObjectURL(url);
  };

  const scanFile = async (file?: File) => {
    if (!file) return;
    setScanErr(null);
    setScanResult(null);
    const DetectorCtor = (
      window as unknown as {
        BarcodeDetector?: new () => {
          detect: (src: ImageBitmap) => Promise<Array<{ rawValue: string; format: string }>>;
        };
      }
    ).BarcodeDetector;
    if (!DetectorCtor) {
      setScanErr(
        "Native BarcodeDetector API is not available in this WebView runtime. Use a Chromium/Edge WebView2 build with Shape Detection enabled."
      );
      return;
    }
    try {
      const bitmap = await createImageBitmap(file);
      const detector = new DetectorCtor();
      const found = await detector.detect(bitmap);
      bitmap.close();
      if (found.length === 0) {
        setScanErr("No QR code or barcode detected in that image.");
      } else {
        setScanResult(found.map((f) => `[${f.format}] ${f.rawValue}`).join("\n"));
      }
    } catch (e) {
      setScanErr(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-lg border border-zinc-200 bg-white p-4 space-y-3 dark:border-zinc-800 dark:bg-zinc-900/60">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
            Linear Barcode Generator (Code 39 Vector SVG)
          </h3>
          <button
            type="button"
            onClick={downloadSvg}
            className="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500"
          >
            <Download className="h-3.5 w-3.5" />
            Download SVG
          </button>
        </div>
        <input
          type="text"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Alphanumeric barcode text (A-Z, 0-9, -, .)"
          className="w-full rounded-md border border-zinc-200 bg-white px-3 py-1.5 font-mono text-xs dark:border-zinc-800 dark:bg-zinc-950"
        />
        <div className="flex justify-center overflow-x-auto rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800">
          <svg width={svgW} height={svgH} viewBox={`0 0 ${svgW} ${svgH}`}>
            <rect width="100%" height="100%" fill="#ffffff" />
            {bars.map((b, i) => (
              <rect key={i} x={b.x} y={12} width={b.w} height={70} fill="#09090b" />
            ))}
            <text
              x={svgW / 2}
              y={99}
              textAnchor="middle"
              fontFamily="monospace"
              fontSize="13"
              fill="#09090b"
            >
              {value.toUpperCase()}
            </text>
          </svg>
        </div>
      </div>

      <div className="rounded-lg border border-zinc-200 bg-white p-4 space-y-3 dark:border-zinc-800 dark:bg-zinc-900/60">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
          Scan QR / Barcode from Image
        </h3>
        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200">
          <ScanLine className="h-3.5 w-3.5" />
          <span>Choose Image to Scan</span>
          <input type="file" accept="image/*" className="hidden" onChange={(e) => void scanFile(e.target.files?.[0])} />
        </label>
        {scanErr && <p className="text-xs text-amber-600 dark:text-amber-400">{scanErr}</p>}
        {scanResult && (
          <pre className="rounded bg-zinc-50 p-3 font-mono text-xs text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100 select-all">
            {scanResult}
          </pre>
        )}
      </div>
    </div>
  );
}

