import { useCallback, useMemo, useState } from "react";
import { suggestToolsForFiles } from "../features/workspace/fileMatching";
import { inspectFiles, pickFiles } from "../services/tauri";
import type { FileInfo, ToolId } from "../types/forma";

export function useUniversalDrop(supportedTools: ToolId[]) {
  const [stagedFiles, setStagedFiles] = useState<FileInfo[]>([]);

  const stagePaths = useCallback(async (paths: string[]) => {
    if (paths.length === 0) return;
    const results = await inspectFiles(paths);
    const valid = results.flatMap((r) => (r.Ok ? [r.Ok] : []));
    if (valid.length > 0) {
      setStagedFiles(valid);
    }
  }, []);

  const pickAnyFile = useCallback(async () => {
    const picked = await pickFiles([], true);
    await stagePaths(picked);
  }, [stagePaths]);

  const clearStaged = useCallback(() => setStagedFiles([]), []);

  const suggestedTools = useMemo(
    () => suggestToolsForFiles(stagedFiles, supportedTools),
    [stagedFiles, supportedTools]
  );

  return {
    stagedFiles,
    suggestedTools,
    stagePaths,
    pickAnyFile,
    clearStaged,
  };
}

