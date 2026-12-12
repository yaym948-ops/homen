/**
 * Managed units about to be vacated (or already vacant) that the broker could list for rent:
 * the bridge from property management to the broker section. Pure and shared.
 */
import { LISTING_CATEGORIES, type Listing } from "./broker";
import { addDays, diffDays } from "./dates";
import type { Contract, Property, Unit } from "./types";

/** Contracts ending within this many days are suggested. */
export const VACANCY_WINDOW_DAYS = 60;

export type VacancyReason = "notRenewing" | "ending" | "vacant";

export interface Vacancy {
  unitId: string;
  unitName: string;
  propertyName: string;
  city: string;
  district: string;
  reason: VacancyReason;
  /** Last day of the current contract (ending), or of the last contract (vacant), if any. */
  endDate?: string;
  /** Days until the unit is free; 0 when already vacant. */
  daysLeft: number;
  /** Yearly rent of the last contract, rounded to 100 riyals (halalas); 0 if unknown. */
  yearlyRent: number;
  /** First day the unit is free. */
  availableFrom: string;
  /** Key the broker can dismiss: the same unit comes back when its next contract ends. */
  key: string;
}

type Row<T> = T & { id: string };

/** Yearly rent from a contract's total and length. */
export function yearlyRentOf(c: Pick<Contract, "totalAmount" | "startDate" | "endDate">): number {
  const days = diffDays(c.startDate, c.endDate) + 1;
  if (!(days > 0)) return 0;
  return Math.round((c.totalAmount * 365) / days / 10_000) * 10_000;
}

/** Listing type guessed from the unit or property name ("شقة 12" → شقة), default شقة. */
export function categoryOf(unitName: string, propertyName = ""): string {
  const s = `${unitName} ${propertyName}`;
  return LISTING_CATEGORIES.find((c) => s.includes(c)) ?? (s.includes("معرض") ? "محل" : "شقة");
}

export function vacancies(
  units: Row<Unit>[],
  contracts: Row<Contract>[],
  properties: Row<Property>[],
  listings: Pick<Listing, "status" | "unitId" | "deal">[],
  today: string,
  dismissed: string[] = [],
): Vacancy[] {
  const listed = new Set(listings.filter((l) => l.status === "active" && l.deal === "rent" && l.unitId).map((l) => l.unitId!));
  const out: Vacancy[] = [];
  for (const u of units) {
    if (u.mode === "short" || listed.has(u.id)) continue;
    const mine = contracts.filter((c) => c.unitId === u.id).sort((a, b) => (a.endDate < b.endDate ? 1 : -1));
    const active = mine.filter((c) => c.status === "active");
    const last = mine[0];
    const p = properties.find((x) => x.id === u.propertyId);
    const base = { unitId: u.id, unitName: u.name, propertyName: p?.name ?? "", city: p?.city ?? "", district: p?.district ?? "" };
    if (!active.length) {
      if (u.status !== "vacant") continue;
      const key = `${u.id}@${last?.endDate ?? "vacant"}`;
      if (dismissed.includes(key)) continue;
      out.push({ ...base, reason: "vacant", endDate: last?.endDate, daysLeft: 0, yearlyRent: last ? yearlyRentOf(last) : 0, availableFrom: today, key });
      continue;
    }
    const cur = active.sort((a, b) => (a.endDate < b.endDate ? 1 : -1))[0];
    if (cur.startDate > today) continue; // the next term is already signed
    const left = diffDays(today, cur.endDate);
    if (left > VACANCY_WINDOW_DAYS || cur.renewalAnswer === "yes") continue;
    const key = `${u.id}@${cur.endDate}`;
    if (dismissed.includes(key)) continue;
    out.push({ ...base, reason: cur.renewalAnswer === "no" ? "notRenewing" : "ending", endDate: cur.endDate, daysLeft: Math.max(0, left), yearlyRent: yearlyRentOf(cur), availableFrom: addDays(cur.endDate, 1), key });
  }
  const rank: Record<VacancyReason, number> = { vacant: 0, notRenewing: 1, ending: 2 };
  return out.sort((a, b) => rank[a.reason] - rank[b.reason] || a.daysLeft - b.daysLeft);
}
