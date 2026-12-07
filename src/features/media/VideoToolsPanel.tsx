import { AlertTriangle, Check, CheckCircle2, Copy, RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";
import { getFfmpegStatus, inspectVideo } from "../../services/tauri";
import {
  formatBytes,
  type FfmpegStatus,
  type FileInfo,
  type JobOptions,
  type MediaOptions,
  type ToolId,
  type VideoSummary,
} from "../../types/forma";

interface VideoToolsPanelProps {
  tool: ToolId;
  options: JobOptions;
  primaryFile?: FileInfo | null;
  pillClass: (active: boolean) => string;
  update: (patch: Partial<JobOptions>) => void;
}

export function VideoToolsPanel({
  tool,
  options,
  primaryFile,
  pillClass,
  update,
}: VideoToolsPanelProps) {
  const [ffStatus, setFfStatus] = useState<FfmpegStatus | null>(null);
  const [videoInfo, setVideoInfo] = useState<VideoSummary | null>(null);
  const [copiedCmd, setCopiedCmd] = useState(false);

  const checkFfmpeg = () => {
    void getFfmpegStatus().then(setFfStatus);
  };

  useEffect(() => {
    checkFfmpeg();
  }, []);

  const videoPath = primaryFile?.path ?? "";
  useEffect(() => {
    if (!videoPath || !ffStatus?.available) {
      setVideoInfo(null);
      return;
    }
    let cancelled = false;
    void inspectVideo(videoPath)
      .then((info) => {
        if (!cancelled) setVideoInfo(info);
      })
      .catch(() => {
        if (!cancelled) setVideoInfo(null);
      });
    return () => {
      cancelled = true;
    };
  }, [videoPath, ffStatus?.available]);

  const media = options.media ?? {};
  const patchMedia = (next: Partial<MediaOptions>) =>
    update({ media: { ...media, ...next } });

  return (
    <div className="space-y-4">
      {ffStatus && (
        <div
          className={`flex items-start gap-2 rounded-md border p-2.5 text-xs ${
            ffStatus.available
              ? "border-emerald-200/80 bg-emerald-50/60 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300"
              : "border-amber-200/80 bg-amber-50/70 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300"
          }`}
        >
          {ffStatus.available ? (
            <CheckCircle2 className="h-3.5 w-3.5 mt-0.5 shrink-0" strokeWidth={1.75} />
          ) : (
            <AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0" strokeWidth={1.75} />
          )}
          <div className="flex-1 space-y-1.5">
            <span>{ffStatus.note}</span>
            {!ffStatus.available && (
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText("winget install Gyan.FFmpeg").catch(() => {});
                    setCopiedCmd(true);
                    setTimeout(() => setCopiedCmd(false), 1800);
                  }}
                  className="inline-flex items-center gap-1 rounded border border-amber-300 bg-white/80 px-2 py-0.5 text-[11px] font-medium text-amber-900 hover:bg-white dark:border-amber-500/40 dark:bg-zinc-900 dark:text-amber-200"
                >
                  {copiedCmd ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                  <span>{copiedCmd ? "Copied!" : "Copy winget command"}</span>
                </button>
                <button
                  type="button"
                  onClick={checkFfmpeg}
                  className="inline-flex items-center gap-1 rounded border border-amber-300 bg-white/80 px-2 py-0.5 text-[11px] font-medium text-amber-900 hover:bg-white dark:border-amber-500/40 dark:bg-zinc-900 dark:text-amber-200"
                >
                  <RefreshCw className="h-3 w-3" />
                  <span>Recheck FFmpeg</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {videoInfo && (
        <dl className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
          <div className="rounded-md border border-zinc-200 bg-zinc-50 p-2 dark:border-zinc-800 dark:bg-zinc-950">
            <dt className="text-[11px] text-zinc-500">Resolution</dt>
            <dd className="font-mono font-medium text-zinc-900 dark:text-zinc-100">
              {videoInfo.width}×{videoInfo.height}
            </dd>
          </div>
          <div className="rounded-md border border-zinc-200 bg-zinc-50 p-2 dark:border-zinc-800 dark:bg-zinc-950">
            <dt className="text-[11px] text-zinc-500">Duration / FPS</dt>
            <dd className="font-mono font-medium text-zinc-900 dark:text-zinc-100">
              {videoInfo.durationSecs.toFixed(1)}s · {videoInfo.fps.toFixed(1)} fps
            </dd>
          </div>
          <div className="rounded-md border border-zinc-200 bg-zinc-50 p-2 dark:border-zinc-800 dark:bg-zinc-950">
            <dt className="text-[11px] text-zinc-500">Codecs</dt>
            <dd className="font-mono font-medium text-zinc-900 dark:text-zinc-100 truncate">
              {videoInfo.videoCodec}
              {videoInfo.audioCodec ? ` / ${videoInfo.audioCodec}` : " (muted)"}
            </dd>
          </div>
          <div className="rounded-md border border-zinc-200 bg-zinc-50 p-2 dark:border-zinc-800 dark:bg-zinc-950">
            <dt className="text-[11px] text-zinc-500">File Size</dt>
            <dd className="font-mono font-medium text-zinc-900 dark:text-zinc-100">
              {formatBytes(videoInfo.sizeBytes)}
            </dd>
          </div>
        </dl>
      )}

      {tool === "video-frames" && (
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
              Extraction mode
            </label>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: "single", label: "Single frame" },
                  { id: "interval", label: "Interval frames" },
                  { id: "sheet", label: "Thumbnail contact sheet" },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => patchMedia({ frameMode: m.id })}
                  className={pillClass((media.frameMode ?? "single") === m.id)}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {(media.frameMode ?? "single") === "single" ? (
            <div className="max-w-xs">
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                Timestamp (seconds)
              </label>
              <input
                type="number"
                min={0}
                step={0.5}
                value={media.frameTimestampSecs ?? 0}
                onChange={(e) =>
                  patchMedia({ frameTimestampSecs: Number(e.target.value) })
                }
                className="w-full rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs dark:border-zinc-800 dark:bg-zinc-950"
              />
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  Interval (seconds per frame)
                </label>
                <input
                  type="number"
                  min={0.5}
                  max={60}
                  step={0.5}
                  value={media.frameIntervalSecs ?? 2}
                  onChange={(e) =>
                    patchMedia({ frameIntervalSecs: Number(e.target.value) })
                  }
                  className="w-full rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs dark:border-zinc-800 dark:bg-zinc-950"
                />
              </div>
              {(media.frameMode ?? "single") === "sheet" && (
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                    Grid columns (2–6)
                  </label>
                  <input
                    type="number"
                    min={2}
                    max={6}
                    value={media.sheetColumns ?? 4}
                    onChange={(e) =>
                      patchMedia({ sheetColumns: Number(e.target.value) })
                    }
                    className="w-full rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs dark:border-zinc-800 dark:bg-zinc-950"
                  />
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {tool === "video-edit" && (
        <div className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                Output format
              </label>
              <div className="flex gap-1.5">
                {(["mp4", "webm", "gif"] as const).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => patchMedia({ videoFormat: fmt })}
                    className={pillClass((media.videoFormat ?? "mp4") === fmt)}
                  >
                    {fmt.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                Compression quality (CRF)
              </label>
              <div className="flex gap-1.5">
                {[
                  { crf: 20, label: "High" },
                  { crf: 24, label: "Balanced" },
                  { crf: 30, label: "Compact" },
                ].map((q) => (
                  <button
                    key={q.crf}
                    type="button"
                    onClick={() => patchMedia({ videoCrf: q.crf, videoTargetMb: undefined })}
                    className={pillClass(!media.videoTargetMb && (media.videoCrf ?? 24) === q.crf)}
                  >
                    {q.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
              Target File Size (optional — auto-computes bitrate for Discord/Email)
            </label>
            <div className="flex flex-wrap gap-1.5">
              {[
                { mb: undefined, label: "Off" },
                { mb: 8, label: "< 8 MB (Discord)" },
                { mb: 25, label: "< 25 MB (Email)" },
                { mb: 50, label: "< 50 MB" },
              ].map((t) => (
                <button
                  key={t.label}
                  type="button"
                  onClick={() => patchMedia({ videoTargetMb: t.mb })}
                  className={pillClass(media.videoTargetMb === t.mb)}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                Trim start (s)
              </label>
              <input
                type="number"
                min={0}
                step={0.5}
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
                step={0.5}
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
                Max width (px)
              </label>
              <input
                type="number"
                min={160}
                max={3840}
                placeholder="Original"
                value={media.videoMaxWidth ?? ""}
                onChange={(e) =>
                  patchMedia({
                    videoMaxWidth: e.target.value ? Number(e.target.value) : undefined,
                  })
                }
                className="w-full rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs dark:border-zinc-800 dark:bg-zinc-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                Speed ({(media.speedFactor ?? 1).toFixed(2)}×)
              </label>
              <input
                type="range"
                min={0.5}
                max={2.0}
                step={0.1}
                value={media.speedFactor ?? 1}
                onChange={(e) => patchMedia({ speedFactor: Number(e.target.value) })}
                className="w-full accent-indigo-600 mt-1.5"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                Crop aspect ratio
              </label>
              <div className="flex flex-wrap gap-1.5">
                {["none", "1:1", "9:16", "4:5", "16:9"].map((ar) => (
                  <button
                    key={ar}
                    type="button"
                    onClick={() => patchMedia({ videoCropAspect: ar })}
                    className={pillClass((media.videoCropAspect ?? "none") === ar)}
                  >
                    {ar === "none" ? "Original" : ar}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                Rotate / Flip
              </label>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: "none", label: "None" },
                  { id: "90", label: "90°" },
                  { id: "180", label: "180°" },
                  { id: "270", label: "270°" },
                  { id: "hflip", label: "Flip H" },
                  { id: "vflip", label: "Flip V" },
                ].map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => patchMedia({ videoRotate: r.id })}
                    className={pillClass((media.videoRotate ?? "none") === r.id)}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 cursor-pointer text-xs text-zinc-700 dark:text-zinc-300">
            <input
              type="checkbox"
              checked={Boolean(media.videoMute)}
              onChange={(e) => patchMedia({ videoMute: e.target.checked })}
              className="h-3.5 w-3.5 accent-indigo-600"
            />
            <span>Remove audio track (mute video)</span>
          </label>
        </div>
      )}

      {tool === "video-extract-audio" && (
        <div className="grid grid-cols-2 gap-3 max-w-md">
          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
              Trim start (s, optional)
            </label>
            <input
              type="number"
              min={0}
              step={0.5}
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
              Trim end (s, optional)
            </label>
            <input
              type="number"
              min={0}
              step={0.5}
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
        </div>
      )}
    </div>
  );
}

