import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { convertCurl, formatCss, formatSql, formatXmlHtml } from "./netAndCurl";

type ToolTab = "curl" | "sql" | "xml" | "css";

export function CodeCurlStudio() {
  const [tab, setTab] = useState<ToolTab>("curl");
  const [input, setInput] = useState(
    `curl -X POST https://api.example.com/v1/items -H "Content-Type: application/json" -d '{"name":"Forma"}'`
  );
  const [curlTarget, setCurlTarget] = useState<"fetch" | "axios" | "python">("fetch");
  const [output, setOutput] = useState("");
  const [copied, setCopied] = useState(false);

  const run = () => {
    if (tab === "curl") setOutput(convertCurl(input, curlTarget));
    else if (tab === "sql") setOutput(formatSql(input));
    else if (tab === "xml") setOutput(formatXmlHtml(input));
    else setOutput(formatCss(input));
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-1.5">
        {(
          [
            ["curl", "cURL Converter"],
            ["sql", "SQL Formatter"],
            ["xml", "XML / HTML Formatter"],
            ["css", "CSS Formatter"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`rounded-md border px-2.5 py-1.5 text-xs font-medium ${
              tab === id
                ? "border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300"
                : "border-zinc-200 bg-white text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400"
            }`}
          >
            {label}
          </button>
        ))}

        {tab === "curl" && (
          <select
            value={curlTarget}
            onChange={(e) => setCurlTarget(e.target.value as "fetch" | "axios" | "python")}
            className="sm:ml-auto shrink-0 whitespace-nowrap rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs dark:border-zinc-800 dark:bg-zinc-900"
          >
            <option value="fetch">JavaScript fetch()</option>
            <option value="axios">Axios</option>
            <option value="python">Python requests</option>
          </select>
        )}

        <button
          type="button"
          onClick={run}
          className="rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500"
        >
          Run
        </button>
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          rows={12}
          spellCheck={false}
          className="w-full rounded-lg border border-zinc-200 bg-white p-3 font-mono text-xs dark:border-zinc-800 dark:bg-zinc-950"
        />
        <div className="space-y-1.5">
          <div className="flex justify-end">
            <button
              type="button"
              disabled={!output}
              onClick={async () => {
                await navigator.clipboard.writeText(output).catch(() => {});
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              }}
              className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs text-zinc-600 disabled:opacity-40 dark:text-zinc-400"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? "Copied" : "Copy"}</span>
            </button>
          </div>
          <textarea
            value={output}
            readOnly
            rows={12}
            spellCheck={false}
            placeholder="Output appears here..."
            className="w-full rounded-lg border border-zinc-200 bg-zinc-50 p-3 font-mono text-xs dark:border-zinc-800 dark:bg-zinc-900/60"
          />
        </div>
      </div>
    </div>
  );
}

