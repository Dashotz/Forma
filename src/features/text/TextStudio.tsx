import { Check, Copy, RotateCcw, Undo2 } from "lucide-react";
import { useMemo, useState } from "react";
import { analyzeText, cleanLines, convertCase, extractTokens } from "./textUtils";

const SAMPLE_TEXT = [
  "  Forma brings 57 local-first tools into one fast offline workspace!  ",
  "Contact: hello@forma.local | Docs: https://github.com/Dashotz",
  "Tags: #forma #offline #privacy",
  "",
  "Contact: hello@forma.local | Docs: https://github.com/Dashotz",
].join("\n");

const SOCIAL_LIMITS = [
  { label: "X / Twitter", max: 280 },
  { label: "SEO Meta", max: 160 },
  { label: "YouTube Title", max: 100 },
  { label: "Instagram", max: 2200 },
  { label: "LinkedIn", max: 3000 },
];

export function TextStudio() {
  const [text, setText] = useState(SAMPLE_TEXT);
  const [history, setHistory] = useState<string[]>([]);
  const [extracted, setExtracted] = useState<{ label: string; items: string[] } | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [copiedExt, setCopiedExt] = useState(false);

  const stats = useMemo(() => analyzeText(text), [text]);

  const applyTransform = (label: string, fn: (t: string) => string) => {
    const next = fn(text);
    if (next === text) {
      setStatusNote(`${label}: no changes needed for current text.`);
      return;
    }
    setHistory((h) => [...h.slice(-19), text]);
    setText(next);
    setStatusNote(`Applied ${label}.`);
  };

  const runExtract = (label: string, kind: "emails" | "urls" | "hashtags") => {
    const items = extractTokens(text, kind);
    setExtracted({ label, items });
    setStatusNote(
      items.length > 0
        ? `Extracted ${items.length} ${label.toLowerCase()}.`
        : `No ${label.toLowerCase()} found in current text.`
    );
  };

  const undo = () => {
    if (history.length === 0) return;
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setText(prev);
    setStatusNote("Undid last change.");
  };

  const btn =
    "rounded-md border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800";

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        {[
          { label: "Words", val: stats.words },
          { label: "Characters", val: stats.chars },
          { label: "No Spaces", val: stats.charsNoSpaces },
          { label: "Lines", val: stats.lines },
          { label: "Sentences", val: stats.sentences },
          { label: "Read Time", val: `${stats.readingMinutes}m` },
        ].map((s) => (
          <div
            key={s.label}
            className="rounded-lg border border-zinc-200 bg-white p-2.5 dark:border-zinc-800 dark:bg-zinc-900/60"
          >
            <div className="text-[10px] uppercase tracking-wider text-zinc-400">
              {s.label}
            </div>
            <div className="mt-0.5 text-sm font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
              {s.val}
            </div>
          </div>
        ))}
      </div>

      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
              Text Workspace
            </span>
            {statusNote && (
              <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
                {statusNote}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={history.length === 0}
              onClick={undo}
              className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs text-zinc-600 hover:bg-zinc-200/60 disabled:opacity-40 dark:text-zinc-400 dark:hover:bg-zinc-800"
            >
              <Undo2 className="h-3.5 w-3.5" />
              <span>Undo</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setHistory((h) => [...h.slice(-19), text]);
                setText(SAMPLE_TEXT);
                setExtracted(null);
                setStatusNote("Reset to sample text.");
              }}
              className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs text-zinc-600 hover:bg-zinc-200/60 dark:text-zinc-400 dark:hover:bg-zinc-800"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Sample</span>
            </button>
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(text).catch(() => {});
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              }}
              className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs text-zinc-600 hover:bg-zinc-200/60 dark:text-zinc-400 dark:hover:bg-zinc-800"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? "Copied" : "Copy"}</span>
            </button>
          </div>
        </div>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={7}
          className="w-full rounded-lg border border-zinc-200 bg-white p-3 text-sm text-zinc-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100"
        />
      </div>

      <div className="flex flex-wrap gap-1.5">
        {(
          [
            ["UPPER", "upper"],
            ["lower", "lower"],
            ["Title Case", "title"],
            ["camelCase", "camel"],
            ["PascalCase", "pascal"],
            ["snake_case", "snake"],
            ["kebab-case", "kebab"],
            ["URL Slug", "slug"],
          ] as const
        ).map(([label, mode]) => (
          <button
            key={mode}
            type="button"
            onClick={() => applyTransform(label, (t) => convertCase(t, mode))}
            className={btn}
          >
            {label}
          </button>
        ))}
        <button type="button" onClick={() => applyTransform("Dedupe Lines", (t) => cleanLines(t, "dedupe"))} className={btn}>
          Dedupe Lines
        </button>
        <button type="button" onClick={() => applyTransform("Sort A–Z", (t) => cleanLines(t, "sort"))} className={btn}>
          Sort A–Z
        </button>
        <button type="button" onClick={() => applyTransform("Trim Lines", (t) => cleanLines(t, "trim"))} className={btn}>
          Trim Lines
        </button>
        <button type="button" onClick={() => applyTransform("Drop Empty", (t) => cleanLines(t, "no-empty"))} className={btn}>
          Drop Empty
        </button>
        <button type="button" onClick={() => runExtract("Emails", "emails")} className={btn}>
          Extract Emails
        </button>
        <button type="button" onClick={() => runExtract("URLs", "urls")} className={btn}>
          Extract URLs
        </button>
        <button type="button" onClick={() => runExtract("#Tags", "hashtags")} className={btn}>
          Extract #Tags
        </button>
      </div>

      {extracted && (
        <div className="rounded-lg border border-indigo-200 bg-indigo-50/50 p-3 space-y-1.5 dark:border-indigo-500/30 dark:bg-indigo-500/10">
          <div className="flex items-center justify-between text-xs font-medium text-zinc-700 dark:text-zinc-200">
            <span>
              Extracted {extracted.label} ({extracted.items.length})
            </span>
            <div className="flex items-center gap-2">
              {extracted.items.length > 0 && (
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText(extracted.items.join("\n")).catch(() => {});
                    setCopiedExt(true);
                    setTimeout(() => setCopiedExt(false), 1500);
                  }}
                  className="inline-flex items-center gap-1 rounded border border-zinc-200 bg-white px-2 py-0.5 text-[11px] dark:border-zinc-800 dark:bg-zinc-900"
                >
                  {copiedExt ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                  <span>{copiedExt ? "Copied" : "Copy"}</span>
                </button>
              )}
              <button type="button" onClick={() => setExtracted(null)} className="text-[11px] underline">
                Close
              </button>
            </div>
          </div>
          <pre className="whitespace-pre-wrap font-mono text-xs text-zinc-800 dark:text-zinc-200">
            {extracted.items.length > 0 ? extracted.items.join("\n") : "No matches found."}
          </pre>
        </div>
      )}

      <div className="rounded-lg border border-zinc-200 bg-white p-4 space-y-2.5 dark:border-zinc-800 dark:bg-zinc-900/60">
        <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
          Social &amp; SEO Character Limits
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {SOCIAL_LIMITS.map((p) => {
            const pct = Math.min(100, (stats.chars / p.max) * 100);
            const over = stats.chars > p.max;
            return (
              <div key={p.label} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-zinc-700 dark:text-zinc-300">{p.label}</span>
                  <span className={`tabular-nums font-mono ${over ? "text-red-600 font-semibold" : "text-zinc-500"}`}>
                    {stats.chars}/{p.max}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                  <div
                    className={`h-full transition-all ${over ? "bg-red-500" : "bg-indigo-500"}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
