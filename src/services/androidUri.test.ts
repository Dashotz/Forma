import { afterEach, describe, expect, it } from "vitest";
import {
  formatFriendlyFileError,
  resolveAndroidPath,
  resolveAndroidPaths,
} from "./tauri";

describe("Android content:// URI resolution, 1 GB limit, and friendly errors", () => {
  afterEach(() => {
    delete (globalThis as unknown as { window?: unknown }).window;
  });

  it("resolves Android Downloads, MediaStore, and Google Drive content:// URIs cleanly", () => {
    const resolvedMap: Record<string, string> = {
      "content://com.android.externalstorage.documents/document/primary%3ADownload%2F1796119385.pdf":
        "/data/user/0/com.forma.converter/cache/forma-picked/1/1796119385.pdf",
      "content://com.android.providers.media.documents/document/document%3A690":
        "/data/user/0/com.forma.converter/cache/forma-picked/2/document_690.pdf",
      "content://com.google.android.apps.docs.storage/document/acc%3D1%3Bdoc%3Dencoded%3Dxyz":
        "/data/user/0/com.forma.converter/cache/forma-picked/3/Quarterly_Report.docx",
    };

    (globalThis as unknown as { window: unknown }).window = {
      FormaAndroidPdf: {
        resolveContentUri: (u: string) => resolvedMap[u] ?? "ERROR:Not found",
        getPageCount: () => 1,
        renderPageBase64: () => "",
      },
    };

    const inputs = Object.keys(resolvedMap);
    const out = resolveAndroidPaths(inputs);
    expect(out[0]).toBe(resolvedMap[inputs[0]]);
    expect(out[1]).toBe(resolvedMap[inputs[1]]);
    expect(out[2]).toBe(resolvedMap[inputs[2]]);
  });

  it("never leaks raw content:// URIs on >1 GB files or unreadable cloud files", () => {
    (globalThis as unknown as { window: unknown }).window = {
      FormaAndroidPdf: {
        resolveContentUri: (u: string) =>
          u.includes("big")
            ? "ERROR:File size must be 1 GB or less (selected file is 1420 MB)."
            : u, // simulate legacy raw fallback
        getPageCount: () => 0,
        renderPageBase64: () => "",
      },
    };

    const bigRes = resolveAndroidPath(
      "content://com.android.providers.media.documents/document/big%3A999"
    );
    const bigErr = formatFriendlyFileError(bigRes);
    expect(bigErr).toContain("File size must be 1 GB or less");
    expect(bigErr).not.toContain("content://");

    const cloudRes = resolveAndroidPath(
      "content://com.google.android.apps.docs.storage/document/offline_only"
    );
    const cloudErr = formatFriendlyFileError(cloudRes);
    expect(cloudErr).toContain("1 GB or less");
    expect(cloudErr).not.toContain("content://");
  });

  it("leaves desktop Windows paths across all tool extensions untouched", () => {
    const desktopPaths = [
      "C:\\Users\\Demo\\report.pdf",
      "C:\\Users\\Demo\\sheet.xlsx",
      "C:\\Users\\Demo\\slides.pptx",
      "C:\\Users\\Demo\\anim.gif",
      "C:\\Users\\Demo\\clip.mp4",
      "C:\\Users\\Demo\\track.mp3",
      "C:\\Users\\Demo\\archive.zip",
      "C:\\Users\\Demo\\secret.fenc",
    ];
    expect(resolveAndroidPaths(desktopPaths)).toEqual(desktopPaths);
  });
});

