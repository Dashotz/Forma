import { Check, CheckCircle2, Copy, XCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { computeHashes } from "../../services/tauri";
import { formatBytes, type FileHashReport, type FileInfo } from "../../types/forma";

interface FileHasherPanelProps {
  primaryFile?: FileInfo | null;
}

export function FileHasherPanel({ primaryFile }: FileHasherPanelProps) {
  const [report, setReport] = useState<FileHashReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expected, setExpected] = useState("");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    if (!primaryFile) {
      setReport(null);
      setError(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    void computeHashes(primaryFile.path)
      .then((res) => {
        if (!cancelled) {
          setReport(res);
          setLoading(false);
        }
      })
      .catch((e: unknown) => {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : String(e));
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [primaryFile]);

  const copyValue = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1500);
    } catch {
      // Ignore clipboard permission failure
    }
  };

  if (!primaryFile) {
    return (
      <p className="text-xs text-zinc-500 dark:text-zinc-400">
        Select any file above to stream its SHA-256, SHA-512, SHA-1, and MD5 checksums
        locally.
      </p>
    );
  }

  if (loading) {
    return (
      <p className="text-xs text-zinc-500 dark:text-zinc-400">
        Streaming digests for {primaryFile.name}...
      </p>
    );
  }

  if (error) {
    return (
      <div className="rounded-md border border-red-200 bg-red-50/70 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300">
        {error}
      </div>
    );
  }

  if (!report) return null;

  const trimmedExpected = expected.trim().toLowerCase();
  const matchedAlgo = trimmedExpected
    ? report.sha256 === trimmedExpected
      ? "SHA-256"
      : report.sha512 === trimmedExpected
        ? "SHA-512"
        : report.sha1 === trimmedExpected
          ? "SHA-1"
          : report.md5 === trimmedExpected
            ? "MD5"
            : null
    : null;

  const rows: Array<{ label: string; value: string }> = [
    { label: "SHA-256", value: report.sha256 },
    { label: "SHA-512", value: report.sha512 },
    { label: "SHA-1", value: report.sha1 },
    { label: "MD5", value: report.md5 },
  ];

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
        <span className="font-medium text-zinc-800 dark:text-zinc-200 truncate">
          {report.fileName}
        </span>
        <span className="tabular-nums shrink-0">{formatBytes(report.sizeBytes)}</span>
      </div>

      <div className="space-y-2">
        {rows.map(({ label, value }) => (
          <div
            key={label}
            className="rounded-md border border-zinc-200 bg-zinc-50/70 p-2.5 dark:border-zinc-800 dark:bg-zinc-950/60"
          >
            <div className="flex items-center justify-between mb-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                {label}
              </span>
              <button
                type="button"
                onClick={() => void copyValue(label, value)}
                className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-zinc-600 hover:bg-zinc-200/70 dark:text-zinc-400 dark:hover:bg-zinc-800"
              >
                {copiedKey === label ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-500" strokeWidth={2} />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" strokeWidth={1.75} />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>
            <div className="break-all font-mono text-[11px] text-zinc-800 dark:text-zinc-200 select-all">
              {value}
            </div>
          </div>
        ))}
      </div>

      <div className="space-y-1.5 pt-1">
        <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
          Verify against expected checksum
        </label>
        <input
          type="text"
          value={expected}
          onChange={(e) => setExpected(e.target.value)}
          placeholder="Paste SHA-256, SHA-512, SHA-1, or MD5 hash..."
          className="w-full rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 font-mono text-xs text-zinc-900 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100"
        />
        {trimmedExpected && (
          <div
            className={`inline-flex items-center gap-1.5 text-xs font-medium ${
              matchedAlgo
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-red-600 dark:text-red-400"
            }`}
          >
            {matchedAlgo ? (
              <>
                <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                <span>Verified — exact {matchedAlgo} match</span>
              </>
            ) : (
              <>
                <XCircle className="h-3.5 w-3.5" strokeWidth={1.75} />
                <span>Mismatch — does not match any computed digest</span>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

