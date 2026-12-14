import { AlertCircle, Play, X } from "lucide-react";
import { ConversionOptions } from "../../components/ConversionOptions";
import { ConversionStatus } from "../../components/ConversionStatus";
import { ErrorBoundary } from "../../components/ErrorBoundary";
import { FileDropzone } from "../../components/FileDropzone";
import { FileList } from "../../components/FileList";
import { DeveloperWorkspace } from "../developer/DeveloperWorkspace";
import { MobileVideoStudio } from "../media/MobileVideoStudio";
import { MobilePdfToImages } from "../pdf/MobilePdfToImages";
import type {
  FileInfo,
  JobEvent,
  JobOptions,
  OutputArtifact,
  PlatformCapabilities,
  ToolDefinition,
} from "../../types/forma";

interface ToolWorkspaceProps {
  tool: ToolDefinition;
  files: FileInfo[];
  inspectErrors: string[];
  options: JobOptions;
  outputDir: string | null;
  isDragging: boolean;
  jobEvent: JobEvent | null;
  capabilities: PlatformCapabilities;
  canRun: boolean;
  hasEncryptedPdf: boolean;
  onBrowse: () => void;
  onAddFolder: () => void;
  onDismissErrors: () => void;
  onMoveFile: (index: number, direction: -1 | 1) => void;
  onRemoveFile: (index: number) => void;
  onClearFiles: () => void;
  onChangeOptions: (next: JobOptions) => void;
  onChooseOutputDir: () => void;
  onResetOutputDir: () => void;
  onCancelJob: (jobId: string) => void;
  onPreviewOutput: (artifact: OutputArtifact) => void;
  onRevealOutput: (path: string) => void;
  onOpenOutput: (path: string) => void;
  onDismissJob: () => void;
  onRun: () => void;
}

export function ToolWorkspace({
  tool,
  files,
  inspectErrors,
  options,
  outputDir,
  isDragging,
  jobEvent,
  capabilities,
  canRun,
  hasEncryptedPdf,
  onBrowse,
  onAddFolder,
  onDismissErrors,
  onMoveFile,
  onRemoveFile,
  onClearFiles,
  onChangeOptions,
  onChooseOutputDir,
  onResetOutputDir,
  onCancelJob,
  onPreviewOutput,
  onRevealOutput,
  onOpenOutput,
  onDismissJob,
  onRun,
}: ToolWorkspaceProps) {
  if (tool.clientOnly) {
    return (
      <div className="mx-auto max-w-5xl">
        <ErrorBoundary resetKey={tool.id}>
          <DeveloperWorkspace tool={tool.id} />
        </ErrorBoundary>
      </div>
    );
  }

  if (capabilities.isMobile && tool.id === "pdf-to-images") {
    return (
      <ErrorBoundary resetKey={tool.id}>
        <MobilePdfToImages outputDir={outputDir} />
      </ErrorBoundary>
    );
  }

  if (
    capabilities.isMobile &&
    (tool.id === "video-edit" ||
      tool.id === "video-frames" ||
      tool.id === "video-extract-audio")
  ) {
    return (
      <ErrorBoundary resetKey={tool.id}>
        <MobileVideoStudio tool={tool.id} outputDir={outputDir} />
      </ErrorBoundary>
    );
  }

  const isVisualTool =
    tool.id === "pdf-organize" || tool.id === "image-resize";
  const needsFiles = tool.minFiles > 0;
  const isInspectOnly =
    tool.id === "media-capture" ||
    tool.id === "file-hasher" ||
    tool.id === "file-inspector";

  return (
    <ErrorBoundary resetKey={tool.id}>
    <div
      className={`mx-auto space-y-4 ${isVisualTool ? "max-w-5xl" : "max-w-4xl"}`}
    >
      {needsFiles && (
        <FileDropzone
          tool={tool}
          isDragging={isDragging}
          compact={files.length > 0}
          isMobile={capabilities.isMobile}
          onBrowse={onBrowse}
          onAddFolder={onAddFolder}
        />
      )}

      {inspectErrors.length > 0 && (
        <div className="rounded-lg border border-red-200 bg-red-50/70 p-3 dark:border-red-500/30 dark:bg-red-500/10">
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-1">
              {inspectErrors.map((err, i) => (
                <div
                  key={i}
                  className="flex items-start gap-2 text-xs text-red-700 dark:text-red-300"
                >
                  <AlertCircle
                    className="h-3.5 w-3.5 mt-0.5 shrink-0"
                    strokeWidth={1.75}
                  />
                  <span>{err}</span>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={onDismissErrors}
              className="rounded p-0.5 text-red-500 hover:bg-red-100 hover:text-red-700 dark:text-red-400 dark:hover:bg-red-500/20"
              aria-label="Dismiss errors"
            >
              <X className="h-3.5 w-3.5" strokeWidth={1.75} />
            </button>
          </div>
        </div>
      )}

      <FileList
        files={files}
        canReorder={tool.allowMultiple}
        onMove={onMoveFile}
        onRemove={onRemoveFile}
        onClear={onClearFiles}
      />

      {(files.length > 0 || !needsFiles) && (
        <ConversionOptions
          tool={tool.id}
          files={files}
          options={options}
          outputDir={outputDir}
          hasAlphaInput={files.some((f) => f.hasAlpha)}
          primaryFile={files[0] ?? null}
          onChangeOptions={onChangeOptions}
          onChooseOutputDir={onChooseOutputDir}
          onResetOutputDir={onResetOutputDir}
        />
      )}

      <ConversionStatus
        event={jobEvent}
        supportsRevealInFolder={capabilities.supportsRevealInFolder}
        onCancel={onCancelJob}
        onPreview={onPreviewOutput}
        onReveal={onRevealOutput}
        onOpen={onOpenOutput}
        onDismiss={onDismissJob}
      />

      {/* Persistent action bar */}
      {!isInspectOnly && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            {files.length < tool.minFiles
              ? `Add at least ${tool.minFiles} ${
                  tool.minFiles === 1 ? "file" : "files"
                } to continue.`
              : hasEncryptedPdf
                ? "Remove password-protected PDFs before running."
                : "Source files are never modified."}
          </p>

          <button
            type="button"
            disabled={!canRun}
            onClick={onRun}
            className="inline-flex min-h-10 sm:min-h-9 w-full sm:w-auto items-center justify-center gap-2 rounded-md bg-indigo-600 px-4 text-xs font-semibold text-white shadow-xs transition-all duration-150 hover:bg-indigo-500 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            <span>{tool.actionLabel}</span>
          </button>
        </div>
      )}
    </div>
    </ErrorBoundary>
  );
}

