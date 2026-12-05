import { Check, Copy } from "lucide-react";
import { useState } from "react";

type Mode = "base64" | "url" | "html" | "hex" | "jwt";

function utf8ToBase64(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let bin = "";
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin);
}

function base64ToUtf8(b64: string): string {
  const normalized = b64.trim().replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(normalized);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

function stripUtmParams(rawUrl: string): string {
  const u = new URL(rawUrl.trim());
  const drop = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "fbclid", "gclid"];
  for (const k of drop) u.searchParams.delete(k);
  return u.toString();
}

export function EncoderStudio() {
  const [mode, setMode] = useState<Mode>("base64");
  const [input, setInput] = useState("Hello Forma!");
  const [output, setOutput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const run = (dir: "encode" | "decode" | "clean") => {
    try {
      let res = "";
      if (mode === "base64") {
        res = dir === "encode" ? utf8ToBase64(input) : base64ToUtf8(input);
      } else if (mode === "url") {
        res =
          dir === "clean"
            ? stripUtmParams(input)
            : dir === "encode"
              ? encodeURIComponent(input)
              : decodeURIComponent(input);
      } else if (mode === "html") {
        res =
          dir === "encode"
            ? input
                .replace(/&/g, "&amp;")
                .replace(/</g, "&lt;")
                .replace(/>/g, "&gt;")
                .replace(/"/g, "&quot;")
                .replace(/'/g, "&#39;")
            : input
                .replace(/&lt;/g, "<")
                .replace(/&gt;/g, ">")
                .replace(/&quot;/g, '"')
                .replace(/&#39;/g, "'")
                .replace(/&amp;/g, "&");
      } else if (mode === "hex") {
        if (dir === "encode") {
          const bytes = new TextEncoder().encode(input);
          res = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join(" ");
        } else {
          const clean = input.replace(/[^0-9a-fA-F]/g, "");
          if (clean.length % 2 !== 0) throw new Error("Hex string must have an even number of digits.");
          const bytes = new Uint8Array(clean.length / 2);
          for (let i = 0; i < bytes.length; i++) {
            bytes[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
          }
          res = new TextDecoder().decode(bytes);
        }
      } else if (mode === "jwt") {
        const parts = input.trim().split(".");
        if (parts.length < 2) throw new Error("Expected a JWT with header.payload.signature format.");
        const header = JSON.parse(base64ToUtf8(parts[0]));
        const payload = JSON.parse(base64ToUtf8(parts[1]));
        res = JSON.stringify({ header, payload }, null, 2);
      }
      setOutput(res);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const pill = (active: boolean) =>
    `rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors ${
      active
        ? "border-indigo-500 bg-indigo-50 text-indigo-700 dark:border-indigo-400/70 dark:bg-indigo-500/15 dark:text-indigo-300"
        : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400"
    }`;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5">
        {(["base64", "url", "html", "hex", "jwt"] as const).map((m) => (
          <button key={m} type="button" onClick={() => setMode(m)} className={pill(mode === m)}>
            {m === "base64"
              ? "Base64"
              : m === "url"
                ? "URL & UTM Cleaner"
                : m === "html"
                  ? "HTML Entities"
                  : m === "hex"
                    ? "Hex"
                    : "JWT Decoder"}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        {mode !== "jwt" && (
          <button
            type="button"
            onClick={() => run("encode")}
            className="rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500"
          >
            Encode
          </button>
        )}
        <button
          type="button"
          onClick={() => run("decode")}
          className="rounded-md border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
        >
          {mode === "jwt" ? "Decode JWT Locally" : "Decode"}
        </button>
        {mode === "url" && (
          <button
            type="button"
            onClick={() => run("clean")}
            className="rounded-md border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
          >
            Strip Tracking / UTM Params
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-md border border-red-200 bg-red-50/70 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          rows={10}
          spellCheck={false}
          placeholder="Paste text, URL, Hex, or JWT..."
          className="w-full rounded-lg border border-zinc-200 bg-white p-3 font-mono text-xs text-zinc-900 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100"
        />
        <div className="space-y-1.5">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={async () => {
                if (!output) return;
                await navigator.clipboard.writeText(output).catch(() => {});
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              }}
              disabled={!output}
              className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs text-zinc-600 hover:bg-zinc-200/60 disabled:opacity-40 dark:text-zinc-400 dark:hover:bg-zinc-800"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? "Copied" : "Copy"}</span>
            </button>
          </div>
          <textarea
            value={output}
            readOnly
            rows={10}
            spellCheck={false}
            placeholder="Output appears here..."
            className="w-full rounded-lg border border-zinc-200 bg-zinc-50/80 p-3 font-mono text-xs text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-100"
          />
        </div>
      </div>
    </div>
  );
}

