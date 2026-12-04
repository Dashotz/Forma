import { useCallback, useState } from "react";
import { CURRENT_EULA_VERSION } from "../features/legal/legalContent";

export interface EulaAcceptanceRecord {
  version: string;
  acceptedAt: string;
}

const EULA_STORAGE_KEY = "forma.eula.acceptance.v1";

export function parseEulaRecord(raw: string | null): EulaAcceptanceRecord | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed.version === "string" &&
      typeof parsed.acceptedAt === "string"
    ) {
      return { version: parsed.version, acceptedAt: parsed.acceptedAt };
    }
    return null;
  } catch {
    return null;
  }
}

export function isCurrentEulaAccepted(
  record: EulaAcceptanceRecord | null
): boolean {
  return record !== null && record.version === CURRENT_EULA_VERSION;
}

export function useEulaAcceptance() {
  const [record, setRecord] = useState<EulaAcceptanceRecord | null>(() =>
    parseEulaRecord(localStorage.getItem(EULA_STORAGE_KEY))
  );

  const acceptCurrentEula = useCallback(() => {
    const next: EulaAcceptanceRecord = {
      version: CURRENT_EULA_VERSION,
      acceptedAt: new Date().toISOString(),
    };
    setRecord(next);
    try {
      localStorage.setItem(EULA_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  }, []);

  return {
    eulaRecord: record,
    eulaAccepted: isCurrentEulaAccepted(record),
    acceptCurrentEula,
  };
}

