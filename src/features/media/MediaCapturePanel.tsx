import {
  Camera,
  CheckCircle2,
  Circle,
  ExternalLink,
  FolderOpen,
  Mic,
  Monitor,
  Square,
  Video,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  openOutputFile,
  revealInFolder,
  saveCapturedMedia,
} from "../../services/tauri";
import { formatBytes, type OutputArtifact } from "../../types/forma";

type CaptureMode = "screen" | "webcam" | "voice" | "photo";

interface MediaCapturePanelProps {
  outputDir: string | null;
  pillClass: (active: boolean) => string;
}

export function MediaCapturePanel({
  outputDir,
  pillClass,
}: MediaCapturePanelProps) {
  const [mode, setMode] = useState<CaptureMode>("screen");
  const [recording, setRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [countdown, setCountdown] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<OutputArtifact | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  const stopTracks = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setRecording(false);
  };

  useEffect(() => stopTracks, []);

  const startCapture = async () => {
    setError(null);
    setSaved(null);
    stopTracks();

    try {
      let stream: MediaStream;
      if (mode === "screen") {
        stream = await navigator.mediaDevices.getDisplayMedia({
          video: true,
          audio: true,
        });
      } else if (mode === "webcam" || mode === "photo") {
        stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: mode === "webcam",
        });
      } else {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      }

      streamRef.current = stream;
      if (videoRef.current && mode !== "voice") {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }

      if (mode === "photo") {
        setCountdown(3);
        let rem = 3;
        const cd = window.setInterval(() => {
          rem -= 1;
          setCountdown(rem);
          if (rem <= 0) {
            window.clearInterval(cd);
            void snapPhoto();
          }
        }, 1000);
        return;
      }

      chunksRef.current = [];
      const mimeType =
        mode === "voice"
          ? MediaRecorder.isTypeSupported("audio/webm")
            ? "audio/webm"
            : ""
          : MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
            ? "video/webm;codecs=vp9"
            : "video/webm";

      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      recorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        void (async () => {
          const blob = new Blob(chunksRef.current, {
            type: mimeType || "video/webm",
          });
          const bytes = new Uint8Array(await blob.arrayBuffer());
          const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
          try {
            const artifact = await saveCapturedMedia(
              bytes,
              "webm",
              `forma_${mode}_${stamp}`,
              outputDir
            );
            setSaved(artifact);
          } catch (e) {
            setError(String(e));
          } finally {
            stopTracks();
          }
        })();
      };

      // Auto-stop if user clicks the browser/OS "Stop sharing" button
      stream.getTracks().forEach((t) => {
        t.onended = () => {
          if (recorderRef.current?.state === "recording") {
            recorderRef.current.stop();
          }
        };
      });

      recorder.start(500);
      setRecording(true);
      setElapsedSec(0);
      timerRef.current = window.setInterval(
        () => setElapsedSec((s) => s + 1),
        1000
      );
    } catch (e) {
      stopTracks();
      setError(
        `Capture permission denied or device unavailable: ${e instanceof Error ? e.message : String(e)}`
      );
    }
  };

  const snapPhoto = async () => {
    const vid = videoRef.current;
    if (!vid) {
      stopTracks();
      return;
    }
    const canvas = document.createElement("canvas");
    canvas.width = vid.videoWidth || 1280;
    canvas.height = vid.videoHeight || 720;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/png")
      );
      if (blob) {
        const bytes = new Uint8Array(await blob.arrayBuffer());
        const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
        try {
          const artifact = await saveCapturedMedia(
            bytes,
            "png",
            `forma_photo_${stamp}`,
            outputDir
          );
          setSaved(artifact);
        } catch (e) {
          setError(String(e));
        }
      }
    }
    stopTracks();
  };

  const stopRecording = () => {
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    } else {
      stopTracks();
    }
  };

  const mm = String(Math.floor(elapsedSec / 60)).padStart(2, "0");
  const ss = String(elapsedSec % 60).padStart(2, "0");

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5">
        {(
          [
            { id: "screen", label: "Screen Recorder", icon: Monitor },
            { id: "webcam", label: "Webcam Recorder", icon: Video },
            { id: "voice", label: "Voice Recorder", icon: Mic },
            { id: "photo", label: "Webcam Photo", icon: Camera },
          ] as const
        ).map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            disabled={recording || countdown > 0}
            onClick={() => {
              setMode(id);
              setError(null);
            }}
            className={`inline-flex items-center gap-1.5 ${pillClass(mode === id)} disabled:opacity-40`}
          >
            <Icon className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {mode !== "voice" && (
        <div className="relative flex aspect-video w-full items-center justify-center overflow-hidden rounded-lg border border-zinc-200 bg-zinc-950 dark:border-zinc-800">
          <video
            ref={videoRef}
            muted
            playsInline
            className="h-full w-full object-contain"
          />
          {!recording && countdown === 0 && (
            <p className="absolute text-xs text-zinc-400">
              Permissions are requested only when you click Start. Nothing is recorded in the background.
            </p>
          )}
          {countdown > 0 && (
            <div className="absolute flex h-16 w-16 items-center justify-center rounded-full bg-zinc-900/80 text-2xl font-bold text-white">
              {countdown}
            </div>
          )}
          {recording && (
            <div className="absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-red-600 px-2.5 py-1 text-[11px] font-semibold text-white">
              <Circle className="h-2.5 w-2.5 fill-current animate-pulse" />
              <span className="tabular-nums">REC {mm}:{ss}</span>
            </div>
          )}
        </div>
      )}

      <div className="flex items-center gap-2">
        {!recording && countdown === 0 ? (
          <button
            type="button"
            onClick={() => void startCapture()}
            className="inline-flex h-9 items-center gap-1.5 rounded-md bg-indigo-600 px-4 text-xs font-semibold text-white transition-colors duration-150 hover:bg-indigo-500"
          >
            <Circle className="h-3.5 w-3.5 fill-current" />
            <span>
              {mode === "photo" ? "Take Photo (3s timer)" : "Start Recording"}
            </span>
          </button>
        ) : (
          <button
            type="button"
            onClick={stopRecording}
            className="inline-flex h-9 items-center gap-1.5 rounded-md bg-red-600 px-4 text-xs font-semibold text-white transition-colors duration-150 hover:bg-red-500"
          >
            <Square className="h-3.5 w-3.5 fill-current" />
            <span>Stop &amp; Save ({mm}:{ss})</span>
          </button>
        )}
      </div>

      {error && (
        <p className="text-xs text-red-600 dark:text-red-400">{error}</p>
      )}

      {saved && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50/60 p-3 dark:border-emerald-500/30 dark:bg-emerald-500/10">
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-zinc-900 dark:text-zinc-100">
                Saved {saved.name}
              </p>
              <p className="text-[11px] text-zinc-500">{formatBytes(saved.sizeBytes)}</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void revealInFolder(saved.path)}
              className="inline-flex h-7 items-center gap-1 rounded border border-zinc-200 bg-white px-2 text-[11px] font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
            >
              <FolderOpen className="h-3 w-3" strokeWidth={1.75} />
              <span>Folder</span>
            </button>
            <button
              type="button"
              onClick={() => void openOutputFile(saved.path)}
              className="inline-flex h-7 items-center gap-1 rounded border border-zinc-200 bg-white px-2 text-[11px] font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
            >
              <ExternalLink className="h-3 w-3" strokeWidth={1.75} />
              <span>Open</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

