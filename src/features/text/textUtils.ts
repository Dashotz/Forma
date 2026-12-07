export interface TextStats {
  chars: number;
  charsNoSpaces: number;
  words: number;
  lines: number;
  sentences: number;
  readingMinutes: number;
}

export function analyzeText(input: string): TextStats {
  const trimmed = input.trim();
  const words = trimmed ? trimmed.split(/\s+/).length : 0;
  const lines = input ? input.split(/\r?\n/).length : 0;
  const sentences = trimmed
    ? trimmed.split(/[.!?]+/).filter((s) => s.trim().length > 0).length
    : 0;
  return {
    chars: input.length,
    charsNoSpaces: input.replace(/\s/g, "").length,
    words,
    lines,
    sentences,
    readingMinutes: words === 0 ? 0 : Math.max(1, Math.ceil(words / 200)),
  };
}

function splitWords(input: string): string[] {
  return input
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_\-/]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

export function convertCase(
  input: string,
  mode:
    | "upper"
    | "lower"
    | "title"
    | "camel"
    | "pascal"
    | "snake"
    | "kebab"
    | "slug"
): string {
  if (mode === "upper") return input.toUpperCase();
  if (mode === "lower") return input.toLowerCase();
  if (mode === "title") {
    return input.replace(
      /\w\S*/g,
      (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()
    );
  }
  const words = splitWords(input).map((w) => w.toLowerCase());
  if (mode === "camel") {
    return words
      .map((w, i) => (i === 0 ? w : w.charAt(0).toUpperCase() + w.slice(1)))
      .join("");
  }
  if (mode === "pascal") {
    return words.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join("");
  }
  if (mode === "snake") return words.join("_");
  if (mode === "kebab") return words.join("-");
  return input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function cleanLines(
  input: string,
  action: "dedupe" | "sort" | "trim" | "no-empty"
): string {
  const lines = input.split(/\r?\n/);
  if (action === "dedupe") return Array.from(new Set(lines)).join("\n");
  if (action === "sort") return [...lines].sort((a, b) => a.localeCompare(b)).join("\n");
  if (action === "trim") return lines.map((l) => l.trim()).join("\n");
  return lines.filter((l) => l.trim().length > 0).join("\n");
}

export function extractTokens(
  input: string,
  kind: "emails" | "urls" | "hashtags"
): string[] {
  const re =
    kind === "emails"
      ? /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g
      : kind === "urls"
        ? /(?:https?:\/\/|www\.)[^\s<>()"']+[^\s<>()"'.,;:!?]/g
        : /#[A-Za-z0-9_-]+/g;
  return Array.from(new Set(input.match(re) ?? []));
}

