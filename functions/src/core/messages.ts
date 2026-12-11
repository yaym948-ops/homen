import { sar } from "./schedule";
import type { ISODate } from "./dates";
import type { Halalas, MessageKind } from "./types";

/**
 * Messages a business sends first on WhatsApp must use templates approved by Meta.
 * Each template below has its exact Arabic body (to submit for approval) and the order of its
 * {{n}} parameters. Keep the two in sync: `render` fills the body for the message log.
 * Meta rejects bodies that start or end with a parameter or number them out of order, so every
 * body uses {{1}}, {{2}}… in reading order and ends with fixed text.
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
    body: "مرحباً {{1}}، نذكّركم بأن دفعة الإيجار للوحدة {{2}} بمبلغ {{3}} ريال تستحق بتاريخ {{4}}. للاستفسار: {{5}}. إن سددتم بتحويل بنكي أو عبر سداد فأرسلوا صورة الإيصال هنا. ويمكنكم طلب مهلة من الأزرار أدناه.",
    buttons: ["طلب مهلة 7 أيام", "طلب مهلة 14 يوماً"],
  },
  reminder_due: {
    name: "homen_rent_due_today",
    body: "مرحباً {{1}}، تستحق اليوم دفعة الإيجار للوحدة {{2}} بمبلغ {{3}} ريال بتاريخ {{4}}. للاستفسار: {{5}}. نأمل السداد اليوم، وبعد التحويل أرسلوا صورة الإيصال هنا.",
    buttons: ["طلب مهلة 7 أيام", "طلب مهلة 14 يوماً"],
  },
  late_notice: {
    name: "homen_rent_late",
    body: "مرحباً {{1}}، لم يصلنا سداد دفعة الإيجار للوحدة {{2}} بمبلغ {{3}} ريال المستحقة بتاريخ {{4}}. للاستفسار: {{5}}. نرجو المبادرة بالسداد، وإن كنتم قد سددتم فأرسلوا صورة الإيصال هنا.",
    buttons: ["طلب مهلة 7 أيام", "طلب مهلة 14 يوماً"],
  },
  final_warning: {
    name: "homen_rent_final_warning",
    body:
      "إشعار نهائي من {{1}} إلى {{2}}: لم يتم سداد دفعة الإيجار للوحدة {{3}} بمبلغ {{4}} ريال المستحقة بتاريخ {{5}}. " +
      "في حال عدم السداد قبل {{6}} سيتم رفع طلب تنفيذ عبر منصة ناجز استناداً إلى عقد الإيجار الموثّق في منصة إيجار بصفته سنداً تنفيذياً. إن كنتم قد سددتم فأرسلوا صورة الإيصال هنا.",
  },
  extension_received: {
    name: "homen_extension_received",
    body: "تم استلام طلب المهلة للوحدة {{1}} حتى {{2}}، وسيتم الرد عليكم قريباً.",
  },
  extension_approved: {
    name: "homen_extension_approved",
    body: "تمت الموافقة على طلب المهلة للوحدة {{1}}. موعد السداد الجديد هو {{2}}، شكراً لكم.",
  },
  extension_rejected: {
    name: "homen_extension_rejected",
    body: "نعتذر، لم تتم الموافقة على طلب المهلة للوحدة {{1}}. موعد السداد يبقى {{2}}، شكراً لكم.",
  },
  cleaning_done: {
    name: "homen_cleaning_done",
    body: "تم تنظيف الوحدة {{1}} بتاريخ {{2}}، وأُرفقت {{3}} صور قبل وبعد التنظيف في حسابك على homeN. شكراً لكم.",
  },
  owner_statement: {
    name: "homen_owner_statement",
    body:
      "مرحباً {{1}}، ملخص كشف حساب أملاككم لدى {{2}} لشهر {{3}}: المحصّل من الإيجارات {{4}} ريال، والعمولة والمصاريف {{5}} ريال، والصافي {{6}} ريال، " +
      "والرصيد المستحق لكم بنهاية الشهر {{7}} ريال. لطلب الكشف التفصيلي: {{8}}. شكراً لكم.",
  },
  care_renewal: {
    name: "homen_care_renewal",
    body:
      "مرحباً {{1}}، ينتهي الشهر الحالي من عقد {{2}} للوحدة {{3}} بتاريخ {{4}}. " +
      "للتجديد بمبلغ {{5}} ريال افتح «عقود النظافة والصيانة» في homeN، لتستمر الزيارات دون انقطاع. شكراً لكم.",
  },
  sub_renewal: {
    name: "homen_subscription_renewal",
    body:
      "مرحباً {{1}}، ينتهي {{2}} في homeN بتاريخ {{3}}. " +
      "للتجديد افتح صفحة «الاشتراك» في homeN، لتستمر التذكيرات والعقود دون انقطاع. شكراً لكم.",
  },
  sub_ended: {
    name: "homen_subscription_ended",
    body:
      "مرحباً {{1}}، انتهى {{2}} في homeN بتاريخ {{3}}. " +
      "بياناتكم محفوظة، وسيتحول الحساب إلى القراءة فقط بتاريخ {{4}} ما لم يُجدَّد الاشتراك من صفحة «الاشتراك».",
  },
  rent_receipt: {
    name: "homen_rent_receipt",
    body: "مرحباً {{1}}، استلمنا دفعة الإيجار للوحدة {{2}} بمبلغ {{3}} ريال بتاريخ {{4}}. فاتورة الدفعة: {{5}} — مع تحيات {{6}}، شكراً لكم.",
  },
  receipt_rejected: {
    name: "homen_receipt_rejected",
    body: "نعتذر، لم نتمكن من اعتماد إيصال السداد للوحدة {{1}}، والسبب: {{2}}. للتواصل: {{3}}، شكراً لكم.",
  },
  renewal_offer: {
    name: "homen_renewal_offer",
    body: "مرحباً {{1}}، ينتهي عقد إيجار الوحدة {{2}} بتاريخ {{3}}. هل ترغبون في تجديد العقد؟ اختاروا من الأزرار أدناه، وللتواصل: {{4}}. شكراً لكم.",
    buttons: ["أرغب بالتجديد", "لا أرغب بالتجديد"],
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
    return [p.company, p.tenantName, p.unitName, sar(p.amount), p.date, p.extra ?? ""];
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

/** Days before a contract ends when the tenant is asked about renewing. */
export const RENEWAL_OFFER_DAYS = 30;

/** Quick-reply payloads for the renewal question, in button order (yes, no). */
export function renewalPayload(companyId: string, contractId: string, yes: boolean): string {
  return `REN|${companyId}|${contractId}|${yes ? "Y" : "N"}`;
}

export function parseRenewalPayload(p: string): { companyId: string; contractId: string; yes: boolean } | null {
  const m = /^REN\|([A-Za-z0-9_-]{1,64})\|([A-Za-z0-9_-]{1,64})\|([YN])$/.exec(p);
  return m ? { companyId: m[1], contractId: m[2], yes: m[3] === "Y" } : null;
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

/** A friendly reminder the staff send by hand from WhatsApp (wa.me link): due or overdue, with the amount and date. */
export function manualReminderText(p: { tenantName: string; unitName: string; amount: number; dueDate: string; company?: string }, today: string): string {
  const late = p.dueDate < today;
  const amount = `${Math.round(p.amount / 100).toLocaleString("en-US")} ريال`;
  return [
    `السلام عليكم ${p.tenantName}،`,
    late
      ? `نذكّركم بأن دفعة الإيجار للوحدة ${p.unitName} بمبلغ ${amount} كانت مستحقة بتاريخ ${p.dueDate} ولم تُسدد بعد.`
      : `نذكّركم بدفعة الإيجار للوحدة ${p.unitName} بمبلغ ${amount} المستحقة بتاريخ ${p.dueDate}.`,
    "إذا سددتم فنرجو إرسال إيصال التحويل، وشكراً لكم.",
    p.company ?? "",
  ].filter(Boolean).join("\n");
}

export const waUrl = (phone: string, text: string) => `https://wa.me/${phone.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;
