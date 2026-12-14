import { Download, Folder, FolderOpen, Search, Trash2, Upload } from "lucide-react";
import { useState } from "react";
import { saveCapturedMedia } from "../../services/tauri";
import {
  DEFAULT_SCAN_FOLDERS,
  deleteScanDoc,
  parseBackupJson,
  saveScanDoc,
  serializeBackup,
  type SavedScanDoc,
} from "./scannerLibrary";

interface ScannerLibraryPanelProps {
  docs: SavedScanDoc[];
  onRefresh: () => void;
  onOpenDoc: (doc: SavedScanDoc) => void;
  onMessage: (msg: string) => void;
  onError: (err: string) => void;
}

export function ScannerLibraryPanel({
  docs,
  onRefresh,
  onOpenDoc,
  onMessage,
  onError,
}: ScannerLibraryPanelProps) {
  const [folderFilter, setFolderFilter] = useState<string>("All");
  const [query, setQuery] = useState("");

  const folders = Array.from(
    new Set(["All", ...DEFAULT_SCAN_FOLDERS, ...docs.map((d) => d.folder)])
  );

  const visible = docs.filter((d) => {
    if (folderFilter !== "All" && d.folder !== folderFilter) return false;
    if (query.trim() && !d.name.toLowerCase().includes(query.trim().toLowerCase())) {
      return false;
    }
    return true;
  });

  const exportBackup = async () => {
    try {
      const bytes = serializeBackup(docs);
      const stem = `forma_scans_backup_${new Date().toISOString().slice(0, 10)}`;
      try {
        const art = await saveCapturedMedia(bytes, "json", stem, null);
        onMessage(`Backed up ${docs.length} scan(s) to ${art.name}`);
      } catch {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: "application/json" }));
        a.download = `${stem}.json`;
        a.click();
        onMessage(`Downloaded backup (${docs.length} scan(s))`);
      }
    } catch (e) {
      onError(e instanceof Error ? e.message : "Backup export failed.");
    }
  };

  const restoreBackup = async (file: File | null) => {
    if (!file) return;
    try {
      const text = await file.text();
      const restored = parseBackupJson(text);
      for (const doc of restored) {
        await saveScanDoc(doc);
      }
      onRefresh();
      onMessage(`Restored ${restored.length} scan document(s) locally.`);
    } catch (e) {
      onError(e instanceof Error ? e.message : "Invalid backup file.");
    }
  };

  return (
    <div className="space-y-3 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
          <FolderOpen className="h-4 w-4 text-indigo-500" />
          <span>Saved Scan Library ({docs.length})</span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            disabled={docs.length === 0}
            onClick={() => void exportBackup()}
            className="inline-flex items-center gap-1 rounded border border-zinc-200 px-2.5 py-1 text-[11px] font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            <Download className="h-3 w-3" /> Backup (.json)
          </button>
          <label className="inline-flex cursor-pointer items-center gap-1 rounded border border-zinc-200 px-2.5 py-1 text-[11px] font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800">
            <Upload className="h-3 w-3" /> Restore
            <input
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                void restoreBackup(e.target.files?.[0] ?? null);
                e.target.value = "";
              }}
            />
          </label>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1">
          {folders.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFolderFilter(f)}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium ${
                folderFilter === f
                  ? "bg-indigo-600 text-white"
                  : "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
              }`}
            >
              <Folder className="h-3 w-3" /> {f}
            </button>
          ))}
        </div>
        <div className="relative ml-auto min-w-[160px] flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-2 top-2 h-3.5 w-3.5 text-zinc-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search saved scans..."
            className="w-full rounded-md border border-zinc-200 bg-transparent py-1 pl-7 pr-2 text-xs dark:border-zinc-700"
          />
        </div>
      </div>

      {visible.length === 0 ? (
        <p className="py-4 text-center text-xs text-zinc-500">
          No saved scans in this folder yet. Tap &ldquo;Save to Library&rdquo; after scanning.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {visible.map((doc) => (
            <div
              key={doc.id}
              className="flex items-center justify-between gap-2 rounded-lg border border-zinc-200 p-2.5 text-xs dark:border-zinc-800"
            >
              <button
                type="button"
                onClick={() => onOpenDoc(doc)}
                className="min-w-0 flex-1 text-left"
              >
                <div className="truncate font-semibold text-zinc-900 dark:text-zinc-100">
                  {doc.name}
                </div>
                <div className="text-[11px] text-zinc-500">
                  {doc.folder} · {doc.pages.length} page(s) · {doc.pageSize.toUpperCase()}
                </div>
              </button>
              <button
                type="button"
                onClick={() => void deleteScanDoc(doc.id).then(onRefresh)}
                className="rounded p-1.5 text-rose-500 hover:bg-rose-500/10"
                title="Delete saved scan"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

