import { useState } from "react";
import {
  computeCompoundInterest,
  computeMargin,
  computeMonthlyLoan,
  convertUnit,
  UNIT_LISTS,
  type UnitCategory,
} from "./calcUtils";

export function UnitFinanceStudio() {
  const [cat, setCat] = useState<UnitCategory>("length");
  const [val, setVal] = useState("1");
  const [fromU, setFromU] = useState("km");
  const [toU, setToU] = useState("mi");

  const [cost, setCost] = useState("60");
  const [rev, setRev] = useState("100");
  const [principal, setPrincipal] = useState("10000");
  const [rate, setRate] = useState("7");
  const [years, setYears] = useState("5");

  const units = UNIT_LISTS[cat];
  const converted = convertUnit(Number(val), cat, fromU, toU);
  const margin = computeMargin(Number(cost) || 0, Number(rev) || 0);
  const compound = computeCompoundInterest(
    Number(principal) || 0,
    Number(rate) || 0,
    Number(years) || 0
  );
  const loan = computeMonthlyLoan(
    Number(principal) || 0,
    Number(rate) || 0,
    Number(years) || 1
  );

  const onSelectCat = (next: UnitCategory) => {
    setCat(next);
    setFromU(UNIT_LISTS[next][0]);
    setToU(UNIT_LISTS[next][1] ?? UNIT_LISTS[next][0]);
  };

  return (
    <div className="space-y-5">
      {/* Unit Converter */}
      <div className="rounded-lg border border-zinc-200 bg-white p-4 space-y-3 dark:border-zinc-800 dark:bg-zinc-900/60">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
          Universal Unit Converter
        </h3>
        <div className="flex flex-wrap gap-1.5">
          {(["length", "mass", "temp", "data", "speed"] as const).map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => onSelectCat(c)}
              className={`rounded-md border px-2.5 py-1 text-xs font-medium capitalize ${
                cat === c
                  ? "border-indigo-500 bg-indigo-50 text-indigo-700 dark:border-indigo-400/70 dark:bg-indigo-500/15 dark:text-indigo-300"
                  : "border-zinc-200 bg-white text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400"
              }`}
            >
              {c}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
          <input
            type="number"
            value={val}
            onChange={(e) => setVal(e.target.value)}
            className="rounded-md border border-zinc-200 bg-white px-3 py-1.5 font-mono text-xs dark:border-zinc-800 dark:bg-zinc-950"
          />
          <select
            value={fromU}
            onChange={(e) => setFromU(e.target.value)}
            className="rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs dark:border-zinc-800 dark:bg-zinc-950"
          >
            {units.map((u) => (
              <option key={u} value={u}>{u}</option>
            ))}
          </select>
          <select
            value={toU}
            onChange={(e) => setToU(e.target.value)}
            className="rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs dark:border-zinc-800 dark:bg-zinc-950"
          >
            {units.map((u) => (
              <option key={u} value={u}>{u}</option>
            ))}
          </select>
          <div className="flex items-center rounded-md border border-indigo-200 bg-indigo-50/70 px-3 py-1.5 font-mono text-xs font-semibold text-indigo-800 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-200">
            {Number.isFinite(converted) ? Number(converted.toPrecision(8)) : "—"} {toU}
          </div>
        </div>
      </div>

      {/* Margin & Finance */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-lg border border-zinc-200 bg-white p-4 space-y-3 dark:border-zinc-800 dark:bg-zinc-900/60">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
            Profit Margin &amp; Markup
          </h3>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <label className="space-y-1">
              <span className="text-zinc-500">Cost</span>
              <input
                type="number"
                value={cost}
                onChange={(e) => setCost(e.target.value)}
                className="w-full rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 font-mono dark:border-zinc-800 dark:bg-zinc-950"
              />
            </label>
            <label className="space-y-1">
              <span className="text-zinc-500">Revenue / Price</span>
              <input
                type="number"
                value={rev}
                onChange={(e) => setRev(e.target.value)}
                className="w-full rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 font-mono dark:border-zinc-800 dark:bg-zinc-950"
              />
            </label>
          </div>
          <div className="grid grid-cols-3 gap-2 text-xs font-mono">
            <div className="rounded bg-zinc-50 p-2 dark:bg-zinc-950">
              <div className="text-[10px] font-sans text-zinc-400">Profit</div>
              <div className="font-semibold">{margin.profit.toFixed(2)}</div>
            </div>
            <div className="rounded bg-zinc-50 p-2 dark:bg-zinc-950">
              <div className="text-[10px] font-sans text-zinc-400">Margin</div>
              <div className="font-semibold">{margin.marginPct.toFixed(2)}%</div>
            </div>
            <div className="rounded bg-zinc-50 p-2 dark:bg-zinc-950">
              <div className="text-[10px] font-sans text-zinc-400">Markup</div>
              <div className="font-semibold">{margin.markupPct.toFixed(2)}%</div>
            </div>
          </div>
        </div>

        <div className="rounded-lg border border-zinc-200 bg-white p-4 space-y-3 dark:border-zinc-800 dark:bg-zinc-900/60">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
            Compound Interest &amp; Loan EMI
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
            <label className="space-y-1">
              <span className="text-zinc-500">Principal</span>
              <input
                type="number"
                value={principal}
                onChange={(e) => setPrincipal(e.target.value)}
                className="w-full rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 font-mono dark:border-zinc-800 dark:bg-zinc-950"
              />
            </label>
            <label className="space-y-1">
              <span className="text-zinc-500">Rate % / yr</span>
              <input
                type="number"
                value={rate}
                onChange={(e) => setRate(e.target.value)}
                className="w-full rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 font-mono dark:border-zinc-800 dark:bg-zinc-950"
              />
            </label>
            <label className="space-y-1">
              <span className="text-zinc-500">Years</span>
              <input
                type="number"
                value={years}
                onChange={(e) => setYears(e.target.value)}
                className="w-full rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 font-mono dark:border-zinc-800 dark:bg-zinc-950"
              />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs font-mono">
            <div className="rounded bg-zinc-50 p-2 dark:bg-zinc-950">
              <div className="text-[10px] font-sans text-zinc-400">Compound Final (monthly)</div>
              <div className="font-semibold">{compound.finalAmount.toFixed(2)}</div>
            </div>
            <div className="rounded bg-zinc-50 p-2 dark:bg-zinc-950">
              <div className="text-[10px] font-sans text-zinc-400">Monthly Loan EMI</div>
              <div className="font-semibold">{loan.monthly.toFixed(2)} / mo</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

