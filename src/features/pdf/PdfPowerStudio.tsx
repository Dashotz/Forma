import { FileDiff, FileSearch, FileText, Grid2x2, Hash, ShieldOff } from "lucide-react";
import { useState } from "react";
import {
  batesNumberPdf,
  getAndroidPdfBridge,
  inspectPdfAdvanced,
  nupPdf,
  openOutputFile,
  pdfToText,
  pickFiles,
  removePdfWatermark,
  stripOfficeMetadata,
  stripPdfMetadata,
} from "../../services/tauri";
import {
  formatBytes,
  type OutputArtifact,
  type PdfAdvancedReport,
} from "../../types/forma";
import { PdfDiffStudio } from "./PdfDiffStudio";

export function PdfPowerStudio() {
  const [tab, setTab] = useState<"inspect" | "diff" | "office-clean">("inspect");
  const [pdfPath, setPdfPath] = useState<string | null>(null);
  const [report, setReport] = useState<PdfAdvancedReport | null>(null);
  const [prefix, setPrefix] = useState("CASE-");
  const [startNum, setStartNum] = useState(1);
  const [padDigits, setPadDigits] = useState(4);
  const [wmText, setWmText] = useState("CONFIDENTIAL");
  const [stripTransparent, setStripTransparent] = useState(true);
  const [artifact, setArtifact] = useState<OutputArtifact | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const choosePdf = async () => {
    const picked = await pickFiles(["pdf"], false);
    if (!picked[0]) return;
    setPdfPath(picked[0]);
    setArtifact(null);
    setError(null);
    setBusy(true);
    try {
      const res = await inspectPdfAdvanced(picked[0]);
      setReport(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const runAction = async (fn: () => Promise<OutputArtifact | null>) => {
    setBusy(true);
    setError(null);
    try {
      const out = await fn();
      setArtifact(out);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5">
        {(
          [
            ["inspect", "PDF Analyzer, N-Up & Bates", FileSearch],
            ["diff", "Compare 2 PDFs (Visual Diff)", FileDiff],
            ["office-clean", "Office Metadata Stripper (.docx/.xlsx/.pptx)", ShieldOff],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => {
              setTab(id);
              setError(null);
            }}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium ${
              tab === id
                ? "border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300"
                : "border-zinc-200 bg-white text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400"
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {tab === "diff" && <PdfDiffStudio />}

      {tab === "office-clean" && (
        <div className="rounded-lg border border-zinc-200 bg-white p-4 space-y-3 dark:border-zinc-800 dark:bg-zinc-900/60">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                Office Metadata Stripper
              </h3>
              <p className="text-xs text-zinc-500 mt-0.5">
                Removes Author, Company, Last Modified By, and Custom Properties from Word (.docx), Excel (.xlsx), and PowerPoint (.pptx) offline.
              </p>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                const picked = await pickFiles(["docx", "xlsx", "pptx"], false);
                if (picked[0]) await runAction(() => stripOfficeMetadata(picked[0]));
              }}
              className="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500"
            >
              <ShieldOff className="h-3.5 w-3.5" />
              Choose Office File &amp; Clean
            </button>
          </div>
          {error && (
            <div className="rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">
              {error}
            </div>
          )}
          {artifact && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-300">
              <span className="min-w-0 break-all">
                Saved <strong>{artifact.name}</strong> ({formatBytes(artifact.sizeBytes)})
              </span>
              <button
                type="button"
                onClick={() => void openOutputFile(artifact.path)}
                className="shrink-0 whitespace-nowrap rounded border border-emerald-300 px-2 py-0.5 font-medium hover:bg-emerald-100 dark:border-emerald-800"
              >
                Open
              </button>
            </div>
          )}
        </div>
      )}

      {tab === "inspect" && (
        <>
      <div className="rounded-lg border border-zinc-200 bg-white p-4 space-y-3 dark:border-zinc-800 dark:bg-zinc-900/60">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0 flex-1">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
              PDF Analyzer, Metadata Stripper, Text Extractor &amp; Bates Numbering
            </h3>
            <p className="text-xs text-zinc-500 mt-0.5 break-all">
              {pdfPath ?? "Choose a PDF file to inspect fonts, objects, metadata, or run power tools."}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void choosePdf()}
            className="inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500"
          >
            <FileSearch className="h-3.5 w-3.5" />
            Choose PDF
          </button>
        </div>

        {error && (
          <div className="rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">
            {error}
          </div>
        )}

        {artifact && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-300">
            <span className="min-w-0 break-all">
              Saved <strong>{artifact.name}</strong> ({formatBytes(artifact.sizeBytes)})
            </span>
            <button
              type="button"
              onClick={() => void openOutputFile(artifact.path)}
              className="shrink-0 whitespace-nowrap rounded border border-emerald-300 px-2 py-0.5 font-medium hover:bg-emerald-100 dark:border-emerald-800"
            >
              Open
            </button>
          </div>
        )}
      </div>

      {report && pdfPath && (
        <>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 text-xs">
            {[
              ["Pages", String(report.pageCount)],
              ["File Size", formatBytes(report.sizeBytes)],
              ["PDF Version", `PDF ${report.version}`],
              ["Objects", report.objectCount.toLocaleString()],
            ].map(([k, v]) => (
              <div key={k} className="rounded-lg border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900/60">
                <div className="text-[10px] uppercase text-zinc-400">{k}</div>
                <div className="mt-0.5 font-semibold text-zinc-900 dark:text-zinc-100">{v}</div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="rounded-lg border border-zinc-200 bg-white p-4 space-y-2 dark:border-zinc-800 dark:bg-zinc-900/60">
              <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                Embedded Fonts ({report.fonts.length})
              </div>
              <div className="max-h-36 overflow-y-auto font-mono text-[11px] text-zinc-700 dark:text-zinc-300 space-y-0.5">
                {report.fonts.length > 0 ? (
                  report.fonts.map((f) => <div key={f}>{f}</div>)
                ) : (
                  <div className="text-zinc-400">No embedded font descriptors found.</div>
                )}
              </div>
            </div>

            <div className="rounded-lg border border-zinc-200 bg-white p-4 space-y-2 dark:border-zinc-800 dark:bg-zinc-900/60">
              <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                Document Metadata ({report.metadata.length})
              </div>
              <div className="max-h-36 overflow-y-auto text-[11px] space-y-1">
                {report.metadata.length > 0 ? (
                  report.metadata.map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-2 font-mono">
                      <span className="text-zinc-500">{k}:</span>
                      <span className="truncate text-zinc-800 dark:text-zinc-200">{v}</span>
                    </div>
                  ))
                ) : (
                  <div className="text-zinc-400">No /Info metadata dictionary present.</div>
                )}
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-zinc-200 bg-white p-4 space-y-3 dark:border-zinc-800 dark:bg-zinc-900/60">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void runAction(() => stripPdfMetadata(pdfPath))}
                className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
              >
                <ShieldOff className="h-3.5 w-3.5" />
                Strip All Metadata
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void runAction(() => pdfToText(pdfPath))}
                className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
              >
                <FileText className="h-3.5 w-3.5" />
                Extract Plain Text (.txt)
              </button>
              {!getAndroidPdfBridge() && (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void runAction(() => nupPdf(pdfPath, 2))}
                    className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
                  >
                    <Grid2x2 className="h-3.5 w-3.5" />
                    2-Up Print Sheet
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void runAction(() => nupPdf(pdfPath, 4))}
                    className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
                  >
                    <Grid2x2 className="h-3.5 w-3.5" />
                    4-Up Print Sheet
                  </button>
                </>
              )}
            </div>

            <div className="border-t border-zinc-200 pt-3 flex flex-wrap items-end gap-2 text-xs dark:border-zinc-800">
              <label className="space-y-1">
                <span className="text-zinc-500 block">Bates Prefix</span>
                <input
                  type="text"
                  value={prefix}
                  onChange={(e) => setPrefix(e.target.value)}
                  className="w-28 rounded border border-zinc-200 px-2 py-1 font-mono dark:border-zinc-800 dark:bg-zinc-950"
                />
              </label>
              <label className="space-y-1">
                <span className="text-zinc-500 block">Start #</span>
                <input
                  type="number"
                  min={1}
                  value={startNum}
                  onChange={(e) => setStartNum(Math.max(1, Number(e.target.value) || 1))}
                  className="w-20 rounded border border-zinc-200 px-2 py-1 font-mono dark:border-zinc-800 dark:bg-zinc-950"
                />
              </label>
              <label className="space-y-1">
                <span className="text-zinc-500 block">Digits</span>
                <input
                  type="number"
                  min={2}
                  max={8}
                  value={padDigits}
                  onChange={(e) => setPadDigits(Math.max(2, Number(e.target.value) || 4))}
                  className="w-16 rounded border border-zinc-200 px-2 py-1 font-mono dark:border-zinc-800 dark:bg-zinc-950"
                />
              </label>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void runAction(() => batesNumberPdf(pdfPath, prefix, startNum, padDigits))
                }
                className="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500"
              >
                <Hash className="h-3.5 w-3.5" />
                Stamp Bates Numbers
              </button>
            </div>

            <div className="border-t border-zinc-200 pt-3 flex flex-wrap items-end gap-2 text-xs dark:border-zinc-800">
              <label className="space-y-1">
                <span className="text-zinc-500 block">Remove Watermark Text</span>
                <input
                  type="text"
                  value={wmText}
                  onChange={(e) => setWmText(e.target.value)}
                  placeholder="DRAFT, CONFIDENTIAL..."
                  className="w-44 rounded border border-zinc-200 px-2 py-1 dark:border-zinc-800 dark:bg-zinc-950"
                />
              </label>
              <label className="inline-flex items-center gap-1.5 py-1.5 text-zinc-600 dark:text-zinc-300">
                <input
                  type="checkbox"
                  checked={stripTransparent}
                  onChange={(e) => setStripTransparent(e.target.checked)}
                  className="accent-indigo-600"
                />
                <span>Strip transparent overlays</span>
              </label>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void runAction(() => removePdfWatermark(pdfPath, wmText, stripTransparent))
                }
                className="inline-flex items-center gap-1.5 rounded-md bg-rose-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-500"
              >
                <ShieldOff className="h-3.5 w-3.5" />
                Remove Watermark
              </button>
            </div>
          </div>
        </>
      )}
        </>
      )}
    </div>
  );
}

