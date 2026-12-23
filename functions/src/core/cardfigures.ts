import type { InvestFigures } from "./invest";
import { investSpecs } from "./invest";

/** One figure in the listing's spec row: the value over its label; `accent` marks the return. */
export interface CardFigure { value: string; label: string; accent?: boolean }

type Figured = { deal: "sale" | "rent"; price: number; category: string; zone?: string; areaSqm?: number; rooms?: number; baths?: number; invest?: InvestFigures };

const num = (n: number) => n.toLocaleString("en-US");

/**
 * The spec row of the share pictures and the story video (one design for every listing): a sale with
 * investor figures leads with its return, occupancy and income; then the area, rooms, baths, the part of
 * the city and the type, as far as `max` allows.
 */
export function cardFigures(l: Figured, max = 4): CardFigure[] {
  const out: CardFigure[] = l.deal === "sale" ? investSpecs(l.price, l.invest).map(([value, label], i) => (i === 0 ? { value, label, accent: true } : { value, label })) : [];
  if (l.areaSqm) out.push({ value: `${num(l.areaSqm)} م²`, label: "المساحة" });
  if (l.rooms) out.push({ value: String(l.rooms), label: "غرف" });
  if (l.baths) out.push({ value: String(l.baths), label: "دورات مياه" });
  if (l.zone) out.push({ value: l.zone, label: "الجهة" });
  if (out.length < 2) out.push({ value: l.category, label: "النوع" });
  return out.slice(0, max);
}
