import { Check, Copy } from "lucide-react";
import { useState } from "react";
import {
  csvToJson,
  flattenJson,
  formatJson,
  jsonToCsv,
  jsonToTypeScript,
  minifyJson,
} from "./dataTransform";

type DataAction =
  | "format"
  | "minify"
  | "sort"
  | "flatten"
  | "json-to-csv"
  | "csv-to-json"
  | "json-to-ts";

const SAMPLE_JSON = `{\n  "project": "Forma",\n  "offline": true,\n  "tools": ["PDF", "Media", "Files", "Developer"]\n}`;
const SAMPLE_CSV = `name,category,offline\nMerge PDF,PDF,true\nZIP Studio,Files,true\nJSON Studio,Developer,true`;

export function JsonCsvStudio() {
  const [input, setInput] = useState(SAMPLE_JSON);
  const [output, setOutput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const runAction = (action: DataAction) => {
    try {
      let res = "";
      if (action === "format") res = formatJson(input, 2, false);
      else if (action === "minify") res = minifyJson(input);
      else if (action === "sort") res = formatJson(input, 2, true);
      else if (action === "flatten") res = flattenJson(input);
      else if (action === "json-to-csv") res = jsonToCsv(input);
      else if (action === "csv-to-json") res = csvToJson(input);
      else if (action === "json-to-ts") res = jsonToTypeScript(input);
      setOutput(res);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const copyOut = async () => {
    if (!output) return;
    await navigator.clipboard.writeText(output).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const btn =
    "rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-1.5">
        <button type="button" onClick={() => runAction("format")} className={btn}>
          Format JSON
        </button>
        <button type="button" onClick={() => runAction("minify")} className={btn}>
          Minify
        </button>
        <button type="button" onClick={() => runAction("sort")} className={btn}>
          Sort Keys
        </button>
        <button type="button" onClick={() => runAction("flatten")} className={btn}>
          Flatten
        </button>
        <button type="button" onClick={() => runAction("json-to-csv")} className={btn}>
          JSON → CSV
        </button>
        <button type="button" onClick={() => runAction("csv-to-json")} className={btn}>
          CSV → JSON
        </button>
        <button type="button" onClick={() => runAction("json-to-ts")} className={btn}>
          JSON → TypeScript
        </button>
        <div className="flex flex-wrap gap-1.5 sm:ml-auto">
          <button
            type="button"
            onClick={() => {
              setInput(SAMPLE_JSON);
              setError(null);
            }}
            className={btn}
          >
            Sample JSON
          </button>
          <button
            type="button"
            onClick={() => {
              setInput(SAMPLE_CSV);
              setError(null);
            }}
            className={btn}
          >
            Sample CSV
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-md border border-red-200 bg-red-50/70 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
            Input (JSON or CSV)
          </label>
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            rows={14}
            spellCheck={false}
            className="w-full rounded-lg border border-zinc-200 bg-white p-3 font-mono text-xs text-zinc-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100"
          />
        </div>
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
              Output
            </label>
            <button
              type="button"
              onClick={() => void copyOut()}
              disabled={!output}
              className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs text-zinc-600 hover:bg-zinc-200/60 disabled:opacity-40 dark:text-zinc-400 dark:hover:bg-zinc-800"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-500" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>
          <textarea
            value={output}
            readOnly
            rows={14}
            spellCheck={false}
            placeholder="Run a transform above to view output..."
            className="w-full rounded-lg border border-zinc-200 bg-zinc-50/80 p-3 font-mono text-xs text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-100"
          />
        </div>
      </div>
    </div>
  );
}

