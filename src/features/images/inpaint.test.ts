import { describe, expect, it } from "vitest";
import { inpaintStrokes } from "./inpaint";

describe("Offline brush inpainting engine", () => {
  it("erases a bright stamp in the center of a solid background", () => {
    const w = 32;
    const h = 32;
    const data = new Uint8ClampedArray(w * h * 4);
    // Fill solid blue sky (40, 120, 220)
    for (let i = 0; i < w * h; i++) {
      data[i * 4] = 40;
      data[i * 4 + 1] = 120;
      data[i * 4 + 2] = 220;
      data[i * 4 + 3] = 255;
    }
    // Draw a bright red stamp at center (16, 16)
    for (let y = 14; y <= 18; y++) {
      for (let x = 14; x <= 18; x++) {
        const p = (y * w + x) * 4;
        data[p] = 255;
        data[p + 1] = 0;
        data[p + 2] = 0;
      }
    }

    inpaintStrokes(data, w, h, [{ points: [{ x: 0.5, y: 0.5 }], radius: 0.12 }]);

    const center = (16 * w + 16) * 4;
    expect(data[center]).toBeLessThan(55);
    expect(data[center + 1]).toBeGreaterThan(105);
    expect(data[center + 2]).toBeGreaterThan(205);
  });
});

