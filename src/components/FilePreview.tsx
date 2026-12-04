import { useEffect, useState } from "react";
import { FileText, Image as ImageIcon, Maximize2, X } from "lucide-react";
import { getFileThumbnail } from "../services/tauri";

interface FilePreviewProps {
  path: string;
  name: string;
  isPdf: boolean;
  size?: "sm" | "md";
}

export function FilePreview({
  path,
  name,
  isPdf,
  size = "md",
}: FilePreviewProps) {
  const [thumb, setThumb] = useState<string | null>(null);
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let active = true;
    void getFileThumbnail(path, 128).then((url) => {
      if (active) setThumb(url);
    });
    return () => {
      active = false;
    };
  }, [path]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    void getFileThumbnail(path, 640).then((url) => {
      if (active) setLightboxSrc(url ?? thumb);
    });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      active = false;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, path, thumb]);

  const boxClass = size === "sm" ? "h-8 w-8" : "h-10 w-10";

  return (
    <>
      <button
        type="button"
        onClick={() => thumb && setOpen(true)}
        disabled={!thumb}
        title={thumb ? `Preview ${name}` : name}
        aria-label={thumb ? `Preview ${name}` : name}
        className={`group relative flex ${boxClass} shrink-0 items-center justify-center overflow-hidden rounded-md border border-zinc-200 bg-zinc-50 text-zinc-600 transition-colors duration-150 disabled:cursor-default dark:border-zinc-700/80 dark:bg-zinc-800 dark:text-zinc-300`}
      >
        {thumb ? (
          <>
            <img
              src={thumb}
              alt={name}
              className="h-full w-full object-cover"
            />
            <span className="absolute inset-0 flex items-center justify-center bg-zinc-950/45 text-white opacity-0 transition-opacity duration-150 group-hover:opacity-100">
              <Maximize2 className="h-3.5 w-3.5" strokeWidth={2} />
            </span>
          </>
        ) : isPdf ? (
          <FileText className="h-4 w-4" strokeWidth={1.75} />
        ) : (
          <ImageIcon className="h-4 w-4" strokeWidth={1.75} />
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Preview of ${name}`}
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/70 p-4 transition-opacity duration-200"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[85vh] max-w-2xl flex-col overflow-hidden rounded-lg border border-zinc-200 bg-white shadow-xl dark:border-zinc-800 dark:bg-zinc-900"
          >
            <div className="flex items-center justify-between gap-4 border-b border-zinc-200 px-4 py-2.5 dark:border-zinc-800">
              <span className="truncate text-xs font-medium text-zinc-900 dark:text-zinc-100">
                {name} {isPdf ? "(Page 1 preview)" : ""}
              </span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                aria-label="Close preview"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>
            <div className="flex items-center justify-center overflow-auto bg-zinc-100 p-4 dark:bg-zinc-950">
              {lightboxSrc && (
                <img
                  src={lightboxSrc}
                  alt={name}
                  className="max-h-[70vh] w-auto rounded border border-zinc-200/80 object-contain shadow-xs dark:border-zinc-800"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
