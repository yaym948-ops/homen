import type { ListingDeal } from "./broker";

/** One priced property: an office listing or a saved market ad. Price in halalas. */
export interface PricePoint { city?: string; district?: string; deal?: ListingDeal; category?: string; price?: number; areaSqm?: number; from: "own" | "market" }

export interface DistrictPrice {
  district: string;
  /** How many prices the figures rest on, and where they came from. */
  n: number; own: number; market: number;
  /** Halalas: per m² for sales with an area, else the total (yearly for rent). */
  median: number; low: number; high: number;
}
export type PriceMetric = "sqm" | "total";

const fold = (s: string) => s.replace(/[ً-ْـ]/g, "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/^حي\s+/, "").replace(/^ال/, "").replace(/\s+/g, " ").trim();
const q = (s: number[], p: number) => { const i = (s.length - 1) * p, lo = Math.floor(i), hi = Math.ceil(i); return Math.round(s[lo] + (s[hi] - s[lo]) * (i - lo)); };

/** Sales are compared per m² (house sizes differ too much for totals); rent by the yearly amount. */
export const metricFor = (deal: ListingDeal): PriceMetric => (deal === "sale" ? "sqm" : "total");

// Prices outside these (riyals) are typos or a different unit (monthly rent, a price per m² typed as total…).
const SANE: Record<PriceMetric, [number, number]> = { sqm: [100, 100_000], total: [3_000, 2_000_000_000] };

/**
 * Price figures per district of one city, for one deal (and one property type when given).
 * Keyed by the folded district name so it lines up with the district map.
 */
export function districtPrices(points: PricePoint[], city: string, deal: ListingDeal, category?: string): Map<string, DistrictPrice> {
  const metric = metricFor(deal);
  const groups = new Map<string, { district: string; v: number[]; own: number; market: number }>();
  for (const p of points) {
    if (!p.district || !p.price || p.deal !== deal || !p.city || fold(p.city) !== fold(city)) continue;
    if (category && p.category !== category) continue;
    const v = metric === "sqm" ? (p.areaSqm && p.areaSqm >= 20 ? p.price / p.areaSqm : NaN) : p.price;
    if (!Number.isFinite(v) || v / 100 < SANE[metric][0] || v / 100 > SANE[metric][1]) continue;
    const k = fold(p.district);
    const g = groups.get(k) ?? { district: p.district.trim().replace(/^حي\s+/, ""), v: [], own: 0, market: 0 };
    g.v.push(v); g[p.from]++;
    groups.set(k, g);
  }
  const out = new Map<string, DistrictPrice>();
  for (const [k, g] of groups) {
    const s = g.v.sort((a, b) => a - b);
    out.set(k, { district: g.district, n: s.length, own: g.own, market: g.market, median: q(s, 0.5), low: q(s, 0.25), high: q(s, 0.75) });
  }
  return out;
}

/** Five colour classes by quantile of the district medians, so a few luxury districts don't flatten the rest. */
export function priceBreaks(prices: Iterable<DistrictPrice>, steps = 5): number[] {
  const m = [...prices].map((p) => p.median).sort((a, b) => a - b);
  if (!m.length) return [];
  const out: number[] = [];
  for (let i = 1; i < steps; i++) out.push(q(m, i / steps));
  return [...new Set(out)];
}
export const priceStep = (v: number, breaks: number[]) => breaks.filter((b) => v > b).length;

/* ───────── Demand: what clients ask for vs what the office has ───────── */

export interface DemandLead { name?: string; city?: string; deal?: ListingDeal; categories?: string[]; districts?: string[]; zones?: string[]; budgetMax?: number; open: boolean }
export interface DemandListing { city?: string; deal?: ListingDeal; category?: string; district?: string; active: boolean }
export interface DistrictDemand { district: string; leads: number; listings: number; names: string[]; budgets: number[] }

/**
 * Per district of a city: open clients asking for it and the office's active listings there.
 * A client counts once in every district they named; one with only zones (or no place) counts in
 * `wide`, since they would take more than one district.
 */
export function districtDemand(leads: DemandLead[], listings: DemandListing[], city: string, deal: ListingDeal, category?: string): { map: Map<string, DistrictDemand>; wide: number } {
  const map = new Map<string, DistrictDemand>();
  const at = (d: string) => { const k = fold(d); let e = map.get(k); if (!e) map.set(k, e = { district: d.trim().replace(/^حي\s+/, ""), leads: 0, listings: 0, names: [], budgets: [] }); return e; };
  const inCity = (c?: string) => !!c && fold(c) === fold(city);
  let wide = 0;
  for (const l of leads) {
    if (!l.open || l.deal !== deal || !inCity(l.city)) continue;
    if (category && l.categories?.length && !l.categories.includes(category)) continue;
    const ds = [...new Map((l.districts ?? []).filter((d) => d.trim()).map((d) => [fold(d), d])).values()];
    if (!ds.length) { wide++; continue; }
    for (const d of ds) { const e = at(d); e.leads++; if (l.name) e.names.push(l.name); if (l.budgetMax) e.budgets.push(l.budgetMax); }
  }
  for (const l of listings) {
    if (!l.active || l.deal !== deal || !inCity(l.city) || !l.district) continue;
    if (category && l.category !== category) continue;
    at(l.district).listings++;
  }
  return { map, wide };
}

/** Typical budget of the clients asking for a district (halalas), or undefined. */
export const medianBudget = (d: DistrictDemand) => (d.budgets.length ? q([...d.budgets].sort((a, b) => a - b), 0.5) : undefined);
/** Demand class 0–4 from the number of clients (1, 2, 3–4, 5–9, 10+); -1 = nobody asking. */
export const demandStep = (n: number) => (n <= 0 ? -1 : n === 1 ? 0 : n === 2 ? 1 : n <= 4 ? 2 : n <= 9 ? 3 : 4);
/** Gap class: -2/-1 more listings than clients, 0 balanced, 1/2 more clients than listings. */
export const gapStep = (d: Pick<DistrictDemand, "leads" | "listings">) => { const g = d.leads - d.listings; return g === 0 ? 0 : g > 0 ? (g >= 3 ? 2 : 1) : (g <= -3 ? -2 : -1); };
