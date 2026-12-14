import { saveCapturedMedia } from "../../services/tauri";
import {
  applyScanFilter,
  buildMultiPagePdf,
  type Quad,
  type ScanFilter,
  type ScanPageSize,
  warpPerspective,
} from "./scannerMath";

export interface ScannedPage {
  id: string;
  srcUrl: string;
  img: HTMLImageElement;
  quad: Quad;
  rotateDeg: number;
  filter: ScanFilter;
  brightness: number;
  contrast: number;
  thumbUrl: string;
}

export function renderPageCanvas(page: ScannedPage, maxDim: number): HTMLCanvasElement {
  const warped = warpPerspective(page.img, page.quad, page.rotateDeg, maxDim);
  applyScanFilter(warped, page.filter, page.brightness, page.contrast);
  return warped;
}

export function loadImageFile(file: File): Promise<{ url: string; img: HTMLImageElement }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => resolve({ url, img });
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(`Could not read ${file.name}`));
    };
    img.src = url;
  });
}

async function saveOutputBytes(bytes: Uint8Array, ext: string, stem: string): Promise<string> {
  const cleanStem = stem.trim().replace(/[<>:"/\\|?*]+/g, "_") || "Forma_Scan";
  try {
    const art = await saveCapturedMedia(bytes, ext, cleanStem, null);
    return `Saved ${art.name} (${(art.sizeBytes / 1024).toFixed(0)} KB)`;
  } catch {
    const blob = new Blob([new Uint8Array(bytes)], {
      type: ext === "pdf" ? "application/pdf" : "image/jpeg",
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${cleanStem}.${ext}`;
    a.click();
    return `Downloaded ${cleanStem}.${ext}`;
  }
}

export async function exportScannedPagesToPdf(
  pages: ScannedPage[],
  pageSize: ScanPageSize,
  docName: string,
  onProgress: (msg: string) => void
): Promise<string> {
  const jpegPages: Array<{ jpeg: Uint8Array; width: number; height: number }> = [];
  for (let i = 0; i < pages.length; i++) {
    onProgress(`Enhancing page ${i + 1} of ${pages.length}...`);
    const canvas = renderPageCanvas(pages[i], 1800);
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/jpeg", 0.88));
    if (!blob) throw new Error("Failed to encode scanned page.");
    jpegPages.push({
      jpeg: new Uint8Array(await blob.arrayBuffer()),
      width: canvas.width,
      height: canvas.height,
    });
  }
  const pdfBytes = buildMultiPagePdf(jpegPages, pageSize);
  return saveOutputBytes(pdfBytes, "pdf", docName);
}

export async function exportScannedPageToJpeg(
  page: ScannedPage,
  pageNumber: number,
  docName: string
): Promise<string> {
  const canvas = renderPageCanvas(page, 2000);
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/jpeg", 0.92));
  if (!blob) throw new Error("JPEG encoding failed.");
  return saveOutputBytes(new Uint8Array(await blob.arrayBuffer()), "jpg", `${docName}_p${pageNumber}`);
}

import {
  imgToJpegDataUrl,
  loadDataUrlImage,
  saveScanDoc,
  type SavedScanDoc,
} from "./scannerLibrary";

export async function savePagesToScanLibrary(
  pages: ScannedPage[],
  docName: string,
  folder: string,
  pageSize: ScanPageSize
): Promise<void> {
  await saveScanDoc({
    id: `scan_${Date.now()}`,
    name: docName.trim() || "Untitled Scan",
    folder,
    pageSize,
    updatedAt: new Date().toISOString(),
    pages: pages.map((p) => ({
      dataUrl: imgToJpegDataUrl(p.img, 1400),
      quad: p.quad,
      rotateDeg: p.rotateDeg,
      filter: p.filter,
      brightness: p.brightness,
      contrast: p.contrast,
    })),
  });
}

export async function hydrateSavedScanDoc(doc: SavedScanDoc): Promise<ScannedPage[]> {
  const loaded: ScannedPage[] = [];
  for (const sp of doc.pages) {
    const img = await loadDataUrlImage(sp.dataUrl);
    const pg: ScannedPage = {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      srcUrl: sp.dataUrl,
      img,
      quad: sp.quad,
      rotateDeg: sp.rotateDeg,
      filter: sp.filter,
      brightness: sp.brightness,
      contrast: sp.contrast,
      thumbUrl: sp.dataUrl,
    };
    pg.thumbUrl = renderPageCanvas(pg, 220).toDataURL("image/jpeg", 0.7);
    loaded.push(pg);
  }
  return loaded;
}
