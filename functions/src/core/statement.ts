import type { ISODate } from "./dates";
import type { Halalas, Installment } from "./types";

/**
 * Owner statement: what tenants paid for the owner's units, minus the management fee and the
 * property's expenses, minus what the company already transferred to the owner.
 * The fee is a percentage of what was actually collected (not of what was due).
 */

/** companies/{cid}/owners/{id} */
export interface OwnerAccount {
  name: string;
  phone: string;
  iban?: string;
  /** National ID or commercial registration number, for Ejar contracts. */
  nationalId?: string;
  /** Management fee, % of collected rent. */
  managementFeePct?: number;
  createdAt?: number;
  /** The owner's private statement link (/ow/{token}); null once stopped. */
  portalToken?: string | null;
  /** The last monthly statement sent: which month, when, and how (the 1st-of-month job or the office by hand). */
  statementSent?: { month: string; at: number; by: "auto" | "manual" };
}

export const EXPENSE_CATEGORIES = ["صيانة", "كهرباء", "مياه", "نظافة", "مصاعد", "حراسة", "تأمين", "رسوم حكومية", "أخرى"] as const;

/** companies/{cid}/expenses/{id}: paid by the company on the owner's behalf. */
export interface Expense {
  ownerId: string;
  propertyId: string;
  propertyName: string;
  unitId?: string;
  unitName?: string;
  date: ISODate;
  amount: Halalas;
  category: string;
  description?: string;
  /** Storage path of the invoice / receipt. */
  attachmentPath?: string;
  createdBy: string;
  createdAt: number;
}

/** companies/{cid}/payouts/{id}: money the company transferred to the owner. */
export interface Payout {
  ownerId: string;
  date: ISODate;
  amount: Halalas;
  method: "transfer" | "cash" | "cheque";
  reference?: string;
  note?: string;
  createdBy: string;
  createdAt: number;
}

export interface StatementLine {
  date: ISODate;
  label: string;
  amount: Halalas;
}

export interface Statement {
  from: ISODate;
  to: ISODate;
  feePct: number;
  /** VAT on the management fee (0 when the office does not charge it). */
  vatPct: number;
  opening: Halalas;
  collected: Halalas;
  fee: Halalas;
  /** VAT charged on the fee. */
  feeVat: Halalas;
  expenses: Halalas;
  /** collected − fee − feeVat − expenses */
  net: Halalas;
  payouts: Halalas;
  /** opening + net − payouts: what the company still owes the owner (negative: owner owes). */
  closing: Halalas;
  collections: StatementLine[];
  expenseLines: (StatementLine & { category: string; attachmentPath?: string })[];
  payoutLines: StatementLine[];
}

/** Riyadh calendar day of a timestamp. */
export const riyadhDay = (ms: number): ISODate => new Date(ms + 3 * 3_600_000).toISOString().slice(0, 10);

export const fee = (collected: Halalas, pct: number): Halalas => Math.round((collected * Math.max(0, pct || 0)) / 100);

/** Saudi VAT rate. */
export const VAT_PCT = 15;
/** VAT the office adds to its management fee: only a VAT-registered office that turned it on. */
export const feeVatPct = (c: { vatNumber?: string; feeVat?: boolean } | null | undefined): number => (c?.vatNumber && c.feeVat ? VAT_PCT : 0);

export const paidDay = (i: Pick<Installment, "paidAt" | "dueDate">): ISODate => (i.paidAt ? riyadhDay(i.paidAt) : i.dueDate);
const paidAmount = (i: Pick<Installment, "paidAmount" | "amount">) => i.paidAmount ?? i.amount;

/**
 * Builds the statement for [from, to] (inclusive days). Pass everything up to `to`:
 * earlier rows make the opening balance. Installments must already be limited to the owner's
 * units and to paid ones.
 */
export function buildStatement(input: {
  feePct: number;
  /** VAT % on the fee (see feeVatPct). */
  vatPct?: number;
  from: ISODate;
  to: ISODate;
  installments: Pick<Installment, "paidAt" | "dueDate" | "paidAmount" | "amount" | "status" | "unitName" | "tenantName" | "seq" | "count">[];
  expenses: Pick<Expense, "date" | "amount" | "category" | "description" | "propertyName" | "unitName" | "attachmentPath">[];
  payouts: Pick<Payout, "date" | "amount" | "method" | "reference">[];
}): Statement {
  const { feePct, from, to } = input;
  const vatPct = Math.max(0, input.vatPct || 0);
  /** Fee and its VAT for one payment, each rounded per payment so periods add up exactly. */
  const charge = (amount: Halalas) => { const f = fee(amount, feePct); return f + fee(f, vatPct); };
  const paid = input.installments.filter((i) => i.status === "paid" && paidDay(i) <= to);
  const exps = input.expenses.filter((e) => e.date <= to);
  const pays = input.payouts.filter((p) => p.date <= to);
  const before = (d: ISODate) => d < from;

  // Fee is charged per payment, so the opening balance and the period add up exactly.
  const netOf = (rows: typeof paid) => rows.reduce((a, i) => a + paidAmount(i) - charge(paidAmount(i)), 0);
  const opening =
    netOf(paid.filter((i) => before(paidDay(i)))) -
    exps.filter((e) => before(e.date)).reduce((a, e) => a + e.amount, 0) -
    pays.filter((p) => before(p.date)).reduce((a, p) => a + p.amount, 0);

  const inPaid = paid.filter((i) => !before(paidDay(i))).sort((a, b) => paidDay(a).localeCompare(paidDay(b)));
  const inExp = exps.filter((e) => !before(e.date)).sort((a, b) => a.date.localeCompare(b.date));
  const inPay = pays.filter((p) => !before(p.date)).sort((a, b) => a.date.localeCompare(b.date));

  const collected = inPaid.reduce((a, i) => a + paidAmount(i), 0);
  const feeSum = inPaid.reduce((a, i) => a + fee(paidAmount(i), feePct), 0);
  const vatSum = inPaid.reduce((a, i) => a + fee(fee(paidAmount(i), feePct), vatPct), 0);
  const expenses = inExp.reduce((a, e) => a + e.amount, 0);
  const payouts = inPay.reduce((a, p) => a + p.amount, 0);
  const net = collected - feeSum - vatSum - expenses;
  const METHOD = { transfer: "تحويل بنكي", cash: "نقداً", cheque: "شيك" } as const;
  return {
    from,
    to,
    feePct,
    vatPct,
    opening,
    collected,
    fee: feeSum,
    feeVat: vatSum,
    expenses,
    net,
    payouts,
    closing: opening + net - payouts,
    collections: inPaid.map((i) => ({ date: paidDay(i), label: `${i.unitName} — ${i.tenantName} (دفعة ${i.seq}/${i.count})`, amount: paidAmount(i) })),
    expenseLines: inExp.map((e) => ({
      date: e.date,
      label: [e.propertyName, e.unitName, e.description].filter(Boolean).join(" — "),
      amount: e.amount,
      category: e.category,
      attachmentPath: e.attachmentPath,
    })),
    payoutLines: inPay.map((p) => ({ date: p.date, label: `${METHOD[p.method] || p.method}${p.reference ? ` — ${p.reference}` : ""}`, amount: p.amount })),
  };
}

/** First and last day of a YYYY-MM month. */
export function monthRange(ym: string): { from: ISODate; to: ISODate } {
  const [y, m] = ym.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { from: `${ym}-01`, to: `${ym}-${String(last).padStart(2, "0")}` };
}

/** The month before a YYYY-MM-DD day, as YYYY-MM. */
export function previousMonth(day: ISODate): string {
  const [y, m] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 7);
}

/** Did this statement month see anything worth telling the owner? */
export const statementHasActivity = (s: Statement) => !!(s.collected || s.expenses || s.payouts || s.closing);

/**
 * The monthly statement as a WhatsApp message the office sends by hand: the month's figures and,
 * when the owner has one, the link to the full live statement.
 */
export function ownerStatementText(p: { ownerName: string; office: string; month: string; s: Statement; url?: string }): string {
  const riyal = (h: Halalas) => `${(h / 100).toLocaleString("en-US", { minimumFractionDigits: h % 100 ? 2 : 0, maximumFractionDigits: 2 })} ريال`;
  const first = p.ownerName.trim().split(/\s+/)[0] || "";
  const s = p.s;
  return [
    `السلام عليكم ${first}،`,
    `كشف حساب أملاككم لدى ${p.office} لشهر ${p.month}:`,
    `• المحصّل من الإيجارات: ${riyal(s.collected)}`,
    `• العمولة${s.feeVat ? " وضريبتها" : ""} والمصاريف: ${riyal(s.fee + s.feeVat + s.expenses)}`,
    `• الصافي: ${riyal(s.net)}`,
    ...(s.payouts ? [`• المحوَّل لكم: ${riyal(s.payouts)}`] : []),
    `• ${s.closing >= 0 ? "الرصيد المستحق لكم" : "الرصيد المستحق عليكم"}: ${riyal(Math.abs(s.closing))}`,
    ...(p.url ? ["", `الكشف التفصيلي محدَّث أولاً بأول: ${p.url}`] : []),
    "",
    "شكراً لكم.",
  ].join("\n");
}
