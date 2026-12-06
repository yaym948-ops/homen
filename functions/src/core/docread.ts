// Turning what the model read off a contract or invoice into form values. Pure and shared.

import type { ISODate } from "./dates";
import { normalizePhone } from "./messages";

/** A date exactly as written on the document: Saudi contracts are often in Hijri (Umm al-Qura). */
export interface ReadDate {
  calendar: "gregorian" | "hijri";
  year: number;
  month: number;
  day: number;
}

const hijriFmt = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura", { timeZone: "UTC", year: "numeric", month: "numeric", day: "numeric" });

function hijriParts(t: number): { y: number; m: number; d: number } {
  const p = Object.fromEntries(hijriFmt.formatToParts(new Date(t)).map((x) => [x.type, x.value]));
  return { y: parseInt(p.year, 10), m: parseInt(p.month, 10), d: parseInt(p.day, 10) };
}

const iso = (t: number) => new Date(t).toISOString().slice(0, 10);

/** Umm al-Qura Hijri → Gregorian, using the runtime's ICU calendar. Null when the date doesn't exist. */
export function hijriToGregorian(y: number, m: number, d: number): ISODate | null {
  if (!(y > 1300 && y < 1600 && m >= 1 && m <= 12 && d >= 1 && d <= 30)) return null;
  const DAY = 86400000;
  // 1 Muharram 1 AH ≈ 622-07-16; a Hijri year averages 354.367 days.
  const est = Date.UTC(622, 6, 16) + Math.round(((y - 1) * 354.367 + (m - 1) * 29.53 + (d - 1)) * DAY);
  for (let off = 0; off <= 45; off++) {
    for (const t of [est + off * DAY, est - off * DAY]) {
      const h = hijriParts(t);
      if (h.y === y && h.m === m && h.d === d) return iso(t);
    }
  }
  return null;
}

export function readDateToISO(r: ReadDate | null | undefined): ISODate | null {
  if (!r || !r.year || !r.month || !r.day) return null;
  if (r.calendar === "hijri") return hijriToGregorian(r.year, r.month, r.day);
  const t = Date.UTC(r.year, r.month - 1, r.day);
  const out = iso(t);
  return r.year > 1900 && r.year < 2200 && new Date(t).getUTCDate() === r.day ? out : null;
}

/** What the model returns for a lease (every field may be missing on the document). */
export interface ContractRead {
  tenantName: string | null;
  tenantPhone: string | null;
  nationalId: string | null;
  ejarNumber: string | null;
  startDate: ReadDate | null;
  endDate: ReadDate | null;
  /** Total rent for the whole contract term, SAR. */
  totalAmount: number | null;
  /** Annual rent, SAR, when only that is written. */
  annualRent: number | null;
  paymentsPerYear: number | null;
  propertyName: string | null;
  unitName: string | null;
}

export interface ContractDraft {
  tenantName: string;
  tenantPhone: string;
  nationalId: string;
  ejarNumber: string;
  startDate: string;
  endDate: string;
  total: string;
  frequency: string;
  propertyName: string;
  unitName: string;
  /** Fields that could not be read, for the "please check" note. */
  missing: string[];
}

const digits = (s: string) => s.replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x0660)).replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 0x06f0));
const clean = (s: string | null | undefined) => (s || "").trim();

export function contractDraft(r: ContractRead): ContractDraft {
  const start = readDateToISO(r.startDate);
  const end = readDateToISO(r.endDate);
  let total = r.totalAmount && r.totalAmount > 0 ? r.totalAmount : null;
  if (!total && r.annualRent && start && end) {
    // Annual rent × years of the term (rounded to whole months).
    const [sy, sm, sd] = start.split("-").map(Number);
    const [ey, em, ed] = end.split("-").map(Number);
    const months = Math.max(1, Math.round((ey - sy) * 12 + (em - sm) + (ed - sd + 1) / 30));
    total = Math.round((r.annualRent * months) / 12);
  }
  const per = r.paymentsPerYear;
  const freq = per === 12 ? 1 : per === 4 ? 3 : per === 2 ? 6 : per === 1 ? 12 : null;
  const phone = r.tenantPhone ? normalizePhone(digits(r.tenantPhone)) : null;
  const d: ContractDraft = {
    tenantName: clean(r.tenantName),
    tenantPhone: phone ? `0${phone.slice(3)}` : clean(r.tenantPhone && digits(r.tenantPhone)),
    nationalId: digits(clean(r.nationalId)).replace(/\D/g, ""),
    ejarNumber: digits(clean(r.ejarNumber)).replace(/\s/g, ""),
    startDate: start || "",
    endDate: end || "",
    total: total ? String(Math.round(total * 100) / 100) : "",
    frequency: freq ? String(freq) : "",
    propertyName: clean(r.propertyName),
    unitName: clean(r.unitName),
    missing: [],
  };
  const labels: [keyof ContractDraft, string][] = [
    ["tenantName", "اسم المستأجر"], ["tenantPhone", "الجوال"], ["startDate", "البداية"], ["endDate", "النهاية"], ["total", "القيمة"], ["frequency", "دورية الدفع"],
  ];
  d.missing = labels.filter(([k]) => !d[k]).map(([, l]) => l);
  return d;
}

export interface InvoiceRead {
  vendor: string | null;
  invoiceNumber: string | null;
  date: ReadDate | null;
  /** Grand total paid, SAR, including VAT. */
  total: number | null;
  vat: number | null;
  category: string | null;
  description: string | null;
}

export interface InvoiceDraft {
  date: string;
  amount: string;
  category: string;
  description: string;
  missing: string[];
}

export function invoiceDraft(r: InvoiceRead, categories: readonly string[], today: ISODate): InvoiceDraft {
  const date = readDateToISO(r.date);
  const desc = [clean(r.description), clean(r.vendor) && `— ${clean(r.vendor)}`, clean(r.invoiceNumber) && `(فاتورة ${digits(clean(r.invoiceNumber))})`].filter(Boolean).join(" ");
  const d: InvoiceDraft = {
    date: date && date <= today ? date : "",
    amount: r.total && r.total > 0 ? String(Math.round(r.total * 100) / 100) : "",
    category: r.category && categories.includes(r.category) ? r.category : "أخرى",
    description: desc.slice(0, 200),
    missing: [],
  };
  d.missing = [!d.date && "التاريخ", !d.amount && "المبلغ"].filter((x): x is string => !!x);
  return d;
}

/** What the model returns for a bank transfer receipt a tenant sent on WhatsApp. */
export interface ReceiptRead {
  /** False when the picture is not a payment or transfer receipt at all. */
  isReceipt: boolean;
  amount: number | null;
  date: ReadDate | null;
  payerName: string | null;
  bank: string | null;
  reference: string | null;
  /** Free text the payer wrote on the transfer (where an invoice number may be). */
  note: string | null;
}

export interface ReceiptDraft {
  isReceipt: boolean;
  /** Halalas, or null when unread. */
  amount: number | null;
  date: string;
  payerName: string;
  bank: string;
  reference: string;
  note: string;
}

export function receiptDraft(r: ReceiptRead): ReceiptDraft {
  return {
    isReceipt: !!r.isReceipt,
    amount: r.amount && r.amount > 0 ? Math.round(r.amount * 100) : null,
    date: readDateToISO(r.date) || "",
    payerName: clean(r.payerName),
    bank: clean(r.bank),
    reference: digits(clean(r.reference)).replace(/\s/g, ""),
    note: clean(r.note).slice(0, 200),
  };
}
