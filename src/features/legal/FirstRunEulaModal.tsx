import { ShieldCheck } from "lucide-react";
import { useState } from "react";
import { exitApp } from "../../services/tauri";
import { useEulaAcceptance } from "../../hooks/useEulaAcceptance";
import { CURRENT_EULA_VERSION, LEGAL_DOCUMENTS, type LegalTabId } from "./legalContent";

/**
 * First-run EULA & Privacy Notice gate (Legal Guidelines §3, §4, §4.1).
 * - Checkbox is never pre-checked.
 * - Privacy Policy is presented as a separate notice, never bundled as consent.
 * - Declining exits the application cleanly.
 */
export function FirstRunEulaGate() {
  const { eulaAccepted, acceptCurrentEula } = useEulaAcceptance();
  const [checked, setChecked] = useState(false);
  const [inspectTab, setInspectTab] = useState<LegalTabId | null>(null);

  if (eulaAccepted) return null;

  const inspectDoc = inspectTab
    ? LEGAL_DOCUMENTS.find((d) => d.id === inspectTab) ?? null
    : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/75 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Before you use Forma"
    >
      <div className="flex max-h-[88vh] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-zinc-950">
        {/* Header */}
        <div className="flex items-center gap-3 border-b border-zinc-200 px-5 py-4 dark:border-zinc-800">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-zinc-900 dark:bg-zinc-100">
            <ShieldCheck
              className="h-4.5 w-4.5 text-white dark:text-zinc-950"
              strokeWidth={1.75}
            />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Before you use Forma
            </h2>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              End User License Agreement (v{CURRENT_EULA_VERSION}) &amp; Local-First Privacy Notice
            </p>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          <p className="text-xs leading-relaxed text-zinc-700 dark:text-zinc-300">
            Forma is a local-first file conversion utility. By continuing, you
            confirm that you have read and agree to the Forma End User License
            Agreement (EULA) and Terms of Use.
          </p>

          {/* Separate Privacy Notice (not consent) */}
          <div className="rounded-lg border border-zinc-200 bg-zinc-50/80 p-3.5 space-y-1.5 dark:border-zinc-800 dark:bg-zinc-900/60">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Privacy Notice
            </p>
            <p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
              All 20 built-in conversion tools process files locally on your
              device. Forma does not upload your files, uses no browser cookies
              or analytics tracking, and never overwrites source files. Keep a
              separate backup of important documents.
            </p>
          </div>

          {/* Inline document viewer links */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-zinc-500 dark:text-zinc-400">Review:</span>
            {(
              [
                { id: "eula", label: "EULA" },
                { id: "terms", label: "Terms of Use" },
                { id: "privacy", label: "Privacy Policy" },
              ] as Array<{ id: LegalTabId; label: string }>
            ).map((link) => (
              <button
                key={link.id}
                type="button"
                onClick={() =>
                  setInspectTab((cur) => (cur === link.id ? null : link.id))
                }
                className={`rounded-md border px-2 py-1 text-[11px] font-medium transition-colors duration-150 ${
                  inspectTab === link.id
                    ? "border-indigo-500 bg-indigo-50 text-indigo-700 dark:border-indigo-400/70 dark:bg-indigo-500/15 dark:text-indigo-300"
                    : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
                }`}
              >
                {link.label}
              </button>
            ))}
          </div>

          {inspectDoc && (
            <div className="max-h-48 overflow-y-auto rounded-lg border border-zinc-200 bg-zinc-50 p-3 space-y-2.5 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                {inspectDoc.title}
              </div>
              {inspectDoc.sections.map((sec) => (
                <div key={sec.heading} className="space-y-1">
                  <p className="text-[11px] font-semibold text-zinc-800 dark:text-zinc-200">
                    {sec.heading}
                  </p>
                  {sec.body.map((p, idx) => (
                    <p
                      key={idx}
                      className="text-[11px] leading-relaxed text-zinc-600 dark:text-zinc-400"
                    >
                      {p}
                    </p>
                  ))}
                </div>
              ))}
            </div>
          )}

          {/* Unchecked-by-default affirmative acceptance checkbox */}
          <label className="flex items-start gap-2.5 cursor-pointer select-none pt-1">
            <input
              type="checkbox"
              checked={checked}
              onChange={(e) => setChecked(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-zinc-300 accent-indigo-600"
            />
            <span className="text-xs leading-relaxed text-zinc-800 dark:text-zinc-200">
              I have read and agree to the{" "}
              <strong>Forma End User License Agreement (v{CURRENT_EULA_VERSION})</strong>{" "}
              and <strong>Terms of Use</strong>.
            </span>
          </label>
        </div>

        {/* Footer actions */}
        <div className="flex items-center justify-end gap-2 border-t border-zinc-200 bg-zinc-50/70 px-5 py-3 dark:border-zinc-800 dark:bg-zinc-900/50">
          <button
            type="button"
            onClick={() => void exitApp()}
            className="inline-flex h-9 items-center rounded-md border border-zinc-200 bg-white px-3.5 text-xs font-medium text-zinc-700 transition-colors duration-150 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            Decline and Exit
          </button>
          <button
            type="button"
            disabled={!checked}
            onClick={acceptCurrentEula}
            className="inline-flex h-9 items-center rounded-md bg-indigo-600 px-4 text-xs font-semibold text-white transition-colors duration-150 hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Agree and Continue
          </button>
        </div>
      </div>
    </div>
  );
}

