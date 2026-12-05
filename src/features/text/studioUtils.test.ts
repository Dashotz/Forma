import { describe, expect, it } from "vitest";
import {
  computeCompoundInterest,
  computeMargin,
  computeMonthlyLoan,
  convertUnit,
} from "../business/calcUtils";
import { contrastRatio, hexToRgb, rgbToHsl } from "../design/colorUtils";
import { analyzeText, cleanLines, convertCase, extractTokens } from "../text/textUtils";

describe("text, design, and business studio utilities", () => {
  it("analyzes text, converts cases, cleans lines, and extracts tokens", () => {
    const stats = analyzeText("Hello world!\nSecond line.");
    expect(stats.words).toBe(4);
    expect(stats.lines).toBe(2);
    expect(stats.sentences).toBe(2);

    expect(convertCase("hello world_test", "camel")).toBe("helloWorldTest");
    expect(convertCase("HelloWorld", "snake")).toBe("hello_world");
    expect(convertCase("Café Menu 2026!", "slug")).toBe("cafe-menu-2026");

    expect(cleanLines("b\na\nb", "dedupe")).toBe("b\na");
    expect(extractTokens("Mail a@b.co #forma https://example.com", "emails")).toEqual([
      "a@b.co",
    ]);
  });

  it("converts colors and calculates WCAG 2.1 contrast ratios", () => {
    expect(hexToRgb("#4f46e5")).toEqual({ r: 79, g: 70, b: 229 });
    expect(rgbToHsl({ r: 255, g: 0, b: 0 })).toEqual({ h: 0, s: 100, l: 50 });
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 1);
    expect(contrastRatio("#ffffff", "#ffffff")).toBeCloseTo(1, 1);
  });

  it("converts units and calculates margin, compound interest, and loan EMI", () => {
    expect(convertUnit(1, "length", "km", "m")).toBeCloseTo(1000, 4);
    expect(convertUnit(100, "temp", "°C", "°F")).toBeCloseTo(212, 4);
    expect(convertUnit(1, "data", "GiB", "MiB")).toBeCloseTo(1024, 4);

    const m = computeMargin(60, 100);
    expect(m.profit).toBe(40);
    expect(m.marginPct).toBeCloseTo(40, 2);
    expect(m.markupPct).toBeCloseTo(66.67, 1);

    const ci = computeCompoundInterest(1000, 10, 1, 1);
    expect(ci.finalAmount).toBeCloseTo(1100, 2);

    const loan = computeMonthlyLoan(12000, 0, 1);
    expect(loan.monthly).toBeCloseTo(1000, 2);
  });
});

