import { useEffect } from "react";
import { InteractiveImageResizer } from "../../components/InteractiveImageResizer";
import type {
  FileInfo,
  ImageTargetFormat,
  JobOptions,
  ToolId,
} from "../../types/forma";

interface ImageOptionsProps {
  tool: ToolId;
  files?: FileInfo[];
  options: JobOptions;
  hasAlphaInput: boolean;
  primaryFile?: FileInfo | null;
  pillClass: (active: boolean) => string;
  update: (patch: Partial<JobOptions>) => void;
}

function mapDetectedToTarget(fmt: FileInfo["format"]): ImageTargetFormat | null {
  if (fmt === "jpeg") return "jpg";
  if (
    fmt === "png" ||
    fmt === "webp" ||
    fmt === "bmp" ||
    fmt === "tiff" ||
    fmt === "gif" ||
    fmt === "ico" ||
    fmt === "qoi"
  ) {
    return fmt;
  }
  return null;
}

export function ImageOptions({
  tool,
  files = [],
  options,
  hasAlphaInput,
  primaryFile,
  pillClass,
  update,
}: ImageOptionsProps) {
  // If all selected files share one format (e.g. all .gif), grey out that same target format
  const sameSourceTarget: ImageTargetFormat | null = (() => {
    if (files.length === 0) return null;
    const mapped = files.map((f) => mapDetectedToTarget(f.format));
    if (mapped[0] && mapped.every((m) => m === mapped[0])) return mapped[0];
    return null;
  })();

  useEffect(() => {
    if (tool !== "image-convert" || !sameSourceTarget) return;
    const cur = options.targetFormat ?? "png";
    if (cur === sameSourceTarget) {
      update({ targetFormat: sameSourceTarget === "png" ? "jpg" : "png" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tool, sameSourceTarget]);

  if (tool === "image-convert") {
    return (
      <div className="space-y-3">
        <div>
          <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
            Output format
          </label>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                "png",
                "jpg",
                "webp",
                "bmp",
                "tiff",
                "gif",
                "ico",
                "qoi",
              ] as ImageTargetFormat[]
            ).map((fmt) => {
              const isSameAsInput = sameSourceTarget === fmt;
              return (
                <button
                  key={fmt}
                  type="button"
                  disabled={isSameAsInput}
                  title={isSameAsInput ? `Input is already ${fmt.toUpperCase()}` : undefined}
                  onClick={() => update({ targetFormat: fmt })}
                  className={
                    isSameAsInput
                      ? "px-2.5 py-1.5 text-xs font-medium rounded-md border border-zinc-200 bg-zinc-100 text-zinc-400 cursor-not-allowed line-through opacity-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-600"
                      : pillClass((options.targetFormat ?? "png") === fmt)
                  }
                >
                  {fmt.toUpperCase()}
                </button>
              );
            })}
          </div>
        </div>

        {((options.targetFormat ?? "png") === "jpg" ||
          (options.targetFormat ?? "png") === "bmp") && (
          <div className="space-y-3 pt-1">
            {(options.targetFormat ?? "png") === "jpg" && (
              <>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      JPEG quality
                    </label>
                    <span className="text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
                      {options.targetSizeKb ? "Auto (Target Size)" : `${options.quality ?? 90}%`}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={50}
                    max={100}
                    disabled={Boolean(options.targetSizeKb)}
                    value={options.quality ?? 90}
                    onChange={(e) => update({ quality: Number(e.target.value) })}
                    className="w-full accent-indigo-600 disabled:opacity-40"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Target Max File Size (optional — for strict portal upload limits)
                  </label>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[
                      { kb: undefined, label: "Off" },
                      { kb: 200, label: "< 200 KB" },
                      { kb: 500, label: "< 500 KB" },
                      { kb: 1024, label: "< 1 MB" },
                      { kb: 2048, label: "< 2 MB" },
                    ].map((p) => (
                      <button
                        key={p.label}
                        type="button"
                        onClick={() => update({ targetSizeKb: p.kb })}
                        className={pillClass(options.targetSizeKb === p.kb)}
                      >
                        {p.label}
                      </button>
                    ))}
                    <input
                      type="number"
                      min={20}
                      max={20000}
                      placeholder="Custom KB"
                      value={options.targetSizeKb ?? ""}
                      onChange={(e) =>
                        update({
                          targetSizeKb: e.target.value
                            ? Math.max(20, Number(e.target.value))
                            : undefined,
                        })
                      }
                      className="w-24 rounded-md border border-zinc-200 bg-white px-2 py-1 text-xs dark:border-zinc-800 dark:bg-zinc-950"
                    />
                  </div>
                </div>
              </>
            )}

            {hasAlphaInput && (
              <div className="rounded-md border border-amber-200/80 bg-amber-50/70 p-2.5 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
                {(options.targetFormat ?? "png").toUpperCase()} does not support
                transparency. Transparent areas will be flattened onto{" "}
                <span className="font-mono font-medium">
                  {options.backgroundHex ?? "#FFFFFF"}
                </span>
                .
                <div className="mt-2 flex items-center gap-2">
                  <label className="text-[11px]">Background:</label>
                  <input
                    type="color"
                    value={options.backgroundHex ?? "#FFFFFF"}
                    onChange={(e) => update({ backgroundHex: e.target.value })}
                    className="h-6 w-8 cursor-pointer rounded border border-zinc-300 bg-transparent"
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {(options.targetFormat ?? "png") === "ico" && (
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
            Images larger than 256×256 px are automatically scaled to fit the
            standard Windows ICO icon size.
          </p>
        )}
      </div>
    );
  }

  if (tool === "image-resize") {
    return (
      <div className="space-y-4">
        {primaryFile && primaryFile.width && primaryFile.height && (
          <InteractiveImageResizer
            path={primaryFile.path}
            name={primaryFile.name}
            origWidth={primaryFile.width}
            origHeight={primaryFile.height}
            targetWidth={options.resizeWidth}
            targetHeight={options.resizeHeight}
            maintainAspectRatio={options.maintainAspectRatio ?? true}
            onChangeDimensions={(w, h) =>
              update({ resizeWidth: w, resizeHeight: h })
            }
          />
        )}

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
              Width (px)
            </label>
            <input
              type="number"
              min={1}
              max={25000}
              placeholder="Auto"
              value={options.resizeWidth ?? ""}
              onChange={(e) => {
                const nextW = e.target.value
                  ? Math.max(1, Number(e.target.value))
                  : undefined;
                if (
                  nextW &&
                  (options.maintainAspectRatio ?? true) &&
                  primaryFile?.width &&
                  primaryFile?.height
                ) {
                  const nextH = Math.max(
                    1,
                    Math.round((nextW * primaryFile.height) / primaryFile.width)
                  );
                  update({ resizeWidth: nextW, resizeHeight: nextH });
                } else {
                  update({ resizeWidth: nextW });
                }
              }}
              className="w-full rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-indigo-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
              Height (px)
            </label>
            <input
              type="number"
              min={1}
              max={25000}
              placeholder="Auto"
              value={options.resizeHeight ?? ""}
              onChange={(e) => {
                const nextH = e.target.value
                  ? Math.max(1, Number(e.target.value))
                  : undefined;
                if (
                  nextH &&
                  (options.maintainAspectRatio ?? true) &&
                  primaryFile?.width &&
                  primaryFile?.height
                ) {
                  const nextW = Math.max(
                    1,
                    Math.round((nextH * primaryFile.width) / primaryFile.height)
                  );
                  update({ resizeWidth: nextW, resizeHeight: nextH });
                } else {
                  update({ resizeHeight: nextH });
                }
              }}
              className="w-full rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-indigo-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100"
            />
          </div>
        </div>

        <label className="inline-flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
          <input
            type="checkbox"
            checked={options.maintainAspectRatio ?? true}
            onChange={(e) => update({ maintainAspectRatio: e.target.checked })}
            className="rounded border-zinc-300 accent-indigo-600"
          />
          <span>Maintain aspect ratio</span>
        </label>
      </div>
    );
  }

  return null;
}

