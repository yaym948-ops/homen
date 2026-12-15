export { sar, generateSchedule } from "../../../functions/src/core/schedule";
export { normalizePhone } from "../../../functions/src/core/messages";
export { todayRiyadh, addDays, diffDays } from "../../../functions/src/core/dates";
export type * from "../../../functions/src/core/types";
export type * from "../../../functions/src/core/hosting";
export { CLEANING_STATUS_LABEL, cancelOutcome, canRenew, careCycleFor, careMonthly, careState, cycleFor, nextCareCycle, oneTimePrice, DEFAULT_PRICING } from "../../../functions/src/core/hosting";

import type { InstallmentStatus, TaskStatus, ServiceOrderStatus, Role } from "../../../functions/src/core/types";

/** Saudi mobiles as people write them (05XXXXXXXX); other countries keep their +code. */
export const phoneText = (p?: string | null) => (!p ? "" : p.startsWith("9665") ? `0${p.slice(3)}` : p.startsWith("+") || p.startsWith("0") ? p : `+${p}`);

/** «الأربعاء 9 ديسمبر 2026» for an ISO date (Riyadh calendar, Western digits). */
export const dateLong = (iso: string) =>
  new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(iso + "T00:00:00Z"));

/** Gregorian month names as used in Saudi Arabia (index 0 = January). */
export const AR_MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
/** «ديسمبر 2026» for "2026-12" or a full ISO date. */
export const monthLabel = (iso: string) => `${AR_MONTHS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;

export const toHalalas = (sarValue: string | number) => Math.round(Number(sarValue) * 100);

export const INSTALLMENT_STATUS: Record<InstallmentStatus, { label: string; tone: string }> = {
  upcoming: { label: "قادمة", tone: "bg-slate-100 text-slate-600" },
  due: { label: "مستحقة", tone: "bg-brand-100 text-brand-800" },
  late: { label: "متأخرة", tone: "bg-amber-100 text-amber-800" },
  warned: { label: "أُرسل إنذار", tone: "bg-orange-100 text-orange-800" },
  execution: { label: "جاهزة لطلب التنفيذ", tone: "bg-red-100 text-red-800" },
  paid: { label: "مسددة", tone: "bg-saudi-100 text-saudi-700" },
};

export const TASK_STATUS: Record<TaskStatus, { label: string; tone: string }> = {
  pending: { label: "بانتظار التنفيذ", tone: "bg-amber-100 text-amber-800" },
  in_progress: { label: "قيد التنفيذ", tone: "bg-brand-100 text-brand-800" },
  done: { label: "مكتملة", tone: "bg-saudi-100 text-saudi-700" },
  cancelled: { label: "ملغاة", tone: "bg-slate-100 text-slate-500" },
};

export const ORDER_STATUS: Record<ServiceOrderStatus, { label: string; tone: string }> = {
  awaiting_payment: { label: "بانتظار الدفع", tone: "bg-slate-100 text-slate-600" },
  paid: { label: "مدفوع", tone: "bg-brand-100 text-brand-800" },
  scheduled: { label: "مجدول", tone: "bg-brand-100 text-brand-800" },
  done: { label: "منفّذ", tone: "bg-saudi-100 text-saudi-700" },
  cancelled: { label: "ملغى", tone: "bg-slate-100 text-slate-500" },
  failed: { label: "فشل الدفع", tone: "bg-red-100 text-red-700" },
};

export const ROLE_LABEL: Record<Role, string> = { admin: "مدير", agent: "وكيل", operations: "تشغيل", owner: "مالك" };

export const FREQUENCY_LABEL: Record<number, string> = { 1: "شهري", 3: "ربع سنوي", 6: "نصف سنوي", 12: "سنوي (دفعة واحدة)" };
export type * from "../../../functions/src/core/statement";
export { buildStatement, feeVatPct, monthRange, EXPENSE_CATEGORIES, paidDay } from "../../../functions/src/core/statement";

export {
  GRACE_DAYS, REFUND_DAYS, RENEW_WINDOW_DAYS, TRIAL_DAYS, SUB_STATE_LABEL, DEFAULT_SUB_PRICING, canAddUnits, daysLeft, isReadOnly, periodPrice, planFits, purchaseFor, subState,
} from "../../../functions/src/core/subscription";
export type { BillingPeriod, CompanyPlan, CompanySubscription, SubPricing, SubState } from "../../../functions/src/core/subscription";
