import { InteractiveImageResizer } from "../../components/InteractiveImageResizer";
import type {
  FileInfo,
  ImageTargetFormat,
  JobOptions,
  ToolId,
} from "../../types/forma";

interface ImageOptionsProps {
  tool: ToolId;
  options: JobOptions;
  hasAlphaInput: boolean;
  primaryFile?: FileInfo | null;
  pillClass: (active: boolean) => string;
  update: (patch: Partial<JobOptions>) => void;
}

export function ImageOptions({
  tool,
  options,
  hasAlphaInput,
  primaryFile,
  pillClass,
  update,
}: ImageOptionsProps) {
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
            ).map((fmt) => (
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

        {((options.targetFormat ?? "png") === "jpg" ||
          (options.targetFormat ?? "png") === "bmp") && (
          <div className="space-y-3 pt-1">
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

