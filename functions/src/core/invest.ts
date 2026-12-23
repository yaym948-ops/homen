/**
 * Investor figures of a sale listing (the «المستثمر» template and the public page's investment summary).
 * Amounts are halalas a year; occupancy is a whole percent.
 */
export interface InvestFigures {
  /** Annual rental income. */
  income: number;
  /** Annual running costs (maintenance, management, utilities). */
  expenses?: number;
  /** Share of units rented, 0–100. */
  occupancyPct?: number;
  /** Number of units in the building. */
  units?: number;
}


/** Gross and net yield on the asking price, in percent to one decimal; null when they cannot be worked out. */
export function investSummary(price: number, inv: InvestFigures | undefined | null): { gross: number; netIncome: number; net: number } | null {
  if (!inv || !(price > 0) || !(inv.income > 0)) return null;
  const netIncome = inv.income - (inv.expenses ?? 0);
  // Tenths of a percent from whole numbers first (income × 1000 ÷ price), so an exact half such as 7.25% rounds up.
  const pct = (x: number) => Math.round((x * 1000) / price) / 10;
  return { gross: pct(inv.income), netIncome, net: pct(netIncome) };
}

const dayNo = (iso: string) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 86_400_000;

/**
 * The building's figures from homeN's own records: the active contracts running today, each turned into a
 * year's rent, and the share of its units they cover. Only totals come out; nothing about the tenants.
 */
export function investFromRecords(
  units: { id: string }[],
  contracts: { unitId: string; startDate: string; endDate: string; totalAmount: number; status: string }[],
  today: string,
): { income: number; occupancyPct: number; units: number } {
  const ids = new Set(units.map((u) => u.id));
  const rented = new Set<string>();
  let income = 0;
  for (const c of contracts) {
    if (c.status !== "active" || !ids.has(c.unitId) || c.startDate > today || c.endDate < today) continue;
    const months = Math.max(1, Math.round((dayNo(c.endDate) - dayNo(c.startDate) + 1) / 30.4375));
    income += Math.round((c.totalAmount * 12) / months);
    rented.add(c.unitId);
  }
  return { income, occupancyPct: units.length ? Math.round((rented.size / units.length) * 100) : 0, units: units.length };
}

const sar = (h: number) => Math.round(h / 100).toLocaleString("en-US");

/** The three figures the investor pictures show in place of the specs: value, label. */
export function investSpecs(price: number, inv: InvestFigures | undefined | null): [string, string][] {
  const s = investSummary(price, inv);
  if (!s || !inv) return [];
  return [
    [`${s.gross}%`, "العائد السنوي"],
    inv.occupancyPct != null ? [`${inv.occupancyPct}%`, "الإشغال"] : inv.units ? [String(inv.units), "وحدة"] : [`${s.net}%`, "العائد الصافي"],
    [sar(inv.income), "الدخل السنوي"],
  ];
}

const whole = (n: unknown) => typeof n === "number" && Number.isInteger(n) && n >= 0;

/** The same checks the security rules make. */
export function validInvest(inv: InvestFigures): boolean {
  return whole(inv.income) && inv.income > 0
    && (inv.expenses == null || whole(inv.expenses))
    && (inv.units == null || whole(inv.units))
    && (inv.occupancyPct == null || (whole(inv.occupancyPct) && inv.occupancyPct <= 100));
}
