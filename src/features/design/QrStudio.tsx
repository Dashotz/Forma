import { Download } from "lucide-react";
import QRCode from "qrcode";
import { useEffect, useState } from "react";

type QrMode = "text" | "wifi" | "vcard";

export function QrStudio() {
  const [mode, setMode] = useState<QrMode>("text");
  const [text, setText] = useState("https://github.com/Dashotz");
  const [ssid, setSsid] = useState("MyWiFi");
  const [wifiPass, setWifiPass] = useState("");
  const [wifiSec, setWifiSec] = useState<"WPA" | "WEP" | "nopass">("WPA");
  const [fullName, setFullName] = useState("Alex Rivera");
  const [phone, setPhone] = useState("+63 917 000 0000");
  const [email, setEmail] = useState("hello@example.com");
  const [pngUrl, setPngUrl] = useState<string>("");
  const [svgStr, setSvgStr] = useState<string>("");
  const [error, setError] = useState<string | null>(null);

  const payload =
    mode === "text"
      ? text
      : mode === "wifi"
        ? `WIFI:T:${wifiSec};S:${ssid};P:${wifiPass};;`
        : `BEGIN:VCARD\nVERSION:3.0\nFN:${fullName}\nTEL:${phone}\nEMAIL:${email}\nEND:VCARD`;

  useEffect(() => {
    if (!payload.trim()) {
      setPngUrl("");
      setSvgStr("");
      return;
    }
    let cancelled = false;
    void Promise.all([
      QRCode.toDataURL(payload, { width: 360, margin: 2 }),
      QRCode.toString(payload, { type: "svg", margin: 2 }),
    ])
      .then(([dataUrl, svg]) => {
        if (!cancelled) {
          setPngUrl(dataUrl);
          setSvgStr(svg);
          setError(null);
        }
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      });
    return () => {
      cancelled = true;
    };
  }, [payload]);

  const downloadPng = () => {
    if (!pngUrl) return;
    const a = document.createElement("a");
    a.href = pngUrl;
    a.download = "forma-qr.png";
    a.click();
  };

  const downloadSvg = () => {
    if (!svgStr) return;
    const blob = new Blob([svgStr], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "forma-qr.svg";
    a.click();
    URL.revokeObjectURL(url);
  };

  const pill = (active: boolean) =>
    `rounded-md border px-2.5 py-1.5 text-xs font-medium ${
      active
        ? "border-indigo-500 bg-indigo-50 text-indigo-700 dark:border-indigo-400/70 dark:bg-indigo-500/15 dark:text-indigo-300"
        : "border-zinc-200 bg-white text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400"
    }`;

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
      <div className="rounded-lg border border-zinc-200 bg-white p-4 space-y-3 dark:border-zinc-800 dark:bg-zinc-900/60">
        <div className="flex flex-wrap gap-1.5">
          <button type="button" onClick={() => setMode("text")} className={pill(mode === "text")}>
            URL / Text
          </button>
          <button type="button" onClick={() => setMode("wifi")} className={pill(mode === "wifi")}>
            Wi-Fi Network
          </button>
          <button type="button" onClick={() => setMode("vcard")} className={pill(mode === "vcard")}>
            Contact vCard
          </button>
        </div>

        {mode === "text" && (
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={5}
            placeholder="Enter URL or text..."
            className="w-full rounded-md border border-zinc-200 bg-white p-2.5 font-mono text-xs dark:border-zinc-800 dark:bg-zinc-950"
          />
        )}

        {mode === "wifi" && (
          <div className="space-y-2.5 text-xs">
            <input
              type="text"
              value={ssid}
              onChange={(e) => setSsid(e.target.value)}
              placeholder="Wi-Fi Network Name (SSID)"
              className="w-full rounded-md border border-zinc-200 bg-white px-3 py-1.5 dark:border-zinc-800 dark:bg-zinc-950"
            />
            <input
              type="password"
              value={wifiPass}
              onChange={(e) => setWifiPass(e.target.value)}
              placeholder="Wi-Fi Password"
              className="w-full rounded-md border border-zinc-200 bg-white px-3 py-1.5 dark:border-zinc-800 dark:bg-zinc-950"
            />
            <select
              value={wifiSec}
              onChange={(e) => setWifiSec(e.target.value as "WPA" | "WEP" | "nopass")}
              className="w-full rounded-md border border-zinc-200 bg-white px-3 py-1.5 dark:border-zinc-800 dark:bg-zinc-950"
            >
              <option value="WPA">WPA / WPA2 / WPA3</option>
              <option value="WEP">WEP</option>
              <option value="nopass">Open (No Password)</option>
            </select>
          </div>
        )}

        {mode === "vcard" && (
          <div className="space-y-2.5 text-xs">
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Full Name"
              className="w-full rounded-md border border-zinc-200 bg-white px-3 py-1.5 dark:border-zinc-800 dark:bg-zinc-950"
            />
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Phone Number"
              className="w-full rounded-md border border-zinc-200 bg-white px-3 py-1.5 dark:border-zinc-800 dark:bg-zinc-950"
            />
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email Address"
              className="w-full rounded-md border border-zinc-200 bg-white px-3 py-1.5 dark:border-zinc-800 dark:bg-zinc-950"
            />
          </div>
        )}

        {error && <p className="text-xs text-red-600">{error}</p>}
      </div>

      <div className="flex flex-col items-center justify-center rounded-lg border border-zinc-200 bg-white p-5 space-y-4 dark:border-zinc-800 dark:bg-zinc-900/60">
        {pngUrl ? (
          <img
            src={pngUrl}
            alt="Generated QR code"
            className="h-56 w-56 rounded-lg border border-zinc-200 bg-white p-2"
          />
        ) : (
          <div className="flex h-56 w-56 items-center justify-center rounded-lg border border-dashed border-zinc-300 text-xs text-zinc-400">
            Enter content to preview QR
          </div>
        )}
        <div className="flex flex-wrap justify-center gap-2">
          <button
            type="button"
            disabled={!pngUrl}
            onClick={downloadPng}
            className="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" />
            Download PNG
          </button>
          <button
            type="button"
            disabled={!svgStr}
            onClick={downloadSvg}
            className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
          >
            <Download className="h-3.5 w-3.5" />
            Download SVG
          </button>
        </div>
      </div>
    </div>
  );
}

