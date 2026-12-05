export type UnitCategory = "length" | "mass" | "data" | "speed" | "temp";

const FACTORS: Record<Exclude<UnitCategory, "temp">, Record<string, number>> = {
  length: {
    mm: 0.001,
    cm: 0.01,
    m: 1,
    km: 1000,
    in: 0.0254,
    ft: 0.3048,
    yd: 0.9144,
    mi: 1609.344,
  },
  mass: {
    mg: 0.001,
    g: 1,
    kg: 1000,
    oz: 28.349523125,
    lb: 453.59237,
  },
  data: {
    B: 1,
    KB: 1000,
    MB: 1e6,
    GB: 1e9,
    TB: 1e12,
    KiB: 1024,
    MiB: 1024 ** 2,
    GiB: 1024 ** 3,
  },
  speed: {
    "m/s": 1,
    "km/h": 1 / 3.6,
    mph: 0.44704,
    knots: 0.514444,
  },
};

export const UNIT_LISTS: Record<UnitCategory, string[]> = {
  length: Object.keys(FACTORS.length),
  mass: Object.keys(FACTORS.mass),
  data: Object.keys(FACTORS.data),
  speed: Object.keys(FACTORS.speed),
  temp: ["°C", "°F", "K"],
};

export function convertUnit(
  value: number,
  category: UnitCategory,
  from: string,
  to: string
): number {
  if (!Number.isFinite(value)) return NaN;
  if (from === to) return value;
  if (category === "temp") {
    const celsius =
      from === "°C" ? value : from === "°F" ? ((value - 32) * 5) / 9 : value - 273.15;
    if (to === "°C") return celsius;
    if (to === "°F") return (celsius * 9) / 5 + 32;
    return celsius + 273.15;
  }
  const table = FACTORS[category];
  const base = value * (table[from] ?? 1);
  return base / (table[to] ?? 1);
}

export function computeMargin(cost: number, revenue: number) {
  const profit = revenue - cost;
  const marginPct = revenue > 0 ? (profit / revenue) * 100 : 0;
  const markupPct = cost > 0 ? (profit / cost) * 100 : 0;
  return { profit, marginPct, markupPct };
}

export function computeCompoundInterest(
  principal: number,
  annualRatePct: number,
  years: number,
  compoundsPerYear = 12
) {
  const r = annualRatePct / 100;
  const finalAmount =
    principal * Math.pow(1 + r / compoundsPerYear, compoundsPerYear * years);
  return { finalAmount, interestEarned: finalAmount - principal };
}

export function computeMonthlyLoan(
  principal: number,
  annualRatePct: number,
  years: number
) {
  const n = Math.max(1, Math.round(years * 12));
  const r = annualRatePct / 100 / 12;
  const monthly =
    r === 0
      ? principal / n
      : (principal * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1);
  const totalPaid = monthly * n;
  return { monthly, totalPaid, totalInterest: totalPaid - principal };
}

