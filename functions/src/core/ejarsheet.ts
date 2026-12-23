// «نسخ إلى إيجار»: a contract's details laid out in the order the Ejar form asks for them, so the office can copy
// each value across instead of typing it again. Ejar has no open API, so nothing is sent: the office registers the
// contract there itself and pastes back the Ejar contract number.

import { generateSchedule, sar } from "./schedule";
import type { Frequency, Halalas } from "./types";

export interface EjarSheetInput {
  contract: {
    tenantName: string; tenantPhone: string; unitName: string; ownerName?: string;
    startDate: string; endDate: string; totalAmount: Halalas; frequency: Frequency; vat?: boolean;
  };
  tenant?: { nationalId?: string };
  owner?: { name?: string; phone?: string; nationalId?: string };
  unit?: { areaSqm?: number; bedrooms?: number };
  property?: { name?: string; city?: string; district?: string; deedNumber?: string; shortAddress?: string };
  installments: { dueDate: string; amount: Halalas }[];
}

/** One line of the sheet. A null value is something homeN does not keep: it is entered in Ejar directly. */
export interface SheetRow { label: string; value: string | null }
export interface SheetSection { title: string; rows: SheetRow[] }

const FREQ: Record<number, string> = { 1: "شهري", 3: "ربع سنوي", 6: "نصف سنوي", 12: "سنوي" };

/** 9665XXXXXXXX → 05XXXXXXXX (the way it is typed in Saudi forms); anything else as it is. */
const localPhone = (p?: string) => (!p ? null : p.startsWith("9665") ? `0${p.slice(3)}` : p);
const text = (v?: string | number | null) => (v === undefined || v === null || String(v).trim() === "" ? null : String(v).trim());
/** Money for a form field: riyals, no thousands separators. */
const riyals = (h: Halalas) => sar(h).replace(/,/g, "");

export function ejarSheet(i: EjarSheetInput): SheetSection[] {
  const c = i.contract;
  return [
    { title: "المؤجر", rows: [
      { label: "الاسم", value: text(i.owner?.name) ?? text(c.ownerName) },
      { label: "رقم الهوية", value: text(i.owner?.nationalId) },
      { label: "الجوال", value: localPhone(i.owner?.phone) },
    ] },
    { title: "المستأجر", rows: [
      { label: "الاسم", value: text(c.tenantName) },
      { label: "رقم الهوية", value: text(i.tenant?.nationalId) },
      { label: "الجوال", value: localPhone(c.tenantPhone) },
    ] },
    { title: "العقار والوحدة", rows: [
      { label: "المدينة", value: text(i.property?.city) },
      { label: "الحي", value: text(i.property?.district) },
      { label: "اسم العقار", value: text(i.property?.name) },
      { label: "الوحدة", value: text(c.unitName) },
      { label: "المساحة (م²)", value: text(i.unit?.areaSqm) },
      { label: "عدد الغرف", value: text(i.unit?.bedrooms) },
      { label: "رقم الصك", value: text(i.property?.deedNumber) },
      { label: "العنوان الوطني", value: text(i.property?.shortAddress) },
    ] },
    { title: "العقد", rows: [
      { label: "تاريخ البداية", value: c.startDate },
      { label: "تاريخ النهاية", value: c.endDate },
      { label: "قيمة العقد (ريال)", value: riyals(c.totalAmount) },
      { label: "دورية الدفع", value: FREQ[c.frequency] ?? null },
      { label: "ضريبة القيمة المضافة", value: c.vat ? "تُضاف 15%" : "لا" },
    ] },
  ];
}

/**
 * The payment schedule to compare with Ejar's: the contract's own installments when it has them, otherwise worked
 * out from its dates, amount and frequency the same way homeN splits contracts.
 */
export function ejarSchedule(
  c: Pick<EjarSheetInput["contract"], "startDate" | "endDate" | "totalAmount" | "frequency">,
  insts: { seq: number; dueDate: string; amount: Halalas }[],
): { dueDate: string; amount: Halalas }[] {
  const own = insts.length ? [...insts].sort((a, b) => a.seq - b.seq) : (() => { try { return generateSchedule(c); } catch { return []; } })();
  return own.map((i) => ({ dueDate: i.dueDate, amount: i.amount }));
}

/** The whole sheet as one plain text («نسخ الكل»), missing values flagged, then the payment schedule. */
export function ejarSheetText(sections: SheetSection[], installments: { dueDate: string; amount: Halalas }[]): string {
  const parts = sections.map((s) => [s.title, ...s.rows.map((r) => `${r.label}: ${r.value ?? "(أدخله في إيجار)"}`)].join("\n"));
  if (installments.length) parts.push(["جدول الدفعات", ...installments.map((x, k) => `${k + 1}) ${x.dueDate} — ${riyals(x.amount)} ريال`)].join("\n"));
  return parts.join("\n\n");
}

/** Only the digits of what was typed or pasted, Arabic digits made Latin (an ID or deed number). */
export function digitsOnly(raw: string): string {
  return raw.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/\D/g, "");
}

/**
 * The national address in its short form (4 Latin letters then 4 digits, e.g. RRRD2929), cleaned of spaces, made
 * upper case, Arabic digits made Latin. "" for empty input, null when it is not in that form.
 */
export function shortAddress(raw: string): string | null {
  const v = raw.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/\s+/g, "").toUpperCase();
  return !v ? "" : /^[A-Z]{4}[0-9]{4}$/.test(v) ? v : null;
}

/** An Ejar contract number as pasted: Arabic digits made Latin, spaces dropped. Null when empty or too long. */
export function ejarNumber(raw: string): string | null {
  const v = raw.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/\s+/g, "");
  return v && v.length <= 40 ? v : null;
}
