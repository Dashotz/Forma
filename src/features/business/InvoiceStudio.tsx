import { Plus, Printer, Trash2 } from "lucide-react";
import { useState } from "react";

interface LineItem {
  id: number;
  description: string;
  qty: number;
  rate: number;
}

export function InvoiceStudio() {
  const [docType, setDocType] = useState<
    "INVOICE" | "RECEIPT" | "QUOTE" | "PURCHASE ORDER" | "PACKING SLIP" | "EXPENSE REPORT"
  >("INVOICE");
  const [docNumber, setDocNumber] = useState("INV-2026-001");
  const [currency, setCurrency] = useState("₱");
  const [fromName, setFromName] = useState("Your Studio / Business");
  const [toName, setToName] = useState("Client Name");
  const [taxPct, setTaxPct] = useState(12);
  const [items, setItems] = useState<LineItem[]>([
    { id: 1, description: "Design & Development Services", qty: 1, rate: 15000 },
  ]);

  const subtotal = items.reduce((s, it) => s + it.qty * it.rate, 0);
  const taxAmt = subtotal * (taxPct / 100);
  const total = subtotal + taxAmt;

  const addItem = () =>
    setItems((prev) => [
      ...prev,
      { id: Date.now(), description: "Line item", qty: 1, rate: 0 },
    ]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              "INVOICE",
              "RECEIPT",
              "QUOTE",
              "PURCHASE ORDER",
              "PACKING SLIP",
              "EXPENSE REPORT",
            ] as const
          ).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setDocType(t)}
              className={`rounded-md border px-2.5 py-1 text-xs font-medium ${
                docType === t
                  ? "border-indigo-500 bg-indigo-50 text-indigo-700 dark:border-indigo-400/70 dark:bg-indigo-500/15 dark:text-indigo-300"
                  : "border-zinc-200 bg-white text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400"
              }`}
            >
              {t}
            </button>
          ))}
          <select
            value={currency}
            onChange={(e) => setCurrency(e.target.value)}
            className="rounded-md border border-zinc-200 bg-white px-2 py-1 text-xs dark:border-zinc-800 dark:bg-zinc-900"
          >
            {["₱", "$", "€", "£", "¥"].map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500"
        >
          <Printer className="h-3.5 w-3.5" />
          Print / Save as PDF
        </button>
      </div>

      {/* Printable Document Card */}
      <div className="rounded-lg border border-zinc-200 bg-white p-6 space-y-5 text-zinc-900 shadow-xs dark:border-zinc-800 dark:bg-zinc-900/80 dark:text-zinc-100">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-zinc-200 pb-4 dark:border-zinc-800">
          <div>
            <div className="text-xl font-bold tracking-tight">{docType}</div>
            <input
              type="text"
              value={docNumber}
              onChange={(e) => setDocNumber(e.target.value)}
              className="mt-1 bg-transparent font-mono text-xs text-zinc-500 focus:outline-none"
            />
          </div>
          <div className="text-right text-xs text-zinc-500">
            Date: {new Date().toLocaleDateString()}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 text-xs">
          <label className="space-y-1">
            <span className="text-[11px] uppercase tracking-wider text-zinc-400">From</span>
            <input
              type="text"
              value={fromName}
              onChange={(e) => setFromName(e.target.value)}
              className="w-full rounded border border-zinc-200 bg-transparent px-2.5 py-1.5 font-medium dark:border-zinc-800"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[11px] uppercase tracking-wider text-zinc-400">Bill To</span>
            <input
              type="text"
              value={toName}
              onChange={(e) => setToName(e.target.value)}
              className="w-full rounded border border-zinc-200 bg-transparent px-2.5 py-1.5 font-medium dark:border-zinc-800"
            />
          </label>
        </div>

        <div className="space-y-2">
          {items.map((item) => (
            <div key={item.id} className="grid grid-cols-12 items-center gap-2 text-xs">
              <input
                type="text"
                value={item.description}
                onChange={(e) =>
                  setItems((prev) =>
                    prev.map((x) =>
                      x.id === item.id ? { ...x, description: e.target.value } : x
                    )
                  )
                }
                className="col-span-6 rounded border border-zinc-200 bg-transparent px-2.5 py-1.5 dark:border-zinc-800"
              />
              <input
                type="number"
                min={1}
                value={item.qty}
                onChange={(e) =>
                  setItems((prev) =>
                    prev.map((x) =>
                      x.id === item.id ? { ...x, qty: Number(e.target.value) || 0 } : x
                    )
                  )
                }
                className="col-span-2 rounded border border-zinc-200 bg-transparent px-2 py-1.5 font-mono text-right dark:border-zinc-800"
              />
              <input
                type="number"
                min={0}
                value={item.rate}
                onChange={(e) =>
                  setItems((prev) =>
                    prev.map((x) =>
                      x.id === item.id ? { ...x, rate: Number(e.target.value) || 0 } : x
                    )
                  )
                }
                className="col-span-3 rounded border border-zinc-200 bg-transparent px-2 py-1.5 font-mono text-right dark:border-zinc-800"
              />
              <button
                type="button"
                onClick={() => setItems((prev) => prev.filter((x) => x.id !== item.id))}
                className="col-span-1 flex justify-center text-zinc-400 hover:text-red-500 print:hidden"
                aria-label="Remove item"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
          <button
            type="button"
            onClick={addItem}
            className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-500 print:hidden"
          >
            <Plus className="h-3.5 w-3.5" />
            Add line item
          </button>
        </div>

        <div className="ml-auto max-w-xs space-y-1.5 border-t border-zinc-200 pt-3 text-xs font-mono dark:border-zinc-800">
          <div className="flex justify-between">
            <span className="font-sans text-zinc-500">Subtotal</span>
            <span>{currency}{subtotal.toFixed(2)}</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <label className="font-sans text-zinc-500 flex items-center gap-1.5">
              <span>Tax %</span>
              <input
                type="number"
                min={0}
                max={50}
                value={taxPct}
                onChange={(e) => setTaxPct(Number(e.target.value) || 0)}
                className="w-14 rounded border border-zinc-200 bg-transparent px-1.5 py-0.5 text-right font-mono dark:border-zinc-800"
              />
            </label>
            <span>{currency}{taxAmt.toFixed(2)}</span>
          </div>
          <div className="flex justify-between border-t border-zinc-200 pt-2 text-sm font-bold dark:border-zinc-800">
            <span className="font-sans">Total</span>
            <span>{currency}{total.toFixed(2)}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

