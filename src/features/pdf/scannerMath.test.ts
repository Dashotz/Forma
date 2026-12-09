import { describe, expect, it } from "vitest";
import { buildMultiPagePdf, solveHomography } from "./scannerMath";

describe("Document Scanner math & PDF builder", () => {
  it("solves identity homography accurately", () => {
    const H = solveHomography(200, 300, [
      { x: 0, y: 0 },
      { x: 200, y: 0 },
      { x: 200, y: 300 },
      { x: 0, y: 300 },
    ]);
    // Map center point (100, 150)
    const denom = H[6] * 100 + H[7] * 150 + H[8];
    const sx = (H[0] * 100 + H[1] * 150 + H[2]) / denom;
    const sy = (H[3] * 100 + H[4] * 150 + H[5]) / denom;
    expect(sx).toBeCloseTo(100, 3);
    expect(sy).toBeCloseTo(150, 3);
  });

  it("builds a valid multi-page PDF with JPEG streams", () => {
    const fakeJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0xff, 0xd9]);
    const pdf = buildMultiPagePdf(
      [
        { jpeg: fakeJpeg, width: 800, height: 1100 },
        { jpeg: fakeJpeg, width: 1200, height: 800 },
      ],
      "a4"
    );
    const text = new TextDecoder("latin1").decode(pdf);
    expect(text.startsWith("%PDF-1.4")).toBe(true);
    expect(text).toContain("/Count 2");
    expect(text).toContain("/Filter /DCTDecode");
    expect(text).toContain("%%EOF");
  });
});

