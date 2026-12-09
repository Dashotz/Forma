import { useEffect, useState } from "react";
import {
  Check,
  Copy,
  FolderOpen,
  MousePointerClick,
  RotateCcw,
  Scale,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { LegalCenterModal } from "../features/legal/LegalCenterModal";
import { LEGAL_DOCUMENTS, LEGAL_LAST_UPDATED, type LegalTabId } from "../features/legal/legalContent";
import { useEulaAcceptance } from "../hooks/useEulaAcceptance";
import {
  cleanupTempFiles,
  getContextMenuStatus,
  getDiagnostics,
  pickFolder,
  setContextMenuEnabled,
} from "../services/tauri";
import type {
  AppSettings,
  ContextMenuStatus,
  DiagnosticsInfo,
  ThemeMode,
} from "../types/forma";

interface SettingsPanelProps {
  settings: AppSettings;
  onUpdateSettings: (next: AppSettings) => void;
}

export function SettingsPanel({
  settings,
  onUpdateSettings,
}: SettingsPanelProps) {
  const [ctxMenu, setCtxMenu] = useState<ContextMenuStatus | null>(null);
  const [ctxBusy, setCtxBusy] = useState(false);
  const [ctxError, setCtxError] = useState<string | null>(null);
  const [diag, setDiag] = useState<DiagnosticsInfo | null>(null);
  const [cleanedMsg, setCleanedMsg] = useState<string | null>(null);
  const [copiedDiag, setCopiedDiag] = useState(false);
  const [showDiagPreview, setShowDiagPreview] = useState(false);
  const [legalTab, setLegalTab] = useState<LegalTabId | null>(null);
  const { eulaRecord } = useEulaAcceptance();

  useEffect(() => {
    void getContextMenuStatus().then(setCtxMenu);
    void getDiagnostics().then(setDiag);
  }, []);

  const toggleContextMenu = async () => {
    if (!ctxMenu || !ctxMenu.supported || ctxBusy) return;
    setCtxBusy(true);
    setCtxError(null);
    try {
      const updated = await setContextMenuEnabled(!ctxMenu.enabled);
      setCtxMenu(updated);
    } catch (e) {
      setCtxError(String(e));
    } finally {
      setCtxBusy(false);
    }
  };

  const handleCleanup = async () => {
    const count = await cleanupTempFiles();
    setCleanedMsg(
      count === 0
        ? "No temporary workspaces to clean."
        : `Cleaned ${count} temporary workspace(s).`
    );
  };

  const buildDiagnosticsJson = () => {
    if (!diag) return "";
    // Sanitized diagnostics only — never includes user file paths or document contents
    return JSON.stringify(
      {
        app: "Forma",
        version: diag.appVersion,
        os: diag.os,
        arch: diag.arch,
        pdfEngine: diag.pdfEngine,
        imageEngine: diag.imageEngine,
        officeEngine: diag.officeEngine,
        contextMenuSupported: ctxMenu?.supported ?? false,
        contextMenuEnabled: ctxMenu?.enabled ?? false,
        staleWorkspacesCleanedOnBoot: diag.staleWorkspacesCleanedOnBoot,
      },
      null,
      2
    );
  };

  const handleCopyDiagnostics = async () => {
    const json = buildDiagnosticsJson();
    if (!json) return;
    try {
      await navigator.clipboard.writeText(json);
      setCopiedDiag(true);
      setTimeout(() => setCopiedDiag(false), 2000);
    } catch {
      // clipboard unavailable
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      {/* Windows Right-Click Context Menu (shown only on Windows) */}
      {(ctxMenu === null || ctxMenu.supported) && (
      <section className="rounded-lg border border-zinc-200/90 bg-white p-4 space-y-3 dark:border-zinc-800 dark:bg-zinc-900/60">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-zinc-200 bg-zinc-50 text-zinc-700 dark:border-zinc-800 dark:bg-zinc-800 dark:text-zinc-300">
              <MousePointerClick className="h-4 w-4" strokeWidth={1.75} />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Windows Explorer Right-Click Menu
              </h2>
              <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                {ctxMenu?.note ??
                  "Add a cascading Forma menu when right-clicking PDF and image files."}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={!ctxMenu?.supported || ctxBusy}
            onClick={toggleContextMenu}
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-150 disabled:opacity-40 ${
              ctxMenu?.enabled
                ? "bg-indigo-600"
                : "bg-zinc-300 dark:bg-zinc-700"
            }`}
            role="switch"
            aria-checked={Boolean(ctxMenu?.enabled)}
            aria-label="Toggle Windows Explorer context menu"
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform duration-150 ${
                ctxMenu?.enabled ? "translate-x-6" : "translate-x-1"
              }`}
            />
          </button>
        </div>

        {ctxError && (
          <p className="text-xs text-red-600 dark:text-red-400">{ctxError}</p>
        )}
      </section>
      )}

      {/* General preferences */}
      <section className="rounded-lg border border-zinc-200/90 bg-white p-4 space-y-4 dark:border-zinc-800 dark:bg-zinc-900/60">
        <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
          Preferences
        </h2>

        {/* Theme */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <p className="text-xs font-medium text-zinc-800 dark:text-zinc-200">
              Appearance
            </p>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Match your system theme or force light/dark mode.
            </p>
          </div>
          <div className="flex gap-1.5">
            {(["system", "light", "dark"] as ThemeMode[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => onUpdateSettings({ ...settings, theme: t })}
                className={`rounded-md border px-2.5 py-1 text-xs font-medium capitalize transition-colors duration-150 ${
                  settings.theme === t
                    ? "border-indigo-500 bg-indigo-50 text-indigo-700 dark:border-indigo-400/70 dark:bg-indigo-500/15 dark:text-indigo-300"
                    : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800"
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        {/* Default output folder */}
        <div className="border-t border-zinc-200/70 pt-3.5 dark:border-zinc-800">
          <p className="text-xs font-medium text-zinc-800 dark:text-zinc-200 mb-1.5">
            Default output folder
          </p>
          <div className="flex items-center gap-2">
            <div className="min-w-0 flex-1 truncate rounded-md border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
              {settings.defaultOutputDir ?? "Same folder as source file"}
            </div>
            <button
              type="button"
              onClick={async () => {
                const dir = await pickFolder();
                if (dir) {
                  onUpdateSettings({ ...settings, defaultOutputDir: dir });
                }
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              <FolderOpen className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>Choose</span>
            </button>
            {settings.defaultOutputDir && (
              <button
                type="button"
                onClick={() =>
                  onUpdateSettings({ ...settings, defaultOutputDir: null })
                }
                className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-zinc-200 bg-white text-zinc-500 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800"
                title="Reset"
              >
                <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
              </button>
            )}
          </div>
        </div>

        {/* Default JPEG quality */}
        <div className="border-t border-zinc-200/70 pt-3.5 dark:border-zinc-800">
          <div className="flex items-center justify-between mb-1">
            <label className="text-xs font-medium text-zinc-800 dark:text-zinc-200">
              Default JPEG quality
            </label>
            <span className="text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
              {settings.defaultQuality}%
            </span>
          </div>
          <input
            type="range"
            min={50}
            max={100}
            value={settings.defaultQuality}
            onChange={(e) =>
              onUpdateSettings({
                ...settings,
                defaultQuality: Number(e.target.value),
              })
            }
            className="w-full accent-indigo-600"
          />
        </div>
      </section>

      {/* Temporary files & Privacy */}
      <section className="rounded-lg border border-zinc-200/90 bg-white p-4 space-y-3 dark:border-zinc-800 dark:bg-zinc-900/60">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Temporary Files & Privacy
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
              All conversions run offline in isolated temp workspaces and clean
              up automatically.
            </p>
          </div>
          <button
            type="button"
            onClick={handleCleanup}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span>Clean now</span>
          </button>
        </div>
        {cleanedMsg && (
          <p className="flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400">
            <Check className="h-3.5 w-3.5" strokeWidth={2} />
            <span>{cleanedMsg}</span>
          </p>
        )}
      </section>

      {/* About & Diagnostics */}
      <section className="rounded-lg border border-zinc-200/90 bg-white p-4 space-y-3 dark:border-zinc-800 dark:bg-zinc-900/60">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <ShieldCheck
              className="h-4 w-4 text-indigo-600 dark:text-indigo-400"
              strokeWidth={1.75}
            />
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              About & Diagnostics
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={!diag}
              onClick={() => setShowDiagPreview((v) => !v)}
              className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-700 transition-colors duration-150 hover:bg-zinc-100 disabled:opacity-40 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              <span>{showDiagPreview ? "Hide Preview" : "Preview JSON"}</span>
            </button>
            <button
              type="button"
              disabled={!diag}
              onClick={() => void handleCopyDiagnostics()}
              className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-700 transition-colors duration-150 hover:bg-zinc-100 disabled:opacity-40 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              {copiedDiag ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" strokeWidth={2} />
                  <span>Copied JSON</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" strokeWidth={1.75} />
                  <span>Copy Diagnostics</span>
                </>
              )}
            </button>
          </div>
        </div>

        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
          Opt-in diagnostics export contains app version, OS, and engine details only—never document contents or file paths. Preview the exact payload before copying.
        </p>

        {showDiagPreview && diag && (
          <pre className="max-h-44 overflow-auto rounded-md border border-zinc-200 bg-zinc-50 p-2.5 text-[11px] font-mono text-zinc-700 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300">
            {buildDiagnosticsJson()}
          </pre>
        )}

        {diag && (
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 pt-1 text-xs">
            <div>
              <dt className="text-zinc-500 dark:text-zinc-400">Version</dt>
              <dd className="font-mono text-zinc-900 dark:text-zinc-100">
                Forma v{diag.appVersion}
              </dd>
            </div>
            <div>
              <dt className="text-zinc-500 dark:text-zinc-400">Platform</dt>
              <dd className="font-mono text-zinc-900 dark:text-zinc-100">
                {diag.os} ({diag.arch})
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-zinc-500 dark:text-zinc-400">PDF Engine</dt>
              <dd className="text-zinc-900 dark:text-zinc-100">
                {diag.pdfEngine}
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-zinc-500 dark:text-zinc-400">Image Engine</dt>
              <dd className="text-zinc-900 dark:text-zinc-100">
                {diag.imageEngine}
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-zinc-500 dark:text-zinc-400">Office Engine</dt>
              <dd className="text-zinc-900 dark:text-zinc-100">
                {diag.officeEngine}
              </dd>
            </div>
          </dl>
        )}

        <div className="border-t border-zinc-200/70 pt-3 dark:border-zinc-800 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Scale className="h-3.5 w-3.5 text-zinc-500 dark:text-zinc-400" strokeWidth={1.75} />
              <p className="text-xs font-medium text-zinc-800 dark:text-zinc-200">
                Legal &amp; Agreements
              </p>
            </div>
            <span className="text-[11px] text-zinc-400 dark:text-zinc-500">
              Updated {LEGAL_LAST_UPDATED}
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {LEGAL_DOCUMENTS.map((doc) => (
              <button
                key={doc.id}
                type="button"
                onClick={() => setLegalTab(doc.id)}
                className="rounded-md border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[11px] font-medium text-zinc-700 transition-colors duration-150 hover:border-zinc-300 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:bg-zinc-800"
              >
                {doc.shortTitle}
              </button>
            ))}
          </div>
          {eulaRecord && (
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              EULA v{eulaRecord.version} accepted locally on{" "}
              {new Date(eulaRecord.acceptedAt).toLocaleDateString()}.
            </p>
          )}
        </div>
      </section>

      <LegalCenterModal
        open={legalTab !== null}
        initialTab={legalTab ?? "privacy"}
        onClose={() => setLegalTab(null)}
      />
    </div>
  );
}

