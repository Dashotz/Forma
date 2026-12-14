import { Check, Copy, RefreshCw } from "lucide-react";
import { useState } from "react";
import { redactPiiText } from "./diffEngine";

function randomPassword(length: number, upper: boolean, digits: boolean, symbols: boolean): string {
  let alphabet = "abcdefghijklmnopqrstuvwxyz";
  if (upper) alphabet += "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  if (digits) alphabet += "0123456789";
  if (symbols) alphabet += "!@#$%^&*()-_=+[]{}?";
  const bytes = new Uint32Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (n) => alphabet[n % alphabet.length]).join("");
}

function randomHex(byteLen: number): string {
  const bytes = new Uint8Array(byteLen);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function SecretsStudio() {
  const [length, setLength] = useState(20);
  const [upper, setUpper] = useState(true);
  const [digits, setDigits] = useState(true);
  const [symbols, setSymbols] = useState(true);
  const [password, setPassword] = useState(() => randomPassword(20, true, true, true));
  const [uuids, setUuids] = useState<string[]>(() =>
    Array.from({ length: 5 }, () => crypto.randomUUID())
  );
  const [secretKey, setSecretKey] = useState(() => randomHex(32));
  const [piiInput, setPiiInput] = useState(
    "Customer: jane.doe@example.com | Phone: +1 (555) 234-5678 | SSN: 123-45-6789"
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const redacted = redactPiiText(piiInput);

  const copy = async (id: string, val: string) => {
    await navigator.clipboard.writeText(val).catch(() => {});
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  return (
    <div className="space-y-5">
      {/* Password Generator */}
      <div className="rounded-lg border border-zinc-200 bg-white p-4 space-y-3 dark:border-zinc-800 dark:bg-zinc-900/60">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
            Cryptographic Password Generator
          </h3>
          <button
            type="button"
            onClick={() => setPassword(randomPassword(length, upper, digits, symbols))}
            className="inline-flex items-center gap-1 rounded-md border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Regenerate
          </button>
        </div>

        <div className="flex items-center gap-2 rounded-md border border-zinc-200 bg-zinc-50 px-3 py-2 font-mono text-sm text-zinc-900 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100">
          <span className="flex-1 break-all select-all">{password}</span>
          <button
            type="button"
            onClick={() => void copy("pw", password)}
            className="shrink-0 rounded p-1 text-zinc-500 hover:bg-zinc-200/70 dark:hover:bg-zinc-800"
          >
            {copiedId === "pw" ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs text-zinc-600 dark:text-zinc-300">
          <label className="flex items-center gap-2">
            <span>Length: {length}</span>
            <input
              type="range"
              min={8}
              max={64}
              value={length}
              onChange={(e) => {
                const n = Number(e.target.value);
                setLength(n);
                setPassword(randomPassword(n, upper, digits, symbols));
              }}
              className="w-28 accent-indigo-600"
            />
          </label>
          <label className="inline-flex items-center gap-1.5">
            <input type="checkbox" checked={upper} onChange={(e) => setUpper(e.target.checked)} />
            A-Z
          </label>
          <label className="inline-flex items-center gap-1.5">
            <input type="checkbox" checked={digits} onChange={(e) => setDigits(e.target.checked)} />
            0-9
          </label>
          <label className="inline-flex items-center gap-1.5">
            <input type="checkbox" checked={symbols} onChange={(e) => setSymbols(e.target.checked)} />
            Symbols
          </label>
        </div>
      </div>

      {/* UUID v4 & 256-bit Secret Key */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <div className="rounded-lg border border-zinc-200 bg-white p-4 space-y-2 dark:border-zinc-800 dark:bg-zinc-900/60">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
              UUID v4 Batch
            </span>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setUuids(Array.from({ length: 5 }, () => crypto.randomUUID()))}
                className="rounded border border-zinc-200 px-2 py-0.5 text-[11px] dark:border-zinc-800"
              >
                New 5
              </button>
              <button
                type="button"
                onClick={() => void copy("uuids", uuids.join("\n"))}
                className="rounded border border-zinc-200 px-2 py-0.5 text-[11px] dark:border-zinc-800"
              >
                {copiedId === "uuids" ? "Copied" : "Copy all"}
              </button>
            </div>
          </div>
          <pre className="rounded bg-zinc-50 p-2.5 font-mono text-[11px] text-zinc-800 dark:bg-zinc-950 dark:text-zinc-200 select-all">
            {uuids.join("\n")}
          </pre>
        </div>

        <div className="rounded-lg border border-zinc-200 bg-white p-4 space-y-2 dark:border-zinc-800 dark:bg-zinc-900/60">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
              256-Bit Hex Secret Key
            </span>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setSecretKey(randomHex(32))}
                className="rounded border border-zinc-200 px-2 py-0.5 text-[11px] dark:border-zinc-800"
              >
                Regenerate
              </button>
              <button
                type="button"
                onClick={() => void copy("key", secretKey)}
                className="rounded border border-zinc-200 px-2 py-0.5 text-[11px] dark:border-zinc-800"
              >
                {copiedId === "key" ? "Copied" : "Copy"}
              </button>
            </div>
          </div>
          <div className="break-all rounded bg-zinc-50 p-2.5 font-mono text-[11px] text-zinc-800 dark:bg-zinc-950 dark:text-zinc-200 select-all">
            {secretKey}
          </div>
        </div>
      </div>

      {/* Text PII Redactor */}
      <div className="rounded-lg border border-zinc-200 bg-white p-4 space-y-2.5 dark:border-zinc-800 dark:bg-zinc-900/60">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
            Local Text PII Redactor ({redacted.count} items masked)
          </span>
          <button
            type="button"
            onClick={() => void copy("pii", redacted.text)}
            className="rounded border border-zinc-200 px-2 py-0.5 text-[11px] dark:border-zinc-800"
          >
            {copiedId === "pii" ? "Copied" : "Copy redacted"}
          </button>
        </div>
        <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
          <textarea
            value={piiInput}
            onChange={(e) => setPiiInput(e.target.value)}
            rows={4}
            className="w-full rounded-md border border-zinc-200 bg-white p-2.5 font-mono text-xs dark:border-zinc-800 dark:bg-zinc-950"
          />
          <textarea
            value={redacted.text}
            readOnly
            rows={4}
            className="w-full rounded-md border border-zinc-200 bg-zinc-50 p-2.5 font-mono text-xs dark:border-zinc-800 dark:bg-zinc-900/60"
          />
        </div>
      </div>
    </div>
  );
}

