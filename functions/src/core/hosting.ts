import { addDays, addMonths, type ISODate } from "./dates";
import type { Halalas } from "./types";

/**
 * homeN Hosting: a separate product for short-term hosts (Airbnb, Gathern, Booking…).
 * A host links each unit's calendar; every guest check-out becomes a cleaning. A cleaning is
 * covered by the unit's monthly package while the cycle's quota lasts; otherwise the host pays
 * for it once. Cleaners upload before/after photos, which the host sees on the unit page.
 */

/** plans/{id}: monthly package per unit, set by the system admin. */
export interface Plan {
  name: string;
  cleaningsPerMonth: number;
  /** Monthly price per unit. */
  price: Halalas;
  /** Price of each cleaning beyond the quota. */
  extraPrice: Halalas;
  active: boolean;
  sort: number;
  description?: string;
}

/** platform/hosting: prices for hosts without a package. */
export interface HostingPricing {
  oneTimePrice: Halalas;
  /** Added per bedroom above one. */
  perBedroom: Halalas;
}
export const DEFAULT_PRICING: HostingPricing = { oneTimePrice: 15000, perBedroom: 5000 };

/** operators/{id}: who cleans. homeN's own team, plus partner operators by city. */
export interface Operator {
  name: string;
  cities: string[];
  /** homeN's own team: the default for every new unit. */
  platform?: boolean;
  phone?: string;
  active: boolean;
  createdAt: number;
}

/** opStaff/{uid}: a cleaner or supervisor of one operator. */
export interface OpStaff {
  operatorId: string;
  name: string;
  email: string;
  phone?: string;
  role: "supervisor" | "cleaner";
}

/** hosts/{uid}: the host's account (one sign-in per host). */
export interface Host {
  name: string;
  email: string;
  phone: string;
  city: string;
  createdAt: number;
}

export interface Cycle {
  start: ISODate;
  end: ISODate;
  planId: string;
  planName: string;
  quota: number;
  extraPrice: Halalas;
}

/** hosts/{uid}/units/{id} */
export interface HostUnit {
  name: string;
  city: string;
  district?: string;
  address?: string;
  mapUrl?: string;
  /** Door code, key box… shown to the assigned cleaner only. */
  accessNotes?: string;
  bedrooms: number;
  calendarUrl?: string;
  calendarSource?: string;
  lastSyncAt?: number;
  lastError?: string | null;
  operatorId: string;
  /** Paid package months, oldest first (last 12 kept). */
  cycles: Cycle[];
  createdAt: number;
}

export type CleaningStatus = "awaiting_payment" | "scheduled" | "in_progress" | "done" | "cancelled";

/** hosts/{uid}/cleanings/{id} — read by the host and by the assigned operator's staff. */
export interface Cleaning {
  hostId: string;
  hostName: string;
  hostPhone: string;
  unitId: string;
  unitName: string;
  city: string;
  address?: string;
  mapUrl?: string;
  accessNotes?: string;
  date: ISODate;
  origin: "checkout" | "one_time";
  eventUid?: string;
  status: CleaningStatus;
  /** package = counted against the cycle's quota; paid = paid once; unpaid = waiting for the host. */
  billing: "package" | "paid" | "unpaid";
  price: Halalas;
  operatorId: string;
  assigneeUid?: string;
  assigneeName?: string;
  before: string[];
  after: string[];
  staffNotes?: string;
  startedAt?: number;
  doneAt?: number;
  createdAt: number;
}

export type OrderItem =
  | { kind: "subscription"; unitId: string; planId: string; amount: Halalas; label: string }
  | { kind: "cleaning"; cleaningId: string; amount: Halalas; label: string }
  | { kind: "one_time"; unitId: string; date: ISODate; amount: Halalas; label: string };

/** hosts/{uid}/orders/{id} */
export interface HostOrder {
  items: OrderItem[];
  amount: Halalas;
  status: "awaiting_payment" | "paid" | "failed";
  paymentId?: string;
  createdAt: number;
  paidAt?: number;
}

export function oneTimePrice(pricing: HostingPricing, bedrooms: number): Halalas {
  return pricing.oneTimePrice + Math.max(0, Math.round(bedrooms || 1) - 1) * pricing.perBedroom;
}

export function cycleFor(unit: Pick<HostUnit, "cycles">, date: ISODate): Cycle | null {
  return (unit.cycles || []).find((c) => c.start <= date && date <= c.end) || null;
}

/** The unit's package on a given day (today, usually), if any. */
export const activeCycle = cycleFor;

/**
 * Decides how a cleaning on `date` is billed.
 * `usedInCycle` counts package cleanings already scheduled in that date's cycle.
 */
export function coverage(
  unit: Pick<HostUnit, "cycles" | "bedrooms">,
  date: ISODate,
  usedInCycle: number,
  pricing: HostingPricing,
): { billing: "package" | "unpaid"; price: Halalas; cycle: Cycle | null } {
  const cycle = cycleFor(unit, date);
  if (cycle && usedInCycle < cycle.quota) return { billing: "package", price: 0, cycle };
  return { billing: "unpaid", price: cycle ? cycle.extraPrice : oneTimePrice(pricing, unit.bedrooms), cycle };
}

/**
 * The next month of a package: right after the current cycle if it is still running
 * (renewing early), otherwise from today.
 */
export function nextCycle(unit: Pick<HostUnit, "cycles">, plan: Plan & { id: string }, today: ISODate): Cycle {
  const last = (unit.cycles || []).at(-1);
  const start = last && last.end >= today ? addDays(last.end, 1) : today;
  return {
    start,
    end: addDays(addMonths(start, 1), -1),
    planId: plan.id,
    planName: plan.name,
    quota: plan.cleaningsPerMonth,
    extraPrice: plan.extraPrice,
  };
}

/** Cleanings are stored under a stable id per booking so repeated syncs never duplicate them. */
export function checkoutCleaningId(unitId: string, eventUid: string, date: ISODate): string {
  const safe = `${eventUid}|${date}`.replace(/[^A-Za-z0-9]/g, "").slice(-40);
  return `${unitId}_${safe}`;
}

export const CLEANING_STATUS_LABEL: Record<CleaningStatus, string> = {
  awaiting_payment: "بانتظار الدفع",
  scheduled: "مجدول",
  in_progress: "قيد التنفيذ",
  done: "منجز",
  cancelled: "ملغى",
};
