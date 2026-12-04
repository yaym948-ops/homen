import { sar } from "./schedule";
import type { ISODate } from "./dates";
import type { Halalas, MessageKind } from "./types";

/**
 * Messages a business sends first on WhatsApp must use templates approved by Meta.
 * Each template below has its exact Arabic body (to submit for approval) and the order of its
 * {{n}} parameters. Keep the two in sync: `render` fills the body for the message log.
 */
export interface TemplateDef {
  name: string;
  body: string;
  /**
   * Quick-reply buttons, in order. Button text is fixed when Meta approves the template, so the
   * extension options must match EXTENSION_OPTIONS. Payloads are set per message.
   */
  buttons?: string[];
}

/** Extension lengths (days) offered by the template buttons, in button order. */
export const EXTENSION_OPTIONS = [7, 14] as const;

export const TEMPLATES: Record<Exclude<MessageKind, "other">, TemplateDef> = {
  reminder_before: {
    name: "homen_rent_reminder",
    body: "مرحباً {{1}}، نذكّركم بأن دفعة الإيجار للوحدة {{2}} بمبلغ {{3}} ريال تستحق بتاريخ {{4}}. للاستفسار تواصلوا مع {{5}}.",
    buttons: ["طلب مهلة 7 أيام", "طلب مهلة 14 يوماً"],
  },
  reminder_due: {
    name: "homen_rent_due_today",
    body: "مرحباً {{1}}، اليوم {{4}} موعد سداد دفعة الإيجار للوحدة {{2}} بمبلغ {{3}} ريال. نأمل السداد اليوم. {{5}}",
    buttons: ["طلب مهلة 7 أيام", "طلب مهلة 14 يوماً"],
  },
  late_notice: {
    name: "homen_rent_late",
    body: "مرحباً {{1}}، لم يصلنا سداد دفعة الإيجار للوحدة {{2}} بمبلغ {{3}} ريال المستحقة بتاريخ {{4}}. نرجو المبادرة بالسداد. {{5}}",
    buttons: ["طلب مهلة 7 أيام", "طلب مهلة 14 يوماً"],
  },
  final_warning: {
    name: "homen_rent_final_warning",
    body:
      "إشعار نهائي — {{1}}: لم يتم سداد دفعة الإيجار للوحدة {{2}} بمبلغ {{3}} ريال المستحقة بتاريخ {{4}}. " +
      "في حال عدم السداد قبل {{5}} سيتم رفع طلب تنفيذ عبر منصة ناجز استناداً إلى عقد الإيجار الموثّق في منصة إيجار بصفته سنداً تنفيذياً.",
  },
  extension_received: {
    name: "homen_extension_received",
    body: "تم استلام طلب المهلة حتى {{1}} للوحدة {{2}}، وسيتم الرد عليكم قريباً.",
  },
  extension_approved: {
    name: "homen_extension_approved",
    body: "تمت الموافقة على المهلة. موعد السداد الجديد للوحدة {{2}} هو {{1}}.",
  },
  extension_rejected: {
    name: "homen_extension_rejected",
    body: "نعتذر، لم تتم الموافقة على طلب المهلة للوحدة {{2}}. موعد السداد يبقى {{1}}.",
  },
  service_paid: {
    name: "homen_service_confirmed",
    body: "تم تأكيد طلب {{1}} للوحدة {{2}} بتاريخ {{3}}، بمبلغ {{4}} ريال. شكراً لكم.",
  },
};

export interface RentParams {
  tenantName: string;
  unitName: string;
  amount: Halalas;
  date: ISODate; // due date, or the deadline for the final warning
  company: string;
  /** For the final warning: payment deadline. Otherwise the company contact line. */
  extra?: string;
}

/** Parameters for rent templates in {{1}}..{{5}} order. */
export function rentParams(kind: MessageKind, p: RentParams): string[] {
  if (kind === "final_warning") {
    return [p.tenantName, p.unitName, sar(p.amount), p.date, p.extra ?? ""];
  }
  return [p.tenantName, p.unitName, sar(p.amount), p.date, p.extra ?? p.company];
}

export function render(kind: Exclude<MessageKind, "other">, params: string[]): string {
  return TEMPLATES[kind].body.replace(/\{\{(\d+)\}\}/g, (_, n) => params[+n - 1] ?? "");
}

/** Quick-reply payload for an extension request. Kept short: WhatsApp limits payloads to 256 chars. */
export function extensionPayload(companyId: string, installmentId: string, days: number): string {
  return `EXT|${companyId}|${installmentId}|${days}`;
}

export function parseExtensionPayload(p: string): { companyId: string; installmentId: string; days: number } | null {
  const m = /^EXT\|([A-Za-z0-9_-]{1,64})\|([A-Za-z0-9_-]{1,64})\|(\d{1,3})$/.exec(p);
  if (!m) return null;
  const days = +m[3];
  if (days < 1 || days > 90) return null;
  return { companyId: m[1], installmentId: m[2], days };
}

/** Normalizes Saudi phone numbers to 9665XXXXXXXX. Returns null if it cannot. */
export function normalizePhone(raw: string): string | null {
  const d = raw.replace(/[^\d]/g, "").replace(/^00/, "");
  if (/^9665\d{8}$/.test(d)) return d;
  if (/^05\d{8}$/.test(d)) return "966" + d.slice(1);
  if (/^5\d{8}$/.test(d)) return "966" + d;
  if (/^\d{10,15}$/.test(d) && !d.startsWith("0")) return d; // other countries, already international
  return null;
}
