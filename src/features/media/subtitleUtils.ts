export interface SubtitleCue {
  startMs: number;
  endMs: number;
  text: string;
}

function parseTimestampMs(raw: string): number | null {
  const m = raw.trim().match(/^(?:(\d{1,2}):)?(\d{2}):(\d{2})[.,](\d{1,3})$/);
  if (!m) return null;
  const h = Number(m[1] ?? "0");
  const min = Number(m[2]);
  const sec = Number(m[3]);
  const ms = Number(m[4].padEnd(3, "0"));
  return ((h * 60 + min) * 60 + sec) * 1000 + ms;
}

function formatTimestamp(ms: number, sep: "," | "."): string {
  const clamped = Math.max(0, Math.round(ms));
  const h = Math.floor(clamped / 3_600_000);
  const m = Math.floor((clamped % 3_600_000) / 60_000);
  const s = Math.floor((clamped % 60_000) / 1000);
  const rem = clamped % 1000;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}${sep}${String(rem).padStart(3, "0")}`;
}

export function parseSubtitles(input: string): SubtitleCue[] {
  const blocks = input.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").split(/\n{2,}/);
  const cues: SubtitleCue[] = [];
  for (const block of blocks) {
    const lines = block.split("\n").map((l) => l.trimEnd());
    const arrowIdx = lines.findIndex((l) => l.includes("-->"));
    if (arrowIdx === -1) continue;
    const [rawStart, rawEndRest] = lines[arrowIdx].split("-->");
    const rawEnd = rawEndRest?.trim().split(/\s+/)[0] ?? "";
    const startMs = parseTimestampMs(rawStart);
    const endMs = parseTimestampMs(rawEnd);
    if (startMs === null || endMs === null) continue;
    const text = lines.slice(arrowIdx + 1).join("\n").trim();
    if (text) cues.push({ startMs, endMs, text });
  }
  return cues;
}

export function shiftCues(cues: SubtitleCue[], offsetMs: number): SubtitleCue[] {
  return cues.map((c) => ({
    startMs: Math.max(0, c.startMs + offsetMs),
    endMs: Math.max(0, c.endMs + offsetMs),
    text: c.text,
  }));
}

export function formatSubtitles(
  cues: SubtitleCue[],
  target: "srt" | "vtt" | "txt"
): string {
  if (target === "txt") {
    return cues.map((c) => c.text.replace(/<[^>]+>/g, "")).join("\n");
  }
  if (target === "vtt") {
    const body = cues
      .map((c) => `${formatTimestamp(c.startMs, ".")} --> ${formatTimestamp(c.endMs, ".")}\n${c.text}`)
      .join("\n\n");
    return `WEBVTT\n\n${body}\n`;
  }
  return (
    cues
      .map(
        (c, i) =>
          `${i + 1}\n${formatTimestamp(c.startMs, ",")} --> ${formatTimestamp(c.endMs, ",")}\n${c.text}`
      )
      .join("\n\n") + "\n"
  );
}

