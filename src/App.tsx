import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppHeader } from "./components/AppHeader";
import { AppSidebar } from "./components/AppSidebar";
import { CommandPalette } from "./components/CommandPalette";
import { ConfirmationDialog } from "./components/ConfirmationDialog";
import { FileImportOverlay } from "./components/FileImportOverlay";
import { OutputPreviewModal } from "./components/OutputPreviewModal";
import { SettingsPanel } from "./components/SettingsPanel";
import { HomeGrid } from "./features/home/HomeGrid";
import { FirstRunEulaGate } from "./features/legal/FirstRunEulaModal";
import { defaultOptionsFor } from "./features/workspace/defaultOptions";
import {
  inferToolForDroppedPaths,
  isFileValidForTool,
} from "./features/workspace/fileMatching";
import { ToolWorkspace } from "./features/workspace/ToolWorkspace";
import { useConversionHistory } from "./hooks/useConversionHistory";
import { useFormaSettings } from "./hooks/useFormaSettings";
import { usePinnedTools } from "./hooks/usePinnedTools";
import { useUniversalDrop } from "./hooks/useUniversalDrop";
import {
  cancelJob,
  getLaunchContext,
  getPlatformCapabilities,
  inspectFiles,
  listFolderFiles,
  listenDragDrop,
  listenJobEvents,
  listenLaunchContext,
  openOutputFile,
  pickFiles,
  pickFolder,
  revealInFolder,
  startJob,
} from "./services/tauri";
import {
  getToolById,
  TOOLS,
  type FileInfo,
  type JobEvent,
  type JobOptions,
  type NavSection,
  type OutputArtifact,
  type PlatformCapabilities,
  type ToolId,
} from "./types/forma";

export function App() {
  const { settings, setSettings, recentTools, recordRecent, cycleTheme } =
    useFormaSettings();
  const { history, recordCompletedJob, clearHistory } = useConversionHistory();
  const { pinnedTools, togglePin } = usePinnedTools();
  const [activeSection, setActiveSection] = useState<NavSection>("home");
  const [activeToolId, setActiveToolId] = useState<ToolId | null>(null);

  const [files, setFiles] = useState<FileInfo[]>([]);
  const [inspectErrors, setInspectErrors] = useState<string[]>([]);
  const [options, setOptions] = useState<JobOptions>({});
  const [outputDir, setOutputDir] = useState<string | null>(
    settings.defaultOutputDir
  );
  const [isDragging, setIsDragging] = useState(false);
  const [jobEvent, setJobEvent] = useState<JobEvent | null>(null);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [previewArtifact, setPreviewArtifact] = useState<OutputArtifact | null>(null);
  const mainRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
  }, [activeSection, activeToolId]);
  const [capabilities, setCapabilities] = useState<PlatformCapabilities>({
    isMobile: false,
    os: "windows",
    supportsContextMenu: true,
    supportsRevealInFolder: true,
    supportsDragAndDrop: true,
    supportedTools: TOOLS.map((t) => t.id),
  });

  useEffect(() => {
    void getPlatformCapabilities().then(setCapabilities);
  }, []);

  const {
    stagedFiles,
    suggestedTools,
    stagePaths,
    pickAnyFile,
    clearStaged,
  } = useUniversalDrop(capabilities.supportedTools);

  const activeTool = useMemo(
    () => (activeToolId ? getToolById(activeToolId) : null),
    [activeToolId]
  );

  const addPaths = useCallback(
    async (paths: string[], targetToolId?: ToolId | null) => {
      if (paths.length === 0) return;
      const toolDef = targetToolId ? getToolById(targetToolId) : activeTool;
      const results = await inspectFiles(paths);
      const valid: FileInfo[] = [];
      const errors: string[] = [];

      for (const res of results) {
        if (res.Ok) {
          const info = res.Ok;
          if (toolDef && !isFileValidForTool(info, toolDef)) {
            errors.push(
              `'${info.name}' (${info.format.toUpperCase()}) is not supported by ${toolDef.name}.`
            );
            continue;
          }
          valid.push(info);
        } else if (res.Err) {
          errors.push(res.Err);
        }
      }

      setInspectErrors(errors);
      if (valid.length > 0) {
        if (toolDef?.id === "image-resize" && valid[0].width && valid[0].height) {
          setOptions((prev) =>
            prev.resizeWidth || prev.resizeHeight
              ? prev
              : {
                  ...prev,
                  resizeWidth: valid[0].width ?? undefined,
                  resizeHeight: valid[0].height ?? undefined,
                }
          );
        }
        setFiles((prev) => {
          if (toolDef && !toolDef.allowMultiple) {
            return [valid[0]];
          }
          const existing = new Set(prev.map((f) => f.path));
          return [...prev, ...valid.filter((f) => !existing.has(f.path))];
        });
      }
    },
    [activeTool]
  );

  const openTool = useCallback(
    (toolId: ToolId, keepFiles = false) => {
      setActiveToolId(toolId);
      setActiveSection(getToolById(toolId).category);
      setOptions(defaultOptionsFor(toolId, settings.defaultQuality));
      setOutputDir(settings.defaultOutputDir);
      setJobEvent(null);
      setInspectErrors([]);
      if (!keepFiles) setFiles([]);
      recordRecent(toolId);
    },
    [recordRecent, settings.defaultOutputDir, settings.defaultQuality]
  );

  const applyLaunchContext = useCallback(
    async (ctx: { tool?: ToolId | null; files: string[] }) => {
      if (ctx.tool) {
        const sameMultiTool =
          activeToolId === ctx.tool && getToolById(ctx.tool).allowMultiple;
        if (!sameMultiTool) openTool(ctx.tool, false);
        if (ctx.files.length > 0) await addPaths(ctx.files, ctx.tool);
      } else if (ctx.files.length > 0) {
        const first = ctx.files[0].toLowerCase();
        const inferred: ToolId = first.endsWith(".pdf")
          ? "pdf-to-images"
          : /\.(docx?|xlsx?|pptx?)$/.test(first)
            ? "office-to-pdf"
            : /\.(csv|tsv)$/.test(first)
              ? "csv-to-excel"
              : "image-convert";
        openTool(inferred, false);
        await addPaths(ctx.files, inferred);
      }
    },
    [activeToolId, addPaths, openTool]
  );

  useEffect(() => {
    void getLaunchContext().then((ctx) => void applyLaunchContext(ctx));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    void listenLaunchContext((ctx) => void applyLaunchContext(ctx)).then(
      (fn) => (unlisten = fn)
    );
    return () => unlisten?.();
  }, [applyLaunchContext]);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    void listenJobEvents((ev) => {
      setJobEvent(ev);
      if (ev.result && ev.result.state === "completed") {
        recordCompletedJob(ev.result);
      }
    }).then((fn) => (unlisten = fn));
    return () => unlisten?.();
  }, [recordCompletedJob]);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    void listenDragDrop({
      onEnter: () => setIsDragging(true),
      onLeave: () => setIsDragging(false),
      onDrop: (paths) => {
        if (activeToolId) {
          void addPaths(paths, activeToolId);
        } else if (activeSection === "home" && paths.length > 0) {
          void stagePaths(paths);
        } else if (paths.length > 0) {
          const inferred = inferToolForDroppedPaths(paths);
          openTool(inferred, false);
          void addPaths(paths, inferred);
        }
      },
    }).then((fn) => (unlisten = fn));
    return () => unlisten?.();
  }, [activeSection, activeToolId, addPaths, openTool, stagePaths]);

  const handleBrowse = useCallback(async () => {
    if (!activeTool) return;
    const picked = await pickFiles(
      activeTool.acceptedExtensions,
      activeTool.allowMultiple
    );
    await addPaths(picked, activeTool.id);
  }, [activeTool, addPaths]);

  const handleAddFolder = useCallback(async () => {
    if (!activeTool || !activeTool.allowMultiple) return;
    const folder = await pickFolder();
    if (!folder) return;
    const matched = await listFolderFiles(folder, activeTool.acceptedExtensions);
    if (matched.length === 0) {
      setInspectErrors([
        `No supported ${activeTool.acceptedLabel} found in the selected folder.`,
      ]);
      return;
    }
    await addPaths(matched, activeTool.id);
  }, [activeTool, addPaths]);

  const isRunning =
    jobEvent !== null &&
    ["queued", "inspecting", "processing", "finalizing"].includes(jobEvent.state);
  const hasEncryptedPdf =
    activeTool?.id !== "pdf-unlock" && files.some((f) => f.isEncrypted);
  const canRun =
    activeTool !== null &&
    !isRunning &&
    !hasEncryptedPdf &&
    files.length >= activeTool.minFiles;

  const handleRun = useCallback(async () => {
    if (!activeTool || !canRun) return;
    setInspectErrors([]);
    setJobEvent({
      jobId: "pending",
      state: "queued",
      progress: 0,
      message: "Starting conversion...",
    });
    try {
      await startJob({
        tool: activeTool.id,
        inputPaths: files.map((f) => f.path),
        outputDir,
        options,
      });
    } catch (e) {
      setJobEvent({
        jobId: "error",
        state: "failed",
        progress: 0,
        message: String(e),
      });
    }
  }, [activeTool, canRun, files, options, outputDir]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      } else if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === "o" &&
        activeTool &&
        !paletteOpen
      ) {
        e.preventDefault();
        void handleBrowse();
      } else if (
        (e.ctrlKey || e.metaKey) &&
        e.key === "Enter" &&
        canRun &&
        !paletteOpen
      ) {
        e.preventDefault();
        void handleRun();
      } else if (e.key === "Escape" && activeTool && !isRunning && !paletteOpen) {
        setActiveToolId(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeTool, canRun, handleBrowse, handleRun, isRunning, paletteOpen]);

  const platformTools = useMemo(() => {
    const allowed = new Set(capabilities.supportedTools);
    return TOOLS.filter((t) => t.clientOnly || allowed.has(t.id));
  }, [capabilities.supportedTools]);

  const visibleTools = useMemo(() => {
    if (activeSection === "home" || activeSection === "settings") {
      return platformTools;
    }
    return platformTools.filter((t) => t.category === activeSection);
  }, [activeSection, platformTools]);

  useEffect(() => {
    const w = window as unknown as { __formaHandleBack?: () => boolean };
    w.__formaHandleBack = () => {
      if (previewArtifact) { setPreviewArtifact(null); return true; }
      if (paletteOpen) { setPaletteOpen(false); return true; }
      if (activeToolId || activeSection !== "home") {
        setActiveToolId(null);
        setActiveSection("home");
        return true;
      }
      return false;
    };
    return () => { delete w.__formaHandleBack; };
  }, [previewArtifact, paletteOpen, activeToolId, activeSection]);

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-zinc-100/70 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      <AppSidebar
        activeSection={activeSection}
        activeTool={activeToolId}
        pinnedTools={pinnedTools}
        onSelectSection={(sec) => {
          setActiveSection(sec);
          setActiveToolId(null);
        }}
        onSelectTool={(t) => openTool(t)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <AppHeader
          activeSection={activeSection}
          activeTool={activeTool}
          theme={settings.theme}
          onBack={() => setActiveToolId(null)}
          onCycleTheme={cycleTheme}
          onOpenCommandPalette={() => setPaletteOpen(true)}
        />

        <main
          ref={mainRef}
          className="flex-1 overflow-y-auto px-5 py-5 pb-24 md:px-6 md:py-6 md:pb-6"
        >
          {activeTool === null && activeSection === "settings" && (
            <SettingsPanel
              settings={settings}
              onUpdateSettings={setSettings}
            />
          )}

          {activeTool === null && activeSection !== "settings" && (
            <HomeGrid
              activeSection={activeSection}
              recentTools={recentTools}
              pinnedTools={pinnedTools}
              visibleTools={visibleTools}
              stagedFiles={stagedFiles}
              suggestedTools={suggestedTools}
              history={history}
              supportsRevealInFolder={capabilities.supportsRevealInFolder}
              onSelectTool={(t) => openTool(t)}
              onTogglePin={togglePin}
              onPickAnyFile={() => void pickAnyFile()}
              onRouteStagedToTool={(t) => {
                const paths = stagedFiles.map((f) => f.path);
                clearStaged();
                openTool(t, false);
                void addPaths(paths, t);
              }}
              onClearStaged={clearStaged}
              onPreviewOutput={setPreviewArtifact}
              onOpenOutput={(p) => void openOutputFile(p)}
              onRevealOutput={(p) => void revealInFolder(p)}
              onClearHistory={clearHistory}
            />
          )}

          {activeTool && (
            <ToolWorkspace
              tool={activeTool}
              files={files}
              inspectErrors={inspectErrors}
              options={options}
              outputDir={outputDir}
              isDragging={isDragging}
              jobEvent={jobEvent}
              capabilities={capabilities}
              canRun={canRun}
              hasEncryptedPdf={hasEncryptedPdf}
              onBrowse={() => void handleBrowse()}
              onAddFolder={() => void handleAddFolder()}
              onDismissErrors={() => setInspectErrors([])}
              onMoveFile={(idx, dir) => {
                setFiles((prev) => {
                  const next = [...prev];
                  const swap = idx + dir;
                  if (swap < 0 || swap >= next.length) return prev;
                  [next[idx], next[swap]] = [next[swap], next[idx]];
                  return next;
                });
              }}
              onRemoveFile={(idx) =>
                setFiles((prev) => prev.filter((_, i) => i !== idx))
              }
              onClearFiles={() => {
                if (files.length > 1) {
                  setConfirmClearOpen(true);
                } else {
                  setFiles([]);
                  setInspectErrors([]);
                }
              }}
              onChangeOptions={setOptions}
              onChooseOutputDir={async () => {
                const dir = await pickFolder();
                if (dir) setOutputDir(dir);
              }}
              onResetOutputDir={() => setOutputDir(null)}
              onCancelJob={(id) => void cancelJob(id)}
              onPreviewOutput={setPreviewArtifact}
              onRevealOutput={(p) => void revealInFolder(p)}
              onOpenOutput={(p) => void openOutputFile(p)}
              onDismissJob={() => setJobEvent(null)}
              onRun={() => void handleRun()}
            />
          )}
        </main>
      </div>

      <CommandPalette
        open={paletteOpen}
        tools={platformTools}
        recentTools={recentTools}
        onClose={() => setPaletteOpen(false)}
        onSelectTool={(t) => openTool(t)}
        onSelectSection={(sec) => {
          setActiveSection(sec);
          setActiveToolId(null);
        }}
        onCycleTheme={cycleTheme}
      />

      <OutputPreviewModal
        artifact={previewArtifact}
        supportsRevealInFolder={capabilities.supportsRevealInFolder}
        onClose={() => setPreviewArtifact(null)}
        onOpen={(p) => void openOutputFile(p)}
        onReveal={(p) => void revealInFolder(p)}
      />

      <ConfirmationDialog
        open={confirmClearOpen}
        title="Clear queued files?"
        description={`Remove all ${files.length} files from the current queue? Your original files on disk will not be affected.`}
        confirmLabel="Clear queue"
        destructive
        onConfirm={() => {
          setFiles([]);
          setInspectErrors([]);
          setConfirmClearOpen(false);
        }}
        onCancel={() => setConfirmClearOpen(false)}
      />

      <FirstRunEulaGate />
      <FileImportOverlay />
    </div>
  );
}

export default App;
