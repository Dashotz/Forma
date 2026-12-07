export type PipCorner = "tl" | "tr" | "bl" | "br";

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

export function pickRecorderMimeType(isVoiceOnly: boolean): string {
  if (isVoiceOnly) {
    return MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "";
  }
  const candidates = [
    "video/webm;codecs=h264,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm;codecs=vp9,opus",
    "video/webm",
  ];
  return candidates.find((m) => MediaRecorder.isTypeSupported(m)) ?? "";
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

