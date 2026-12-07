import { Loader2, Pause, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { inspectAudio, readAudioPreviewDataUrl } from "../../services/tauri";
import {
  formatBytes,
  type AudioSummary,
  type FileInfo,
  type JobOptions,
  type MediaOptions,
  type ToolId,
} from "../../types/forma";
import { AudioWaveformCanvas } from "./AudioWaveformCanvas";

interface AudioEditPanelProps {
  tool: ToolId;
  options: JobOptions;
  primaryFile?: FileInfo | null;
  pillClass: (active: boolean) => string;
  update: (patch: Partial<JobOptions>) => void;
}

const AUDIO_FORMATS = ["wav", "mp3", "flac", "ogg", "m4a"] as const;

export function AudioEditPanel({
  tool,
  options,
  primaryFile,
  pillClass,
  update,
}: AudioEditPanelProps) {
  const media = options.media ?? {};
  const patchMedia = (next: Partial<MediaOptions>) =>
    update({ media: { ...media, ...next } });

  const [audioInfo, setAudioInfo] = useState<AudioSummary | null>(null);
  const [audioLoading, setAudioLoading] = useState(false);
  const [previewSrc, setPreviewSrc] = useState<string | null>(null);
  const [previewErr, setPreviewErr] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const audioPath = tool === "audio-edit" && primaryFile ? primaryFile.path : "";

  useEffect(() => {
    setPlaying(false);
    setPreviewSrc(null);
    setPreviewErr(null);
    if (!audioPath) {
      setAudioInfo(null);
      return;
    }
    let cancelled = false;
    setAudioLoading(true);
    void inspectAudio(audioPath, 120)
      .then((res) => {
        if (!cancelled) {
          setAudioInfo(res);
          setAudioLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setAudioInfo(null);
          setAudioLoading(false);
        }
      });
    void readAudioPreviewDataUrl(audioPath)
      .then((url) => {
        if (!cancelled) setPreviewSrc(url);
      })
      .catch((err) => {
        if (!cancelled) setPreviewErr(String(err));
      });
    return () => {
      cancelled = true;
    };
  }, [audioPath]);

  const togglePlay = () => {
    const el = audioRef.current;
    if (!el || !previewSrc) return;
    if (el.paused) {
      void el.play().then(() => setPlaying(true)).catch(() => {});
    } else {
      el.pause();
      setPlaying(false);
    }
  };

  if (tool === "audio-edit") {
    const channelMode = media.channelMode ?? "keep";
    const outFmt = media.audioOutputFormat ?? "wav";
    return (
      <div className="space-y-4">
        {/* Integrated Audio Inspector + Live Playback */}
        {primaryFile && (
          <div className="rounded-lg border border-zinc-200 bg-zinc-50/70 p-3 space-y-3 dark:border-zinc-800 dark:bg-zinc-950/60">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={!previewSrc}
                  onClick={togglePlay}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md bg-indigo-600 px-3 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-40"
                >
                  {playing ? (
                    <>
                      <Pause className="h-3.5 w-3.5 fill-current" />
                      <span>Pause</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5 fill-current" />
                      <span>Play Preview</span>
                    </>
                  )}
                </button>
                <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 truncate max-w-[220px]">
                  {primaryFile.name}
                </span>
              </div>
              {previewSrc && (
                <audio
                  ref={audioRef}
                  src={previewSrc}
                  controls
                  onPlay={() => setPlaying(true)}
                  onPause={() => setPlaying(false)}
                  onEnded={() => setPlaying(false)}
                  className="h-8 max-w-full"
                />
              )}
              {previewErr && (
                <span className="text-[11px] text-amber-600 dark:text-amber-400">
                  {previewErr}
                </span>
              )}
            </div>

            {audioLoading ? (
              <div className="flex items-center gap-2 py-2 text-xs text-zinc-500">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-600" />
                <span>Inspecting audio stream &amp; waveform...</span>
              </div>
            ) : (
              audioInfo && (
                <>
                  <dl className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                    <div className="rounded border border-zinc-200 bg-white p-2 dark:border-zinc-800 dark:bg-zinc-900">
                      <dt className="text-[10px] text-zinc-500">Sample Rate</dt>
                      <dd className="font-mono font-medium text-zinc-900 dark:text-zinc-100">
                        {(audioInfo.sampleRate / 1000).toFixed(1)} kHz
                      </dd>
                    </div>
                    <div className="rounded border border-zinc-200 bg-white p-2 dark:border-zinc-800 dark:bg-zinc-900">
                      <dt className="text-[10px] text-zinc-500">Channels</dt>
                      <dd className="font-mono font-medium text-zinc-900 dark:text-zinc-100">
                        {audioInfo.channels === 1 ? "Mono (1)" : audioInfo.channels === 2 ? "Stereo (2)" : `${audioInfo.channels} ch`}
                      </dd>
                    </div>
                    <div className="rounded border border-zinc-200 bg-white p-2 dark:border-zinc-800 dark:bg-zinc-900">
                      <dt className="text-[10px] text-zinc-500">Size</dt>
                      <dd className="font-mono font-medium text-zinc-900 dark:text-zinc-100">
                        {formatBytes(audioInfo.sizeBytes)}
                      </dd>
                    </div>
                    <div className="rounded border border-zinc-200 bg-white p-2 dark:border-zinc-800 dark:bg-zinc-900">
                      <dt className="text-[10px] text-zinc-500">Bit Depth</dt>
                      <dd className="font-mono font-medium text-zinc-900 dark:text-zinc-100">
                        {audioInfo.bitsPerSample ? `${audioInfo.bitsPerSample}-bit` : "Compressed"}
                      </dd>
                    </div>
                  </dl>
                  <AudioWaveformCanvas
                    peaks={audioInfo.waveformPeaks}
                    durationSecs={audioInfo.durationSecs}
                  />
                </>
              )
            )}
          </div>
        )}

        {/* Output Format */}
        <div>
          <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
            Output format
          </label>
          <div className="flex flex-wrap gap-1.5">
            {AUDIO_FORMATS.map((fmt) => (
              <button
                key={fmt}
                type="button"
                onClick={() => patchMedia({ audioOutputFormat: fmt })}
                className={pillClass(outFmt === fmt)}
              >
                {fmt.toUpperCase()}
              </button>
            ))}
          </div>
          {outFmt !== "wav" && (
            <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
              {outFmt.toUpperCase()} encoding uses local FFmpeg when installed (WAV works with zero dependencies).
            </p>
          )}
        </div>

        {/* Trim & Fades */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
              Trim start (s)
            </label>
            <input
              type="number"
              min={0}
              step={0.1}
              placeholder="0"
              value={media.trimStartSecs ?? ""}
              onChange={(e) =>
                patchMedia({
                  trimStartSecs: e.target.value ? Number(e.target.value) : undefined,
                })
              }
              className="w-full rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs dark:border-zinc-800 dark:bg-zinc-950"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
              Trim end (s)
            </label>
            <input
              type="number"
              min={0}
              step={0.1}
              placeholder="End"
              value={media.trimEndSecs ?? ""}
              onChange={(e) =>
                patchMedia({
                  trimEndSecs: e.target.value ? Number(e.target.value) : undefined,
                })
              }
              className="w-full rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs dark:border-zinc-800 dark:bg-zinc-950"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
              Fade in (s)
            </label>
            <input
              type="number"
              min={0}
              max={30}
              step={0.1}
              value={media.fadeInSecs ?? 0}
              onChange={(e) => patchMedia({ fadeInSecs: Number(e.target.value) })}
              className="w-full rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs dark:border-zinc-800 dark:bg-zinc-950"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
              Fade out (s)
            </label>
            <input
              type="number"
              min={0}
              max={30}
              step={0.1}
              value={media.fadeOutSecs ?? 0}
              onChange={(e) => patchMedia({ fadeOutSecs: Number(e.target.value) })}
              className="w-full rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs dark:border-zinc-800 dark:bg-zinc-950"
            />
          </div>
        </div>

        {/* Volume & Speed */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <div className="flex justify-between text-xs mb-1">
              <span className="font-medium text-zinc-700 dark:text-zinc-300">
                Volume gain
              </span>
              <span className="tabular-nums text-zinc-500">
                {(media.volumeDb ?? 0) > 0 ? "+" : ""}
                {(media.volumeDb ?? 0).toFixed(0)} dB
              </span>
            </div>
            <input
              type="range"
              min={-24}
              max={24}
              step={1}
              value={media.volumeDb ?? 0}
              onChange={(e) => patchMedia({ volumeDb: Number(e.target.value) })}
              className="w-full accent-indigo-600"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1">
              <span className="font-medium text-zinc-700 dark:text-zinc-300">
                Playback speed (shifts pitch)
              </span>
              <span className="tabular-nums text-zinc-500">
                {(media.speedFactor ?? 1).toFixed(2)}×
              </span>
            </div>
            <input
              type="range"
              min={0.5}
              max={2.0}
              step={0.05}
              value={media.speedFactor ?? 1.0}
              onChange={(e) => patchMedia({ speedFactor: Number(e.target.value) })}
              className="w-full accent-indigo-600"
            />
          </div>
        </div>

        {/* Channel Mode */}
        <div>
          <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
            Channels (Stereo ↔ Mono)
          </label>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: "keep", label: "Keep original" },
                { id: "mono", label: "Mix to Mono" },
                { id: "stereo", label: "Stereo" },
                { id: "swap", label: "Swap L/R" },
                { id: "left", label: "Left only" },
                { id: "right", label: "Right only" },
              ] as const
            ).map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => patchMedia({ channelMode: c.id })}
                className={pillClass(channelMode === c.id)}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>

        {/* Toggles */}
        <div className="flex flex-wrap gap-4 pt-1 text-xs">
          <label className="inline-flex items-center gap-2 cursor-pointer text-zinc-700 dark:text-zinc-300">
            <input
              type="checkbox"
              checked={Boolean(media.normalizePeak)}
              onChange={(e) => patchMedia({ normalizePeak: e.target.checked })}
              className="h-3.5 w-3.5 accent-indigo-600"
            />
            <span>Normalize peak (-1 dBFS)</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer text-zinc-700 dark:text-zinc-300">
            <input
              type="checkbox"
              checked={Boolean(media.reverseAudio)}
              onChange={(e) => patchMedia({ reverseAudio: e.target.checked })}
              className="h-3.5 w-3.5 accent-indigo-600"
            />
            <span>Reverse audio</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer text-zinc-700 dark:text-zinc-300">
            <input
              type="checkbox"
              checked={Boolean(media.removeSilence)}
              onChange={(e) => patchMedia({ removeSilence: e.target.checked })}
              className="h-3.5 w-3.5 accent-indigo-600"
            />
            <span>Remove silence (&lt;-38 dB)</span>
          </label>
        </div>
      </div>
    );
  }

  if (tool === "audio-to-wav") {
    const sr = media.sampleRate ?? 0;
    return (
      <div className="space-y-2.5">
        <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
          Output sample rate (16-bit PCM WAV)
        </label>
        <div className="flex flex-wrap gap-1.5">
          {[
            { val: 0, label: "Keep original" },
            { val: 44100, label: "44.1 kHz (CD)" },
            { val: 48000, label: "48 kHz (Video)" },
            { val: 22050, label: "22.05 kHz (Voice)" },
          ].map((opt) => (
            <button
              key={opt.val}
              type="button"
              onClick={() =>
                patchMedia({ sampleRate: opt.val === 0 ? undefined : opt.val })
              }
              className={pillClass(sr === opt.val)}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (tool === "audio-join") {
    const outFmt = media.audioOutputFormat ?? "wav";
    return (
      <div className="space-y-3.5">
        <div>
          <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
            Output format
          </label>
          <div className="flex flex-wrap gap-1.5">
            {AUDIO_FORMATS.map((fmt) => (
              <button
                key={fmt}
                type="button"
                onClick={() => patchMedia({ audioOutputFormat: fmt })}
                className={pillClass(outFmt === fmt)}
              >
                {fmt.toUpperCase()}
              </button>
            ))}
          </div>
          {outFmt !== "wav" && (
            <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
              {outFmt.toUpperCase()} output uses local FFmpeg when installed (WAV works with zero dependencies).
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
              Silence gap (0–5 s)
            </label>
            <input
              type="number"
              min={0}
              max={5}
              step={0.1}
              value={media.joinGapSecs ?? 0}
              onChange={(e) =>
                patchMedia({
                  joinGapSecs: Number(e.target.value),
                  joinCrossfadeSecs: 0,
                })
              }
              className="w-full rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs dark:border-zinc-800 dark:bg-zinc-950"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
              Crossfade (0–3 s)
            </label>
            <input
              type="number"
              min={0}
              max={3}
              step={0.1}
              value={media.joinCrossfadeSecs ?? 0}
              onChange={(e) =>
                patchMedia({
                  joinCrossfadeSecs: Number(e.target.value),
                  joinGapSecs: 0,
                })
              }
              className="w-full rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs dark:border-zinc-800 dark:bg-zinc-950"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
              Output filename
            </label>
            <input
              type="text"
              placeholder="joined_audio"
              value={options.outputName ?? ""}
              onChange={(e) => update({ outputName: e.target.value })}
              className="w-full rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs dark:border-zinc-800 dark:bg-zinc-950"
            />
          </div>
        </div>
      </div>
    );
  }

  return null;
}
