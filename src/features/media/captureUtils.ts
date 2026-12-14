export type PipCorner = "tl" | "tr" | "bl" | "br";
export type VoiceFormat = "wav" | "webm" | "m4a";
export type VideoFormat = "mp4" | "webm";
export type PhotoFormat = "png" | "jpg" | "webp";

export function getSupportedVoiceFormats(): VoiceFormat[] {
  const list: VoiceFormat[] = ["wav", "webm"];
  if (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported("audio/mp4")) {
    list.push("m4a");
  }
  return list;
}

export function getSupportedVideoFormats(isNativeAndroid: boolean): VideoFormat[] {
  if (isNativeAndroid) return ["mp4", "webm"];
  const list: VideoFormat[] = [];
  if (
    typeof MediaRecorder !== "undefined" &&
    (MediaRecorder.isTypeSupported("video/mp4;codecs=avc1.42E01E,mp4a.40.2") ||
      MediaRecorder.isTypeSupported("video/mp4"))
  ) {
    list.push("mp4");
  }
  list.push("webm");
  return list;
}

export function drawScreenFrame(
  ctx: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  screenVid: HTMLVideoElement | null,
  camVid: HTMLVideoElement | null,
  showCam: boolean,
  corner: PipCorner
) {
  ctx.fillStyle = "#09090b";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  if (screenVid && screenVid.videoWidth > 0 && screenVid.videoHeight > 0) {
    const s = Math.min(canvas.width / screenVid.videoWidth, canvas.height / screenVid.videoHeight);
    const dw = screenVid.videoWidth * s;
    const dh = screenVid.videoHeight * s;
    ctx.drawImage(screenVid, (canvas.width - dw) / 2, (canvas.height - dh) / 2, dw, dh);
  }

  if (showCam && camVid && camVid.videoWidth > 0) {
    const pipW = Math.round(canvas.width * 0.22);
    const pipH = Math.round((pipW * camVid.videoHeight) / Math.max(1, camVid.videoWidth));
    const pad = 20;
    const px = corner === "tl" || corner === "bl" ? pad : canvas.width - pipW - pad;
    const py = corner === "tl" || corner === "tr" ? pad : canvas.height - pipH - pad;

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(px, py, pipW, pipH, 12);
    ctx.clip();
    ctx.drawImage(camVid, px, py, pipW, pipH);
    ctx.restore();
    ctx.strokeStyle = "rgba(255,255,255,0.85)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(px, py, pipW, pipH, 12);
    ctx.stroke();
  }
}

export function pickRecorderMimeType(
  isVoiceOnly: boolean,
  preferred?: VoiceFormat | VideoFormat
): string {
  if (isVoiceOnly) {
    if (preferred === "m4a" && MediaRecorder.isTypeSupported("audio/mp4")) return "audio/mp4";
    return MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "";
  }
  const mp4Candidates = ["video/mp4;codecs=avc1.42E01E,mp4a.40.2", "video/mp4"];
  const webmCandidates = [
    "video/webm;codecs=h264,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm;codecs=vp9,opus",
    "video/webm",
  ];
  const ordered = preferred === "mp4" ? [...mp4Candidates, ...webmCandidates] : webmCandidates;
  return ordered.find((m) => MediaRecorder.isTypeSupported(m)) ?? "";
}

/** Mixes system audio and microphone tracks via Web Audio API into a single destination track. */
export function mixAudioTracks(
  streams: MediaStream[]
): { track: MediaStreamTrack | null; ctx: AudioContext | null } {
  const audioTracks = streams.flatMap((s) => s.getAudioTracks());
  if (audioTracks.length === 0) return { track: null, ctx: null };
  if (audioTracks.length === 1) return { track: audioTracks[0], ctx: null };

  const AudioCtx = window.AudioContext;
  if (!AudioCtx) return { track: audioTracks[0], ctx: null };
  const ctx = new AudioCtx();
  const dest = ctx.createMediaStreamDestination();
  for (const s of streams) {
    if (s.getAudioTracks().length > 0) {
      const src = ctx.createMediaStreamSource(new MediaStream(s.getAudioTracks()));
      src.connect(dest);
    }
  }
  return { track: dest.stream.getAudioTracks()[0] ?? null, ctx };
}

/** Decodes recorded WebM/Opus audio into a standard 16-bit PCM WAV with exact duration header. */
export async function encodeBlobToWav(blob: Blob): Promise<Uint8Array> {
  const arr = await blob.arrayBuffer();
  const AudioCtx = window.AudioContext;
  const ctx = new AudioCtx();
  try {
    const audioBuf = await ctx.decodeAudioData(arr.slice(0));
    const numCh = Math.min(2, audioBuf.numberOfChannels);
    const rate = audioBuf.sampleRate;
    const len = audioBuf.length;
    const dataSize = len * numCh * 2;
    const buf = new ArrayBuffer(44 + dataSize);
    const v = new DataView(buf);
    const str = (o: number, s: string) => {
      for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i));
    };
    str(0, "RIFF");
    v.setUint32(4, 36 + dataSize, true);
    str(8, "WAVE");
    str(12, "fmt ");
    v.setUint32(16, 16, true);
    v.setUint16(20, 1, true);
    v.setUint16(22, numCh, true);
    v.setUint32(24, rate, true);
    v.setUint32(28, rate * numCh * 2, true);
    v.setUint16(32, numCh * 2, true);
    v.setUint16(34, 16, true);
    str(36, "data");
    v.setUint32(40, dataSize, true);
    let off = 44;
    for (let i = 0; i < len; i++) {
      for (let ch = 0; ch < numCh; ch++) {
        const s = Math.max(-1, Math.min(1, audioBuf.getChannelData(ch)[i]));
        v.setInt16(off, s < 0 ? s * 0x8000 : s * 0x7fff, true);
        off += 2;
      }
    }
    return new Uint8Array(buf);
  } finally {
    void ctx.close();
  }
}

export async function savePendingCaptureFile(
  pending: {
    mode: "screen" | "webcam" | "voice";
    name: string;
    sizeBytes: number;
    previewUrl: string | null;
    blob?: Blob;
    voiceFormat?: VoiceFormat;
    videoFormat?: VideoFormat;
    nativeTempPath?: string;
  },
  outputDir: string | null,
  exportToDownloads: ((src: string, name: string) => string) | undefined,
  saveCaptured: (bytes: Uint8Array, ext: string, base: string, outDir: string | null) => Promise<{ name: string; path: string; sizeBytes: number }>
): Promise<{ name: string; path: string; sizeBytes: number } | null> {
  if (pending.nativeTempPath) {
    const exported = exportToDownloads?.(pending.nativeTempPath, pending.name) || pending.nativeTempPath;
    if (pending.previewUrl) URL.revokeObjectURL(pending.previewUrl);
    return { name: pending.name, path: exported, sizeBytes: pending.sizeBytes };
  }
  if (pending.blob) {
    const { bytes, ext } = await encodeCapturedBlob(
      pending.blob,
      pending.mode === "voice",
      pending.voiceFormat ?? "wav",
      pending.videoFormat ?? "webm"
    );
    const base = pending.name.replace(/\.[^.]+$/, "");
    const artifact = await saveCaptured(bytes, ext, base, outputDir);
    if (pending.previewUrl) URL.revokeObjectURL(pending.previewUrl);
    return artifact;
  }
  return null;
}

export async function encodeCapturedBlob(
  blob: Blob,
  isVoice: boolean,
  voiceFormat: VoiceFormat,
  videoFormat: VideoFormat
): Promise<{ bytes: Uint8Array; ext: string }> {
  if (isVoice) {
    if (voiceFormat === "wav") {
      try {
        return { bytes: await encodeBlobToWav(blob), ext: "wav" };
      } catch {
        // Fallback to raw WebM if browser AudioContext decoding is unavailable
      }
    }
    const ext = voiceFormat === "m4a" && blob.type.includes("mp4") ? "m4a" : "webm";
    return { bytes: new Uint8Array(await blob.arrayBuffer()), ext };
  }
  const ext = videoFormat === "mp4" && blob.type.includes("mp4") ? "mp4" : "webm";
  return { bytes: new Uint8Array(await blob.arrayBuffer()), ext };
}

