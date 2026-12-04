import { describe, expect, it } from "vitest";
import { TOOLS } from "../types/forma";
import { filterPaletteTools } from "./commandSearch";

describe("filterPaletteTools", () => {
  it("returns all tools on empty query", () => {
    expect(filterPaletteTools(TOOLS, "")).toHaveLength(TOOLS.length);
  });

  it("matches tools by extension, keyword, and multi-token query", () => {
    expect(filterPaletteTools(TOOLS, "jfif").map((t) => t.id)).toContain(
      "image-convert"
    );
    expect(filterPaletteTools(TOOLS, "svg").map((t) => t.id)).toContain(
      "image-resize"
    );
    expect(filterPaletteTools(TOOLS, "csv").map((t) => t.id)).toContain(
      "csv-to-excel"
    );
    expect(filterPaletteTools(TOOLS, "password encrypt").map((t) => t.id)).toContain(
      "pdf-protect"
    );
    expect(filterPaletteTools(TOOLS, "ocr").map((t) => t.id)).toEqual([
      "pdf-ocr",
    ]);
  });
});

