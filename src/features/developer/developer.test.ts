import { describe, expect, it } from "vitest";
import {
  csvToJson,
  flattenJson,
  formatJson,
  jsonToCsv,
  jsonToTypeScript,
} from "./dataTransform";
import {
  computeLineDiff,
  explainCronExpression,
  redactPiiText,
} from "./diffEngine";

describe("developer data, diff, and security utilities", () => {
  it("formats, sorts, flattens, and converts JSON <-> CSV <-> TypeScript", () => {
    const sorted = formatJson('{"b":1,"a":2}', 2, true);
    expect(sorted.indexOf('"a"')).toBeLessThan(sorted.indexOf('"b"'));

    const flat = JSON.parse(flattenJson('{"user":{"name":"Ada","age":36}}'));
    expect(flat["user.name"]).toBe("Ada");

    const json = csvToJson('name,city\n"Alice, A.",Manila\nBob,Cebu');
    const parsed = JSON.parse(json);
    expect(parsed[0].name).toBe("Alice, A.");
    expect(parsed[1].city).toBe("Cebu");

    const backToCsv = jsonToCsv(json);
    expect(backToCsv).toContain('"Alice, A.",Manila');

    const ts = jsonToTypeScript('{"id":1,"active":true,"tags":["a"]}');
    expect(ts).toContain("id: number;");
    expect(ts).toContain("active: boolean;");
    expect(ts).toContain("tags: string[];");
  });

  it("computes line diffs, explains cron expressions, and redacts PII", () => {
    const diff = computeLineDiff("a\nb\nc", "a\nx\nc");
    expect(diff.some((d) => d.kind === "removed" && d.text === "b")).toBe(true);
    expect(diff.some((d) => d.kind === "added" && d.text === "x")).toBe(true);

    expect(explainCronExpression("*/15 * * * *")).toContain("Every 15 minutes");
    expect(explainCronExpression("0 9 * * 1-5")).toContain("09:00");

    const { text, count } = redactPiiText(
      "Contact jane@example.com or 123-45-6789 with key sk-1234567890abcdef1234."
    );
    expect(count).toBeGreaterThanOrEqual(3);
    expect(text).toContain("[REDACTED_EMAIL]");
    expect(text).toContain("[REDACTED_SSN]");
    expect(text).toContain("[REDACTED_TOKEN]");
  });
});

