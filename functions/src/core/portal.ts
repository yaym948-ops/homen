import type { Contract, Frequency, Installment } from "./types";

/**
 * Tenant portal: a page behind a secret link (/t/{token}) where a tenant sees their contract and
 * payments and sends requests. The page has no login, so it reads a copy kept in
 * tenantPortals/{token} (only what the tenant may see), refreshed by the office on every change.
 */
export type PortalPayStatus = "paid" | "late" | "due" | "upcoming";
export interface PortalPayment { id: string; seq: number; dueDate: string; amount: number; status: PortalPayStatus; paidAt?: number; invoiceToken?: string }
export interface TenantPortal {
  cid: string;
  contractId: string;
  office: { name: string; phone?: string };
  tenantName: string;
  unitName: string;
  startDate: string;
  endDate: string;
  ejarNumber?: string;
  totalAmount: number;
  frequency: Frequency;
  vat?: boolean;
  ended?: boolean;
  payments: PortalPayment[];
  updatedAt: number;
}

export const PORTAL_REQUEST_KINDS = ["maintenance", "payment", "renewal", "other"] as const;
export type PortalRequestKind = (typeof PORTAL_REQUEST_KINDS)[number];
export const PORTAL_REQUEST_LABEL: Record<PortalRequestKind, string> = { maintenance: "صيانة", payment: "الدفعات", renewal: "تجديد أو إخلاء", other: "أخرى" };
/** A tenant's request from the portal: companies/{cid}/portalRequests/{id}. */
export interface PortalRequest { token: string; contractId: string; kind: PortalRequestKind; text: string; tenantName: string; unitName: string; status: "new" | "done"; at: number }

/** 24 random letters and digits (≈143 bits): the link is the only key to the page. */
export function newPortalToken(random: (n: number) => Uint8Array): string {
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  const bytes = random(48);
  let out = "";
  // 224 = 4 × 56: dropping bytes above it keeps every letter equally likely.
  for (const b of bytes) { if (b < 224) out += abc[b % abc.length]; if (out.length === 24) return out; }
  return out + newPortalToken(random).slice(out.length);
}
export const isPortalToken = (t: string) => /^[A-Za-z0-9]{24}$/.test(t);

/** Where a payment stands on a given day (Riyadh date "YYYY-MM-DD"): due = within the next 14 days. */
export function payStatus(i: Pick<Installment, "status" | "dueDate" | "extendedUntil">, today: string): PortalPayStatus {
  if (i.status === "paid") return "paid";
  const due = i.extendedUntil && i.extendedUntil > i.dueDate ? i.extendedUntil : i.dueDate;
  if (due < today) return "late";
  const soon = new Date(`${today}T00:00:00Z`); soon.setUTCDate(soon.getUTCDate() + 14);
  return due <= soon.toISOString().slice(0, 10) ? "due" : "upcoming";
}

/** The tenant's copy: contract terms and the payment schedule, nothing about other tenants or the owner. */
export function portalSnapshot(
  cid: string, contractId: string, c: Pick<Contract, "tenantName" | "unitName" | "startDate" | "endDate" | "ejarNumber" | "totalAmount" | "frequency" | "vat" | "status">,
  installments: (Pick<Installment, "seq" | "dueDate" | "amount" | "status" | "paidAt" | "paidAmount" | "extendedUntil" | "invoiceToken"> & { id: string })[],
  office: { displayName?: string; name?: string; phone?: string; officePhone?: string }, today: string, now: number,
): TenantPortal {
  const phone = (office.officePhone || office.phone || "").replace(/\D/g, "").slice(0, 15);
  return {
    cid, contractId,
    office: { name: (office.displayName || office.name || "المكتب").slice(0, 80), ...(phone ? { phone } : {}) },
    tenantName: c.tenantName.slice(0, 100), unitName: c.unitName.slice(0, 100),
    startDate: c.startDate, endDate: c.endDate,
    ...(c.ejarNumber ? { ejarNumber: c.ejarNumber.slice(0, 40) } : {}),
    totalAmount: c.totalAmount, frequency: c.frequency,
    ...(c.vat ? { vat: true } : {}),
    ...(c.status !== "active" ? { ended: true } : {}),
    payments: [...installments].sort((a, b) => a.seq - b.seq).slice(0, 120).map((i) => ({
      id: i.id, seq: i.seq, dueDate: i.extendedUntil && i.extendedUntil > i.dueDate ? i.extendedUntil : i.dueDate,
      amount: i.status === "paid" && i.paidAmount ? i.paidAmount : i.amount, status: payStatus(i, today),
      ...(i.paidAt ? { paidAt: i.paidAt } : {}), ...(i.invoiceToken ? { invoiceToken: i.invoiceToken } : {}),
    })),
    updatedAt: now,
  };
}

/** Same content (ignores the refresh time), to skip needless writes. */
export const samePortal = (a: TenantPortal | undefined, b: TenantPortal) => !!a && JSON.stringify({ ...a, updatedAt: 0 }) === JSON.stringify({ ...b, updatedAt: 0 });

/** The next unpaid payment, or undefined when all are paid. */
export const nextPayment = (p: Pick<TenantPortal, "payments">) => p.payments.find((x) => x.status !== "paid");

/** WhatsApp message that hands the tenant their link. */
export function portalInvite(p: Pick<TenantPortal, "tenantName" | "unitName" | "office">, url: string): string {
  return `أهلاً ${p.tenantName.split(" ")[0]}،\nهذه صفحتك الخاصة لعقد ${p.unitName} لدى ${p.office.name}: مواعيد الدفعات وما سددته، وطلبات الصيانة والاستفسارات.\n${url}\nاحتفظ بالرابط ولا تشاركه.`;
}
