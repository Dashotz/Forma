import { CheckCircle2, Download, Film, Scissors, Upload, Volume2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { TimelinePointBar } from "./TimelinePointBar";
import { WaveformTrimBar } from "./WaveformTrimBar";
import { saveCapturedMedia } from "../../services/tauri";
import type { ToolId } from "../../types/forma";

interface MobileVideoStudioProps {
  tool: ToolId;
  outputDir?: string | null;
}

type CropPreset = "original" | "1:1" | "9:16" | "16:9" | "4:5";

function encodeWavPcm16(buffer: AudioBuffer): Uint8Array {
  const numCh = Math.min(2, buffer.numberOfChannels);
  const sr = buffer.sampleRate;
  const len = buffer.length;
  const dataBytes = len * numCh * 2;
  const out = new ArrayBuffer(44 + dataBytes);
  const v = new DataView(out);
  const wStr = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) v.setUint8(off + i, s.charCodeAt(i));
  };
  wStr(0, "RIFF");
  v.setUint32(4, 36 + dataBytes, true);
  wStr(8, "WAVE");
  wStr(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, numCh, true);
  v.setUint32(24, sr, true);
  v.setUint32(28, sr * numCh * 2, true);
  v.setUint16(32, numCh * 2, true);
  v.setUint16(34, 16, true);
  wStr(36, "data");
  v.setUint32(40, dataBytes, true);
  const channels = Array.from({ length: numCh }, (_, c) => buffer.getChannelData(c));
  let pos = 44;
  for (let i = 0; i < len; i++) {
    for (let c = 0; c < numCh; c++) {
      const s = Math.max(-1, Math.min(1, channels[c][i]));
      v.setInt16(pos, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      pos += 2;
    }
  }
  return new Uint8Array(out);
}

export function MobileVideoStudio({ tool, outputDir = null }: MobileVideoStudioProps) {
  const [file, setFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [duration, setDuration] = useState(0);
  const [startSec, setStartSec] = useState(0);
  const [endSec, setEndSec] = useState(0);
  const [frameTime, setFrameTime] = useState(0);
  const [crop, setCrop] = useState<CropPreset>("original");
  const [rotateDeg, setRotateDeg] = useState<0 | 90 | 180 | 270>(0);
  const [speed, setSpeed] = useState(1);
  const [muted, setMuted] = useState(false);
  const [qualityMbps, setQualityMbps] = useState(2.5);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    return () => {
      if (videoUrl) URL.revokeObjectURL(videoUrl);
    };
  }, [videoUrl]);

  const onSelectFile = (f: File | null) => {
    if (!f) return;
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    setFile(f);
    setVideoUrl(URL.createObjectURL(f));
    setStatus(null);
    setError(null);
    setProgress(0);
  };

  const saveBytes = async (bytes: Uint8Array, ext: string, suffix: string) => {
    const stem = (file?.name ?? "forma-video").replace(/\.[^.]+$/, "") + suffix;
    try {
      const art = await saveCapturedMedia(bytes, ext, stem, outputDir);
      setStatus(`Saved ${art.name} (${(art.sizeBytes / 1024).toFixed(0)} KB)`);
    } catch {
      const blob = new Blob([new Uint8Array(bytes)]);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `${stem}.${ext}`;
      a.click();
      setStatus(`Downloaded ${stem}.${ext}`);
    }
  };

  const runExtractFrame = async () => {
    const v = videoRef.current;
    if (!v || !file) return;
    setBusy(true);
    setError(null);
    try {
      if (Math.abs(v.currentTime - frameTime) >= 0.05) {
        v.currentTime = frameTime;
        await new Promise<void>((res) => {
          const timer = window.setTimeout(() => {
            v.removeEventListener("seeked", onSeek);
            res();
          }, 1500);
          const onSeek = () => {
            window.clearTimeout(timer);
            v.removeEventListener("seeked", onSeek);
            res();
          };
          v.addEventListener("seeked", onSeek);
        });
      }
      const c = document.createElement("canvas");
      c.width = v.videoWidth || 1280;
      c.height = v.videoHeight || 720;
      c.getContext("2d")?.drawImage(v, 0, 0, c.width, c.height);
      const blob = await new Promise<Blob | null>((res) => c.toBlob(res, "image/png"));
      if (!blob) throw new Error("Could not capture frame.");
      await saveBytes(new Uint8Array(await blob.arrayBuffer()), "png", `_frame_${Math.round(frameTime)}s`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Frame extraction failed.");
    } finally {
      setBusy(false);
    }
  };

  const runExtractAudio = async () => {
    if (!file) return;
    setBusy(true);
    setError(null);
    setStatus("Decoding audio track locally...");
    const ctx = new AudioContext();
    try {
      const arr = await file.arrayBuffer();
      const decoded = await ctx.decodeAudioData(arr);
      const wav = encodeWavPcm16(decoded);
      await saveBytes(wav, "wav", "_audio");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not decode audio track from this video.");
    } finally {
      void ctx.close();
      setBusy(false);
    }
  };

  const runConvertVideo = async () => {
    const v = videoRef.current;
    if (!v || !file) return;
    setBusy(true);
    setError(null);
    setProgress(5);
    setStatus("Processing video locally...");
    try {
      const vw = v.videoWidth || 1280;
      const vh = v.videoHeight || 720;
      let sx = 0, sy = 0, sw = vw, sh = vh;
      const ratioMap: Record<CropPreset, number | null> = {
        original: null, "1:1": 1, "9:16": 9 / 16, "16:9": 16 / 9, "4:5": 4 / 5,
      };
      const targetRatio = ratioMap[crop];
      if (targetRatio) {
        if (vw / vh > targetRatio) {
          sw = Math.round(vh * targetRatio);
          sx = Math.round((vw - sw) / 2);
        } else {
          sh = Math.round(vw / targetRatio);
          sy = Math.round((vh - sh) / 2);
        }
      }
      const swapped = rotateDeg === 90 || rotateDeg === 270;
      const scale = Math.min(1, 1080 / Math.max(sw, sh));
      const cw = Math.max(2, Math.round((swapped ? sh : sw) * scale) & ~1);
      const ch = Math.max(2, Math.round((swapped ? sw : sh) * scale) & ~1);
      const canvas = document.createElement("canvas");
      canvas.width = cw;
      canvas.height = ch;
      const ctx = canvas.getContext("2d")!;

      const stream = canvas.captureStream(30);
      if (!muted && "captureStream" in v) {
        const vStream = (v as HTMLVideoElement & { captureStream: () => MediaStream }).captureStream();
        vStream.getAudioTracks().forEach((t) => stream.addTrack(t));
      }
      const mp4Mime = [
        "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
        "video/mp4",
      ].find((m) => MediaRecorder.isTypeSupported(m));
      const mime =
        mp4Mime ??
        (MediaRecorder.isTypeSupported("video/webm;codecs=vp8")
          ? "video/webm;codecs=vp8"
          : "video/webm");
      const outExt = mp4Mime ? "mp4" : "webm";
      const rec = new MediaRecorder(stream, {
        mimeType: mime,
        videoBitsPerSecond: Math.round(qualityMbps * 1_000_000),
      });
      const chunks: Blob[] = [];
      rec.ondataavailable = (ev) => { if (ev.data.size > 0) chunks.push(ev.data); };

      const clipEnd = endSec > startSec ? endSec : duration;
      v.playbackRate = speed;
      v.muted = muted;

      if (Math.abs(v.currentTime - startSec) >= 0.05) {
        v.currentTime = startSec;
        await new Promise<void>((res) => {
          const timer = window.setTimeout(() => {
            v.removeEventListener("seeked", onSeek);
            res();
          }, 1500);
          const onSeek = () => {
            window.clearTimeout(timer);
            v.removeEventListener("seeked", onSeek);
            res();
          };
          v.addEventListener("seeked", onSeek);
        });
      }

      const done = new Promise<void>((res) => { rec.onstop = () => res(); });
      rec.start(250);
      await v.play();

      let raf = 0;
      const draw = () => {
        ctx.save();
        ctx.translate(cw / 2, ch / 2);
        if (rotateDeg) ctx.rotate((rotateDeg * Math.PI) / 180);
        const dw = swapped ? ch : cw;
        const dh = swapped ? cw : ch;
        ctx.drawImage(v, sx, sy, sw, sh, -dw / 2, -dh / 2, dw, dh);
        ctx.restore();
        const pct = Math.min(99, Math.max(5, Math.round(((v.currentTime - startSec) / Math.max(0.1, clipEnd - startSec)) * 100)));
        setProgress(pct);
        if (v.currentTime >= clipEnd || v.ended) {
          v.pause();
          if (rec.state !== "inactive") rec.stop();
          return;
        }
        raf = requestAnimationFrame(draw);
      };
      raf = requestAnimationFrame(draw);
      await done;
      cancelAnimationFrame(raf);
      setProgress(100);
      const outBlob = new Blob(chunks, { type: mime });
      await saveBytes(new Uint8Array(await outBlob.arrayBuffer()), outExt, "_edited");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Mobile video conversion failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-zinc-300 bg-white p-6 text-center transition hover:border-indigo-400 dark:border-zinc-700 dark:bg-zinc-900">
        <Upload className="mb-2 h-6 w-6 text-indigo-500" />
        <span className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
          {file ? file.name : "Tap to pick a video from your device"}
        </span>
        <span className="mt-1 text-xs text-zinc-500">MP4, WebM, MOV · 100% offline on device</span>
        <input type="file" accept="video/*" className="hidden" onChange={(e) => onSelectFile(e.target.files?.[0] ?? null)} />
      </label>

      {videoUrl && (
        <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
          <video
            ref={videoRef}
            src={videoUrl}
            controls
            playsInline
            onLoadedMetadata={(e) => {
              const d = e.currentTarget.duration || 0;
              setDuration(d);
              setStartSec(0);
              setEndSec(Math.round(d * 10) / 10);
              setFrameTime(Math.round((d / 2) * 10) / 10);
            }}
            className="max-h-72 w-full rounded-lg bg-black object-contain"
          />

          {tool === "video-edit" && (
            <div className="space-y-3 text-xs">
              {duration > 0 && (
                <WaveformTrimBar
                  variant="video"
                  durationSecs={duration}
                  trimStartSecs={startSec > 0 ? startSec : undefined}
                  trimEndSecs={endSec > 0 && endSec < duration ? endSec : undefined}
                  onChangeTrim={(s, e) => {
                    setStartSec(s ?? 0);
                    setEndSec(e ?? Math.round(duration * 10) / 10);
                  }}
                  onScrub={(sec) => {
                    if (videoRef.current) videoRef.current.currentTime = sec;
                  }}
                />
              )}
              <div className="flex flex-wrap gap-1.5">
                {(["original", "1:1", "9:16", "16:9", "4:5"] as CropPreset[]).map((c) => (
                  <button key={c} type="button" onClick={() => setCrop(c)} className={`rounded-md px-2.5 py-1 font-medium ${crop === c ? "bg-indigo-600 text-white" : "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"}`}>
                    {c === "original" ? "Original" : c}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {([0, 90, 180, 270] as const).map((r) => (
                  <button key={r} type="button" onClick={() => setRotateDeg(r)} className={`rounded-md px-2.5 py-1 font-medium ${rotateDeg === r ? "bg-indigo-600 text-white" : "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"}`}>
                    {r}°
                  </button>
                ))}
                {[0.5, 1, 1.5, 2].map((s) => (
                  <button key={s} type="button" onClick={() => setSpeed(s)} className={`rounded-md px-2.5 py-1 font-medium ${speed === s ? "bg-indigo-600 text-white" : "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"}`}>
                    {s}×
                  </button>
                ))}
                <button type="button" onClick={() => setMuted((m) => !m)} className={`rounded-md px-2.5 py-1 font-medium ${muted ? "bg-rose-600 text-white" : "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"}`}>
                  {muted ? "Muted" : "Audio On"}
                </button>
              </div>
              <div>
                <div className="mb-1 flex justify-between text-zinc-500">
                  <span>Bitrate / Compression</span>
                  <span>{qualityMbps.toFixed(1)} Mbps</span>
                </div>
                <input type="range" min={0.8} max={6} step={0.2} value={qualityMbps} onChange={(e) => setQualityMbps(Number(e.target.value))} className="w-full accent-indigo-600" />
              </div>
              <button type="button" disabled={busy} onClick={() => void runConvertVideo()} className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50">
                <Scissors className="h-4 w-4" />
                {busy ? `Converting (${progress}%)...` : "Convert & Save Video"}
              </button>
            </div>
          )}

          {tool === "video-frames" && (
            <div className="space-y-3 text-xs">
              <TimelinePointBar
                durationSecs={Math.max(0.1, duration)}
                valueSecs={frameTime}
                label="Drag marker to scrub frame"
                onChange={(t) => {
                  setFrameTime(t);
                  if (videoRef.current) videoRef.current.currentTime = t;
                }}
              />
              <button type="button" disabled={busy} onClick={() => void runExtractFrame()} className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50">
                <Film className="h-4 w-4" />
                {busy ? "Capturing..." : "Save Frame as PNG"}
              </button>
            </div>
          )}

          {tool === "video-extract-audio" && (
            <button type="button" disabled={busy} onClick={() => void runExtractAudio()} className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50">
              <Volume2 className="h-4 w-4" />
              {busy ? "Extracting audio..." : "Extract Audio to WAV"}
            </button>
          )}

          {status && (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{status}</span>
              <Download className="ml-auto h-3.5 w-3.5 opacity-70" />
            </div>
          )}
          {error && <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-300">{error}</div>}
        </div>
      )}
    </div>
  );
}

