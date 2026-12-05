export function formatJson(input: string, spaces = 2, sortKeys = false): string {
  const parsed: unknown = JSON.parse(input);
  const value = sortKeys ? sortKeysDeep(parsed) : parsed;
  return JSON.stringify(value, null, spaces);
}

export function minifyJson(input: string): string {
  return JSON.stringify(JSON.parse(input));
}

function sortKeysDeep(val: unknown): unknown {
  if (Array.isArray(val)) return val.map(sortKeysDeep);
  if (val && typeof val === "object") {
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(val as Record<string, unknown>).sort()) {
      out[k] = sortKeysDeep((val as Record<string, unknown>)[k]);
    }
    return out;
  }
  return val;
}

export function flattenJson(input: string): string {
  const parsed: unknown = JSON.parse(input);
  const out: Record<string, unknown> = {};
  const walk = (node: unknown, prefix: string) => {
    if (node && typeof node === "object" && !Array.isArray(node)) {
      const entries = Object.entries(node as Record<string, unknown>);
      if (entries.length === 0 && prefix) {
        out[prefix] = {};
        return;
      }
      for (const [k, v] of entries) {
        walk(v, prefix ? `${prefix}.${k}` : k);
      }
    } else if (Array.isArray(node)) {
      if (node.length === 0 && prefix) {
        out[prefix] = [];
        return;
      }
      node.forEach((item, idx) => walk(item, `${prefix}[${idx}]`));
    } else {
      out[prefix || "value"] = node;
    }
  };
  walk(parsed, "");
  return JSON.stringify(out, null, 2);
}

export function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    if (row.some((c) => c.length > 0)) rows.push(row);
  }
  return rows;
}

export function csvToJson(csvText: string): string {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) {
    throw new Error("CSV needs a header row and at least one data row.");
  }
  const headers = rows[0].map((h, i) => h.trim() || `col_${i + 1}`);
  const objects = rows.slice(1).map((r) => {
    const obj: Record<string, string> = {};
    headers.forEach((h, i) => {
      obj[h] = r[i] ?? "";
    });
    return obj;
  });
  return JSON.stringify(objects, null, 2);
}

export function jsonToCsv(jsonText: string): string {
  const parsed: unknown = JSON.parse(jsonText);
  if (!Array.isArray(parsed) || parsed.length === 0) {
    throw new Error("JSON must be a non-empty array of objects to export CSV.");
  }
  const keys = Array.from(
    new Set(
      parsed.flatMap((item) =>
        item && typeof item === "object" ? Object.keys(item as object) : []
      )
    )
  );
  if (keys.length === 0) {
    throw new Error("No object keys found in JSON array.");
  }
  const escape = (val: unknown) => {
    const s =
      val === null || val === undefined
        ? ""
        : typeof val === "object"
          ? JSON.stringify(val)
          : String(val);
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [keys.map(escape).join(",")];
  for (const row of parsed) {
    const rec = (row && typeof row === "object" ? row : {}) as Record<
      string,
      unknown
    >;
    lines.push(keys.map((k) => escape(rec[k])).join(","));
  }
  return lines.join("\n");
}

export function jsonToTypeScript(jsonText: string, rootName = "Root"): string {
  const parsed: unknown = JSON.parse(jsonText);
  const sample = Array.isArray(parsed) ? parsed[0] : parsed;
  if (!sample || typeof sample !== "object" || Array.isArray(sample)) {
    return `export type ${rootName} = ${inferTsType(parsed)};`;
  }
  const lines = [`export interface ${rootName} {`];
  for (const [k, v] of Object.entries(sample as Record<string, unknown>)) {
    const safeKey = /^[a-zA-Z_$][\w$]*$/.test(k) ? k : JSON.stringify(k);
    lines.push(`  ${safeKey}: ${inferTsType(v)};`);
  }
  lines.push("}");
  return lines.join("\n");
}

function inferTsType(v: unknown): string {
  if (v === null) return "null";
  if (Array.isArray(v)) {
    return v.length === 0 ? "unknown[]" : `${inferTsType(v[0])}[]`;
  }
  if (typeof v === "object") return "Record<string, unknown>";
  return typeof v;
}

