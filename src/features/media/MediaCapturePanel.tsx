import {
  Camera,
  CheckCircle2,
  Circle,
  ExternalLink,
  FolderOpen,
  Mic,
  MicOff,
  Monitor,
  MonitorUp,
  Pause,
  Play,
  Square,
  Video,
  VideoOff,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { openOutputFile, revealInFolder, saveCapturedMedia } from "../../services/tauri";
import { formatBytes, type OutputArtifact } from "../../types/forma";
import {
  drawScreenFrame,
  mixAudioTracks,
  pickRecorderMimeType,
  type PipCorner,
} from "./captureUtils";

type CaptureMode = "screen" | "webcam" | "voice" | "photo";

interface MediaCapturePanelProps {
  outputDir: string | null;
  pillClass: (active: boolean) => string;
}

export function MediaCapturePanel({ outputDir, pillClass }: MediaCapturePanelProps) {
  const supportsScreen =
    typeof navigator !== "undefined" &&
    typeof navigator.mediaDevices?.getDisplayMedia === "function";
  const [mode, setMode] = useState<CaptureMode>(supportsScreen ? "screen" : "webcam");
  const [targetFps, setTargetFps] = useState<30 | 60>(60);
  const [recording, setRecording] = useState(false);
  const [paused, setPaused] = useState(false);
  const [camPipOn, setCamPipOn] = useState(false);
  const [pipCorner, setPipCorner] = useState<PipCorner>("br");
  const [micOn, setMicOn] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [countdown, setCountdown] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<OutputArtifact | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const screenVidRef = useRef<HTMLVideoElement | null>(null);
  const camVidRef = useRef<HTMLVideoElement | null>(null);

  const streamRef = useRef<MediaStream | null>(null);
  const camStreamRef = useRef<MediaStream | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const camPipRef = useRef(false);
  const pipCornerRef = useRef<PipCorner>("br");
  const pausedRef = useRef(false);

  useEffect(() => {
    camPipRef.current = camPipOn;
  }, [camPipOn]);
  useEffect(() => {
    pipCornerRef.current = pipCorner;
  }, [pipCorner]);
  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  const stopCamOverlay = () => {
    camStreamRef.current?.getTracks().forEach((t) => t.stop());
    camStreamRef.current = null;
    if (camVidRef.current) camVidRef.current.srcObject = null;
    setCamPipOn(false);
  };

  const stopTracks = () => {
    if (rafRef.current !== null) window.clearInterval(rafRef.current);
    if (timerRef.current !== null) window.clearInterval(timerRef.current);
    rafRef.current = null;
    timerRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    micStreamRef.current?.getTracks().forEach((t) => t.stop());
    micStreamRef.current = null;
    if (audioCtxRef.current) {
      void audioCtxRef.current.close();
      audioCtxRef.current = null;
    }
    stopCamOverlay();
    if (videoRef.current) videoRef.current.srcObject = null;
    if (screenVidRef.current) screenVidRef.current.srcObject = null;
    setRecording(false);
    setPaused(false);
  };

  useEffect(() => stopTracks, []);

  const toggleCameraOverlay = async () => {
    setError(null);
    if (camPipOn) {
      stopCamOverlay();
      return;
    }
    try {
      const cam = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      camStreamRef.current = cam;
      if (!camVidRef.current) {
        camVidRef.current = document.createElement("video");
        camVidRef.current.muted = true;
        camVidRef.current.playsInline = true;
      }
      camVidRef.current.srcObject = cam;
      await camVidRef.current.play();
      setCamPipOn(true);
    } catch (e) {
      setError(`Camera unavailable: ${e instanceof Error ? e.message : String(e)}`);
    }
  };

  const switchScreenMidRecord = async () => {
    if (!recording || mode !== "screen") return;
    setError(null);
    try {
      const nextScreen = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: targetFps, max: targetFps } },
        audio: false,
      });
      streamRef.current?.getVideoTracks().forEach((t) => {
        t.onended = null;
        t.stop();
      });
      streamRef.current = nextScreen;
      if (screenVidRef.current) {
        screenVidRef.current.srcObject = nextScreen;
        await screenVidRef.current.play();
      }
      nextScreen.getVideoTracks().forEach((t) => {
        t.onended = () => {
          if (recorderRef.current?.state === "recording") recorderRef.current.stop();
        };
      });
    } catch (e) {
      setError(`Screen switch cancelled: ${e instanceof Error ? e.message : String(e)}`);
    }
  };

  const togglePause = () => {
    const rec = recorderRef.current;
    if (!rec) return;
    if (rec.state === "recording") {
      rec.pause();
      setPaused(true);
    } else if (rec.state === "paused") {
      rec.resume();
      setPaused(false);
    }
  };

  const startCapture = async () => {
    setError(null);
    setSaved(null);
    const keepCam = mode === "screen" && camPipOn && camStreamRef.current;
    if (rafRef.current !== null) window.clearInterval(rafRef.current);
    if (timerRef.current !== null) window.clearInterval(timerRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    micStreamRef.current?.getTracks().forEach((t) => t.stop());
    if (!keepCam) stopCamOverlay();

    try {
      let recordStream: MediaStream;
      if (mode === "screen") {
        const screen = await navigator.mediaDevices.getDisplayMedia({
          video: {
            frameRate: { ideal: targetFps, max: targetFps },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: true,
        });
        streamRef.current = screen;
        if (!screenVidRef.current) {
          screenVidRef.current = document.createElement("video");
          screenVidRef.current.muted = true;
          screenVidRef.current.playsInline = true;
        }
        screenVidRef.current.srcObject = screen;
        await screenVidRef.current.play();

        const canvas = canvasRef.current!;
        canvas.width = Math.min(1920, screenVidRef.current.videoWidth || 1280);
        canvas.height = Math.min(1080, screenVidRef.current.videoHeight || 720);
        const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });

        const tick = () => {
          if (ctx) {
            drawScreenFrame(ctx, canvas, screenVidRef.current, camVidRef.current, camPipRef.current, pipCornerRef.current);
          }
        };
        tick();
        rafRef.current = window.setInterval(tick, Math.round(1000 / targetFps));

        const composed = canvas.captureStream(targetFps);
        const audioSources: MediaStream[] = [screen];
        if (micOn) {
          try {
            const mic = await navigator.mediaDevices.getUserMedia({ audio: true });
            micStreamRef.current = mic;
            audioSources.push(mic);
          } catch {
            // Proceed without mic if denied
          }
        }
        const mixed = mixAudioTracks(audioSources);
        audioCtxRef.current = mixed.ctx;
        if (mixed.track) composed.addTrack(mixed.track);
        recordStream = composed;

        screen.getVideoTracks().forEach((t) => {
          t.onended = () => {
            if (recorderRef.current && recorderRef.current.state !== "inactive") {
              recorderRef.current.stop();
            }
          };
        });
      } else if (mode === "webcam" || mode === "photo") {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: mode === "webcam" });
        streamRef.current = stream;
        if (videoRef.current) {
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
        recordStream = stream;
      } else {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        streamRef.current = stream;
        recordStream = stream;
      }

      chunksRef.current = [];
      const mimeType = pickRecorderMimeType(mode === "voice");
      const recOpts: MediaRecorderOptions = mimeType ? { mimeType } : {};
      if (mode !== "voice") {
        recOpts.videoBitsPerSecond = targetFps === 60 ? 8_000_000 : 5_000_000;
      }
      const recorder = new MediaRecorder(recordStream, recOpts);
      recorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        void (async () => {
          const blob = new Blob(chunksRef.current, { type: mimeType || "video/webm" });
          const bytes = new Uint8Array(await blob.arrayBuffer());
          const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
          try {
            const artifact = await saveCapturedMedia(bytes, "webm", `forma_${mode}_${stamp}`, outputDir);
            setSaved(artifact);
          } catch (e) {
            setError(String(e));
          } finally {
            stopTracks();
          }
        })();
      };

      recorder.start(500);
      setRecording(true);
      setPaused(false);
      setElapsedSec(0);
      timerRef.current = window.setInterval(() => {
        if (!pausedRef.current) setElapsedSec((s) => s + 1);
      }, 1000);
    } catch (e) {
      stopTracks();
      setError(`Capture permission denied or device unavailable: ${e instanceof Error ? e.message : String(e)}`);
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
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
      if (blob) {
        const bytes = new Uint8Array(await blob.arrayBuffer());
        const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
        try {
          setSaved(await saveCapturedMedia(bytes, "png", `forma_photo_${stamp}`, outputDir));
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
          {mode === "screen" ? (
            <canvas ref={canvasRef} className="h-full w-full object-contain" />
          ) : (
            <video ref={videoRef} muted playsInline className="h-full w-full object-contain" />
          )}
          {!recording && countdown === 0 && (
            <p className="absolute px-4 text-center text-xs text-zinc-400">
              {mode === "screen"
                ? "Stable 60 FPS Screen Recorder: switch screens, pause/resume, mix microphone audio, or toggle Camera PiP anytime."
                : "Permissions are requested only when you click Start. Nothing is recorded in the background."}
            </p>
          )}
          {countdown > 0 && (
            <div className="absolute flex h-16 w-16 items-center justify-center rounded-full bg-zinc-900/80 text-2xl font-bold text-white">
              {countdown}
            </div>
          )}
          {recording && (
            <div className={`absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold text-white ${paused ? "bg-amber-600" : "bg-red-600"}`}>
              <Circle className={`h-2.5 w-2.5 fill-current ${paused ? "" : "animate-pulse"}`} />
              <span className="tabular-nums">{paused ? "PAUSED" : "REC"} {mm}:{ss}</span>
            </div>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {!recording && countdown === 0 ? (
          <button type="button" onClick={() => void startCapture()} className="inline-flex h-9 items-center gap-1.5 rounded-md bg-indigo-600 px-4 text-xs font-semibold text-white hover:bg-indigo-500">
            <Circle className="h-3.5 w-3.5 fill-current" />
            <span>{mode === "photo" ? "Take Photo (3s timer)" : "Start Recording"}</span>
          </button>
        ) : (
          <>
            <button type="button" onClick={stopRecording} className="inline-flex h-9 items-center gap-1.5 rounded-md bg-red-600 px-4 text-xs font-semibold text-white hover:bg-red-500">
              <Square className="h-3.5 w-3.5 fill-current" />
              <span>Stop &amp; Save ({mm}:{ss})</span>
            </button>
            {mode !== "photo" && (
              <button type="button" onClick={togglePause} className="inline-flex h-9 items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200">
                {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                <span>{paused ? "Resume" : "Pause"}</span>
              </button>
            )}
          </>
        )}

        {mode === "screen" && recording && (
          <button type="button" onClick={() => void switchScreenMidRecord()} className="inline-flex h-9 items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200">
            <MonitorUp className="h-3.5 w-3.5" />
            <span>Switch Screen</span>
          </button>
        )}

        {mode === "screen" && (
          <>
            <div className="inline-flex rounded-md border border-zinc-200 overflow-hidden dark:border-zinc-800">
              {([60, 30] as const).map((fps) => (
                <button key={fps} type="button" disabled={recording} onClick={() => setTargetFps(fps)} className={`px-2.5 h-9 text-xs font-medium disabled:opacity-50 ${targetFps === fps ? "bg-indigo-600 text-white" : "bg-white text-zinc-600 dark:bg-zinc-900 dark:text-zinc-400"}`}>
                  {fps} FPS
                </button>
              ))}
            </div>
            <button type="button" disabled={recording} onClick={() => setMicOn((v) => !v)} className={`inline-flex h-9 items-center gap-1.5 rounded-md border px-3 text-xs font-medium disabled:opacity-50 ${micOn ? "border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300" : "border-zinc-200 bg-white text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"}`}>
              {micOn ? <Mic className="h-3.5 w-3.5" /> : <MicOff className="h-3.5 w-3.5" />}
              <span>{micOn ? "Mic: ON" : "Add Mic"}</span>
            </button>
            <button type="button" onClick={() => void toggleCameraOverlay()} className={`inline-flex h-9 items-center gap-1.5 rounded-md border px-3 text-xs font-medium ${camPipOn ? "border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300" : "border-zinc-200 bg-white text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"}`}>
              {camPipOn ? <Video className="h-3.5 w-3.5" /> : <VideoOff className="h-3.5 w-3.5" />}
              <span>{camPipOn ? "Camera PiP: ON" : "Camera PiP"}</span>
            </button>
            {camPipOn && (
              <div className="inline-flex rounded-md border border-zinc-200 overflow-hidden dark:border-zinc-800">
                {(["tl", "tr", "bl", "br"] as const).map((c) => (
                  <button key={c} type="button" onClick={() => setPipCorner(c)} className={`px-2 h-9 text-[11px] font-mono uppercase ${pipCorner === c ? "bg-indigo-600 text-white" : "bg-white text-zinc-600 dark:bg-zinc-900 dark:text-zinc-400"}`}>
                    {c}
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}

      {saved && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50/60 p-3 dark:border-emerald-500/30 dark:bg-emerald-500/10">
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-zinc-900 dark:text-zinc-100">Saved {saved.name}</p>
              <p className="text-[11px] text-zinc-500">{formatBytes(saved.sizeBytes)}</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button type="button" onClick={() => void revealInFolder(saved.path)} className="inline-flex h-7 items-center gap-1 rounded border border-zinc-200 bg-white px-2 text-[11px] font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
              <FolderOpen className="h-3 w-3" strokeWidth={1.75} />
              <span>Folder</span>
            </button>
            <button type="button" onClick={() => void openOutputFile(saved.path)} className="inline-flex h-7 items-center gap-1 rounded border border-zinc-200 bg-white px-2 text-[11px] font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
              <ExternalLink className="h-3 w-3" strokeWidth={1.75} />
              <span>Open</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
