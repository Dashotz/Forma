import { describe, expect, it } from "vitest";
import { computeMargin, convertUnit } from "./features/business/calcUtils";
import { contrastRatio } from "./features/design/colorUtils";
import { convertCurl, calculateCidr, generateTotp } from "./features/developer/netAndCurl";
import { defaultOptionsFor } from "./features/workspace/defaultOptions";
import {
  inferToolForDroppedPaths,
  isFileValidForTool,
  suggestToolsForFiles,
} from "./features/workspace/fileMatching";
import { CATEGORY_THEME } from "./lib/categoryTheme";
import { filterPaletteTools } from "./lib/commandSearch";
import { TOOLS, type FileInfo, type ToolCategory } from "./types/forma";

const ALL_CATEGORIES: ToolCategory[] = [
  "pdf",
  "office",
  "images",
  "media",
  "files",
  "developer",
  "text-design",
  "business",
];

function fakeFile(name: string, format: FileInfo["format"]): FileInfo {
  return {
    path: `C:\\demo\\${name}`,
    name,
    sizeBytes: 4096,
    format,
    width: null,
    height: null,
    pageCount: null,
    isEncrypted: false,
    hasAlpha: false,
    warnings: [],
  };
}

describe("Forma full-system integration suite (60 tools)", () => {
  it("covers all 8 categories with valid themes, options, and non-empty metadata", () => {
    expect(TOOLS.length).toBe(60);
    const seenCategories = new Set<ToolCategory>();

    for (const tool of TOOLS) {
      seenCategories.add(tool.category);
      expect(CATEGORY_THEME[tool.category]).toBeDefined();
      expect(tool.name.trim().length).toBeGreaterThan(2);
      expect(tool.description.trim().length).toBeGreaterThan(10);
      expect(() => defaultOptionsFor(tool.id, 90)).not.toThrow();
      if (tool.clientOnly) {
        expect(tool.minFiles).toBe(0);
      }
    }

    for (const cat of ALL_CATEGORIES) {
      expect(seenCategories.has(cat)).toBe(true);
    }
  });

  it("routes Universal Drop and file matching accurately across all file families", () => {
    const allIds = TOOLS.map((t) => t.id);

    const pdfTools = suggestToolsForFiles([fakeFile("doc.pdf", "pdf")], allIds);
    expect(pdfTools).toContain("pdf-compress");
    expect(pdfTools).toContain("pdf-to-word");

    const imgTools = suggestToolsForFiles([fakeFile("pic.png", "png")], allIds);
    expect(imgTools).toContain("image-convert");
    expect(imgTools).toContain("image-edit");

    const zipTools = suggestToolsForFiles([fakeFile("pack.zip", "archive")], allIds);
    expect(zipTools[0]).toBe("zip-studio");

    const encTools = suggestToolsForFiles([fakeFile("vault.fenc", "encrypted")], allIds);
    expect(encTools[0]).toBe("file-crypto");

    expect(inferToolForDroppedPaths(["a.zip"])).toBe("zip-studio");
    expect(inferToolForDroppedPaths(["a.fenc"])).toBe("file-crypto");
    expect(inferToolForDroppedPaths(["a.mp4"])).toBe("video-edit");
    expect(inferToolForDroppedPaths(["a.mp3"])).toBe("audio-edit");

    const zipDef = TOOLS.find((t) => t.id === "zip-studio")!;
    expect(isFileValidForTool(fakeFile("anything.bin", "unknown"), zipDef)).toBe(true);
  });

  it("finds newly added Pack 1-4 tools via Command Palette search", () => {
    expect(filterPaletteTools(TOOLS, "mockup").some((t) => t.id === "image-mockup")).toBe(true);
    expect(filterPaletteTools(TOOLS, "favicon").some((t) => t.id === "image-favicon")).toBe(true);
    expect(filterPaletteTools(TOOLS, "curl").some((t) => t.id === "dev-format-curl")).toBe(true);
    expect(filterPaletteTools(TOOLS, "cidr").some((t) => t.id === "dev-net-sys")).toBe(true);
    expect(filterPaletteTools(TOOLS, "totp").some((t) => t.id === "dev-crypto-keys")).toBe(true);
    expect(filterPaletteTools(TOOLS, "barcode").some((t) => t.id === "barcode-studio")).toBe(true);
    expect(filterPaletteTools(TOOLS, "pomodoro").some((t) => t.id === "time-tools")).toBe(true);
    expect(filterPaletteTools(TOOLS, "bates").some((t) => t.id === "pdf-power")).toBe(true);
    expect(filterPaletteTools(TOOLS, "redact").some((t) => t.id === "pdf-sign-redact")).toBe(true);
  });

  it("validates edge cases across newly added developer, crypto, design, and business engines", async () => {
    expect(convertCurl("curl https://a.co", "axios")).toContain("axios(");
    expect(convertCurl("curl https://a.co", "python")).toContain("import requests");
    expect(calculateCidr("999.1.1.1/24")).toBeNull();
    expect(calculateCidr("10.0.0.1/33")).toBeNull();
    await expect(generateTotp("!!!")).rejects.toThrow();

    expect(contrastRatio("#invalid", "#ffffff")).toBeNull();
    expect(convertUnit(0, "temp", "°C", "K")).toBeCloseTo(273.15, 2);
    expect(computeMargin(100, 100).profit).toBe(0);
  });
});
