import { describe, expect, it } from "vitest";
import { TOOLS } from "../../types/forma";
import { defaultOptionsFor } from "./defaultOptions";

describe("defaultOptionsFor", () => {
  it("returns sensible defaults for every registered tool", () => {
    for (const tool of TOOLS) {
      const opts = defaultOptionsFor(tool.id, 88);
      expect(opts).toBeTypeOf("object");
    }

    expect(defaultOptionsFor("image-convert", 85)).toMatchObject({
      targetFormat: "png",
      quality: 85,
      backgroundHex: "#FFFFFF",
    });

    expect(defaultOptionsFor("pdf-protect", 90)).toMatchObject({
      pdfPassword: "",
      pdfOwnerPassword: "",
    });

    expect(defaultOptionsFor("pdf-ocr", 90)).toMatchObject({
      ocrOutputMode: "searchable-pdf",
    });
  });
});

