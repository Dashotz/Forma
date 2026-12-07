export function formatSql(sql: string): string {
  const keywords = [
    "SELECT",
    "FROM",
    "WHERE",
    "INNER JOIN",
    "LEFT JOIN",
    "RIGHT JOIN",
    "JOIN",
    "GROUP BY",
    "ORDER BY",
    "HAVING",
    "LIMIT",
    "VALUES",
    "SET",
  ];
  let out = sql.replace(/\s+/g, " ").trim();
  for (const kw of keywords) {
    out = out.replace(new RegExp(`\\b${kw}\\b`, "gi"), `\n${kw}`);
  }
  return out.replace(/^\n+/, "").replace(/,\s*/g, ",\n  ");
}

export function formatXmlHtml(src: string): string {
  const tokens = src.replace(/>\s*</g, ">\n<").split("\n");
  let indent = 0;
  return tokens
    .map((raw) => {
      const line = raw.trim();
      if (!line) return "";
      if (/^<\//.test(line)) indent = Math.max(0, indent - 1);
      const padded = `${"  ".repeat(indent)}${line}`;
      if (
        /^<[^/!?][^>]*>$/.test(line) &&
        !line.endsWith("/>") &&
        !/<\/[^>]+>$/.test(line)
      ) {
        indent++;
      }
      return padded;
    })
    .filter(Boolean)
    .join("\n");
}

export function formatCss(src: string): string {
  return src
    .replace(/\s*{\s*/g, " {\n  ")
    .replace(/;\s*/g, ";\n  ")
    .replace(/\s*}\s*/g, "\n}\n")
    .replace(/\n  \n}/g, "\n}")
    .trim();
}

export function convertCurl(
  curl: string,
  target: "fetch" | "axios" | "python"
): string {
  const urlMatch = curl.match(/https?:\/\/[^\s'"]+/);
  const url = urlMatch ? urlMatch[0] : "https://api.example.com";
  const methodMatch = curl.match(/(?:-X|--request)\s+([A-Z]+)/i);
  const dataMatch = curl.match(/(?:-d|--data(?:-raw)?)\s+(['"])([\s\S]*?)\1/);
  const method = (methodMatch?.[1] ?? (dataMatch ? "POST" : "GET")).toUpperCase();
  const headers: Record<string, string> = {};
  const hRe = /(?:-H|--header)\s+(['"])([^'"]+)\1/g;
  let m: RegExpExecArray | null;
  while ((m = hRe.exec(curl)) !== null) {
    const idx = m[2].indexOf(":");
    if (idx > 0) {
      headers[m[2].slice(0, idx).trim()] = m[2].slice(idx + 1).trim();
    }
  }
  const body = dataMatch?.[2];

  if (target === "fetch") {
    const opts: Record<string, unknown> = { method };
    if (Object.keys(headers).length) opts.headers = headers;
    if (body) opts.body = body;
    return `const res = await fetch(${JSON.stringify(url)}, ${JSON.stringify(opts, null, 2)});\nconst data = await res.json();`;
  }
  if (target === "axios") {
    const cfg: Record<string, unknown> = { method, url };
    if (Object.keys(headers).length) cfg.headers = headers;
    if (body) cfg.data = body;
    return `const { data } = await axios(${JSON.stringify(cfg, null, 2)});`;
  }
  const lines = ["import requests", `res = requests.request(${JSON.stringify(method)}, ${JSON.stringify(url)}`];
  if (Object.keys(headers).length) lines.push(`  headers=${JSON.stringify(headers)},`);
  if (body) lines.push(`  data=${JSON.stringify(body)},`);
  lines.push(")\nprint(res.json())");
  return lines.join("\n");
}

export interface CidrResult {
  network: string;
  broadcast: string;
  mask: string;
  firstHost: string;
  lastHost: string;
  usableHosts: number;
}

function ipToInt(ip: string): number | null {
  const parts = ip.trim().split(".");
  if (parts.length !== 4) return null;
  let n = 0;
  for (const p of parts) {
    const v = Number(p);
    if (!Number.isInteger(v) || v < 0 || v > 255) return null;
    n = (n << 8) | v;
  }
  return n >>> 0;
}

function intToIp(n: number): string {
  return [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join(".");
}

export function calculateCidr(cidr: string): CidrResult | null {
  const [ipStr, prefixStr] = cidr.trim().split("/");
  const ip = ipToInt(ipStr ?? "");
  const prefix = Number(prefixStr);
  if (ip === null || !Number.isInteger(prefix) || prefix < 0 || prefix > 32) {
    return null;
  }
  const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
  const network = (ip & mask) >>> 0;
  const broadcast = (network | (~mask >>> 0)) >>> 0;
  const total = Math.pow(2, 32 - prefix);
  const usableHosts = prefix >= 31 ? total : Math.max(0, total - 2);
  return {
    network: intToIp(network),
    broadcast: intToIp(broadcast),
    mask: intToIp(mask),
    firstHost: intToIp(prefix >= 31 ? network : (network + 1) >>> 0),
    lastHost: intToIp(prefix >= 31 ? broadcast : (broadcast - 1) >>> 0),
    usableHosts,
  };
}

function decodeBase32(input: string): Uint8Array {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const clean = input.toUpperCase().replace(/[^A-Z2-7]/g, "");
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const ch of clean) {
    value = (value << 5) | alphabet.indexOf(ch);
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return new Uint8Array(bytes);
}

/** Computes a 6-digit RFC 6238 TOTP code locally using WebCrypto HMAC-SHA1. */
export async function generateTotp(
  base32Secret: string,
  nowMs = Date.now(),
  periodSec = 30
): Promise<{ code: string; remainingSec: number }> {
  const keyBytes = decodeBase32(base32Secret);
  if (keyBytes.length === 0) {
    throw new Error("Enter a valid Base32 secret (A–Z, 2–7).");
  }
  const counter = Math.floor(nowMs / 1000 / periodSec);
  const remainingSec = periodSec - (Math.floor(nowMs / 1000) % periodSec);
  const msg = new ArrayBuffer(8);
  const view = new DataView(msg);
  view.setUint32(0, Math.floor(counter / 0x100000000));
  view.setUint32(4, counter >>> 0);

  const key = await crypto.subtle.importKey(
    "raw",
    keyBytes.buffer as ArrayBuffer,
    { name: "HMAC", hash: "SHA-1" },
    false,
    ["sign"]
  );
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, msg));
  const offset = sig[sig.length - 1] & 0x0f;
  const bin =
    ((sig[offset] & 0x7f) << 24) |
    ((sig[offset + 1] & 0xff) << 16) |
    ((sig[offset + 2] & 0xff) << 8) |
    (sig[offset + 3] & 0xff);
  return { code: String(bin % 1_000_000).padStart(6, "0"), remainingSec };
}
