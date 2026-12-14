import type { Quad, ScanFilter, ScanPageSize } from "./scannerMath";

export interface SavedScanPage {
  dataUrl: string;
  quad: Quad;
  rotateDeg: number;
  filter: ScanFilter;
  brightness: number;
  contrast: number;
}

export interface SavedScanDoc {
  id: string;
  name: string;
  folder: string;
  pageSize: ScanPageSize;
  updatedAt: string;
  pages: SavedScanPage[];
}

export const DEFAULT_SCAN_FOLDERS = ["General", "Receipts", "IDs & Docs", "Notes"];

const DB_NAME = "forma-scanner-library";
const STORE_NAME = "scans";
const DB_VERSION = 1;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Could not open local scan library."));
  });
}

export async function listSavedScans(): Promise<SavedScanDoc[]> {
  if (typeof indexedDB === "undefined") return [];
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => {
      const rows = (req.result as SavedScanDoc[]).sort((a, b) =>
        b.updatedAt.localeCompare(a.updatedAt)
      );
      resolve(rows);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function saveScanDoc(doc: SavedScanDoc): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).put(doc);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteScanDoc(id: string): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export function serializeBackup(docs: SavedScanDoc[]): Uint8Array {
  const payload = JSON.stringify({ app: "forma-scanner", version: 1, docs }, null, 2);
  return new TextEncoder().encode(payload);
}

export function parseBackupJson(raw: string): SavedScanDoc[] {
  const parsed = JSON.parse(raw) as { app?: string; docs?: unknown };
  if (parsed?.app !== "forma-scanner" || !Array.isArray(parsed.docs)) {
    throw new Error("Invalid Forma Scanner backup file.");
  }
  return parsed.docs.filter(
    (d): d is SavedScanDoc =>
      Boolean(d && typeof d === "object" && "id" in d && "name" in d && "pages" in d)
  );
}

export function imgToJpegDataUrl(img: HTMLImageElement, maxDim = 1400): string {
  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(img.naturalWidth * scale));
  c.height = Math.max(1, Math.round(img.naturalHeight * scale));
  c.getContext("2d")?.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.85);
}

export function loadDataUrlImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not decode saved scan image."));
    img.src = dataUrl;
  });
}
