import { useState } from "react";
import { calculateCidr } from "./netAndCurl";

export function NetSysStudio() {
  const [cidr, setCidr] = useState("192.168.1.0/24");
  const [perms, setPerms] = useState([true, true, true, true, false, true, true, false, true]);

  const parsed = calculateCidr(cidr);
  const groupVal = (start: number) =>
    (perms[start] ? 4 : 0) + (perms[start + 1] ? 2 : 0) + (perms[start + 2] ? 1 : 0);
  const octal = `${groupVal(0)}${groupVal(3)}${groupVal(6)}`;
  const sym = [0, 3, 6]
    .map((s) => `${perms[s] ? "r" : "-"}${perms[s + 1] ? "w" : "-"}${perms[s + 2] ? "x" : "-"}`)
    .join("");

  const toggle = (idx: number) =>
    setPerms((prev) => prev.map((v, i) => (i === idx ? !v : v)));

  return (
    <div className="space-y-5">
      {/* IPv4 CIDR Calculator */}
      <div className="rounded-lg border border-zinc-200 bg-white p-4 space-y-3 dark:border-zinc-800 dark:bg-zinc-900/60">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
          IPv4 Subnet / CIDR Calculator
        </h3>
        <input
          type="text"
          value={cidr}
          onChange={(e) => setCidr(e.target.value)}
          placeholder="e.g. 10.0.0.0/16"
          className="w-full rounded-md border border-zinc-200 bg-white px-3 py-1.5 font-mono text-xs dark:border-zinc-800 dark:bg-zinc-950"
        />
        {parsed ? (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 text-xs font-mono">
            {[
              ["Network", parsed.network],
              ["Broadcast", parsed.broadcast],
              ["Subnet Mask", parsed.mask],
              ["First Host", parsed.firstHost],
              ["Last Host", parsed.lastHost],
              ["Usable Hosts", parsed.usableHosts.toLocaleString()],
            ].map(([k, v]) => (
              <div key={k} className="rounded bg-zinc-50 p-2.5 dark:bg-zinc-950">
                <div className="font-sans text-[10px] uppercase text-zinc-400">{k}</div>
                <div className="mt-0.5 font-semibold text-zinc-900 dark:text-zinc-100">{v}</div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-red-600">Enter a valid IPv4 CIDR (e.g. 192.168.1.0/24).</p>
        )}
      </div>

      {/* Unix chmod Calculator */}
      <div className="rounded-lg border border-zinc-200 bg-white p-4 space-y-3 dark:border-zinc-800 dark:bg-zinc-900/60">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
            Unix chmod Permission Calculator
          </h3>
          <div className="font-mono text-xs font-semibold text-indigo-600 dark:text-indigo-400">
            chmod {octal} · -{sym}
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
          {(["Owner", "Group", "Public"] as const).map((group, gi) => (
            <div key={group} className="rounded border border-zinc-200 p-3 space-y-2 dark:border-zinc-800">
              <div className="font-semibold text-zinc-700 dark:text-zinc-300">{group}</div>
              {(["Read (4)", "Write (2)", "Execute (1)"] as const).map((lbl, bi) => (
                <label key={lbl} className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={perms[gi * 3 + bi]}
                    onChange={() => toggle(gi * 3 + bi)}
                  />
                  <span>{lbl}</span>
                </label>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

