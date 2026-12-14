import { Archive, Lock, LockOpen } from "lucide-react";
import { useEffect, useState } from "react";
import { inspectZip } from "../../services/tauri";
import {
  formatBytes,
  type FileInfo,
  type FileToolOptions,
  type JobOptions,
  type ToolId,
  type ZipArchiveSummary,
} from "../../types/forma";

interface FilesOptionsProps {
  tool: ToolId;
  options: JobOptions;
  primaryFile?: FileInfo | null;
  pillClass: (active: boolean) => string;
  update: (patch: Partial<JobOptions>) => void;
}

export function FilesOptions({
  tool,
  options,
  primaryFile,
  pillClass,
  update,
}: FilesOptionsProps) {
  const ft: FileToolOptions = options.fileTools ?? {};
  const updateFt = (patch: Partial<FileToolOptions>) =>
    update({ fileTools: { ...ft, ...patch } });

  const [zipSummary, setZipSummary] = useState<ZipArchiveSummary | null>(null);
  const [zipErr, setZipErr] = useState<string | null>(null);

  const zipMode =
    ft.zipMode ?? (primaryFile?.format === "archive" ? "extract" : "create");
  const cryptoMode =
    ft.cryptoMode ??
    (primaryFile?.format === "encrypted" ||
    primaryFile?.name.toLowerCase().endsWith(".fenc")
      ? "decrypt"
      : "encrypt");

  useEffect(() => {
    if (tool !== "zip-studio" || !primaryFile) {
      setZipSummary(null);
      setZipErr(null);
      return;
    }
    if (
      primaryFile.format !== "archive" &&
      !primaryFile.name.toLowerCase().endsWith(".zip")
    ) {
      setZipSummary(null);
      setZipErr(null);
      return;
    }
    let cancelled = false;
    void inspectZip(primaryFile.path)
      .then((res) => {
        if (!cancelled) {
          setZipSummary(res);
          setZipErr(null);
        }
      })
      .catch((e: unknown) => {
        if (!cancelled) {
          setZipSummary(null);
          setZipErr(e instanceof Error ? e.message : String(e));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [tool, primaryFile]);

  if (tool === "zip-studio") {
    return (
      <div className="space-y-3">
        <div>
          <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
            ZIP Action
          </label>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => updateFt({ zipMode: "create" })}
              className={pillClass(zipMode === "create")}
            >
              Create ZIP Archive
            </button>
            <button
              type="button"
              onClick={() => updateFt({ zipMode: "extract" })}
              className={pillClass(zipMode === "extract")}
            >
              Extract ZIP Archive
            </button>
          </div>
        </div>

        {zipMode === "create" && (
          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
              Archive filename (without .zip)
            </label>
            <input
              type="text"
              value={options.outputName ?? ""}
              onChange={(e) => update({ outputName: e.target.value })}
              placeholder="forma_archive"
              className="w-full rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-900 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100"
            />
          </div>
        )}

        {zipErr && (
          <div className="rounded-md border border-red-200 bg-red-50/70 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300">
            {zipErr}
          </div>
        )}

        {zipSummary && (
          <div className="rounded-md border border-zinc-200 bg-zinc-50/80 p-3 space-y-2 dark:border-zinc-800 dark:bg-zinc-950/60">
            <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
              <span className="inline-flex items-center gap-1.5 font-medium text-zinc-800 dark:text-zinc-200">
                <Archive className="h-3.5 w-3.5 text-indigo-500" strokeWidth={1.75} />
                {zipSummary.entryCount} entries
              </span>
              <span className="text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">
                {formatBytes(zipSummary.archiveBytes)} →{" "}
                {formatBytes(zipSummary.totalUncompressedBytes)} unpacked
              </span>
            </div>
            <div className="max-h-40 overflow-y-auto divide-y divide-zinc-200/70 rounded border border-zinc-200/80 bg-white text-[11px] font-mono dark:divide-zinc-800/80 dark:border-zinc-800 dark:bg-zinc-900">
              {zipSummary.entries.map((entry) => (
                <div
                  key={entry.name}
                  className="flex items-center justify-between gap-2 px-2.5 py-1"
                >
                  <span className="truncate text-zinc-700 dark:text-zinc-300">
                    {entry.name}
                  </span>
                  <span className="shrink-0 tabular-nums text-zinc-400">
                    {entry.isDir ? "dir" : formatBytes(entry.uncompressedBytes)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  if (tool === "file-crypto") {
    return (
      <div className="space-y-3">
        <div>
          <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
            Operation
          </label>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => updateFt({ cryptoMode: "encrypt" })}
              className={pillClass(cryptoMode === "encrypt")}
            >
              <span className="inline-flex items-center gap-1.5">
                <Lock className="h-3.5 w-3.5" strokeWidth={1.75} />
                Encrypt to .fenc
              </span>
            </button>
            <button
              type="button"
              onClick={() => updateFt({ cryptoMode: "decrypt" })}
              className={pillClass(cryptoMode === "decrypt")}
            >
              <span className="inline-flex items-center gap-1.5">
                <LockOpen className="h-3.5 w-3.5" strokeWidth={1.75} />
                Decrypt .fenc
              </span>
            </button>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
            Passphrase (never logged or saved)
          </label>
          <input
            type="password"
            value={ft.cryptoPassword ?? ""}
            onChange={(e) => updateFt({ cryptoPassword: e.target.value })}
            placeholder={
              cryptoMode === "encrypt"
                ? "Enter strong passphrase (min 4 chars)"
                : "Enter passphrase used to encrypt"
            }
            className="w-full rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-900 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100"
          />
          <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
            Uses authenticated AES-256-GCM with 200,000-iteration PBKDF2-HMAC-SHA256
            key derivation and random salt/nonce per file.
          </p>
        </div>
      </div>
    );
  }

  return null;
}
