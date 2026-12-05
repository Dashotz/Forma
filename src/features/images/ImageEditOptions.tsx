import type {
  ImageEditOptions as ImageEditOpts,
  ImageTargetFormat,
  JobOptions,
} from "../../types/forma";

interface ImageEditOptionsProps {
  options: JobOptions;
  pillClass: (active: boolean) => string;
  update: (patch: Partial<JobOptions>) => void;
}

export function ImageEditOptions({
  options,
  pillClass,
  update,
}: ImageEditOptionsProps) {
  const ed: ImageEditOpts = options.imageEdit ?? {};
  const updateEd = (patch: Partial<ImageEditOpts>) =>
    update({ imageEdit: { ...ed, ...patch } });

  return (
    <div className="space-y-4">
      <div>
        <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
          Social &amp; Aspect Crop
        </label>
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ["none", "Original"],
              ["1:1", "1:1 Square / IG"],
              ["4:5", "4:5 Portrait"],
              ["16:9", "16:9 YouTube"],
              ["9:16", "9:16 Story / Reels"],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => updateEd({ cropAspect: val })}
              className={pillClass((ed.cropAspect ?? "none") === val)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
          Rotate &amp; Flip
        </label>
        <div className="flex flex-wrap gap-1.5">
          {([0, 90, 180, 270] as const).map((deg) => (
            <button
              key={deg}
              type="button"
              onClick={() => updateEd({ rotateDegrees: deg })}
              className={pillClass((ed.rotateDegrees ?? 0) === deg)}
            >
              {deg === 0 ? "0°" : `${deg}° CW`}
            </button>
          ))}
          <button
            type="button"
            onClick={() => updateEd({ flipHorizontal: !ed.flipHorizontal })}
            className={pillClass(Boolean(ed.flipHorizontal))}
          >
            Flip Horizontal
          </button>
          <button
            type="button"
            onClick={() => updateEd({ flipVertical: !ed.flipVertical })}
            className={pillClass(Boolean(ed.flipVertical))}
          >
            Flip Vertical
          </button>
        </div>
      </div>

      <div>
        <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
          Filters &amp; Adjustments
        </label>
        <div className="flex flex-wrap gap-1.5 mb-3">
          <button
            type="button"
            onClick={() => updateEd({ grayscale: !ed.grayscale })}
            className={pillClass(Boolean(ed.grayscale))}
          >
            Grayscale
          </button>
          <button
            type="button"
            onClick={() => updateEd({ invert: !ed.invert })}
            className={pillClass(Boolean(ed.invert))}
          >
            Invert Colors
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
          <label className="space-y-1">
            <div className="flex justify-between">
              <span className="text-zinc-600 dark:text-zinc-400">Brightness</span>
              <span className="font-mono tabular-nums">{ed.brightness ?? 0}</span>
            </div>
            <input
              type="range"
              min={-60}
              max={60}
              value={ed.brightness ?? 0}
              onChange={(e) => updateEd({ brightness: Number(e.target.value) })}
              className="w-full accent-indigo-600"
            />
          </label>
          <label className="space-y-1">
            <div className="flex justify-between">
              <span className="text-zinc-600 dark:text-zinc-400">Contrast</span>
              <span className="font-mono tabular-nums">{ed.contrast ?? 0}</span>
            </div>
            <input
              type="range"
              min={-40}
              max={40}
              value={ed.contrast ?? 0}
              onChange={(e) => updateEd({ contrast: Number(e.target.value) })}
              className="w-full accent-indigo-600"
            />
          </label>
          <label className="space-y-1">
            <div className="flex justify-between">
              <span className="text-zinc-600 dark:text-zinc-400">Blur (sigma)</span>
              <span className="font-mono tabular-nums">{ed.blurSigma ?? 0}</span>
            </div>
            <input
              type="range"
              min={0}
              max={8}
              step={0.5}
              value={ed.blurSigma ?? 0}
              onChange={(e) => updateEd({ blurSigma: Number(e.target.value) })}
              className="w-full accent-indigo-600"
            />
          </label>
        </div>
      </div>

      <div>
        <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
          Output Format (EXIF / GPS metadata stripped automatically)
        </label>
        <div className="flex flex-wrap gap-1.5">
          {(["png", "jpg", "webp"] as ImageTargetFormat[]).map((fmt) => (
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
    </div>
  );
}

