import { Square, Volume2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { MediaOptions } from "../../types/forma";

interface AudioGeneratorPanelProps {
  media: MediaOptions;
  pillClass: (active: boolean) => string;
  onChange: (next: MediaOptions) => void;
}

const MODES: Array<{
  id: NonNullable<MediaOptions["genMode"]>;
  label: string;
}> = [
  { id: "tone", label: "Tone" },
  { id: "noise", label: "Noise" },
  { id: "sweep", label: "Sweep" },
  { id: "binaural", label: "Binaural" },
  { id: "dtmf", label: "DTMF" },
  { id: "metronome", label: "Metronome" },
];

export function AudioGeneratorPanel({
  media,
  pillClass,
  onChange,
}: AudioGeneratorPanelProps) {
  const mode = media.genMode ?? "tone";
  const [playing, setPlaying] = useState(false);
  const ctxRef = useRef<AudioContext | null>(null);
  const timerRef = useRef<number | null>(null);

  const stopPreview = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (ctxRef.current) {
      void ctxRef.current.close();
      ctxRef.current = null;
    }
    setPlaying(false);
  };

  useEffect(() => stopPreview, []);

  const startPreview = () => {
    stopPreview();
    const AudioCtx = window.AudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    ctxRef.current = ctx;
    const gain = ctx.createGain();
    gain.gain.value = 0.25;
    gain.connect(ctx.destination);
    const previewSecs = Math.min(media.durationSecs ?? 3, 4);

    if (mode === "tone" || mode === "sweep") {
      const osc = ctx.createOscillator();
      osc.type = mode === "tone" ? (media.waveform ?? "sine") : "sine";
      const startHz = Math.max(20, Math.min(20000, media.frequencyHz ?? 440));
      osc.frequency.setValueAtTime(startHz, ctx.currentTime);
      if (mode === "sweep") {
        const endHz = Math.max(20, Math.min(20000, media.endFrequencyHz ?? 2000));
        osc.frequency.linearRampToValueAtTime(endHz, ctx.currentTime + previewSecs);
      }
      osc.connect(gain);
      osc.start();
      osc.stop(ctx.currentTime + previewSecs);
    } else if (mode === "binaural") {
      const base = Math.max(40, Math.min(1000, media.frequencyHz ?? 220));
      const beat = Math.max(0.5, Math.min(40, media.beatHz ?? 10));
      const merger = ctx.createChannelMerger(2);
      const l = ctx.createOscillator();
      const r = ctx.createOscillator();
      l.frequency.value = base;
      r.frequency.value = base + beat;
      l.connect(merger, 0, 0);
      r.connect(merger, 0, 1);
      merger.connect(gain);
      l.start();
      r.start();
      l.stop(ctx.currentTime + previewSecs);
      r.stop(ctx.currentTime + previewSecs);
    } else if (mode === "noise") {
      const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * previewSecs), ctx.sampleRate);
      const data = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < data.length; i++) {
        const w = Math.random() * 2 - 1;
        data[i] =
          media.noiseType === "brown"
            ? ((last = (last + 0.02 * w) / 1.02) * 3.2)
            : media.noiseType === "pink"
              ? ((last = 0.92 * last + 0.08 * w) * 2.2)
              : w * 0.5;
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(gain);
      src.start();
    } else if (mode === "metronome") {
      const bpm = Math.max(30, Math.min(260, media.bpm ?? 120));
      const bar = Math.max(2, Math.min(12, media.beatsPerBar ?? 4));
      const interval = 60 / bpm;
      for (let b = 0; b * interval < previewSecs; b++) {
        const t = ctx.currentTime + b * interval;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.frequency.value = b % bar === 0 ? 1200 : 800;
        g.gain.setValueAtTime(b % bar === 0 ? 0.35 : 0.2, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.03);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.035);
      }
    } else {
      // DTMF short preview beep
      const osc = ctx.createOscillator();
      osc.frequency.value = 697;
      osc.connect(gain);
      osc.start();
      osc.stop(ctx.currentTime + 0.25);
    }

    setPlaying(true);
    timerRef.current = window.setTimeout(stopPreview, previewSecs * 1000 + 80);
  };

  const patch = (next: Partial<MediaOptions>) => onChange({ ...media, ...next });

  return (
    <div className="space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => {
                stopPreview();
                patch({ genMode: m.id });
              }}
              className={pillClass(mode === m.id)}
            >
              {m.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={playing ? stopPreview : startPreview}
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-700 transition-colors duration-150 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
        >
          {playing ? (
            <>
              <Square className="h-3 w-3 fill-current" />
              <span>Stop</span>
            </>
          ) : (
            <>
              <Volume2 className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>Preview</span>
            </>
          )}
        </button>
      </div>

      {mode === "tone" && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
              Waveform
            </label>
            <div className="flex flex-wrap gap-1">
              {(["sine", "square", "sawtooth", "triangle"] as const).map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => patch({ waveform: w })}
                  className={pillClass((media.waveform ?? "sine") === w)}
                >
                  {w}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
              Frequency (20–20000 Hz)
            </label>
            <input
              type="number"
              min={20}
              max={20000}
              value={media.frequencyHz ?? 440}
              onChange={(e) => patch({ frequencyHz: Number(e.target.value) })}
              className="w-full rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs dark:border-zinc-800 dark:bg-zinc-950"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
              Duration (0.1–300 s)
            </label>
            <input
              type="number"
              min={0.1}
              max={300}
              step={0.5}
              value={media.durationSecs ?? 3}
              onChange={(e) => patch({ durationSecs: Number(e.target.value) })}
              className="w-full rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs dark:border-zinc-800 dark:bg-zinc-950"
            />
          </div>
        </div>
      )}

      {mode === "noise" && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
              Noise color
            </label>
            <div className="flex gap-1.5">
              {(["white", "pink", "brown"] as const).map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => patch({ noiseType: n })}
                  className={pillClass((media.noiseType ?? "white") === n)}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
              Duration (0.1–300 s)
            </label>
            <input
              type="number"
              min={0.1}
              max={300}
              step={0.5}
              value={media.durationSecs ?? 5}
              onChange={(e) => patch({ durationSecs: Number(e.target.value) })}
              className="w-full rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs dark:border-zinc-800 dark:bg-zinc-950"
            />
          </div>
        </div>
      )}

      {mode === "sweep" && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
              Start Hz
            </label>
            <input
              type="number"
              min={20}
              max={20000}
              value={media.frequencyHz ?? 200}
              onChange={(e) => patch({ frequencyHz: Number(e.target.value) })}
              className="w-full rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs dark:border-zinc-800 dark:bg-zinc-950"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
              End Hz
            </label>
            <input
              type="number"
              min={20}
              max={20000}
              value={media.endFrequencyHz ?? 2000}
              onChange={(e) => patch({ endFrequencyHz: Number(e.target.value) })}
              className="w-full rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs dark:border-zinc-800 dark:bg-zinc-950"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
              Duration (s)
            </label>
            <input
              type="number"
              min={0.2}
              max={300}
              step={0.5}
              value={media.durationSecs ?? 4}
              onChange={(e) => patch({ durationSecs: Number(e.target.value) })}
              className="w-full rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs dark:border-zinc-800 dark:bg-zinc-950"
            />
          </div>
        </div>
      )}

      {mode === "binaural" && (
        <div className="space-y-2">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                Base carrier (40–1000 Hz)
              </label>
              <input
                type="number"
                min={40}
                max={1000}
                value={media.frequencyHz ?? 220}
                onChange={(e) => patch({ frequencyHz: Number(e.target.value) })}
                className="w-full rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs dark:border-zinc-800 dark:bg-zinc-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                Beat offset (0.5–40 Hz)
              </label>
              <input
                type="number"
                min={0.5}
                max={40}
                step={0.5}
                value={media.beatHz ?? 10}
                onChange={(e) => patch({ beatHz: Number(e.target.value) })}
                className="w-full rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs dark:border-zinc-800 dark:bg-zinc-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                Duration (s)
              </label>
              <input
                type="number"
                min={0.5}
                max={300}
                value={media.durationSecs ?? 10}
                onChange={(e) => patch({ durationSecs: Number(e.target.value) })}
                className="w-full rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs dark:border-zinc-800 dark:bg-zinc-950"
              />
            </div>
          </div>
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
            Generates a stereo WAV with left channel at base frequency and right channel at base + offset (technical synthesis only; not a medical tool).
          </p>
        </div>
      )}

      {mode === "dtmf" && (
        <div>
          <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
            Keypad digits (0–9, *, #, A–D)
          </label>
          <input
            type="text"
            maxLength={64}
            placeholder="e.g. 555-0199*#"
            value={media.dtmfDigits ?? "1234"}
            onChange={(e) => patch({ dtmfDigits: e.target.value })}
            className="w-full rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-mono dark:border-zinc-800 dark:bg-zinc-950"
          />
        </div>
      )}

      {mode === "metronome" && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
              Tempo (30–260 BPM)
            </label>
            <input
              type="number"
              min={30}
              max={260}
              value={media.bpm ?? 120}
              onChange={(e) => patch({ bpm: Number(e.target.value) })}
              className="w-full rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs dark:border-zinc-800 dark:bg-zinc-950"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
              Beats per bar (2–12)
            </label>
            <input
              type="number"
              min={2}
              max={12}
              value={media.beatsPerBar ?? 4}
              onChange={(e) => patch({ beatsPerBar: Number(e.target.value) })}
              className="w-full rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs dark:border-zinc-800 dark:bg-zinc-950"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
              Duration (s)
            </label>
            <input
              type="number"
              min={1}
              max={300}
              value={media.durationSecs ?? 15}
              onChange={(e) => patch({ durationSecs: Number(e.target.value) })}
              className="w-full rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs dark:border-zinc-800 dark:bg-zinc-950"
            />
          </div>
        </div>
      )}
    </div>
  );
}

