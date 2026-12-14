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
