import type {
  ImageTargetFormat,
  JobOptions,
  PageOrientation,
  PdfPageSize,
  SplitMode,
  ToolId,
} from "../../types/forma";

interface PdfCoreOptionsProps {
  tool: ToolId;
  options: JobOptions;
  pillClass: (active: boolean) => string;
  update: (patch: Partial<JobOptions>) => void;
}

export function PdfCoreOptions({
  tool,
  options,
  pillClass,
  update,
}: PdfCoreOptionsProps) {
  if (tool === "pdf-to-images") {
    return (
      <div className="space-y-3">
        <div>
          <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
            Output format
          </label>
          <div className="flex flex-wrap gap-1.5">
            {(["png", "jpg", "webp", "bmp", "tiff"] as ImageTargetFormat[]).map((fmt) => (
              <button
                key={fmt}
                type="button"
                onClick={() => update({ targetFormat: fmt })}
                className={pillClass((options.targetFormat ?? "png") === fmt)}
              >
                {fmt.toUpperCase()}
              </button>
            ))}
          </div>
        </div>

        {(options.targetFormat ?? "png") === "jpg" && (
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                JPEG quality
              </label>
              <span className="text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
                {options.quality ?? 90}%
              </span>
            </div>
            <input
              type="range"
              min={50}
              max={100}
              value={options.quality ?? 90}
              onChange={(e) => update({ quality: Number(e.target.value) })}
              className="w-full accent-indigo-600"
            />
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
              Resolution (DPI)
            </label>
            <div className="flex gap-1.5">
              {[96, 150, 300].map((dpi) => (
                <button
                  key={dpi}
                  type="button"
                  onClick={() => update({ dpi })}
                  className={pillClass((options.dpi ?? 150) === dpi)}
                >
                  {dpi} DPI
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
              placeholder="All pages (e.g. 1-3, 5)"
              value={options.pageRanges ?? ""}
              onChange={(e) => update({ pageRanges: e.target.value })}
              className="w-full rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-indigo-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100"
            />
          </div>
        </div>
      </div>
    );
  }

  if (tool === "images-to-pdf") {
    return (
      <div className="space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
              Page size
            </label>
            <div className="flex gap-1.5">
              {(
                [
                  { id: "a4", label: "A4" },
                  { id: "letter", label: "Letter" },
                  { id: "fit", label: "Fit image" },
                ] as Array<{ id: PdfPageSize; label: string }>
              ).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => update({ pageSize: s.id })}
                  className={pillClass((options.pageSize ?? "a4") === s.id)}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          {(options.pageSize ?? "a4") !== "fit" && (
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                Orientation
              </label>
              <div className="flex gap-1.5">
                {(["auto", "portrait", "landscape"] as PageOrientation[]).map(
                  (o) => (
                    <button
                      key={o}
                      type="button"
                      onClick={() => update({ orientation: o })}
                      className={pillClass(
                        (options.orientation ?? "auto") === o
                      )}
                    >
                      {o[0].toUpperCase() + o.slice(1)}
                    </button>
                  )
                )}
              </div>
            </div>
          )}
        </div>

        {(options.pageSize ?? "a4") !== "fit" && (
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Page margin
              </label>
              <span className="text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
                {options.marginMm ?? 10} mm
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={30}
              step={2}
              value={options.marginMm ?? 10}
              onChange={(e) => update({ marginMm: Number(e.target.value) })}
              className="w-full accent-indigo-600"
            />
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
            Output filename (optional)
          </label>
          <input
            type="text"
            placeholder="images_combined"
            value={options.outputName ?? ""}
            onChange={(e) => update({ outputName: e.target.value })}
            className="w-full rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-indigo-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100"
          />
        </div>
      </div>
    );
  }

  if (tool === "pdf-merge") {
    return (
      <div>
        <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
          Output filename
        </label>
        <input
          type="text"
          placeholder="merged"
          value={options.outputName ?? ""}
          onChange={(e) => update({ outputName: e.target.value })}
          className="w-full rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-indigo-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100"
        />
        <p className="mt-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
          Use the arrows in the file queue to control merge order.
        </p>
      </div>
    );
  }

  if (tool === "pdf-split") {
    return (
      <div className="space-y-3">
        <div>
          <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
            Split mode
          </label>
          <div className="flex gap-1.5">
            {(
              [
                { id: "allpages", label: "One PDF per page" },
                { id: "ranges", label: "Custom page ranges" },
              ] as Array<{ id: SplitMode; label: string }>
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => update({ splitMode: m.id })}
                className={pillClass((options.splitMode ?? "allpages") === m.id)}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        {(options.splitMode ?? "allpages") === "ranges" && (
          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
              Page ranges (each comma-separated entry creates a file)
            </label>
            <input
              type="text"
              placeholder="e.g. 1-3, 4-6, 8"
              value={options.pageRanges ?? ""}
              onChange={(e) => update({ pageRanges: e.target.value })}
              className="w-full rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-indigo-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100"
            />
          </div>
        )}
      </div>
    );
  }

  if (tool === "pdf-rotate") {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
            Rotation (clockwise)
          </label>
          <div className="flex gap-1.5">
            {[90, 180, 270].map((deg) => (
              <button
                key={deg}
                type="button"
                onClick={() => update({ rotationDegrees: deg })}
                className={pillClass((options.rotationDegrees ?? 90) === deg)}
              >
                {deg}°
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
            placeholder="All pages (e.g. 1, 3-5)"
            value={options.pageRanges ?? ""}
            onChange={(e) => update({ pageRanges: e.target.value })}
            className="w-full rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-indigo-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100"
          />
        </div>
      </div>
    );
  }

  if (tool === "markdown-to-pdf") {
    return (
      <div className="space-y-2.5">
        <div>
          <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
            Page size
          </label>
          <div className="flex gap-1.5">
            {(["a4", "letter"] as PdfPageSize[]).map((ps) => (
              <button
                key={ps}
                type="button"
                onClick={() => update({ pageSize: ps })}
                className={pillClass((options.pageSize ?? "a4") === ps)}
              >
                {ps === "a4" ? "A4" : "US Letter"}
              </button>
            ))}
          </div>
        </div>
        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
          Supports headings, bullet lists, blockquotes, horizontal rules, and fenced code blocks—100% offline.
        </p>
      </div>
    );
  }

  return null;
}

