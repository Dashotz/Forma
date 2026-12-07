import { Check, CheckCircle2, Copy, Download, Upload } from "lucide-react";
import { useMemo, useState } from "react";
import { saveCapturedMedia } from "../../services/tauri";
import type { OutputArtifact } from "../../types/forma";
import { formatSubtitles, parseSubtitles, shiftCues } from "./subtitleUtils";

const SAMPLE_SRT = `1
00:00:01,000 --> 00:00:04,200
Welcome to Forma — 100% offline media tools.

2
00:00:04,500 --> 00:00:08,000
Convert SRT to WebVTT or shift out-of-sync timestamps in milliseconds.`;

export function SubtitleStudio() {
  const [raw, setRaw] = useState(SAMPLE_SRT);
  const [target, setTarget] = useState<"srt" | "vtt" | "txt">("vtt");
  const [shiftSecs, setShiftSecs] = useState(0);
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState<OutputArtifact | null>(null);

  const cues = useMemo(() => parseSubtitles(raw), [raw]);
  const output = useMemo(() => {
    const shifted = shiftSecs !== 0 ? shiftCues(cues, Math.round(shiftSecs * 1000)) : cues;
    return formatSubtitles(shifted, target);
  }, [cues, shiftSecs, target]);

  const onFile = async (file?: File) => {
    if (!file) return;
    setRaw(await file.text());
    setSaved(null);
  };

  const saveOutput = async () => {
    const bytes = new TextEncoder().encode(output);
    try {
      const art = await saveCapturedMedia(bytes, target, `subtitles_${target}`, null);
      setSaved(art);
    } catch {
      const blob = new Blob([output], { type: "text/plain;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `subtitles.${target}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-zinc-200 bg-white p-4 flex flex-wrap items-center justify-between gap-3 text-xs dark:border-zinc-800 dark:bg-zinc-900/60">
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-indigo-600 px-3 py-1.5 font-medium text-white hover:bg-indigo-500">
            <Upload className="h-3.5 w-3.5" />
            <span>Load .SRT / .VTT</span>
            <input type="file" accept=".srt,.vtt,.txt" className="hidden" onChange={(e) => void onFile(e.target.files?.[0])} />
          </label>
          <div className="flex gap-1">
            {(
              [
                ["srt", "SRT"],
                ["vtt", "WebVTT"],
                ["txt", "Plain Transcript"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTarget(id)}
                className={`rounded-md border px-2.5 py-1.5 font-medium ${
                  target === id
                    ? "border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300"
                    : "border-zinc-200 text-zinc-600 dark:border-zinc-800 dark:text-zinc-400"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1.5">
            <span className="text-zinc-500">Time Shift (s):</span>
            <input
              type="number"
              step={0.1}
              value={shiftSecs}
              onChange={(e) => setShiftSecs(Number(e.target.value) || 0)}
              className="w-20 rounded border border-zinc-200 px-2 py-1 font-mono dark:border-zinc-800 dark:bg-zinc-950"
            />
          </label>
          <span className="rounded-full bg-zinc-100 px-2 py-0.5 font-mono text-[11px] text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
            {cues.length} cues
          </span>
          <button
            type="button"
            onClick={() => void saveOutput()}
            className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 font-medium hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900"
          >
            <Download className="h-3.5 w-3.5" />
            Save .{target}
          </button>
        </div>
      </div>

      {saved && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>Saved {saved.name}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <div className="space-y-1.5">
          <span className="text-xs font-medium text-zinc-500">Input (.srt or .vtt)</span>
          <textarea
            rows={13}
            value={raw}
            onChange={(e) => setRaw(e.target.value)}
            className="w-full rounded-lg border border-zinc-200 bg-white p-3 font-mono text-xs dark:border-zinc-800 dark:bg-zinc-950"
          />
        </div>
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-500">Output ({target.toUpperCase()})</span>
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(output).catch(() => {});
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              }}
              className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs text-zinc-600 hover:bg-zinc-200/60 dark:text-zinc-400 dark:hover:bg-zinc-800"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? "Copied" : "Copy"}</span>
            </button>
          </div>
          <textarea
            rows={13}
            readOnly
            value={output}
            className="w-full rounded-lg border border-zinc-200 bg-zinc-50 p-3 font-mono text-xs dark:border-zinc-800 dark:bg-zinc-900/60"
          />
        </div>
      </div>
    </div>
  );
}

