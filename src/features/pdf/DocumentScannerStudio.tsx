import {
  Camera,
  Crop,
  Eye,
  FolderOpen,
  ImagePlus,
  Maximize2,
  RotateCw,
  Save,
  Sparkles,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { PinchZoomViewport } from "../../components/PinchZoomViewport";
import {
  exportScannedPagesToPdf,
  exportScannedPageToJpeg,
  hydrateSavedScanDoc,
  loadImageFile,
  renderPageCanvas,
  savePagesToScanLibrary,
  type ScannedPage,
} from "./scannerExport";
import {
  DEFAULT_SCAN_FOLDERS,
  listSavedScans,
  type SavedScanDoc,
} from "./scannerLibrary";
import { ScannerLibraryPanel } from "./ScannerLibraryPanel";
import {
  detectDocumentCorners,
  FULL_QUAD,
  type Quad,
  type ScanFilter,
  type ScanPageSize,
} from "./scannerMath";
import { ScannerPageStrip } from "./ScannerPageStrip";

const FILTERS: Array<{ id: ScanFilter; label: string }> = [
  { id: "document", label: "Document" },
  { id: "clear", label: "Clear Color" },
  { id: "bw", label: "B&W" },
  { id: "grayscale", label: "Grayscale" },
  { id: "original", label: "Original" },
];

export function DocumentScannerStudio() {
  const [pages, setPages] = useState<ScannedPage[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"crop" | "preview">("crop");
  const [showOriginalCompare, setShowOriginalCompare] = useState(false);
  const [docName, setDocName] = useState(
    () => `Forma_Scan_${new Date().toISOString().slice(0, 10)}`
  );
  const [pageSize, setPageSize] = useState<ScanPageSize>("a4");
  const [folder, setFolder] = useState("General");
  const [showLibrary, setShowLibrary] = useState(false);
  const [libraryDocs, setLibraryDocs] = useState<SavedScanDoc[]>([]);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [draggingCorner, setDraggingCorner] = useState<number | null>(null);

  const refreshLibrary = useCallback(() => {
    void listSavedScans().then(setLibraryDocs).catch(() => {});
  }, []);

  useEffect(() => {
    refreshLibrary();
  }, [refreshLibrary]);

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const cropBoxRef = useRef<HTMLDivElement | null>(null);

  const activePage = pages.find((p) => p.id === activeId) ?? pages[0] ?? null;

  const updateActive = useCallback(
    (patch: Partial<ScannedPage>) => {
      if (!activePage) return;
      setPages((prev) =>
        prev.map((p) => (p.id === activePage.id ? { ...p, ...patch } : p))
      );
    },
    [activePage]
  );

  const addFiles = useCallback(async (fileList: FileList | File[]) => {
    const files = Array.from(fileList).filter((f) => f.type.startsWith("image/"));
    if (files.length === 0) return;
    setError(null);
    setStatus(null);
    const created: ScannedPage[] = [];
    for (const f of files) {
      try {
        const { url, img } = await loadImageFile(f);
        const quad = detectDocumentCorners(img);
        const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        const page: ScannedPage = {
          id,
          srcUrl: url,
          img,
          quad,
          rotateDeg: 0,
          filter: "document",
          brightness: 0,
          contrast: 0,
          thumbUrl: url,
        };
        const thumbCanvas = renderPageCanvas(page, 220);
        page.thumbUrl = thumbCanvas.toDataURL("image/jpeg", 0.72);
        created.push(page);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed to load image.");
      }
    }
    if (created.length > 0) {
      setPages((prev) => [...prev, ...created]);
      setActiveId(created[created.length - 1].id);
      setViewMode("crop");
    }
  }, []);

  // Support Ctrl+V image paste on desktop
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      const imgs: File[] = [];
      for (const item of Array.from(items)) {
        if (item.type.startsWith("image/")) {
          const f = item.getAsFile();
          if (f) imgs.push(f);
        }
      }
      if (imgs.length > 0) void addFiles(imgs);
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [addFiles]);

  // Render live enhanced preview when in preview mode (and refresh thumbnail)
  useEffect(() => {
    if (!activePage || viewMode !== "preview") return;
    const target = previewCanvasRef.current;
    if (!target) return;
    const effectivePage = showOriginalCompare
      ? { ...activePage, filter: "original" as ScanFilter, brightness: 0, contrast: 0 }
      : activePage;
    const previewDim = typeof window !== "undefined" && window.innerWidth < 768 ? 720 : 1000;
    const rendered = renderPageCanvas(effectivePage, previewDim);
    target.width = rendered.width;
    target.height = rendered.height;
    target.getContext("2d")?.drawImage(rendered, 0, 0);
    if (!showOriginalCompare) {
      const nextThumb = rendered.toDataURL("image/jpeg", 0.65);
      if (nextThumb !== activePage.thumbUrl) {
        setPages((prev) =>
          prev.map((p) => (p.id === activePage.id ? { ...p, thumbUrl: nextThumb } : p))
        );
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    activePage?.id,
    activePage?.quad,
    activePage?.rotateDeg,
    activePage?.filter,
    activePage?.brightness,
    activePage?.contrast,
    viewMode,
    showOriginalCompare,
  ]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingCorner === null || !activePage || !cropBoxRef.current) return;
    const rect = cropBoxRef.current.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    const nextQuad = activePage.quad.map((pt, idx) =>
      idx === draggingCorner ? { x: nx, y: ny } : pt
    ) as Quad;
    updateActive({ quad: nextQuad });
  };

  const movePage = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= pages.length) return;
    setPages((prev) => {
      const copy = [...prev];
      [copy[idx], copy[target]] = [copy[target], copy[idx]];
      return copy;
    });
  };

  const deletePage = (id: string) => {
    setPages((prev) => {
      const doomed = prev.find((p) => p.id === id);
      if (doomed) URL.revokeObjectURL(doomed.srcUrl);
      const rest = prev.filter((p) => p.id !== id);
      if (activeId === id) setActiveId(rest[0]?.id ?? null);
      return rest;
    });
  };

  const exportMultiPagePdf = async () => {
    if (pages.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      const msg = await exportScannedPagesToPdf(pages, pageSize, docName, setStatus);
      setStatus(msg);
    } catch (e) {
      setError(e instanceof Error ? e.message : "PDF export failed.");
    } finally {
      setBusy(false);
    }
  };

  const exportCurrentJpeg = async () => {
    if (!activePage) return;
    setBusy(true);
    setError(null);
    try {
      const idx = pages.findIndex((p) => p.id === activePage.id) + 1;
      setStatus(await exportScannedPageToJpeg(activePage, idx, docName));
    } catch (e) {
      setError(e instanceof Error ? e.message : "JPEG export failed.");
    } finally {
      setBusy(false);
    }
  };

  const saveToLibrary = async () => {
    if (pages.length === 0) return;
    setBusy(true);
    try {
      await savePagesToScanLibrary(pages, docName, folder, pageSize);
      refreshLibrary();
      setStatus(`Saved "${docName}" to ${folder} library.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save to local library.");
    } finally {
      setBusy(false);
    }
  };

  const openLibraryDoc = async (doc: SavedScanDoc) => {
    setBusy(true);
    try {
      const loaded = await hydrateSavedScanDoc(doc);
      setPages(loaded);
      setActiveId(loaded[0]?.id ?? null);
      setDocName(doc.name);
      setFolder(doc.folder);
      setPageSize(doc.pageSize);
      setShowLibrary(false);
      setViewMode("preview");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load saved scan.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900">
        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-500">
          <Camera className="h-4 w-4" />
          <span>Scan with Camera</span>
          <input type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { if (e.target.files) void addFiles(e.target.files); e.target.value = ""; }} />
        </label>
        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-3.5 py-2 text-xs font-semibold text-zinc-800 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700">
          <ImagePlus className="h-4 w-4" />
          <span>Import Photo(s)</span>
          <input type="file" accept="image/*" multiple className="hidden" onChange={(e) => { if (e.target.files) void addFiles(e.target.files); e.target.value = ""; }} />
        </label>
        <button type="button" onClick={() => setShowLibrary((v) => !v)} className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold ${showLibrary ? "border-indigo-500 bg-indigo-500/15 text-indigo-600 dark:text-indigo-300" : "border-zinc-200 text-zinc-700 dark:border-zinc-700 dark:text-zinc-200"}`}>
          <FolderOpen className="h-4 w-4" />
          <span>Library ({libraryDocs.length})</span>
        </button>
        {pages.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 sm:ml-auto">
            <select value={folder} onChange={(e) => setFolder(e.target.value)} className="rounded-md border border-zinc-200 bg-transparent px-2 py-1.5 text-xs dark:border-zinc-700">
              {DEFAULT_SCAN_FOLDERS.map((f) => <option key={f} value={f}>{f}</option>)}
            </select>
            <button type="button" disabled={busy} onClick={() => void saveToLibrary()} className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              <Save className="h-3.5 w-3.5" /> Save to Library
            </button>
          </div>
        )}
      </div>

      {showLibrary && (
        <ScannerLibraryPanel
          docs={libraryDocs}
          onRefresh={refreshLibrary}
          onOpenDoc={(d) => void openLibraryDoc(d)}
          onMessage={setStatus}
          onError={setError}
        />
      )}

      {!activePage ? (
        <div className="rounded-xl border border-dashed border-zinc-300 bg-white p-10 text-center dark:border-zinc-700 dark:bg-zinc-900">
          <Camera className="mx-auto mb-2.5 h-8 w-8 text-indigo-500" />
          <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Pocket Document Scanner
          </p>
          <p className="mx-auto mt-1 max-w-md text-xs text-zinc-500 dark:text-zinc-400">
            Snap receipts, notes, IDs, or book pages with your camera, import photos, or press Ctrl+V.
            Drag the 4 corners to straighten and apply shadow-removal filters offline.
          </p>
        </div>
      ) : (
        <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
          {/* Mode & Geometry toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setViewMode("crop")}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium ${
                  viewMode === "crop"
                    ? "bg-indigo-600 text-white"
                    : "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                }`}
              >
                <Crop className="h-3.5 w-3.5" />
                <span>1. Adjust 4 Corners</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode("preview")}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium ${
                  viewMode === "preview"
                    ? "bg-indigo-600 text-white"
                    : "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                }`}
              >
                <Eye className="h-3.5 w-3.5" />
                <span>2. Enhance & Preview</span>
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {viewMode === "preview" && (
                <button
                  type="button"
                  onClick={() => setShowOriginalCompare((v) => !v)}
                  className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium ${
                    showOriginalCompare
                      ? "border-amber-500 bg-amber-500/15 text-amber-700 dark:text-amber-300"
                      : "border-zinc-200 text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                  }`}
                >
                  <span>{showOriginalCompare ? "Viewing Original (Tap to Restore)" : "Compare Original"}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => updateActive({ quad: detectDocumentCorners(activePage.img) })}
                className="inline-flex items-center gap-1 rounded-md border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                <Sparkles className="h-3.5 w-3.5 text-indigo-500" />
                <span>Auto Edges</span>
              </button>
              <button
                type="button"
                onClick={() => updateActive({ quad: [...FULL_QUAD] as Quad })}
                className="inline-flex items-center gap-1 rounded-md border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                <Maximize2 className="h-3.5 w-3.5" />
                <span>Full</span>
              </button>
              <button
                type="button"
                onClick={() => updateActive({ rotateDeg: (activePage.rotateDeg + 90) % 360 })}
                className="inline-flex items-center gap-1 rounded-md border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                <RotateCw className="h-3.5 w-3.5" />
                <span>Rotate</span>
              </button>
            </div>
          </div>

          {/* Workspace Canvas */}
          <div className="flex justify-center overflow-hidden rounded-lg bg-zinc-100 p-3 dark:bg-zinc-950">
            {viewMode === "crop" ? (
              <div
                ref={cropBoxRef}
                onPointerMove={handlePointerMove}
                onPointerUp={() => setDraggingCorner(null)}
                onPointerCancel={() => setDraggingCorner(null)}
                className="relative inline-block max-h-[440px] select-none touch-none"
              >
                <img
                  src={activePage.srcUrl}
                  alt="Document corner crop"
                  draggable={false}
                  className="block max-h-[440px] max-w-full rounded object-contain"
                />
                <svg
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  className="pointer-events-none absolute inset-0 h-full w-full"
                >
                  <polygon
                    points={activePage.quad
                      .map((p) => `${(p.x * 100).toFixed(2)},${(p.y * 100).toFixed(2)}`)
                      .join(" ")}
                    fill="rgba(79, 70, 229, 0.14)"
                    stroke="#6366f1"
                    strokeWidth="0.7"
                  />
                </svg>
                {activePage.quad.map((pt, idx) => (
                  <button
                    key={idx}
                    type="button"
                    aria-label={`Corner handle ${idx + 1}`}
                    onPointerDown={(e) => {
                      e.currentTarget.setPointerCapture(e.pointerId);
                      setDraggingCorner(idx);
                    }}
                    style={{ left: `${pt.x * 100}%`, top: `${pt.y * 100}%` }}
                    className="absolute -ml-3.5 -mt-3.5 h-7 w-7 cursor-grab rounded-full border-2 border-white bg-indigo-600/90 shadow-md active:cursor-grabbing active:scale-110"
                  />
                ))}
              </div>
            ) : (
              <PinchZoomViewport className="w-full">
                <canvas
                  ref={previewCanvasRef}
                  className="max-h-[440px] max-w-full rounded bg-white shadow"
                />
              </PinchZoomViewport>
            )}
          </div>

          <div className="space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {FILTERS.map((f) => (
                <button key={f.id} type="button" onClick={() => { setShowOriginalCompare(false); updateActive({ filter: f.id }); setViewMode("preview"); }} className={`rounded-md px-3 py-1.5 text-xs font-medium ${activePage.filter === f.id && !showOriginalCompare ? "bg-indigo-600 text-white" : "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"}`}>
                  {f.label}
                </button>
              ))}
            </div>
            {viewMode === "preview" && !showOriginalCompare && (
              <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
                <label className="space-y-1">
                  <div className="flex justify-between text-zinc-500"><span>Brightness</span><span>{activePage.brightness}</span></div>
                  <input type="range" min={-60} max={60} value={activePage.brightness} onChange={(e) => updateActive({ brightness: Number(e.target.value) })} className="w-full accent-indigo-600" />
                </label>
                <label className="space-y-1">
                  <div className="flex justify-between text-zinc-500"><span>Contrast</span><span>{activePage.contrast}</span></div>
                  <input type="range" min={-60} max={80} value={activePage.contrast} onChange={(e) => updateActive({ contrast: Number(e.target.value) })} className="w-full accent-indigo-600" />
                </label>
              </div>
            )}
          </div>

          <ScannerPageStrip
            pages={pages}
            activeId={activePage.id}
            docName={docName}
            pageSize={pageSize}
            busy={busy}
            status={status}
            error={error}
            onSelect={setActiveId}
            onMove={movePage}
            onDelete={deletePage}
            onChangeDocName={setDocName}
            onChangePageSize={setPageSize}
            onExportPdf={() => void exportMultiPagePdf()}
            onExportJpeg={() => void exportCurrentJpeg()}
          />
        </div>
      )}
    </div>
  );
}
