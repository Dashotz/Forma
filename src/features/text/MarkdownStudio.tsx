import { Check, Copy, Download } from "lucide-react";
import { useState } from "react";

const INITIAL_MD = `# Project Notes

Write **Markdown** here with live safe preview.

## Checklist
- Zero cloud uploads
- Fast local rendering
- Export \`.md\` or convert via **Markdown to PDF**

> Tip: Save this file as \`.md\` and drop it onto Forma's Home screen to generate a paginated PDF.
`;

function renderSafeBlocks(md: string) {
  const lines = md.split(/\r?\n/);
  return lines.map((line, idx) => {
    if (line.startsWith("### ")) {
      return (
        <h3 key={idx} className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 mt-3">
          {line.slice(4)}
        </h3>
      );
    }
    if (line.startsWith("## ")) {
      return (
        <h2 key={idx} className="text-base font-semibold text-zinc-900 dark:text-zinc-100 mt-4 border-b border-zinc-200 pb-1 dark:border-zinc-800">
          {line.slice(3)}
        </h2>
      );
    }
    if (line.startsWith("# ")) {
      return (
        <h1 key={idx} className="text-xl font-bold text-zinc-900 dark:text-zinc-100">
          {line.slice(2)}
        </h1>
      );
    }
    if (line.startsWith("> ")) {
      return (
        <blockquote key={idx} className="border-l-2 border-indigo-500 pl-3 text-xs italic text-zinc-600 dark:text-zinc-400 my-2">
          {line.slice(2)}
        </blockquote>
      );
    }
    if (line.startsWith("- ") || line.startsWith("* ")) {
      return (
        <li key={idx} className="ml-4 list-disc text-xs text-zinc-700 dark:text-zinc-300">
          {line.slice(2)}
        </li>
      );
    }
    if (!line.trim()) return <div key={idx} className="h-2" />;
    return (
      <p key={idx} className="text-xs leading-relaxed text-zinc-700 dark:text-zinc-300">
        {line}
      </p>
    );
  });
}

export function MarkdownStudio() {
  const [md, setMd] = useState(INITIAL_MD);
  const [copied, setCopied] = useState(false);

  const downloadMd = () => {
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "document.md";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={async () => {
            await navigator.clipboard.writeText(md).catch(() => {});
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
          className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
        >
          {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
          <span>{copied ? "Copied" : "Copy Markdown"}</span>
        </button>
        <button
          type="button"
          onClick={downloadMd}
          className="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500"
        >
          <Download className="h-3.5 w-3.5" />
          <span>Download .md</span>
        </button>
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <textarea
          value={md}
          onChange={(e) => setMd(e.target.value)}
          rows={18}
          spellCheck={false}
          className="w-full rounded-lg border border-zinc-200 bg-white p-3.5 font-mono text-xs text-zinc-900 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100"
        />
        <div className="rounded-lg border border-zinc-200 bg-white p-4 overflow-y-auto max-h-[26rem] space-y-1 dark:border-zinc-800 dark:bg-zinc-900/60">
          {renderSafeBlocks(md)}
        </div>
      </div>
    </div>
  );
}

