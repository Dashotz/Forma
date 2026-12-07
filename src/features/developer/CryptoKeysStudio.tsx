import { Check, Copy, KeyRound } from "lucide-react";
import { useEffect, useState } from "react";
import { generateTotp } from "./netAndCurl";

function toPem(buf: ArrayBuffer, label: string): string {
  const bytes = new Uint8Array(buf);
  let bin = "";
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  const b64 = btoa(bin).match(/.{1,64}/g)?.join("\n") ?? "";
  return `-----BEGIN ${label}-----\n${b64}\n-----END ${label}-----`;
}

export function CryptoKeysStudio() {
  const [algo, setAlgo] = useState<"RSA" | "ECDSA">("ECDSA");
  const [pubPem, setPubPem] = useState("");
  const [privPem, setPrivPem] = useState("");
  const [busy, setBusy] = useState(false);

  const [totpSecret, setTotpSecret] = useState("JBSWY3DPEHPK3PXP");
  const [totpCode, setTotpCode] = useState("------");
  const [remaining, setRemaining] = useState(30);
  const [totpErr, setTotpErr] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const generateKeys = async () => {
    setBusy(true);
    try {
      const pair =
        algo === "RSA"
          ? await crypto.subtle.generateKey(
              {
                name: "RSA-OAEP",
                modulusLength: 2048,
                publicExponent: new Uint8Array([1, 0, 1]),
                hash: "SHA-256",
              },
              true,
              ["encrypt", "decrypt"]
            )
          : await crypto.subtle.generateKey(
              { name: "ECDSA", namedCurve: "P-256" },
              true,
              ["sign", "verify"]
            );
      const spki = await crypto.subtle.exportKey("spki", pair.publicKey);
      const pkcs8 = await crypto.subtle.exportKey("pkcs8", pair.privateKey);
      setPubPem(toPem(spki, "PUBLIC KEY"));
      setPrivPem(toPem(pkcs8, "PRIVATE KEY"));
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    let active = true;
    const tick = () => {
      void generateTotp(totpSecret)
        .then(({ code, remainingSec }) => {
          if (active) {
            setTotpCode(code);
            setRemaining(remainingSec);
            setTotpErr(null);
          }
        })
        .catch((e: unknown) => {
          if (active) setTotpErr(e instanceof Error ? e.message : String(e));
        });
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, [totpSecret]);

  const copy = async (k: string, val: string) => {
    await navigator.clipboard.writeText(val).catch(() => {});
    setCopiedKey(k);
    setTimeout(() => setCopiedKey(null), 1500);
  };

  return (
    <div className="space-y-5">
      {/* 2FA TOTP */}
      <div className="rounded-lg border border-zinc-200 bg-white p-4 space-y-3 dark:border-zinc-800 dark:bg-zinc-900/60">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
          2FA TOTP Authenticator (RFC 6238 · Offline)
        </h3>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <input
            type="text"
            value={totpSecret}
            onChange={(e) => setTotpSecret(e.target.value)}
            placeholder="Base32 Secret (e.g. JBSWY3DPEHPK3PXP)"
            className="flex-1 rounded-md border border-zinc-200 bg-white px-3 py-1.5 font-mono text-xs dark:border-zinc-800 dark:bg-zinc-950"
          />
          <div className="flex items-center gap-3">
            <span className="font-mono text-2xl font-bold tracking-widest text-indigo-600 dark:text-indigo-400">
              {totpCode.slice(0, 3)} {totpCode.slice(3)}
            </span>
            <span className="rounded bg-zinc-100 px-2 py-0.5 font-mono text-xs text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
              {remaining}s
            </span>
            <button
              type="button"
              onClick={() => void copy("totp", totpCode)}
              className="rounded border border-zinc-200 p-1.5 dark:border-zinc-800"
            >
              {copiedKey === "totp" ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
        {totpErr && <p className="text-xs text-red-600">{totpErr}</p>}
      </div>

      {/* WebCrypto Key Pair Generator */}
      <div className="rounded-lg border border-zinc-200 bg-white p-4 space-y-3 dark:border-zinc-800 dark:bg-zinc-900/60">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
            Local PEM Key Pair Generator (WebCrypto)
          </h3>
          <div className="flex items-center gap-2">
            <select
              value={algo}
              onChange={(e) => setAlgo(e.target.value as "RSA" | "ECDSA")}
              className="rounded-md border border-zinc-200 bg-white px-2.5 py-1 text-xs dark:border-zinc-800 dark:bg-zinc-950"
            >
              <option value="ECDSA">ECDSA P-256</option>
              <option value="RSA">RSA-2048</option>
            </select>
            <button
              type="button"
              disabled={busy}
              onClick={() => void generateKeys()}
              className="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              <KeyRound className="h-3.5 w-3.5" />
              {busy ? "Generating..." : "Generate Key Pair"}
            </button>
          </div>
        </div>

        {pubPem && (
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {[
              { id: "pub", label: "Public Key (SPKI PEM)", val: pubPem },
              { id: "priv", label: "Private Key (PKCS#8 PEM)", val: privPem },
            ].map((item) => (
              <div key={item.id} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-zinc-500">{item.label}</span>
                  <button
                    type="button"
                    onClick={() => void copy(item.id, item.val)}
                    className="inline-flex items-center gap-1 text-[11px] text-zinc-600 dark:text-zinc-400"
                  >
                    {copiedKey === item.id ? "Copied" : "Copy"}
                  </button>
                </div>
                <textarea
                  readOnly
                  value={item.val}
                  rows={8}
                  className="w-full rounded border border-zinc-200 bg-zinc-50 p-2 font-mono text-[10px] dark:border-zinc-800 dark:bg-zinc-950"
                />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

