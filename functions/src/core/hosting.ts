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

export type CleaningStatus = "requested" | "awaiting_payment" | "scheduled" | "in_progress" | "done" | "cancelled";

/**
 * hosts/{uid}/cleanings/{id} — read by the host and by the assigned operator's staff.
 * The same shape is used for a property company's contract jobs at companies/{cid}/cleanings/{id}
 * (companyId set; hostName/hostPhone hold the company and its contact), so one ops app serves both.
 */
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
  /** Empty while a maintenance request waits for homeN to schedule it. */
  date: ISODate;
  origin: "checkout" | "one_time" | "contract" | "maintenance";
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
  /** Order and Moyasar payment that paid for this cleaning (billing "paid"), for refunds. */
  orderId?: string;
  paymentId?: string;
  cancelledAt?: number;
  cancelledBy?: "host" | "calendar";
  /** Cancelled less than 24 hours before: a package cleaning still counts, nothing is refunded. */
  lateCancel?: boolean;
  refund?: { amount: Halalas; status: "pending" | "refunded" | "failed"; paymentId?: string; at: number; error?: string };
  /* Company contract jobs only */
  companyId?: string;
  contractId?: string;
  kind?: "cleaning" | "maintenance";
  title?: string;
  description?: string;
  requestedBy?: string;
  /** Spare parts the technician needs; the company approves and pays before the job is closed. */
  parts?: { amount: Halalas; note: string; status: "proposed" | "paid" | "rejected"; at: number; orderId?: string; paymentId?: string };
}

/* ───────── Cleaning & maintenance contracts for property companies ───────── */

/** servicePlans/{id}: monthly cleaning contract for one unit of a property company, set by the system admin. */
export interface ServicePlan {
  name: string;
  visitsPerMonth: number;
  /** Monthly price per unit for the cleaning visits. */
  price: Halalas;
  /** Added per month when the contract includes maintenance (unlimited requests; parts paid separately). */
  maintenancePrice: Halalas;
  active: boolean;
  sort: number;
  description?: string;
}

export interface CareCycle {
  start: ISODate;
  end: ISODate;
  visits: number;
  maintenance: boolean;
  amount: Halalas;
  orderId: string;
  paymentId: string;
}

/** companies/{cid}/serviceContracts/{id}: booked by an agent, paid monthly, carried out by homeN's operators. */
export interface ServiceContract {
  unitId: string;
  unitName: string;
  propertyName: string;
  city: string;
  address?: string;
  mapUrl?: string;
  accessNotes?: string;
  contactName: string;
  contactPhone: string;
  planId: string;
  planName: string;
  visitsPerMonth: number;
  /** Whether the next month paid includes maintenance (each paid month keeps its own choice in cycles). */
  includesMaintenance: boolean;
  operatorId: string;
  /** Paid months, oldest first (last 24 kept). */
  cycles: CareCycle[];
  /** stopped = not renewed; the paid month still runs to its end. */
  stopped?: boolean;
  /** End date of the month whose renewal reminder was sent (so it goes once). */
  renewalReminded?: ISODate;
  createdBy: string;
  createdAt: number;
}

export type CareOrderItem =
  | { kind: "contract"; contractId: string; planId: string; maintenance: boolean; visits: number; amount: Halalas; label: string }
  | { kind: "parts"; jobId: string; amount: Halalas; label: string };

/** companies/{cid}/careOrders/{id}: what the company pays homeN through Moyasar. */
export interface CareOrder {
  items: CareOrderItem[];
  amount: Halalas;
  status: "awaiting_payment" | "paid" | "failed";
  paymentId?: string;
  createdBy: string;
  createdAt: number;
  paidAt?: number;
}

export function careMonthly(plan: Pick<ServicePlan, "price" | "maintenancePrice">, maintenance: boolean): Halalas {
  return plan.price + (maintenance ? plan.maintenancePrice : 0);
}

export function careCycleFor(c: Pick<ServiceContract, "cycles">, date: ISODate): CareCycle | null {
  return (c.cycles || []).find((x) => x.start <= date && date <= x.end) || null;
}

export type CareState = "pending" | "active" | "lapsed" | "stopped";
export function careState(c: Pick<ServiceContract, "cycles" | "stopped">, today: ISODate): CareState {
  if (careCycleFor(c, today)) return "active";
  if (c.stopped) return "stopped";
  return (c.cycles || []).length ? "lapsed" : "pending";
}

/** Next paid month: right after the current one (paying ahead), otherwise from today. */
export function nextCareCycle(c: Pick<ServiceContract, "cycles">, today: ISODate): { start: ISODate; end: ISODate } {
  const last = (c.cycles || []).at(-1);
  const start = last && last.end >= today ? addDays(last.end, 1) : today;
  return { start, end: addDays(addMonths(start, 1), -1) };
}

export const CARE_REMINDER_DAYS = 5;

/** The paid month that ends in 5 days, when the contract renews and has not been paid ahead. */
export function renewalDue(c: Pick<ServiceContract, "cycles" | "stopped" | "renewalReminded">, today: ISODate): CareCycle | null {
  const last = (c.cycles || []).at(-1);
  if (c.stopped || !last || last.end !== addDays(today, CARE_REMINDER_DAYS) || c.renewalReminded === last.end) return null;
  return last;
}

/** Paying ahead is allowed in the last 10 days of the running month, not further. */
export function canRenew(c: Pick<ServiceContract, "cycles">, today: ISODate): boolean {
  const last = (c.cycles || []).at(-1);
  return !last || last.end <= addDays(today, 10);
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

/** Cleanings start at noon (Riyadh) on their day; free cancellation ends 24 hours before. */
export const CLEANING_START_HOUR = 12;
export const FREE_CANCEL_HOURS = 24;

export function freeCancelDeadline(date: ISODate): number {
  return Date.parse(`${date}T${String(CLEANING_START_HOUR).padStart(2, "0")}:00:00+03:00`) - FREE_CANCEL_HOURS * 3600_000;
}

export type CancelOutcome =
  | { allowed: false; reason: string }
  | { allowed: true; free: boolean; effect: "nothing_due" | "quota_back" | "refund" | "counts" | "no_refund"; refund: Halalas; deadline: number };

/** What cancelling this cleaning now means for the host (terms §4). Shared by the server and the confirm dialog. */
export function cancelOutcome(c: Pick<Cleaning, "status" | "billing" | "price" | "date">, now: number): CancelOutcome {
  if (c.status === "in_progress" || c.status === "done") return { allowed: false, reason: "بدأ الفريق التنظيف أو أنجزه" };
  if (c.status === "cancelled") return { allowed: false, reason: "التنظيف ملغى مسبقاً" };
  const deadline = freeCancelDeadline(c.date);
  if (now >= deadline + FREE_CANCEL_HOURS * 3600_000) return { allowed: false, reason: "فات موعد التنظيف" };
  const free = now < deadline;
  if (c.status === "awaiting_payment" || c.billing === "unpaid") return { allowed: true, free: true, effect: "nothing_due", refund: 0, deadline };
  if (c.billing === "package") return { allowed: true, free, effect: free ? "quota_back" : "counts", refund: 0, deadline };
  return { allowed: true, free, effect: free ? "refund" : "no_refund", refund: free ? c.price : 0, deadline };
}

/** A package cleaning uses the cycle's quota unless it was cancelled in time. */
export function usesQuota(c: Pick<Cleaning, "billing" | "status" | "lateCancel">): boolean {
  return c.billing === "package" && (c.status !== "cancelled" || !!c.lateCancel);
}

export const CLEANING_STATUS_LABEL: Record<CleaningStatus, string> = {
  requested: "بانتظار الجدولة",
  awaiting_payment: "بانتظار الدفع",
  scheduled: "مجدول",
  in_progress: "قيد التنفيذ",
  done: "منجز",
  cancelled: "ملغى",
};
