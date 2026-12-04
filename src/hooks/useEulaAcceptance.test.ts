import { describe, expect, it } from "vitest";
import { CURRENT_EULA_VERSION } from "../features/legal/legalContent";
import { isCurrentEulaAccepted, parseEulaRecord } from "./useEulaAcceptance";

describe("EULA acceptance storage helpers", () => {
  it("safely rejects missing or malformed records", () => {
    expect(parseEulaRecord(null)).toBeNull();
    expect(parseEulaRecord("{bad")).toBeNull();
    expect(parseEulaRecord(JSON.stringify({ version: 123 }))).toBeNull();
    expect(isCurrentEulaAccepted(null)).toBe(false);
  });

  it("matches only the current EULA version", () => {
    const oldRec = parseEulaRecord(
      JSON.stringify({ version: "0.9", acceptedAt: "2026-01-01T00:00:00.000Z" })
    );
    expect(isCurrentEulaAccepted(oldRec)).toBe(false);

    const currentRec = parseEulaRecord(
      JSON.stringify({
        version: CURRENT_EULA_VERSION,
        acceptedAt: "2026-12-05T00:00:00.000Z",
      })
    );
    expect(isCurrentEulaAccepted(currentRec)).toBe(true);
  });
});

