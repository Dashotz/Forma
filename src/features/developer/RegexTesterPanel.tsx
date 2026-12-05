import { useMemo, useState } from "react";

const PRESETS: Array<{ label: string; pattern: string; flags: string }> = [
  { label: "Email", pattern: "[\\w.+-]+@[\\w-]+\\.[\\w.-]+", flags: "g" },
  { label: "URL", pattern: "https?:\\/\\/[^\\s]+", flags: "g" },
  { label: "IPv4", pattern: "\\b(?:\\d{1,3}\\.){3}\\d{1,3}\\b", flags: "g" },
  { label: "ISO Date", pattern: "\\b\\d{4}-\\d{2}-\\d{2}\\b", flags: "g" },
  { label: "Hex Color", pattern: "#(?:[0-9a-fA-F]{3}){1,2}\\b", flags: "gi" },
];

export function RegexTesterPanel() {
  const [pattern, setPattern] = useState("[\\w.+-]+@[\\w-]+\\.[\\w.-]+");
  const [flags, setFlags] = useState("g");
  const [text, setText] = useState(
    "Reach us at hello@forma.local or support@example.org on 2026-12-05."
  );
  const [replacement, setReplacement] = useState("");

  const result = useMemo(() => {
    if (!pattern) return { matches: [] as Array<{ value: string; index: number }>, replaced: text, error: null as string | null };
    if (text.length > 50_000) {
      return { matches: [], replaced: text, error: "Input capped at 50,000 characters for safe live matching." };
    }
    try {
      const cleanFlags = Array.from(new Set(flags.replace(/[^gimsuy]/g, ""))).join("");
      const re = new RegExp(pattern, cleanFlags.includes("g") ? cleanFlags : `${cleanFlags}g`);
      const matches: Array<{ value: string; index: number }> = [];
      let m: RegExpExecArray | null;
      while ((m = re.exec(text)) !== null && matches.length < 200) {
        matches.push({ value: m[0], index: m.index });
        if (m[0].length === 0) re.lastIndex++;
      }
      const replaced = replacement ? text.replace(new RegExp(pattern, cleanFlags), replacement) : "";
      return { matches, replaced, error: null };
    } catch (e) {
      return { matches: [], replaced: "", error: e instanceof Error ? e.message : String(e) };
    }
  }, [pattern, flags, text, replacement]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5">
        {PRESETS.map((p) => (
          <button
            key={p.label}
            type="button"
            onClick={() => {
              setPattern(p.pattern);
              setFlags(p.flags);
            }}
            className="rounded-md border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
        <div className="sm:col-span-3 space-y-1">
          <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
            Regular Expression
          </label>
          <input
            type="text"
            value={pattern}
            onChange={(e) => setPattern(e.target.value)}
            spellCheck={false}
            className="w-full rounded-md border border-zinc-200 bg-white px-3 py-1.5 font-mono text-xs text-zinc-900 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100"
          />
        </div>
        <div className="space-y-1">
          <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
            Flags
          </label>
          <input
            type="text"
            value={flags}
            onChange={(e) => setFlags(e.target.value)}
            placeholder="gim"
            className="w-full rounded-md border border-zinc-200 bg-white px-3 py-1.5 font-mono text-xs text-zinc-900 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100"
          />
        </div>
      </div>

      {result.error && (
        <div className="rounded-md border border-red-200 bg-red-50/70 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300">
          {result.error}
        </div>
      )}

      <div className="space-y-1">
        <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
          Test String
        </label>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={6}
          spellCheck={false}
          className="w-full rounded-lg border border-zinc-200 bg-white p-3 font-mono text-xs text-zinc-900 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100"
        />
      </div>

      <div className="space-y-1">
        <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
          Optional Replace Preview
        </label>
        <input
          type="text"
          value={replacement}
          onChange={(e) => setReplacement(e.target.value)}
          placeholder="e.g. [MASKED]"
          className="w-full rounded-md border border-zinc-200 bg-white px-3 py-1.5 font-mono text-xs text-zinc-900 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100"
        />
      </div>

      <div className="rounded-lg border border-zinc-200 bg-zinc-50/70 p-3 space-y-2 dark:border-zinc-800 dark:bg-zinc-900/50">
        <div className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
          Matches ({result.matches.length})
        </div>
        {result.matches.length === 0 ? (
          <p className="text-xs text-zinc-500">No matches found.</p>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {result.matches.map((m, i) => (
              <span
                key={`${m.index}-${i}`}
                className="rounded border border-indigo-200 bg-indigo-50 px-2 py-0.5 font-mono text-xs text-indigo-700 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-300"
              >
                {m.value}{" "}
                <span className="opacity-60">@{m.index}</span>
              </span>
            ))}
          </div>
        )}
        {replacement && result.replaced && (
          <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800">
            <div className="text-[11px] font-medium text-zinc-500 mb-1">
              Replaced Result
            </div>
            <pre className="whitespace-pre-wrap font-mono text-xs text-zinc-800 dark:text-zinc-200">
              {result.replaced}
            </pre>
          </div>
        )}
      </div>
    </div>
  );
}

