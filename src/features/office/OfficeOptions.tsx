import { getAndroidPdfBridge } from "../../services/tauri";
import type { JobOptions, ToolId } from "../../types/forma";

interface OfficeOptionsProps {
  tool: ToolId;
  fileCount?: number;
  options: JobOptions;
  pillClass: (active: boolean) => string;
  update: (patch: Partial<JobOptions>) => void;
}

export function OfficeOptions({
  tool,
  fileCount = 0,
  options,
  pillClass,
  update,
}: OfficeOptionsProps) {
  const isAndroid = Boolean(getAndroidPdfBridge());

  if (tool === "office-to-pdf") {
    return (
      <p className="text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
        {isAndroid
          ? "Converts Word (.docx), Excel (.xlsx), and PowerPoint (.pptx) files to PDF 100% offline using Forma's built-in Rust converter."
          : "Converts Word, Excel, and PowerPoint files to PDF locally using your installed Microsoft Office or LibreOffice engine (with a built-in offline fallback)—no files are uploaded."}
      </p>
    );
  }

  if (tool === "pdf-to-word") {
    const mode = isAndroid ? "editable" : (options.pdfToWordMode ?? "editable");
    return (
      <div className="space-y-3">
        {!isAndroid && (
          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
              Layout Mode
            </label>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => update({ pdfToWordMode: "editable" })}
                className={pillClass(mode === "editable")}
              >
                Editable Reflow (Word)
              </button>
              <button
                type="button"
                onClick={() => update({ pdfToWordMode: "exact" })}
                className={pillClass(mode === "exact")}
              >
                Exact Visual Layout (Zero Overlap Shift)
              </button>
            </div>
          </div>
        )}

        <div className="rounded-md border border-amber-200/80 bg-amber-50/70 p-2.5 text-xs leading-relaxed text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
          {isAndroid ? (
            <>
              <strong>Offline Word Export:</strong> Extracts text from your PDF into an editable Word (<code>.docx</code>) file 100% offline on your device.
            </>
          ) : mode === "exact" ? (
            <>
              <strong>Exact Visual Layout:</strong> Renders each PDF page at 200
              DPI and embeds it full-bleed inside Word (.docx)—ideal for
              overlapping text, photos, seals, watermarks, or complex forms with
              0% layout shift.
            </>
          ) : (
            <>
              <strong>Editable Reflow:</strong> Uses Microsoft Word&apos;s
              native PDF Reflow engine offline when installed (preserving
              editable text, tables, and formatting), or falls back to text
              extraction.
            </>
          )}
        </div>
      </div>
    );
  }

  if (tool === "pdf-to-excel") {
    const mode = options.pdfToExcelMode ?? "auto";
    return (
      <div className="space-y-3">
        <div>
          <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
            Extraction Mode
          </label>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => update({ pdfToExcelMode: "auto" })}
              className={pillClass(mode === "auto")}
            >
              Auto (Office Bordered + Grid)
            </button>
            <button
              type="button"
              onClick={() => update({ pdfToExcelMode: "grid" })}
              className={pillClass(mode === "grid")}
            >
              Instant Coordinate Grid (Pure Rust)
            </button>
          </div>
        </div>
        <div className="rounded-md border border-amber-200/80 bg-amber-50/70 p-2.5 text-xs leading-relaxed text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
          {mode === "grid" ? (
            <>
              <strong>Instant Coordinate Grid:</strong> Extracts tables directly
              from PDF (X, Y) coordinates in milliseconds—ideal for borderless
              tables or when you want instant extraction without launching
              Office.
            </>
          ) : (
            <>
              <strong>Auto Mode:</strong> Uses Microsoft Office offline for
              formatted bordered tables and automatically falls back to the
              exact PDF (X, Y) coordinate grid for borderless tables.
            </>
          )}
        </div>
      </div>
    );
  }

  if (tool === "pdf-to-pptx") {
    const dpi = options.dpi ?? 200;
    return (
      <div className="space-y-3">
        <div>
          <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
            Slide Visual Quality
          </label>
          <div className="flex flex-wrap gap-2">
            {(
              [
                [150, "150 DPI · Fast"],
                [200, "200 DPI · Sharp"],
                [300, "300 DPI · Print Ultra"],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => update({ dpi: val })}
                className={pillClass(dpi === val)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        {fileCount >= 2 && (
          <div className="space-y-2 rounded-md border border-indigo-200/80 bg-indigo-50/50 p-3 dark:border-indigo-500/30 dark:bg-indigo-500/10">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-zinc-800 dark:text-zinc-200 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(options.pptxMergeAll)}
                onChange={(e) => update({ pptxMergeAll: e.target.checked })}
                className="h-3.5 w-3.5 accent-indigo-600"
              />
              <span>Merge all {fileCount} PDFs into 1 PowerPoint (.pptx)</span>
            </label>
            {options.pptxMergeAll && (
              <input
                type="text"
                placeholder="Output filename (default: merged_presentation)"
                value={options.outputName ?? ""}
                onChange={(e) => update({ outputName: e.target.value })}
                className="w-full rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs dark:border-zinc-800 dark:bg-zinc-950"
              />
            )}
          </div>
        )}
        <p className="text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
          Renders each PDF page into a pixel-exact PowerPoint (.pptx) slide
          locally, preserving overlapping text, photos, seals, and exact page
          aspect ratio.
        </p>
      </div>
    );
  }

  if (tool === "csv-to-excel") {
    return (
      <p className="text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
        Parses UTF-8 CSV and TSV files (including quoted commas and escaped
        quotes) into clean, auto-fitted Excel (.xlsx) workbooks 100% offline.
      </p>
    );
  }

  return null;
}

