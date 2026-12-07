import { describe, expect, it } from "vitest";
import { formatBytes, getToolById, TOOLS } from "./forma";

describe("forma tool registry and helpers", () => {
  it("registers all 59 tools with unique IDs and valid minFiles", () => {
    const ids = new Set(TOOLS.map((t) => t.id));
    expect(ids.size).toBe(TOOLS.length);
    expect(TOOLS.length).toBe(59);

    for (const tool of TOOLS) {
      expect(tool.minFiles).toBeGreaterThanOrEqual(0);
      if (tool.minFiles > 0 && tool.category !== "files") {
        expect(tool.acceptedExtensions.length).toBeGreaterThan(0);
      }
      expect(getToolById(tool.id).id).toBe(tool.id);
    }
  });

  it("supports jfif and uncommon image formats across image tools", () => {
    for (const id of ["image-convert", "image-resize", "images-to-pdf"] as const) {
      const tool = getToolById(id);
      expect(tool.acceptedExtensions).toContain("jfif");
      expect(tool.acceptedExtensions).toContain("webp");
      expect(tool.acceptedExtensions).toContain("svg");
      expect(tool.acceptedExtensions).toContain("ico");
      expect(tool.acceptedExtensions).toContain("qoi");
    }
  });

  it("formats byte sizes cleanly", () => {
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(2048)).toBe("2.0 KB");
    expect(formatBytes(1024 * 1024 * 3.5)).toBe("3.50 MB");
  });
});

