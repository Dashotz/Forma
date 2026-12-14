import { CheckCircle2, ExternalLink, FolderOpen, Mic, MicOff, Save, Trash2, Video, VideoOff } from "lucide-react";
import { formatBytes, type OutputArtifact } from "../../types/forma";
import type { PhotoFormat, PipCorner, VideoFormat, VoiceFormat } from "./captureUtils";

export interface PendingCapture {
  mode: "screen" | "webcam" | "voice";
  name: string;
  ext: string;
  sizeBytes: number;
  previewUrl: string | null;
  blob?: Blob;
  voiceFormat?: VoiceFormat;
  videoFormat?: VideoFormat;
  nativeTempPath?: string;
}

export function base64ToBlobUrl(b64: string, mime: string): string | null {
  if (!b64) return null;
  try {
    const bin = atob(b64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return URL.createObjectURL(new Blob([arr], { type: mime }));
  } catch {
    return null;
  }
}

interface CaptureFormatPickerProps {
  mode: "screen" | "webcam" | "voice" | "photo";
  disabled: boolean;
  voiceFormats: VoiceFormat[];
  videoFormats: VideoFormat[];
  voiceFormat: VoiceFormat;
  videoFormat: VideoFormat;
  photoFormat: PhotoFormat;
  onVoiceFormat: (f: VoiceFormat) => void;
  onVideoFormat: (f: VideoFormat) => void;
  onPhotoFormat: (f: PhotoFormat) => void;
}

const PHOTO_FORMATS: PhotoFormat[] = ["png", "jpg", "webp"];

export function CaptureFormatPicker({
  mode,
  disabled,
  voiceFormats,
  videoFormats,
  voiceFormat,
  videoFormat,
  photoFormat,
  onVoiceFormat,
  onVideoFormat,
  onPhotoFormat,
}: CaptureFormatPickerProps) {
  const active = mode === "voice" ? voiceFormat : mode === "photo" ? photoFormat : videoFormat;
  const options = mode === "voice" ? voiceFormats : mode === "photo" ? PHOTO_FORMATS : videoFormats;
  const pick = (fmt: string) => {
    if (mode === "voice") onVoiceFormat(fmt as VoiceFormat);
    else if (mode === "photo") onPhotoFormat(fmt as PhotoFormat);
    else onVideoFormat(fmt as VideoFormat);
  };

  return (
    <div className="inline-flex items-center rounded-md border border-zinc-200 overflow-hidden dark:border-zinc-800">
      <span className="px-2 text-[11px] font-medium text-zinc-500 bg-zinc-50 h-9 inline-flex items-center border-r border-zinc-200 dark:bg-zinc-950 dark:border-zinc-800 dark:text-zinc-400">
        Save as
      </span>
      {options.map((fmt) => (
        <button
          key={fmt}
          type="button"
          disabled={disabled}
          onClick={() => pick(fmt)}
          className={`px-2.5 h-9 text-xs font-mono uppercase disabled:opacity-50 ${
            active === fmt
              ? "bg-indigo-600 text-white"
              : "bg-white text-zinc-600 dark:bg-zinc-900 dark:text-zinc-400"
          }`}
        >
          .{fmt}
        </button>
      ))}
    </div>
  );
}

export function SavedCaptureBanner({
  saved,
  onReveal,
  onOpen,
}: {
  saved: OutputArtifact;
  onReveal: (path: string) => void;
  onOpen: (path: string) => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50/60 p-3 dark:border-emerald-500/30 dark:bg-emerald-500/10">
      <div className="flex items-center gap-2 min-w-0">
        <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
        <div className="min-w-0">
          <p className="truncate text-xs font-medium text-zinc-900 dark:text-zinc-100">Saved {saved.name}</p>
          <p className="text-[11px] text-zinc-500">{formatBytes(saved.sizeBytes)}</p>
        </div>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        <button type="button" onClick={() => onReveal(saved.path)} className="inline-flex h-7 items-center gap-1 rounded border border-zinc-200 bg-white px-2 text-[11px] font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
          <FolderOpen className="h-3 w-3" strokeWidth={1.75} />
          <span>Folder</span>
        </button>
        <button type="button" onClick={() => onOpen(saved.path)} className="inline-flex h-7 items-center gap-1 rounded border border-zinc-200 bg-white px-2 text-[11px] font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
          <ExternalLink className="h-3 w-3" strokeWidth={1.75} />
          <span>Open</span>
        </button>
      </div>
    </div>
  );
}

export function PendingCapturePreview({
  pending,
  saving,
  onSave,
  onDiscard,
}: {
  pending: PendingCapture;
  saving: boolean;
  onSave: () => void;
  onDiscard: () => void;
}) {
  return (
    <div className="space-y-3 rounded-lg border border-indigo-200 bg-indigo-50/40 p-3 dark:border-indigo-500/30 dark:bg-indigo-500/10">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100">
            Preview Recording — {pending.name}
          </p>
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
            {formatBytes(pending.sizeBytes)} · Review before saving to device
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={saving}
            onClick={onDiscard}
            className="inline-flex h-8 items-center gap-1 rounded-md border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Discard</span>
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={onSave}
            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-indigo-600 px-3 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-40"
          >
            <Save className="h-3.5 w-3.5" />
            <span>{saving ? "Saving..." : `Save .${pending.ext}`}</span>
          </button>
        </div>
      </div>

      {pending.previewUrl ? (
        pending.mode === "voice" ? (
          <audio controls src={pending.previewUrl} className="w-full" />
        ) : (
          <video
            controls
            playsInline
            src={pending.previewUrl}
            className="max-h-72 w-full rounded-md bg-black object-contain"
          />
        )
      ) : (
        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
          Recording is large ({formatBytes(pending.sizeBytes)}) — tap Save to export it to Downloads/Forma and play in your video player.
        </p>
      )}
    </div>
  );
}

export function ScreenExtraControls({
  recording,
  hasNativeScreen,
  targetFps,
  micOn,
  camPipOn,
  pipCorner,
  onSetFps,
  onToggleMic,
  onToggleCam,
  onSetCorner,
}: {
  recording: boolean;
  hasNativeScreen: boolean;
  targetFps: 30 | 60;
  micOn: boolean;
  camPipOn: boolean;
  pipCorner: PipCorner;
  onSetFps: (fps: 30 | 60) => void;
  onToggleMic: () => void;
  onToggleCam: () => void;
  onSetCorner: (c: PipCorner) => void;
}) {
  return (
    <>
      <div className="inline-flex rounded-md border border-zinc-200 overflow-hidden dark:border-zinc-800">
        {([60, 30] as const).map((fps) => (
          <button key={fps} type="button" disabled={recording} onClick={() => onSetFps(fps)} className={`px-2.5 h-9 text-xs font-medium disabled:opacity-50 ${targetFps === fps ? "bg-indigo-600 text-white" : "bg-white text-zinc-600 dark:bg-zinc-900 dark:text-zinc-400"}`}>
            {fps} FPS
          </button>
        ))}
      </div>
      <button type="button" disabled={recording} onClick={onToggleMic} className={`inline-flex h-9 items-center gap-1.5 rounded-md border px-3 text-xs font-medium disabled:opacity-50 ${micOn ? "border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300" : "border-zinc-200 bg-white text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"}`}>
        {micOn ? <Mic className="h-3.5 w-3.5" /> : <MicOff className="h-3.5 w-3.5" />}
        <span>{micOn ? "Mic: ON" : "Add Mic"}</span>
      </button>
      {!hasNativeScreen && (
        <>
          <button type="button" onClick={onToggleCam} className={`inline-flex h-9 items-center gap-1.5 rounded-md border px-3 text-xs font-medium ${camPipOn ? "border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300" : "border-zinc-200 bg-white text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"}`}>
            {camPipOn ? <Video className="h-3.5 w-3.5" /> : <VideoOff className="h-3.5 w-3.5" />}
            <span>{camPipOn ? "Camera Overlay: ON" : "Camera Overlay"}</span>
          </button>
          {camPipOn && (
            <div className="flex flex-wrap gap-1">
              {([["tl", "Top Left"], ["tr", "Top Right"], ["bl", "Bottom Left"], ["br", "Bottom Right"]] as const).map(([c, lbl]) => (
                <button key={c} type="button" onClick={() => onSetCorner(c)} className={`rounded-md border px-2 h-8 text-[11px] font-medium ${pipCorner === c ? "border-indigo-500 bg-indigo-600 text-white" : "border-zinc-200 bg-white text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400"}`}>
                  {lbl}
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </>
  );
}
