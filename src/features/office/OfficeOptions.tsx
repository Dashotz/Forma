import type { ToolId } from "../../types/forma";

interface OfficeOptionsProps {
  tool: ToolId;
}

export function OfficeOptions({ tool }: OfficeOptionsProps) {
  if (tool === "office-to-pdf") {
    return (
      <p className="text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
        Converts Word, Excel, and PowerPoint files to PDF locally using your
        installed Microsoft Office or LibreOffice engine—no files are uploaded.
      </p>
    );
  }

  if (tool === "pdf-to-word" || tool === "pdf-to-excel") {
    return (
      <div className="rounded-md border border-amber-200/80 bg-amber-50/70 p-2.5 text-xs leading-relaxed text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
        {tool === "pdf-to-word" ? (
          <>
            <strong>Local layout reconstruction:</strong> Uses Microsoft
            Word&apos;s native PDF Reflow engine offline when installed
            (preserving logos, tables, images, and formatting), or falls back to
            text extraction.
          </>
        ) : (
          <>
            <strong>Local table extraction:</strong> Uses Microsoft Office
            offline for bordered tables and an exact PDF (X, Y) coordinate grid
            extractor for borderless tables.
          </>
        )}
      </div>
    );
  }

  if (tool === "pdf-to-pptx") {
    return (
      <p className="text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
        Renders each PDF page into a crisp PowerPoint (.pptx) slide locally,
        preserving exact visual layout and orientation (16:9 landscape or
        portrait).
      </p>
    );
  }

  if (tool === "csv-to-excel") {
    return (
      <p className="text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
        Parses UTF-8 CSV and TSV files (including quoted commas and escaped
        quotes) into clean, auto-fitted Excel (.xlsx) workbooks 100% offline.
      </p>
    );
  }

  return null;
}

