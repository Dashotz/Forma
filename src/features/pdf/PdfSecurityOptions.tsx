import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import type { JobOptions, ToolId } from "../../types/forma";

interface PdfSecurityOptionsProps {
  tool: ToolId;
  options: JobOptions;
  update: (patch: Partial<JobOptions>) => void;
}

export function PdfSecurityOptions({
  tool,
  options,
  update,
}: PdfSecurityOptionsProps) {
  const [showPassword, setShowPassword] = useState(false);

  if (tool !== "pdf-protect" && tool !== "pdf-unlock") return null;

  const isProtect = tool === "pdf-protect";

  return (
    <div className="space-y-3">
      <div>
        <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
          {isProtect ? "Open password (required)" : "PDF password"}
        </label>
        <div className="relative">
          <input
            type={showPassword ? "text" : "password"}
            autoComplete="off"
            placeholder={
              isProtect
                ? "Enter password to encrypt PDF"
                : "Enter current PDF password"
            }
            value={options.pdfPassword ?? ""}
            onChange={(e) => update({ pdfPassword: e.target.value })}
            className="w-full rounded-md border border-zinc-200 bg-white py-1.5 pl-2.5 pr-9 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-indigo-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100"
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex h-6 w-6 items-center justify-center rounded text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
            aria-label={showPassword ? "Hide password" : "Show password"}
          >
            {showPassword ? (
              <EyeOff className="h-3.5 w-3.5" strokeWidth={1.75} />
            ) : (
              <Eye className="h-3.5 w-3.5" strokeWidth={1.75} />
            )}
          </button>
        </div>
      </div>

      {isProtect && (
        <div>
          <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
            Owner password (optional)
          </label>
          <input
            type={showPassword ? "text" : "password"}
            autoComplete="off"
            placeholder="Defaults to the same open password"
            value={options.pdfOwnerPassword ?? ""}
            onChange={(e) => update({ pdfOwnerPassword: e.target.value })}
            className="w-full rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-indigo-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100"
          />
        </div>
      )}

      <p className="text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400">
        {isProtect
          ? "Encrypts with PDF 2.0 AES-256 locally. Passwords are never saved or logged."
          : "Decrypts locally using the password you provide and saves an unlocked copy without altering the original file."}
      </p>
    </div>
  );
}

