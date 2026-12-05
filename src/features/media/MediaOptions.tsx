import { Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { inspectAudio } from "../../services/tauri";
import {
  formatBytes,
  type AudioSummary,
  type FileInfo,
  type ImageTargetFormat,
  type JobOptions,
  type ToolId,
} from "../../types/forma";
import { AudioEditPanel } from "./AudioEditPanel";
import { AudioGeneratorPanel } from "./AudioGeneratorPanel";
import { AudioWaveformCanvas } from "./AudioWaveformCanvas";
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
  const [audioInfo, setAudioInfo] = useState<AudioSummary | null>(null);
  const [audioLoading, setAudioLoading] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);

  const audioPath =
    tool === "audio-inspect" && primaryFile ? primaryFile.path : "";

  useEffect(() => {
    if (!audioPath) {
      setAudioInfo(null);
      setAudioError(null);
      return;
    }
    let cancelled = false;
    setAudioLoading(true);
    setAudioError(null);
    void inspectAudio(audioPath, 120)
      .then((res) => {
        if (!cancelled) {
          setAudioInfo(res);
          setAudioLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setAudioError(String(err));
          setAudioLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [audioPath]);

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

  if (tool === "audio-inspect") {
    if (!primaryFile) {
      return (
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          Select a WAV, MP3, FLAC, OGG, M4A, or AIFF file above to inspect its codec, duration, sample rate, channels, and waveform.
        </p>
      );
    }
    if (audioLoading) {
      return (
        <div className="flex items-center gap-2 py-4 text-xs text-zinc-500">
          <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
          <span>Analyzing audio stream &amp; building waveform...</span>
        </div>
      );
    }
    if (audioError) {
      return <p className="text-xs text-red-600 dark:text-red-400">{audioError}</p>;
    }
    if (!audioInfo) return null;

    return (
      <div className="space-y-3.5">
        <dl className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
          <div className="rounded-md border border-zinc-200 bg-zinc-50 p-2.5 dark:border-zinc-800 dark:bg-zinc-950">
            <dt className="text-[11px] text-zinc-500">Sample Rate</dt>
            <dd className="mt-0.5 font-mono font-medium text-zinc-900 dark:text-zinc-100">
              {(audioInfo.sampleRate / 1000).toFixed(1)} kHz
            </dd>
          </div>
          <div className="rounded-md border border-zinc-200 bg-zinc-50 p-2.5 dark:border-zinc-800 dark:bg-zinc-950">
            <dt className="text-[11px] text-zinc-500">Channels</dt>
            <dd className="mt-0.5 font-mono font-medium text-zinc-900 dark:text-zinc-100">
              {audioInfo.channels === 1
                ? "Mono (1)"
                : audioInfo.channels === 2
                  ? "Stereo (2)"
                  : `${audioInfo.channels} ch`}
            </dd>
          </div>
          <div className="rounded-md border border-zinc-200 bg-zinc-50 p-2.5 dark:border-zinc-800 dark:bg-zinc-950">
            <dt className="text-[11px] text-zinc-500">Size</dt>
            <dd className="mt-0.5 font-mono font-medium text-zinc-900 dark:text-zinc-100">
              {formatBytes(audioInfo.sizeBytes)}
            </dd>
          </div>
          <div className="rounded-md border border-zinc-200 bg-zinc-50 p-2.5 dark:border-zinc-800 dark:bg-zinc-950">
            <dt className="text-[11px] text-zinc-500">Bit Depth</dt>
            <dd className="mt-0.5 font-mono font-medium text-zinc-900 dark:text-zinc-100">
              {audioInfo.bitsPerSample ? `${audioInfo.bitsPerSample}-bit` : "Compressed"}
            </dd>
          </div>
        </dl>

        <AudioWaveformCanvas
          peaks={audioInfo.waveformPeaks}
          durationSecs={audioInfo.durationSecs}
        />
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

