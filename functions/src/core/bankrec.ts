// Bank statement reconciliation: reads the credits out of a statement sheet and matches each to a
// tenant's unpaid installment. Only confident matches are applied automatically; the rest are
// suggested to the agent. Pure and shared (the browser parses, the server matches and applies).

import { diffDays, type ISODate } from "./dates";
import { num, parseDate, text, type Cell } from "./dataimport";
import type { Halalas } from "./types";

export interface BankLine {
  /** Stable id of the line, so uploading the same statement twice applies nothing twice. */
  key: string;
  date: ISODate;
  amount: Halalas;
  description: string;
}

const HEAD = {
  date: /تاريخ|date/i,
  credit: /دائن|إيداع|ايداع|وارد|credit|deposit/i,
  debit: /مدين|سحب|صادر|debit|withdraw/i,
  amount: /المبلغ|مبلغ|amount/i,
  desc: /الوصف|البيان|التفاصيل|تفاصيل|ملاحظ|description|narrative|details|particulars|remarks/i,
  ref: /مرجع|reference|ref\b/i,
};

/** FNV-1a, enough to tell statement lines apart. */
function hash(s: string): string {
  let h = 0x811c9dc5;
  for (const ch of s) h = Math.imul(h ^ ch.codePointAt(0)!, 0x01000193) >>> 0;
  return h.toString(36);
}

/**
 * Reads incoming transfers from a statement sheet (rows of cells, header within the first 15 rows).
 * Accepts separate credit/debit columns or one signed amount column.
 */
export function parseStatement(rows: Cell[][]): { lines: BankLine[]; error?: string } {
  const find = (row: Cell[], re: RegExp, not?: RegExp) => row.findIndex((c) => re.test(text(c)) && !(not && not.test(text(c))));
  let h = -1;
  let col = { date: -1, credit: -1, debit: -1, amount: -1, desc: -1, ref: -1 };
  for (let i = 0; i < Math.min(rows.length, 15) && h < 0; i++) {
    const r = rows[i] || [];
    const c = {
      date: find(r, HEAD.date),
      credit: find(r, HEAD.credit),
      debit: find(r, HEAD.debit),
      amount: find(r, HEAD.amount, /رصيد|balance/i),
      desc: find(r, HEAD.desc),
      ref: find(r, HEAD.ref),
    };
    if (c.date >= 0 && (c.credit >= 0 || c.amount >= 0)) [h, col] = [i, c];
  }
  if (h < 0) return { lines: [], error: "لم نجد أعمدة التاريخ والمبلغ (أو الدائن) في الكشف" };
  const seen = new Map<string, number>();
  const lines: BankLine[] = [];
  for (const r of rows.slice(h + 1)) {
    if (!r) continue;
    const date = parseDate(r[col.date]);
    let v: number | null;
    if (col.credit >= 0) v = num(r[col.credit]);
    else {
      v = num(r[col.amount]);
      if (col.debit >= 0 && num(r[col.debit])) v = null;
    }
    if (!date || !v || v <= 0) continue;
    const amount = Math.round(v * 100);
    const description = [col.desc >= 0 ? text(r[col.desc]) : "", col.ref >= 0 && col.ref !== col.desc ? text(r[col.ref]) : ""].filter(Boolean).join(" — ").slice(0, 300);
    const base = `${date}|${amount}|${description}`;
    const n = (seen.get(base) || 0) + 1;
    seen.set(base, n);
    lines.push({ key: hash(`${base}|${n}`) + amount.toString(36), date, amount, description });
  }
  return { lines };
}

export interface RecInstallment {
  id: string;
  contractId: string;
  seq: number;
  dueDate: ISODate;
  amount: Halalas;
  tenantName: string;
  unitName: string;
}

export interface RecClaim {
  id: string;
  installmentId: string;
  amount: Halalas | null;
  date: string;
  reference: string;
  payerName: string;
}

export interface LineResult {
  key: string;
  status: "auto" | "suggest" | "none";
  installmentId?: string;
  claimId?: string;
  /** Why it was matched (shown to the agent). */
  reason?: string;
  /** For suggestions: installments the agent can pick from, best first. */
  candidates?: string[];
}

/** Arabic letters folded so names written differently still meet (أحمد / احمد, فاطمة / فاطمه). */
export function fold(s: string): string {
  return s
    .replace(/[ً-ْـ]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x0660))
    .toUpperCase();
}

const STOP = new Set(["عبد", "بن", "ابن", "بنت", "ال", "ابو", "ام"]);
function nameTokens(name: string): string[] {
  return fold(name).split(/[^\p{L}\p{N}]+/u).filter((t) => t.length >= 3 && !STOP.has(t));
}
/** The tenant's name is on the transfer: at least two of its words, or all if it has fewer. */
function nameOn(desc: string, name: string): boolean {
  const t = nameTokens(name);
  if (!t.length) return false;
  const words = new Set(fold(desc).split(/[^\p{L}\p{N}]+/u));
  return t.filter((x) => words.has(x)).length >= Math.min(2, t.length);
}
const digitsOf = (s: string) => fold(s).replace(/[^0-9A-Z]/g, "");

/**
 * Matches statement credits to unpaid installments. Automatic only when sure:
 * 1. a tenant's WhatsApp receipt with the same reference number, or the same amount within 5 days
 *    and the payer's name on the transfer;
 * 2. the invoice number on the transfer and the exact amount;
 * 3. the tenant's name on the transfer, the exact amount, due within 60 days before or 20 after.
 * Otherwise installments of the same amount (or the named tenant's) are suggested.
 */
export function reconcile(lines: BankLine[], open: RecInstallment[], claims: RecClaim[], invoiceNo: (i: { contractId: string; seq: number }) => string): LineResult[] {
  const used = new Set<string>();
  const byId = new Map(open.map((i) => [i.id, i]));
  const sorted = [...open].sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const near = (i: RecInstallment, l: BankLine, before: number, after: number) => {
    const d = diffDays(i.dueDate, l.date); // positive: paid after the due date
    return d <= before && d >= -after;
  };
  const out: LineResult[] = [];
  for (const l of [...lines].sort((a, b) => a.date.localeCompare(b.date))) {
    const desc = fold(l.description);
    const descDigits = digitsOf(l.description);
    const take = (inst: RecInstallment, reason: string, claimId?: string): LineResult => {
      used.add(inst.id);
      return { key: l.key, status: "auto", installmentId: inst.id, reason, ...(claimId ? { claimId } : {}) };
    };
    let r: LineResult | null = null;

    for (const c of claims) {
      const inst = byId.get(c.installmentId);
      if (!inst || used.has(inst.id)) continue;
      const ref = digitsOf(c.reference);
      const byRef = ref.length >= 6 && descDigits.includes(ref) && (c.amount == null || c.amount === l.amount);
      const byName = c.amount === l.amount && !!c.date && Math.abs(diffDays(c.date, l.date)) <= 5 && !!c.payerName && nameOn(l.description, c.payerName);
      if (byRef || byName) {
        r = take(inst, byRef ? "رقم مرجع الإيصال المرسل على واتساب" : "إيصال واتساب بنفس المبلغ واسم المحوِّل", c.id);
        break;
      }
    }
    if (!r) {
      const inst = sorted.find((i) => !used.has(i.id) && i.amount === l.amount && desc.replace(/\s/g, "").includes(invoiceNo(i)));
      if (inst) r = take(inst, "رقم الفاتورة في وصف الحوالة");
    }
    const named = sorted.filter((i) => !used.has(i.id) && nameOn(l.description, i.tenantName));
    if (!r) {
      const inst = named.find((i) => i.amount === l.amount && near(i, l, 60, 20));
      if (inst) r = take(inst, "اسم المستأجر في الحوالة والمبلغ مطابق");
    }
    if (!r) {
      const same = sorted
        .filter((i) => !used.has(i.id) && i.amount === l.amount && near(i, l, 90, 30))
        .sort((a, b) => Math.abs(diffDays(a.dueDate, l.date)) - Math.abs(diffDays(b.dueDate, l.date)));
      const candidates = [...new Set([...named.slice(0, 3), ...same].map((i) => i.id))].slice(0, 6);
      r = candidates.length ? { key: l.key, status: "suggest", candidates } : { key: l.key, status: "none" };
    }
    out.push(r);
  }
  return out;
}
