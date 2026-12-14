export interface BrushStroke {
  points: Array<{ x: number; y: number }>; // normalized 0..1
  radius: number; // normalized fraction of max(w, h)
}

/**
 * Fast offline harmonic diffusion inpainting.
 * Paints strokes into a binary mask, initializes masked pixels inward from
 * the unmasked boundary, then smooths with iterative 8-neighbor diffusion.
 */
export function inpaintStrokes(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  strokes: BrushStroke[]
): void {
  if (strokes.length === 0 || width < 4 || height < 4) return;

  const total = width * height;
  const mask = new Uint8Array(total);
  const maxDim = Math.max(width, height);

  let minX = width, maxX = 0, minY = height, maxY = 0;
  let maskedCount = 0;

  const paintCircle = (cx: number, cy: number, r: number) => {
    const r2 = r * r;
    const x0 = Math.max(1, Math.floor(cx - r));
    const x1 = Math.min(width - 2, Math.ceil(cx + r));
    const y0 = Math.max(1, Math.floor(cy - r));
    const y1 = Math.min(height - 2, Math.ceil(cy + r));
    for (let y = y0; y <= y1; y++) {
      const dy = y - cy;
      for (let x = x0; x <= x1; x++) {
        const dx = x - cx;
        if (dx * dx + dy * dy <= r2) {
          const idx = y * width + x;
          if (mask[idx] === 0) {
            mask[idx] = 1;
            maskedCount++;
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }
    }
  };

  for (const stroke of strokes) {
    const r = Math.max(2, stroke.radius * maxDim);
    const pts = stroke.points;
    for (let i = 0; i < pts.length; i++) {
      const x1 = pts[i].x * width;
      const y1 = pts[i].y * height;
      paintCircle(x1, y1, r);
      if (i > 0) {
        const x0 = pts[i - 1].x * width;
        const y0 = pts[i - 1].y * height;
        const dist = Math.hypot(x1 - x0, y1 - y0);
        const steps = Math.max(1, Math.ceil(dist / Math.max(1, r * 0.45)));
        for (let s = 1; s < steps; s++) {
          const t = s / steps;
          paintCircle(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, r);
        }
      }
    }
  }

  if (maskedCount === 0) return;

  // Phase 1: Onion-peel inward fill from unmasked boundary pixels
  const known = new Uint8Array(total);
  for (let i = 0; i < total; i++) known[i] = mask[i] === 0 ? 1 : 0;

  let remaining = maskedCount;
  const maxPasses = Math.min(200, Math.max(maxX - minX, maxY - minY) + 4);
  for (let pass = 0; pass < maxPasses && remaining > 0; pass++) {
    const filled: number[] = [];
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const idx = y * width + x;
        if (known[idx] === 1) continue;
        let sr = 0, sg = 0, sb = 0, cnt = 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue;
            const nIdx = (y + dy) * width + (x + dx);
            if (known[nIdx] === 1) {
              const p = nIdx * 4;
              sr += data[p];
              sg += data[p + 1];
              sb += data[p + 2];
              cnt++;
            }
          }
        }
        if (cnt > 0) {
          const p = idx * 4;
          data[p] = Math.round(sr / cnt);
          data[p + 1] = Math.round(sg / cnt);
          data[p + 2] = Math.round(sb / cnt);
          data[p + 3] = 255;
          filled.push(idx);
        }
      }
    }
    if (filled.length === 0) break;
    for (const idx of filled) known[idx] = 1;
    remaining -= filled.length;
  }

  // Phase 2: 14-pass harmonic relaxation to eliminate seam lines
  for (let iter = 0; iter < 14; iter++) {
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const idx = y * width + x;
        if (mask[idx] === 0) continue;
        const p = idx * 4;
        const l = (idx - 1) * 4;
        const r = (idx + 1) * 4;
        const u = (idx - width) * 4;
        const d = (idx + width) * 4;
        data[p] = (data[l] + data[r] + data[u] + data[d]) >> 2;
        data[p + 1] = (data[l + 1] + data[r + 1] + data[u + 1] + data[d + 1]) >> 2;
        data[p + 2] = (data[l + 2] + data[r + 2] + data[u + 2] + data[d + 2]) >> 2;
      }
    }
  }
}

