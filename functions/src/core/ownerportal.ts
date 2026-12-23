// The owner's private page (/ow/{token}): a copy of the owner's statements written by the office.
// Like the tenant portal, the page is public to whoever holds the 24-character link and shows
// nothing beyond that owner's own statement: no other owners, no expense attachments.

import { buildStatement, monthRange, paidDay, type Expense, type OwnerAccount, type Payout, type StatementLine } from "./statement";
import type { BriefNote, BriefTone } from "./brief";
import type { Halalas, Installment, Property, Unit } from "./types";

export interface OwnerPortalMonth {
  ym: string;
  opening: Halalas;
  collected: Halalas;
  fee: Halalas;
  feeVat: Halalas;
  expenses: Halalas;
  net: Halalas;
  payouts: Halalas;
  closing: Halalas;
  collections: StatementLine[];
  expenseLines: (StatementLine & { category: string })[];
  payoutLines: StatementLine[];
}

export interface OwnerPortal {
  cid: string;
  ownerId: string;
  office: { name: string; phone?: string; logoUrl?: string };
  ownerName: string;
  feePct: number;
  vatPct: number;
  properties: { name: string; units: number; rented: number }[];
  /** Newest first, at most OWNER_PORTAL_MONTHS. */
  months: OwnerPortalMonth[];
  /** What the office owes the owner now (negative: the owner owes the office). */
  balance: Halalas;
  /** «التقرير الذكي» for this owner's properties, in the owner's voice (core/brief); older copies have none. */
  notes: { tone: BriefTone; text: string }[];
  updatedAt: number;
}

export const OWNER_PORTAL_MONTHS = 12;
/** Lines kept per list per month, so the copy stays small. */
const MAX_LINES = 150;

const addMonths = (ym: string, n: number) => {
  const [y, m] = ym.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
};

export function ownerPortalSnapshot(input: {
  cid: string;
  ownerId: string;
  owner: Pick<OwnerAccount, "name" | "managementFeePct">;
  office: { displayName?: string; name?: string; phone?: string; officePhone?: string; logoUrl?: string };
  vatPct: number;
  properties: (Pick<Property, "name"> & { id: string })[];
  units: Pick<Unit, "propertyId" | "status">[];
  installments: Pick<Installment, "paidAt" | "dueDate" | "paidAmount" | "amount" | "status" | "unitName" | "tenantName" | "seq" | "count">[];
  expenses: Pick<Expense, "date" | "amount" | "category" | "description" | "propertyName" | "unitName">[];
  payouts: Pick<Payout, "date" | "amount" | "method" | "reference">[];
  notes?: BriefNote[];
  today: string;
  now: number;
}): OwnerPortal {
  const { owner, office, vatPct, today } = input;
  const feePct = owner.managementFeePct || 0;
  const thisMonth = today.slice(0, 7);
  // From the first month with any activity (at most a year back) to this month.
  const days = [
    ...input.installments.filter((i) => i.status === "paid").map((i) => paidDay(i)),
    ...input.expenses.map((e) => e.date),
    ...input.payouts.map((p) => p.date),
  ].filter((d) => d <= today);
  const first = days.length ? days.reduce((a, b) => (a < b ? a : b)).slice(0, 7) : thisMonth;
  const months: OwnerPortalMonth[] = [];
  for (let i = 0; i < OWNER_PORTAL_MONTHS; i++) {
    const ym = addMonths(thisMonth, -i);
    if (ym < first && i > 0) break;
    const s = buildStatement({ feePct, vatPct, ...monthRange(ym), installments: input.installments, expenses: input.expenses, payouts: input.payouts });
    months.push({
      ym, opening: s.opening, collected: s.collected, fee: s.fee, feeVat: s.feeVat, expenses: s.expenses, net: s.net, payouts: s.payouts, closing: s.closing,
      collections: s.collections.slice(0, MAX_LINES).map((l) => ({ date: l.date, label: l.label.slice(0, 160), amount: l.amount })),
      expenseLines: s.expenseLines.slice(0, MAX_LINES).map((l) => ({ date: l.date, label: l.label.slice(0, 160), amount: l.amount, category: l.category })),
      payoutLines: s.payoutLines.slice(0, MAX_LINES).map((l) => ({ date: l.date, label: l.label.slice(0, 160), amount: l.amount })),
    });
  }
  const phone = (office.officePhone || office.phone || "").replace(/\D/g, "").slice(0, 15);
  return {
    cid: input.cid,
    ownerId: input.ownerId,
    office: {
      name: (office.displayName || office.name || "المكتب").slice(0, 80),
      ...(phone ? { phone } : {}),
      ...(office.logoUrl && /^https:\/\//.test(office.logoUrl) ? { logoUrl: office.logoUrl.slice(0, 600) } : {}),
    },
    ownerName: owner.name.slice(0, 100),
    feePct,
    vatPct,
    properties: input.properties.slice(0, 100).map((p) => {
      const us = input.units.filter((u) => u.propertyId === p.id);
      return { name: p.name.slice(0, 100), units: us.length, rented: us.filter((u) => u.status === "rented").length };
    }),
    months,
    balance: months[0].closing,
    notes: (input.notes ?? []).slice(0, 6).map((n) => ({ tone: n.tone, text: n.text.slice(0, 240) })),
    updatedAt: input.now,
  };
}

/** Same content (ignores the refresh time), to skip needless writes. */
export const sameOwnerPortal = (a: OwnerPortal | undefined, b: OwnerPortal) => !!a && JSON.stringify({ ...a, updatedAt: 0 }) === JSON.stringify({ ...b, updatedAt: 0 });

/** WhatsApp text that sends the owner their link. */
export function ownerPortalInvite(p: Pick<OwnerPortal, "ownerName" | "office">, url: string): string {
  return [
    `السلام عليكم ${p.ownerName.split(" ")[0]}،`,
    `هذا رابط كشف حسابك لدى ${p.office.name}: تحصيل الإيجارات، والعمولة، والمصاريف، والتحويلات، ورصيدك أولاً بأول.`,
    url,
    "الرابط خاص بك، فلا تشاركه.",
  ].join("\n");
}
