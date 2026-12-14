import { Camera, Circle, Mic, Monitor, MonitorUp, Pause, Play, Square, Video } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { getAndroidPdfBridge, openOutputFile, revealInFolder, saveCapturedMedia } from "../../services/tauri";
import { type OutputArtifact } from "../../types/forma";
import { base64ToBlobUrl, CaptureFormatPicker, PendingCapturePreview, SavedCaptureBanner, ScreenExtraControls, type PendingCapture } from "./CaptureFormatPicker";
import { drawScreenFrame, getSupportedVideoFormats, getSupportedVoiceFormats, mixAudioTracks, pickRecorderMimeType, savePendingCaptureFile, type PhotoFormat, type PipCorner, type VideoFormat, type VoiceFormat } from "./captureUtils";

type CaptureMode = "screen" | "webcam" | "voice" | "photo";

interface MediaCapturePanelProps {
  outputDir: string | null;
  pillClass: (active: boolean) => string;
}

export function MediaCapturePanel({ outputDir, pillClass }: MediaCapturePanelProps) {
  const androidBridge = getAndroidPdfBridge();
  const hasNativeScreen = Boolean(androidBridge?.supportsNativeScreenRecord?.());
  const supportsBrowserScreen = typeof navigator !== "undefined" && typeof navigator.mediaDevices?.getDisplayMedia === "function";
  const supportsScreen = supportsBrowserScreen || hasNativeScreen;
  const voiceFormats = getSupportedVoiceFormats();
  const videoFormats = getSupportedVideoFormats(hasNativeScreen);
  const [voiceFormat, setVoiceFormat] = useState<VoiceFormat>("wav");
  const [videoFormat, setVideoFormat] = useState<VideoFormat>(videoFormats[0] ?? "webm");
  const [photoFormat, setPhotoFormat] = useState<PhotoFormat>("png");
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
  const [savingPending, setSavingPending] = useState(false);
  const [pendingByMode, setPendingByMode] = useState<Partial<Record<CaptureMode, PendingCapture>>>({});
  const [savedByMode, setSavedByMode] = useState<Partial<Record<CaptureMode, OutputArtifact>>>({});
  const pending = pendingByMode[mode] ?? null;
  const saved = savedByMode[mode] ?? null;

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

  useEffect(() => { camPipRef.current = camPipOn; }, [camPipOn]);
  useEffect(() => { pipCornerRef.current = pipCorner; }, [pipCorner]);
  useEffect(() => { pausedRef.current = paused; }, [paused]);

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

  useEffect(() => {
    const onUnload = () => stopTracks();
    window.addEventListener("pagehide", onUnload);
    window.addEventListener("beforeunload", onUnload);
    return () => { window.removeEventListener("pagehide", onUnload); window.removeEventListener("beforeunload", onUnload); stopTracks(); };
  }, []);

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

  useEffect(() => {
    if (!hasNativeScreen) return;
    const w = window as unknown as {
      __formaNativeScreenEvent?: (ev: { state: string; name?: string; path?: string; tempPath?: string; sizeBytes?: number; error?: string }) => void;
    };
    w.__formaNativeScreenEvent = (ev) => {
      if (ev.state === "recording") {
        setRecording(true);
        setElapsedSec(0);
        if (timerRef.current !== null) window.clearInterval(timerRef.current);
        timerRef.current = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
      } else if (ev.state === "preview" && ev.name && ev.tempPath) {
        if (timerRef.current !== null) window.clearInterval(timerRef.current);
        setRecording(false);
        const ext = ev.name.toLowerCase().endsWith(".webm") ? "webm" : "mp4";
        const b64 = androidBridge?.readLocalFileBase64?.(ev.tempPath) || "";
        const previewUrl = base64ToBlobUrl(b64, ext === "webm" ? "video/webm" : "video/mp4");
        setPendingByMode((p) => ({
          ...p,
          screen: { mode: "screen", name: ev.name!, ext, sizeBytes: ev.sizeBytes ?? 0, previewUrl, nativeTempPath: ev.tempPath },
        }));
      } else if (ev.state === "saved" && ev.name && ev.path) {
        if (timerRef.current !== null) window.clearInterval(timerRef.current);
        setRecording(false);
        setSavedByMode((p) => ({ ...p, screen: { name: ev.name!, path: ev.path!, sizeBytes: ev.sizeBytes ?? 0 } }));
      } else if (ev.state === "error") {
        if (timerRef.current !== null) window.clearInterval(timerRef.current);
        setRecording(false);
        setError(ev.error || "Screen recording failed.");
      }
    };
    return () => { delete w.__formaNativeScreenEvent; };
  }, [hasNativeScreen]);

  const startCapture = async () => {
    setError(null); setSavedByMode((p) => ({ ...p, [mode]: undefined }));
    const oldP = pendingByMode[mode];
    if (oldP) { if (oldP.previewUrl) URL.revokeObjectURL(oldP.previewUrl); if (oldP.nativeTempPath) androidBridge?.deleteLocalFile?.(oldP.nativeTempPath); setPendingByMode((p) => ({ ...p, [mode]: undefined })); }
    if (mode === "screen" && hasNativeScreen && androidBridge?.startNativeScreenRecord) {
      androidBridge.startNativeScreenRecord(targetFps, micOn, videoFormat);
      return;
    }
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
      const mimeType = pickRecorderMimeType(mode === "voice", mode === "voice" ? voiceFormat : videoFormat);
      const recOpts: MediaRecorderOptions = mimeType ? { mimeType } : {};
      if (mode !== "voice") {
        recOpts.videoBitsPerSecond = targetFps === 60 ? 8_000_000 : 5_000_000;
      }
      const recorder = new MediaRecorder(recordStream, recOpts);
      recorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      const captureMode = mode as "screen" | "webcam" | "voice";
      const selVoice = voiceFormat;
      const selVideo = videoFormat;
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: mimeType || (captureMode === "voice" ? "audio/webm" : "video/webm") });
        const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
        const ext = captureMode === "voice" ? selVoice : selVideo;
        const previewUrl = URL.createObjectURL(blob);
        setPendingByMode((p) => ({
          ...p,
          [captureMode]: {
            mode: captureMode, name: `forma_${captureMode}_${stamp}.${ext}`, ext,
            sizeBytes: blob.size, previewUrl, blob, voiceFormat: selVoice, videoFormat: selVideo,
          },
        }));
        stopTracks();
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
    if (!vid) { stopTracks(); return; }
    const canvas = document.createElement("canvas");
    canvas.width = vid.videoWidth || 1280;
    canvas.height = vid.videoHeight || 720;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
      const photoMime = photoFormat === "jpg" ? "image/jpeg" : photoFormat === "webp" ? "image/webp" : "image/png";
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, photoMime, 0.92));
      if (blob) {
        const bytes = new Uint8Array(await blob.arrayBuffer());
        const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
        try {
          const artifact = await saveCapturedMedia(bytes, photoFormat, `forma_photo_${stamp}`, outputDir);
          setSavedByMode((p) => ({ ...p, photo: artifact }));
        } catch (e) {
          setError(String(e));
        }
      }
    }
    stopTracks();
  };

  const stopRecording = () => {
    if (mode === "screen" && hasNativeScreen && androidBridge?.stopNativeScreenRecord) {
      androidBridge.stopNativeScreenRecord();
      return;
    }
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
            ...(supportsScreen
              ? ([{ id: "screen", label: "Screen Recorder", icon: Monitor }] as const)
              : []),
            { id: "webcam", label: supportsScreen ? "Webcam Recorder" : "Camera Video", icon: Video },
            { id: "voice", label: "Voice Recorder", icon: Mic },
            { id: "photo", label: supportsScreen ? "Webcam Photo" : "Camera Photo", icon: Camera },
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
                ? getAndroidPdfBridge()?.supportsNativeScreenRecord?.()
                  ? "Records your phone screen offline as MP4. Pull down the notification bar and tap Stop anytime."
                  : "Stable 60 FPS Screen Recorder: switch screens, pause/resume, mix microphone audio, or toggle Camera Overlay anytime."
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
            {mode !== "photo" && !(mode === "screen" && getAndroidPdfBridge()?.supportsNativeScreenRecord?.()) && (
              <button type="button" onClick={togglePause} className="inline-flex h-9 items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200">
                {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                <span>{paused ? "Resume" : "Pause"}</span>
              </button>
            )}
          </>
        )}

        {mode === "screen" && recording && !getAndroidPdfBridge()?.supportsNativeScreenRecord?.() && (
          <button type="button" onClick={() => void switchScreenMidRecord()} className="inline-flex h-9 items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200">
            <MonitorUp className="h-3.5 w-3.5" />
            <span>Switch Screen</span>
          </button>
        )}

        <CaptureFormatPicker
          mode={mode} disabled={recording || countdown > 0}
          voiceFormats={voiceFormats} videoFormats={videoFormats}
          voiceFormat={voiceFormat} videoFormat={videoFormat} photoFormat={photoFormat}
          onVoiceFormat={setVoiceFormat} onVideoFormat={setVideoFormat} onPhotoFormat={setPhotoFormat}
        />

        {mode === "screen" && (
          <ScreenExtraControls
            recording={recording} hasNativeScreen={hasNativeScreen}
            targetFps={targetFps} micOn={micOn} camPipOn={camPipOn} pipCorner={pipCorner}
            onSetFps={setTargetFps} onToggleMic={() => setMicOn((v) => !v)}
            onToggleCam={() => void toggleCameraOverlay()} onSetCorner={setPipCorner}
          />
        )}
      </div>

      {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}

      {pending && (
        <PendingCapturePreview
          pending={pending}
          saving={savingPending}
          onDiscard={() => {
            if (pending.previewUrl) URL.revokeObjectURL(pending.previewUrl);
            if (pending.nativeTempPath) androidBridge?.deleteLocalFile?.(pending.nativeTempPath);
            setPendingByMode((p) => ({ ...p, [mode]: undefined }));
          }}
          onSave={() => {
            setSavingPending(true); setError(null);
            void savePendingCaptureFile(pending, outputDir, androidBridge?.exportToDownloads, saveCapturedMedia)
              .then((art) => { if (art) setSavedByMode((p) => ({ ...p, [mode]: art })); setPendingByMode((p) => ({ ...p, [mode]: undefined })); })
              .catch((e) => setError(String(e))).finally(() => setSavingPending(false));
          }}
        />
      )}

      {saved && <SavedCaptureBanner saved={saved} onReveal={(p) => void revealInFolder(p)} onOpen={(p) => void openOutputFile(p)} />}
    </div>
  );
}
