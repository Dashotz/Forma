import { Scale, X } from "lucide-react";
import { useEffect, useState } from "react";
import {
  CURRENT_EULA_VERSION,
  LEGAL_DOCUMENTS,
  LEGAL_LAST_UPDATED,
  OPEN_SOURCE_COMPONENTS,
  type LegalTabId,
} from "./legalContent";

interface LegalCenterModalProps {
  open: boolean;
  initialTab?: LegalTabId;
  onClose: () => void;
}

export function LegalCenterModal({
  open,
  initialTab = "privacy",
  onClose,
}: LegalCenterModalProps) {
  const [activeTab, setActiveTab] = useState<LegalTabId>(initialTab);

  useEffect(() => {
    if (open) setActiveTab(initialTab);
  }, [open, initialTab]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const doc =
    LEGAL_DOCUMENTS.find((d) => d.id === activeTab) ?? LEGAL_DOCUMENTS[0];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 p-4 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Forma Legal Center"
    >
      <div
        className="flex max-h-[86vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-xl dark:border-zinc-800 dark:bg-zinc-950"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
          <div className="flex items-center gap-2">
            <Scale
              className="h-4 w-4 text-indigo-600 dark:text-indigo-400"
              strokeWidth={1.75}
            />
            <div>
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Legal &amp; Agreements
              </h2>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Version {CURRENT_EULA_VERSION} · Last updated {LEGAL_LAST_UPDATED}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close legal center"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-zinc-200 bg-white text-zinc-500 transition-colors duration-150 hover:bg-zinc-100 hover:text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>

        {/* Tab strip */}
        <div className="flex flex-wrap gap-1 border-b border-zinc-200/80 bg-zinc-50/70 px-4 py-2 dark:border-zinc-800 dark:bg-zinc-900/50">
          {LEGAL_DOCUMENTS.map((item) => {
            const active = item.id === activeTab;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors duration-150 ${
                  active
                    ? "bg-indigo-50 text-indigo-700 ring-1 ring-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-300"
                    : "text-zinc-600 hover:bg-zinc-200/60 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                }`}
              >
                {item.shortTitle}
              </button>
            );
          })}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          <div>
            <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
              {doc.title}
            </h3>
            <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
              {doc.subtitle}
            </p>
          </div>

          <div className="space-y-3.5">
            {doc.sections.map((sec) => (
              <div key={sec.heading} className="space-y-1.5">
                <h4 className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                  {sec.heading}
                </h4>
                {sec.body.map((para, idx) => (
                  <p
                    key={idx}
                    className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-400"
                  >
                    {para}
                  </p>
                ))}
              </div>
            ))}
          </div>

          {activeTab === "licenses" && (
            <div className="overflow-hidden rounded-lg border border-zinc-200 dark:border-zinc-800">
              <table className="w-full text-left text-xs">
                <thead className="bg-zinc-50 text-[11px] font-medium text-zinc-500 dark:bg-zinc-900 dark:text-zinc-400">
                  <tr>
                    <th className="px-3 py-2">Component</th>
                    <th className="px-3 py-2">Version</th>
                    <th className="px-3 py-2">License</th>
                    <th className="px-3 py-2 hidden sm:table-cell">Purpose</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200/80 dark:divide-zinc-800">
                  {OPEN_SOURCE_COMPONENTS.map((comp) => (
                    <tr key={comp.name} className="bg-white dark:bg-zinc-950">
                      <td className="px-3 py-2 font-medium text-zinc-900 dark:text-zinc-100">
                        {comp.name}
                      </td>
                      <td className="px-3 py-2 font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                        {comp.version}
                      </td>
                      <td className="px-3 py-2 text-zinc-700 dark:text-zinc-300">
                        {comp.license}
                      </td>
                      <td className="px-3 py-2 text-zinc-500 dark:text-zinc-400 hidden sm:table-cell">
                        {comp.purpose}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

