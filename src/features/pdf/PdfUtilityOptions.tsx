import { ImagePlus, X } from "lucide-react";
import { pickFiles } from "../../services/tauri";
import type {
  CompressionLevel,
  JobOptions,
  OcrOutputMode,
  PageNumberFormat,
  PageNumberPosition,
  ToolId,
  WatermarkPosition,
} from "../../types/forma";

interface PdfUtilityOptionsProps {
  tool: ToolId;
  options: JobOptions;
  pillClass: (active: boolean) => string;
  update: (patch: Partial<JobOptions>) => void;
}

export function PdfUtilityOptions({
  tool,
  options,
  pillClass,
  update,
}: PdfUtilityOptionsProps) {
  if (tool === "pdf-compress") {
    return (
      <div className="space-y-3">
        <div>
          <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
            Compression preset
          </label>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: "low", label: "Low (Lossless)" },
                { id: "medium", label: "Medium (Balanced)" },
                { id: "high", label: "High (Smallest)" },
              ] as Array<{ id: CompressionLevel; label: string }>
            ).map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => update({ compressionLevel: preset.id })}
                className={pillClass(
                  (options.compressionLevel ?? "medium") === preset.id
                )}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>
        <p className="text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400">
          {(options.compressionLevel ?? "medium") === "low"
            ? "Lossless mode prunes unused PDF objects and compresses streams without altering image quality."
            : "Medium and High presets re-encode embedded JPEG images at lower quality to shrink file size. Text and vector graphics remain sharp."}
        </p>
      </div>
    );
  }

  if (tool === "pdf-watermark") {
    const isPhoto = Boolean(options.watermarkImagePath);
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => update({ watermarkImagePath: undefined })}
            className={pillClass(!isPhoto)}
          >
            Text Watermark
          </button>
          <button
            type="button"
            onClick={async () => {
              const picked = await pickFiles(["png", "jpg", "jpeg", "webp", "svg"], false);
              if (picked[0]) update({ watermarkImagePath: picked[0] });
            }}
            className={`inline-flex items-center gap-1.5 ${pillClass(isPhoto)}`}
          >
            <ImagePlus className="h-3.5 w-3.5" />
            <span>{isPhoto ? "Change Logo / Photo" : "Photo / Logo Watermark"}</span>
          </button>
        </div>

        {isPhoto ? (
          <div className="flex items-center justify-between gap-2 rounded-md border border-indigo-200 bg-indigo-50/60 px-2.5 py-1.5 text-xs dark:border-indigo-500/30 dark:bg-indigo-500/10">
            <span className="truncate font-mono text-indigo-800 dark:text-indigo-200">
              {options.watermarkImagePath?.split(/[\\/]/).pop()}
            </span>
            <button
              type="button"
              onClick={() => update({ watermarkImagePath: undefined })}
              className="rounded p-0.5 text-indigo-600 hover:bg-indigo-100 dark:text-indigo-300"
              title="Clear watermark photo"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
              Watermark text
            </label>
            <input
              type="text"
              placeholder="CONFIDENTIAL"
              value={options.watermarkText ?? ""}
              onChange={(e) => update({ watermarkText: e.target.value })}
              className="w-full rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-indigo-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100"
            />
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
              Position
            </label>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: "center", label: "Center (45°)" },
                  { id: "top-right", label: "Top Right" },
                  { id: "bottom-center", label: "Bottom" },
                ] as Array<{ id: WatermarkPosition; label: string }>
              ).map((pos) => (
                <button
                  key={pos.id}
                  type="button"
                  onClick={() => update({ watermarkPosition: pos.id })}
                  className={pillClass(
                    (options.watermarkPosition ?? "center") === pos.id
                  )}
                >
                  {pos.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
              Pages (optional)
            </label>
            <input
              type="text"
              placeholder="All pages (e.g. 1-3)"
              value={options.pageRanges ?? ""}
              onChange={(e) => update({ pageRanges: e.target.value })}
              className="w-full rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-indigo-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Opacity
              </label>
              <span className="text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
                {Math.round((options.watermarkOpacity ?? 0.25) * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={10}
              max={80}
              value={Math.round((options.watermarkOpacity ?? 0.25) * 100)}
              onChange={(e) =>
                update({ watermarkOpacity: Number(e.target.value) / 100 })
              }
              className="w-full accent-indigo-600"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Font size
              </label>
              <span className="text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
                {Math.round(options.watermarkFontSize ?? 48)} pt
              </span>
            </div>
            <input
              type="range"
              min={16}
              max={84}
              step={2}
              value={Math.round(options.watermarkFontSize ?? 48)}
              onChange={(e) =>
                update({ watermarkFontSize: Number(e.target.value) })
              }
              className="w-full accent-indigo-600"
            />
          </div>
        </div>
      </div>
    );
  }

  if (tool === "pdf-page-numbers") {
    return (
      <div className="space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
              Position
            </label>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: "bottom-center", label: "Bottom Center" },
                  { id: "bottom-right", label: "Bottom Right" },
                  { id: "bottom-left", label: "Bottom Left" },
                  { id: "top-right", label: "Top Right" },
                ] as Array<{ id: PageNumberPosition; label: string }>
              ).map((pos) => (
                <button
                  key={pos.id}
                  type="button"
                  onClick={() => update({ pageNumberPosition: pos.id })}
                  className={pillClass(
                    (options.pageNumberPosition ?? "bottom-center") === pos.id
                  )}
                >
                  {pos.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
              Format
            </label>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: "page-x-of-y", label: "Page 1 of N" },
                  { id: "x-slash-y", label: "1 / N" },
                  { id: "number-only", label: "1" },
                ] as Array<{ id: PageNumberFormat; label: string }>
              ).map((fmt) => (
                <button
                  key={fmt.id}
                  type="button"
                  onClick={() => update({ pageNumberFormat: fmt.id })}
                  className={pillClass(
                    (options.pageNumberFormat ?? "page-x-of-y") === fmt.id
                  )}
                >
                  {fmt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
              Starting number
            </label>
            <input
              type="number"
              min={1}
              max={9999}
              value={options.startNumber ?? 1}
              onChange={(e) =>
                update({
                  startNumber: Math.max(1, Number(e.target.value) || 1),
                })
              }
              className="w-full rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-900 focus:border-indigo-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
              Pages (optional)
            </label>
            <input
              type="text"
              placeholder="All pages (e.g. 2-10)"
              value={options.pageRanges ?? ""}
              onChange={(e) => update({ pageRanges: e.target.value })}
              className="w-full rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-indigo-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100"
            />
          </div>
        </div>
      </div>
    );
  }

  if (tool === "pdf-ocr") {
    return (
      <div className="space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
              Output mode
            </label>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: "searchable-pdf", label: "Searchable PDF" },
                  { id: "text-file", label: "Plain Text (.txt)" },
                ] as Array<{ id: OcrOutputMode; label: string }>
              ).map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => update({ ocrOutputMode: mode.id })}
                  className={pillClass(
                    (options.ocrOutputMode ?? "searchable-pdf") === mode.id
                  )}
                >
                  {mode.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
              Pages (optional)
            </label>
            <input
              type="text"
              placeholder="All pages (e.g. 1-3)"
              value={options.pageRanges ?? ""}
              onChange={(e) => update({ pageRanges: e.target.value })}
              className="w-full rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-indigo-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100"
            />
          </div>
        </div>
        <p className="text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400">
          Runs 100% offline using Windows built-in OCR. Searchable PDF embeds an
          invisible selectable text layer without altering the visual scan.
        </p>
      </div>
    );
  }

  return null;
}

