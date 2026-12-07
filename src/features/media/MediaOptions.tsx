import type {
  FileInfo,
  ImageTargetFormat,
  JobOptions,
  ToolId,
} from "../../types/forma";
import { AudioEditPanel } from "./AudioEditPanel";
import { AudioGeneratorPanel } from "./AudioGeneratorPanel";
import { MediaCapturePanel } from "./MediaCapturePanel";
import { VideoToolsPanel } from "./VideoToolsPanel";

interface MediaOptionsProps {
  tool: ToolId;
  options: JobOptions;
  outputDir?: string | null;
  primaryFile?: FileInfo | null;
  pillClass: (active: boolean) => string;
  update: (patch: Partial<JobOptions>) => void;
}

export function MediaOptions({
  tool,
  options,
  outputDir = null,
  primaryFile,
  pillClass,
  update,
}: MediaOptionsProps) {
  if (tool === "gif-extract") {
    return (
      <div className="space-y-3">
        <div>
          <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
            Output frame format
          </label>
          <div className="flex gap-1.5">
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
        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
          Splits up to 500 animated GIF frames in order into numbered image files locally.
        </p>
      </div>
    );
  }

  if (tool === "images-to-gif") {
    const media = options.media ?? {};
    const fps = media.gifFps ?? 5;
    const maxW = media.gifMaxWidth ?? 480;
    const loopCount = media.gifLoopCount ?? 0;

    return (
      <div className="space-y-3.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <div className="flex justify-between text-xs mb-1">
              <span className="font-medium text-zinc-700 dark:text-zinc-300">
                Frame rate
              </span>
              <span className="tabular-nums text-zinc-500">{fps} FPS</span>
            </div>
            <input
              type="range"
              min={1}
              max={30}
              value={fps}
              onChange={(e) =>
                update({ media: { ...media, gifFps: Number(e.target.value) } })
              }
              className="w-full accent-indigo-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
              Max width
            </label>
            <div className="flex gap-1.5">
              {[240, 480, 720, 1080].map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => update({ media: { ...media, gifMaxWidth: w } })}
                  className={pillClass(maxW === w)}
                >
                  {w}px
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
              Looping
            </label>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => update({ media: { ...media, gifLoopCount: 0 } })}
                className={pillClass(loopCount === 0)}
              >
                Infinite
              </button>
              <button
                type="button"
                onClick={() => update({ media: { ...media, gifLoopCount: 1 } })}
                className={pillClass(loopCount === 1)}
              >
                Play once
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
              Output filename (optional)
            </label>
            <input
              type="text"
              placeholder="animation"
              value={options.outputName ?? ""}
              onChange={(e) => update({ outputName: e.target.value })}
              className="w-full rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs dark:border-zinc-800 dark:bg-zinc-950"
            />
          </div>
        </div>
      </div>
    );
  }

  if (tool === "audio-generate") {
    return (
      <AudioGeneratorPanel
        media={options.media ?? {}}
        pillClass={pillClass}
        onChange={(next) => update({ media: next })}
      />
    );
  }

  if (tool === "audio-edit" || tool === "audio-to-wav" || tool === "audio-join") {
    return (
      <AudioEditPanel
        tool={tool}
        options={options}
        primaryFile={primaryFile}
        pillClass={pillClass}
        update={update}
      />
    );
  }

  if (
    tool === "video-frames" ||
    tool === "video-edit" ||
    tool === "video-extract-audio"
  ) {
    return (
      <VideoToolsPanel
        tool={tool}
        options={options}
        primaryFile={primaryFile}
        pillClass={pillClass}
        update={update}
      />
    );
  }

  if (tool === "media-capture") {
    return <MediaCapturePanel outputDir={outputDir} pillClass={pillClass} />;
  }

  return null;
}
