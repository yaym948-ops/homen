// homeN subscription for property companies: plan tiers by number of units, paid monthly or
// yearly (with a discount the system admin sets), a 14-day trial, then 7 days of grace before
// the company becomes read-only. Pure logic, shared with the web app.

import { addDays, addMonths, diffDays, type ISODate } from "./dates";

export const TRIAL_DAYS = 14;
export const GRACE_DAYS = 7;
/** Reminder on WhatsApp this many days before the paid period (or trial) ends. */
export const SUB_REMINDER_DAYS = 5;
/** The first subscription payment is refundable in full this many days after paying (terms §6). */
export const REFUND_DAYS = 7;

/** companyPlans/{id}: a tier set by the system admin. */
export interface CompanyPlan {
  name: string;
  /** Most units the company may hold on this plan; null = unlimited. */
  maxUnits: number | null;
  /** Halalas per month. The yearly price is derived from platform/pricing. */
  monthlyPrice: number;
  active: boolean;
  sort: number;
  /** Short line on the pricing card, e.g. "للمكاتب الصغيرة". */
  description?: string;
}

/** platform/pricing: public settings for the pricing page. */
export interface SubPricing {
  /** Months not charged when paying a year up front (e.g. 2 = pay 10, get 12). */
  yearlyFreeMonths: number;
}
export const DEFAULT_SUB_PRICING: SubPricing = { yearlyFreeMonths: 2 };

export type BillingPeriod = "monthly" | "yearly";

/** companies/{cid}.subscription. Missing = an account from before subscriptions (unrestricted). */
export interface CompanySubscription {
  /** "trial" until the first payment. */
  period: "trial" | BillingPeriod;
  planId: string | null;
  planName: string;
  maxUnits: number | null;
  /** First and last day covered (Riyadh dates, inclusive). */
  start: ISODate;
  end: ISODate;
  /** Epoch ms when the company turns read-only (end + grace). Firestore rules compare against this. */
  lockAt: number;
  /** Value (halalas) of what was paid for start..end, for the prorated credit on an upgrade. */
  amount?: number;
  /** Last period an end-of-period reminder was sent for ("<end>:<stage>"). */
  reminded?: string;
  /** createdAt of the order that set this period, so a late-confirmed older order can't overwrite it. */
  orderAt?: number;
  /** Set when the system admin grants or edits the period by hand. */
  manual?: boolean;
}

export type SubState = "none" | "trial" | "active" | "grace" | "readonly";

/** Riyadh midnight at the start of `d`, as epoch ms (Riyadh is UTC+3 all year). */
export function riyadhMidnight(d: ISODate): number {
  return Date.parse(`${d}T00:00:00+03:00`);
}

/** Read-only from the start of the day after the grace period. */
export function lockAtFor(end: ISODate): number {
  return riyadhMidnight(addDays(end, GRACE_DAYS + 1));
}

export function subState(s: CompanySubscription | undefined | null, today: ISODate): SubState {
  if (!s) return "none";
  if (today <= s.end) return s.period === "trial" ? "trial" : "active";
  if (today <= addDays(s.end, GRACE_DAYS)) return "grace";
  return "readonly";
}

/** Uses the stored lock time so the app, the server and the rules agree to the minute. */
export function isReadOnly(s: CompanySubscription | undefined | null, nowMs: number = Date.now()): boolean {
  return !!s && nowMs >= s.lockAt;
}

/** Days left in the current period (0 on its last day, negative once it has ended). */
export function daysLeft(s: CompanySubscription, today: ISODate): number {
  return diffDays(today, s.end);
}

export function trialFor(today: ISODate): CompanySubscription {
  const end = addDays(today, TRIAL_DAYS - 1);
  return { period: "trial", planId: null, planName: "تجربة مجانية", maxUnits: null, start: today, end, lockAt: lockAtFor(end) };
}

export function periodPrice(plan: Pick<CompanyPlan, "monthlyPrice">, period: BillingPeriod, pricing: SubPricing = DEFAULT_SUB_PRICING): number {
  if (period === "monthly") return plan.monthlyPrice;
  const free = Math.min(Math.max(Math.trunc(pricing.yearlyFreeMonths || 0), 0), 11);
  return plan.monthlyPrice * (12 - free);
}

export function planFits(plan: Pick<CompanyPlan, "maxUnits">, units: number): boolean {
  return plan.maxUnits == null || units <= plan.maxUnits;
}

export function canAddUnits(s: CompanySubscription | undefined | null, units: number, adding = 1): boolean {
  return !s || s.maxUnits == null || units + adding <= s.maxUnits;
}

/** Renewing a running paid period is possible in its last days. */
export const RENEW_WINDOW_DAYS = 30;

/** What a purchase does to the current subscription. */
export interface Purchase {
  /** The subscription's new coverage (start stays put when a renewal is queued after the current end). */
  start: ISODate;
  end: ISODate;
  /** Full price of the new period. */
  price: number;
  /** Prorated value left of the current paid period, taken off when upgrading now. */
  credit: number;
  /** What is charged now. */
  amount: number;
  /** Value of everything paid for start..end, used for a later prorated credit. */
  value: number;
  /** "now" replaces the current period today; "after" adds the new period after the current end. */
  when: "now" | "after";
}

/**
 * - Trial, grace or read-only: the new period starts today (an unused trial is not carried over).
 * - Paid and still running, same or cheaper plan: added after the current end (last 30 days only).
 * - Paid and still running, a bigger plan: starts today, minus the unused part of what was paid.
 * Returns a string when the purchase is not possible.
 */
export function purchaseFor(
  current: CompanySubscription | undefined | null,
  plan: Pick<CompanyPlan, "monthlyPrice">,
  currentPlan: Pick<CompanyPlan, "monthlyPrice"> | null,
  period: BillingPeriod,
  today: ISODate,
  pricing: SubPricing = DEFAULT_SUB_PRICING,
): Purchase | string {
  const price = periodPrice(plan, period, pricing);
  const months = period === "yearly" ? 12 : 1;
  const span = (start: ISODate) => addDays(addMonths(start, months), -1);
  if (current && subState(current, today) === "active") {
    const upgrade = !currentPlan || plan.monthlyPrice > currentPlan.monthlyPrice;
    if (!upgrade) {
      if (diffDays(today, current.end) > RENEW_WINDOW_DAYS) return `اشتراكك مدفوع حتى ${current.end}؛ التجديد متاح في آخر ${RENEW_WINDOW_DAYS} يوماً منه`;
      const next = addDays(current.end, 1);
      return { start: current.start, end: span(next), price, credit: 0, amount: price, value: (current.amount || 0) + price, when: "after" };
    }
    const total = diffDays(current.start, current.end) + 1;
    const left = Math.min(diffDays(today, current.end), total); // today is used, so it is not credited
    const credit = Math.max(0, Math.min(price - 100, Math.floor(((current.amount || 0) * left) / Math.max(total, 1))));
    return { start: today, end: span(today), price, credit, amount: price - credit, value: price, when: "now" };
  }
  return { start: today, end: span(today), price, credit: 0, amount: price, value: price, when: "now" };
}

/** Which reminder (if any) is due today: before the end, and on the first day of grace. */
export function subReminderDue(s: CompanySubscription | undefined | null, today: ISODate): "ending" | "ended" | null {
  if (!s) return null;
  const left = diffDays(today, s.end);
  const stage = left === SUB_REMINDER_DAYS || (s.period === "trial" && left === 2) ? "ending" : left === -1 ? "ended" : null;
  if (!stage || s.reminded === `${s.end}:${stage}:${left}`) return null;
  return stage;
}

export function reminderKey(s: CompanySubscription, today: ISODate, stage: "ending" | "ended"): string {
  return `${s.end}:${stage}:${diffDays(today, s.end)}`;
}

export const SUB_STATE_LABEL: Record<SubState, string> = {
  none: "بدون اشتراك",
  trial: "تجربة مجانية",
  active: "فعّال",
  grace: "مهلة السداد",
  readonly: "قراءة فقط",
};
