import { FolderOpen, RotateCcw } from "lucide-react";
import { FileHasherPanel } from "../features/files/FileHasherPanel";
import { FileInspectorPanel } from "../features/files/FileInspectorPanel";
import { FilesOptions } from "../features/files/FilesOptions";
import { ImageEditLivePreview } from "../features/images/ImageEditLivePreview";
import { ImageEditOptions } from "../features/images/ImageEditOptions";
import { ImageOptions } from "../features/images/ImageOptions";
import { MediaOptions } from "../features/media/MediaOptions";
import { OfficeOptions } from "../features/office/OfficeOptions";
import { PdfCoreOptions } from "../features/pdf/PdfCoreOptions";
import { PdfLivePreview } from "../features/pdf/PdfLivePreview";
import { PdfPageOrganizer } from "../features/pdf/PdfPageOrganizer";
import { PdfSecurityOptions } from "../features/pdf/PdfSecurityOptions";
import { PdfUtilityOptions } from "../features/pdf/PdfUtilityOptions";
import type { FileInfo, JobOptions, ToolId } from "../types/forma";

interface ConversionOptionsProps {
  tool: ToolId;
  files?: FileInfo[];
  options: JobOptions;
  outputDir: string | null;
  hasAlphaInput: boolean;
  primaryFile?: FileInfo | null;
  onChangeOptions: (next: JobOptions) => void;
  onChooseOutputDir: () => void;
  onResetOutputDir: () => void;
}

export function ConversionOptions({
  tool,
  files = [],
  options,
  outputDir,
  hasAlphaInput,
  primaryFile,
  onChangeOptions,
  onChooseOutputDir,
  onResetOutputDir,
}: ConversionOptionsProps) {
  const update = (patch: Partial<JobOptions>) =>
    onChangeOptions({ ...options, ...patch });

  const pillClass = (active: boolean) =>
    `px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors duration-150 ${
      active
        ? "border-indigo-500 bg-indigo-50 text-indigo-700 dark:border-indigo-400/70 dark:bg-indigo-500/15 dark:text-indigo-300"
        : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
    }`;

  return (
    <div className="rounded-lg border border-zinc-200/90 bg-white p-4 space-y-4 dark:border-zinc-800 dark:bg-zinc-900/60">
      <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
        Options
      </div>

      <ImageOptions
        tool={tool}
        files={files}
        options={options}
        hasAlphaInput={hasAlphaInput}
        primaryFile={primaryFile}
        pillClass={pillClass}
        update={update}
      />
      {tool === "image-edit" && (
        <>
          <ImageEditLivePreview primaryFile={primaryFile} options={options} />
          <ImageEditOptions
            options={options}
            pillClass={pillClass}
            update={update}
          />
        </>
      )}
      {(tool === "pdf-watermark" ||
        tool === "pdf-page-numbers" ||
        tool === "pdf-rotate") && (
        <PdfLivePreview
          tool={tool}
          primaryFile={primaryFile}
          options={options}
        />
      )}
      <PdfCoreOptions
        tool={tool}
        options={options}
        pageCount={primaryFile?.pageCount}
        pillClass={pillClass}
        update={update}
      />
      {tool === "pdf-organize" && (
        <PdfPageOrganizer
          primaryFile={primaryFile}
          instructions={options.pageInstructions ?? []}
          onChange={(next) => update({ pageInstructions: next })}
        />
      )}
      <PdfUtilityOptions
        tool={tool}
        options={options}
        pageCount={primaryFile?.pageCount}
        pillClass={pillClass}
        update={update}
      />
      <PdfSecurityOptions tool={tool} options={options} update={update} />
      <OfficeOptions
        tool={tool}
        fileCount={files.length}
        options={options}
        pillClass={pillClass}
        update={update}
      />
      <MediaOptions
        tool={tool}
        options={options}
        outputDir={outputDir}
        primaryFile={primaryFile}
        pillClass={pillClass}
        update={update}
      />
      <FilesOptions
        tool={tool}
        options={options}
        primaryFile={primaryFile}
        pillClass={pillClass}
        update={update}
      />
      {tool === "file-hasher" && <FileHasherPanel primaryFile={primaryFile} />}
      {tool === "file-inspector" && (
        <FileInspectorPanel primaryFile={primaryFile} />
      )}

      {/* Output destination folder */}
      <div className="border-t border-zinc-200/80 pt-3.5 dark:border-zinc-800">
        <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
          Destination folder
        </label>
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1 truncate rounded-md border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
            {outputDir ?? "Same folder as source file (never overwrites)"}
          </div>
          <button
            type="button"
            onClick={onChooseOutputDir}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-700 transition-colors duration-150 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            <FolderOpen className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span>Choose</span>
          </button>
          {outputDir && (
            <button
              type="button"
              onClick={onResetOutputDir}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-zinc-200 bg-white text-zinc-500 transition-colors duration-150 hover:bg-zinc-100 hover:text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800"
              title="Reset to source folder"
              aria-label="Reset destination folder"
            >
              <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
