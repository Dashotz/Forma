export interface Point2D {
  x: number; // normalized 0..1
  y: number; // normalized 0..1
}

export type ScanFilter = "document" | "clear" | "bw" | "grayscale" | "original";
export type ScanPageSize = "a4" | "letter" | "legal" | "fit";

export type Quad = [Point2D, Point2D, Point2D, Point2D]; // TL, TR, BR, BL

export const DEFAULT_QUAD: Quad = [
  { x: 0.06, y: 0.06 },
  { x: 0.94, y: 0.06 },
  { x: 0.94, y: 0.94 },
  { x: 0.06, y: 0.94 },
];

export const FULL_QUAD: Quad = [
  { x: 0, y: 0 },
  { x: 1, y: 0 },
  { x: 1, y: 1 },
  { x: 0, y: 1 },
];

/**
 * Lightweight automatic paper edge detector.
 * Scans a downscaled image for high-contrast paper borders and returns
 * a conservative 4-corner quad (falling back to DEFAULT_QUAD if unclear).
 */
export function detectDocumentCorners(
  img: HTMLImageElement | HTMLCanvasElement
): Quad {
  const w = 160;
  const srcW = "naturalWidth" in img ? img.naturalWidth : img.width;
  const srcH = "naturalHeight" in img ? img.naturalHeight : img.height;
  if (srcW < 20 || srcH < 20) return [...DEFAULT_QUAD] as Quad;

  const h = Math.max(40, Math.round((srcH / srcW) * w));
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  if (!ctx) return [...DEFAULT_QUAD] as Quad;
  ctx.drawImage(img, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);

  // Estimate border background luminance from outer 4px rim
  let rimSum = 0;
  let rimCount = 0;
  const lum = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const v = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
      lum[y * w + x] = v;
      if (x < 4 || x >= w - 4 || y < 4 || y >= h - 4) {
        rimSum += v;
        rimCount++;
      }
    }
  }
  const rimAvg = rimCount > 0 ? rimSum / rimCount : 80;
  const thresh = Math.min(220, Math.max(110, rimAvg + 28));

  // Find extreme bright-document pixels closest to each corner
  let tlScore = Infinity, trScore = Infinity, brScore = Infinity, blScore = Infinity;
  let tl: Point2D | null = null;
  let tr: Point2D | null = null;
  let br: Point2D | null = null;
  let bl: Point2D | null = null;
  let brightCount = 0;

  for (let y = 2; y < h - 2; y++) {
    for (let x = 2; x < w - 2; x++) {
      if (lum[y * w + x] >= thresh) {
        brightCount++;
        const sTL = x + y;
        const sTR = (w - 1 - x) + y;
        const sBR = (w - 1 - x) + (h - 1 - y);
        const sBL = x + (h - 1 - y);
        if (sTL < tlScore) { tlScore = sTL; tl = { x: x / w, y: y / h }; }
        if (sTR < trScore) { trScore = sTR; tr = { x: x / w, y: y / h }; }
        if (sBR < brScore) { brScore = sBR; br = { x: x / w, y: y / h }; }
        if (sBL < blScore) { blScore = sBL; bl = { x: x / w, y: y / h }; }
      }
    }
  }

  const coverage = brightCount / (w * h);
  if (!tl || !tr || !br || !bl || coverage < 0.12 || coverage > 0.94) {
    return [...DEFAULT_QUAD] as Quad;
  }
  return [tl, tr, br, bl];
}

/**
 * Solves 3x3 homography mapping destination rectangle (0..dw, 0..dh)
 * back into source image pixel coordinates for inverse bilinear sampling.
 */
export function solveHomography(
  dstW: number,
  dstH: number,
  srcPts: [Point2D, Point2D, Point2D, Point2D]
): number[] {
  const dstPts: [Point2D, Point2D, Point2D, Point2D] = [
    { x: 0, y: 0 },
    { x: dstW, y: 0 },
    { x: dstW, y: dstH },
    { x: 0, y: dstH },
  ];

  // Build 8x9 augmented matrix for Ah = b
  const a: number[][] = [];
  for (let i = 0; i < 4; i++) {
    const { x: u, y: v } = dstPts[i];
    const { x: sx, y: sy } = srcPts[i];
    a.push([u, v, 1, 0, 0, 0, -u * sx, -v * sx, sx]);
    a.push([0, 0, 0, u, v, 1, -u * sy, -v * sy, sy]);
  }

  // Gaussian elimination with partial pivoting
  for (let col = 0; col < 8; col++) {
    let maxRow = col;
    for (let r = col + 1; r < 8; r++) {
      if (Math.abs(a[r][col]) > Math.abs(a[maxRow][col])) maxRow = r;
    }
    [a[col], a[maxRow]] = [a[maxRow], a[col]];
    const pivot = a[col][col] || 1e-12;
    for (let c = col; c <= 8; c++) a[col][c] /= pivot;
    for (let r = 0; r < 8; r++) {
      if (r === col) continue;
      const factor = a[r][col];
      for (let c = col; c <= 8; c++) a[r][c] -= factor * a[col][c];
    }
  }

  return [a[0][8], a[1][8], a[2][8], a[3][8], a[4][8], a[5][8], a[6][8], a[7][8], 1];
}

/**
 * Flattens a 4-corner perspective quad into a straight rectangular canvas.
 */
export function warpPerspective(
  src: HTMLImageElement | HTMLCanvasElement,
  quad: Quad,
  rotateDeg: number,
  maxDim = 1600
): HTMLCanvasElement {
  const sw = "naturalWidth" in src ? src.naturalWidth : src.width;
  const sh = "naturalHeight" in src ? src.naturalHeight : src.height;

  const srcCanvas = document.createElement("canvas");
  srcCanvas.width = sw;
  srcCanvas.height = sh;
  const sctx = srcCanvas.getContext("2d")!;
  sctx.drawImage(src, 0, 0, sw, sh);
  const srcData = sctx.getImageData(0, 0, sw, sh).data;

  const pts: [Point2D, Point2D, Point2D, Point2D] = [
    { x: quad[0].x * sw, y: quad[0].y * sh },
    { x: quad[1].x * sw, y: quad[1].y * sh },
    { x: quad[2].x * sw, y: quad[2].y * sh },
    { x: quad[3].x * sw, y: quad[3].y * sh },
  ];

  const dist = (p: Point2D, q: Point2D) => Math.hypot(p.x - q.x, p.y - q.y);
  const estW = Math.max(dist(pts[0], pts[1]), dist(pts[3], pts[2]), 32);
  const estH = Math.max(dist(pts[0], pts[3]), dist(pts[1], pts[2]), 32);
  const scale = Math.min(1, maxDim / Math.max(estW, estH));
  const dw = Math.max(16, Math.round(estW * scale));
  const dh = Math.max(16, Math.round(estH * scale));

  const H = solveHomography(dw, dh, pts);
  const out = document.createElement("canvas");
  out.width = dw;
  out.height = dh;
  const octx = out.getContext("2d")!;
  const dstImg = octx.createImageData(dw, dh);
  const dst = dstImg.data;

  for (let y = 0; y < dh; y++) {
    for (let x = 0; x < dw; x++) {
      const denom = H[6] * x + H[7] * y + H[8];
      const sx = (H[0] * x + H[1] * y + H[2]) / denom;
      const sy = (H[3] * x + H[4] * y + H[5]) / denom;
      const x0 = Math.max(0, Math.min(sw - 1, Math.floor(sx)));
      const y0 = Math.max(0, Math.min(sh - 1, Math.floor(sy)));
      const x1 = Math.min(sw - 1, x0 + 1);
      const y1 = Math.min(sh - 1, y0 + 1);
      const fx = Math.max(0, Math.min(1, sx - x0));
      const fy = Math.max(0, Math.min(1, sy - y0));

      const i00 = (y0 * sw + x0) * 4;
      const i10 = (y0 * sw + x1) * 4;
      const i01 = (y1 * sw + x0) * 4;
      const i11 = (y1 * sw + x1) * 4;
      const di = (y * dw + x) * 4;

      for (let ch = 0; ch < 3; ch++) {
        const top = srcData[i00 + ch] * (1 - fx) + srcData[i10 + ch] * fx;
        const bot = srcData[i01 + ch] * (1 - fx) + srcData[i11 + ch] * fx;
        dst[di + ch] = Math.round(top * (1 - fy) + bot * fy);
      }
      dst[di + 3] = 255;
    }
  }
  octx.putImageData(dstImg, 0, 0);

  const rot = ((rotateDeg % 360) + 360) % 360;
  if (rot === 0) return out;

  const swapped = rot === 90 || rot === 270;
  const rCanvas = document.createElement("canvas");
  rCanvas.width = swapped ? dh : dw;
  rCanvas.height = swapped ? dw : dh;
  const rctx = rCanvas.getContext("2d")!;
  rctx.translate(rCanvas.width / 2, rCanvas.height / 2);
  rctx.rotate((rot * Math.PI) / 180);
  rctx.drawImage(out, -dw / 2, -dh / 2);
  return rCanvas;
}

/**
 * Applies Clear Scanner-style shadow removal & document enhancement filters in-place.
 */
export function applyScanFilter(
  canvas: HTMLCanvasElement,
  filter: ScanFilter,
  brightness = 0,
  contrast = 0
): void {
  if (filter === "original" && brightness === 0 && contrast === 0) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;

  // Build integral image of luminance for fast local shadow estimation (document / bw)
  let integral: Float64Array | null = null;
  if (filter === "document" || filter === "bw" || filter === "clear") {
    integral = new Float64Array((w + 1) * (h + 1));
    for (let y = 0; y < h; y++) {
      let rowSum = 0;
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const l = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        rowSum += l;
        integral[(y + 1) * (w + 1) + (x + 1)] = integral[y * (w + 1) + (x + 1)] + rowSum;
      }
    }
  }

  const radius = Math.max(12, Math.round(Math.min(w, h) * 0.035));
  const cFactor = (259 * (contrast + 255)) / (255 * (259 - contrast));
  const clamp = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));

  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - radius);
    const y1 = Math.min(h - 1, y + radius);
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      let r = d[i];
      let g = d[i + 1];
      let b = d[i + 2];
      const l = 0.299 * r + 0.587 * g + 0.114 * b;

      if (integral) {
        const x0 = Math.max(0, x - radius);
        const x1 = Math.min(w - 1, x + radius);
        const area = (x1 - x0 + 1) * (y1 - y0 + 1);
        const stride = w + 1;
        const sum =
          integral[(y1 + 1) * stride + (x1 + 1)] -
          integral[y0 * stride + (x1 + 1)] -
          integral[(y1 + 1) * stride + x0] +
          integral[y0 * stride + x0];
        const localBg = Math.max(40, sum / area);

        if (filter === "bw") {
          const ink = l < localBg * 0.87 - 6 ? 18 : 255;
          r = g = b = ink;
        } else if (filter === "document") {
          const gain = Math.min(2.6, 245 / localBg);
          r = clamp((r * gain - 128) * 1.25 + 128);
          g = clamp((g * gain - 128) * 1.25 + 128);
          b = clamp((b * gain - 128) * 1.25 + 128);
          // Lift near-white paper cleanly to pure white
          if (r > 224 && g > 224 && b > 224) {
            r = g = b = 255;
          }
        } else if (filter === "clear") {
          const gain = Math.min(2.3, 240 / localBg);
          r = clamp((r * gain - 128) * 1.18 + 134);
          g = clamp((g * gain - 128) * 1.18 + 134);
          b = clamp((b * gain - 128) * 1.18 + 134);
        }
      } else if (filter === "grayscale") {
        const gv = clamp((l - 128) * 1.15 + 128);
        r = g = b = gv;
      }

      if (brightness !== 0 || contrast !== 0) {
        r = clamp(cFactor * (r + brightness - 128) + 128);
        g = clamp(cFactor * (g + brightness - 128) + 128);
        b = clamp(cFactor * (b + brightness - 128) + 128);
      }

      d[i] = r;
      d[i + 1] = g;
      d[i + 2] = b;
    }
  }
  ctx.putImageData(img, 0, 0);
}

/**
 * Pure-TS spec-compliant multi-page JPEG PDF builder (A4, Letter, Legal, or Fit).
 */
export function buildMultiPagePdf(
  pages: Array<{ jpeg: Uint8Array; width: number; height: number }>,
  pageSize: ScanPageSize
): Uint8Array {
  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [];
  let offset = 0;
  const offsets: number[] = [0];

  const pushBytes = (bytes: Uint8Array) => {
    chunks.push(bytes);
    offset += bytes.length;
  };
  const pushStr = (s: string) => pushBytes(enc.encode(s));

  pushStr("%PDF-1.4\n%\xFF\xFF\xFF\xFF\n");

  const startObj = (num: number) => {
    offsets[num] = offset;
    pushStr(`${num} 0 obj\n`);
  };

  // Obj 1 = Catalog, Obj 2 = Pages, then per page: Image(3+3i), Content(4+3i), Page(5+3i)
  const pageIds = pages.map((_, i) => 5 + i * 3);

  startObj(1);
  pushStr("<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

  startObj(2);
  pushStr(`<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pages.length} >>\nendobj\n`);

  pages.forEach((pg, i) => {
    const imgId = 3 + i * 3;
    const contentId = 4 + i * 3;
    const pageId = 5 + i * 3;

    let pw: number;
    let ph: number;
    if (pageSize === "a4") {
      pw = 595.28; ph = 841.89;
    } else if (pageSize === "letter") {
      pw = 612; ph = 792;
    } else if (pageSize === "legal") {
      pw = 612; ph = 1008;
    } else {
      pw = pg.width * 0.75; ph = pg.height * 0.75;
    }
    // Auto-orient fixed page sizes to match landscape scans
    if (pageSize !== "fit" && pg.width > pg.height) {
      [pw, ph] = [ph, pw];
    }

    const margin = pageSize === "fit" ? 0 : 18;
    const availW = pw - margin * 2;
    const availH = ph - margin * 2;
    const scale = Math.min(availW / pg.width, availH / pg.height);
    const drawW = pg.width * scale;
    const drawH = pg.height * scale;
    const dx = (pw - drawW) / 2;
    const dy = (ph - drawH) / 2;

    startObj(imgId);
    pushStr(
      `<< /Type /XObject /Subtype /Image /Width ${pg.width} /Height ${pg.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${pg.jpeg.length} >>\nstream\n`
    );
    pushBytes(pg.jpeg);
    pushStr("\nendstream\nendobj\n");

    const streamStr = `q\n${drawW.toFixed(2)} 0 0 ${drawH.toFixed(2)} ${dx.toFixed(2)} ${dy.toFixed(2)} cm\n/Im0 Do\nQ\n`;
    startObj(contentId);
    pushStr(`<< /Length ${streamStr.length} >>\nstream\n${streamStr}endstream\nendobj\n`);

    startObj(pageId);
    pushStr(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw.toFixed(2)} ${ph.toFixed(2)}] /Resources << /XObject << /Im0 ${imgId} 0 R >> >> /Contents ${contentId} 0 R >>\nendobj\n`
    );
  });

  const xrefPos = offset;
  const totalObjs = 2 + pages.length * 3;
  pushStr(`xref\n0 ${totalObjs + 1}\n0000000000 65535 f \n`);
  for (let i = 1; i <= totalObjs; i++) {
    pushStr(`${String(offsets[i]).padStart(10, "0")} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size ${totalObjs + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`);

  const totalLen = chunks.reduce((s, c) => s + c.length, 0);
  const out = new Uint8Array(totalLen);
  let pos = 0;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.length;
  }
  return out;
}

