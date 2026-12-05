export interface DiffLine {
  kind: "same" | "added" | "removed";
  text: string;
}

/** Computes a clean unified line-by-line LCS diff between two strings. */
export function computeLineDiff(
  original: string,
  modified: string,
  ignoreWhitespace = false
): DiffLine[] {
  const a = original.split(/\r?\n/);
  const b = modified.split(/\r?\n/);
  const norm = (s: string) => (ignoreWhitespace ? s.trim().replace(/\s+/g, " ") : s);

  const m = a.length;
  const n = b.length;
  // Cap DP table for very large inputs to keep UI responsive
  if (m * n > 250_000) {
    return [
      ...a.map((text): DiffLine => ({ kind: "removed", text })),
      ...b.map((text): DiffLine => ({ kind: "added", text })),
    ];
  }

  const dp: Uint32Array[] = Array.from({ length: m + 1 }, () => new Uint32Array(n + 1));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      dp[i][j] =
        norm(a[i]) === norm(b[j])
          ? dp[i + 1][j + 1] + 1
          : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  const out: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (norm(a[i]) === norm(b[j])) {
      out.push({ kind: "same", text: b[j] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      out.push({ kind: "removed", text: a[i] });
      i++;
    } else {
      out.push({ kind: "added", text: b[j] });
      j++;
    }
  }
  while (i < m) out.push({ kind: "removed", text: a[i++] });
  while (j < n) out.push({ kind: "added", text: b[j++] });
  return out;
}

export function redactPiiText(input: string): { text: string; count: number } {
  let count = 0;
  const replace = (src: string, re: RegExp, label: string) =>
    src.replace(re, () => {
      count++;
      return label;
    });

  let out = input;
  out = replace(
    out,
    /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
    "[REDACTED_EMAIL]"
  );
  out = replace(
    out,
    /\b(?:sk-[A-Za-z0-9]{16,}|ghp_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16})\b/g,
    "[REDACTED_TOKEN]"
  );
  out = replace(out, /\b\d{3}-\d{2}-\d{4}\b/g, "[REDACTED_SSN]");
  out = replace(
    out,
    /\b(?:\d[ -]*?){13,16}\b/g,
    "[REDACTED_CARD]"
  );
  out = replace(
    out,
    /(?:\+?\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)|\d{2,4})[\s.-]?\d{3,4}[\s.-]?\d{3,4}\b/g,
    "[REDACTED_PHONE]"
  );
  return { text: out, count };
}

export function explainCronExpression(expr: string): string {
  const parts = expr.trim().split(/\s+/);
  if (parts.length !== 5) {
    return "Standard cron requires 5 space-separated fields: minute hour day-of-month month day-of-week.";
  }
  const [min, hour, dom, mon, dow] = parts;
  if (expr.trim() === "* * * * *") return "Every minute";
  if (min.startsWith("*/") && hour === "*" && dom === "*" && mon === "*" && dow === "*") {
    return `Every ${min.slice(2)} minutes`;
  }
  if (hour === "*" && dom === "*" && mon === "*" && dow === "*") {
    return `Every hour at minute ${min}`;
  }
  const dowText = dow === "*" ? "every day" : `on day-of-week ${dow}`;
  const monText = mon === "*" ? "" : ` in month ${mon}`;
  const domText = dom === "*" ? "" : ` on day ${dom}`;
  return `At ${hour.padStart(2, "0")}:${min.padStart(2, "0")}, ${dowText}${domText}${monText}`;
}

