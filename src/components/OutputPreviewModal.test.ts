import { describe, expect, it } from "vitest";
import { isPreviewableOutput } from "./OutputPreviewModal";

describe("isPreviewableOutput", () => {
  it("allows PDF and supported image outputs", () => {
    expect(isPreviewableOutput("report.pdf")).toBe(true);
    expect(isPreviewableOutput("photo.JFIF")).toBe(true);
    expect(isPreviewableOutput("banner.webp")).toBe(true);
    expect(isPreviewableOutput("logo.svg")).toBe(true);
    expect(isPreviewableOutput("icon.ico")).toBe(true);
  });

  it("rejects non-previewable Office or unknown files", () => {
    expect(isPreviewableOutput("document.docx")).toBe(false);
    expect(isPreviewableOutput("sheet.xlsx")).toBe(false);
    expect(isPreviewableOutput("slides.pptx")).toBe(false);
    expect(isPreviewableOutput("noextension")).toBe(false);
  });
});

