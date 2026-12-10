import { Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { subscribeFileImport } from "../services/tauri";

export function FileImportOverlay() {
  const [state, setState] = useState<{ active: boolean; label: string }>({
    active: false,
    label: "",
  });

  useEffect(() => {
    return subscribeFileImport((active, label) => {
      setState({ active, label });
    });
  }, []);

  if (!state.active) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
    >
      <div className="flex max-w-xs flex-col items-center gap-2.5 rounded-xl border border-zinc-200 bg-white px-6 py-5 text-center shadow-xl dark:border-zinc-800 dark:bg-zinc-900">
        <Loader2 className="h-6 w-6 animate-spin text-indigo-600 dark:text-indigo-400" />
        <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
          {state.label || "Importing file(s)..."}
        </p>
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          Large files (up to 1 GB) may take a few seconds to prepare locally.
        </p>
      </div>
    </div>
  );
}

