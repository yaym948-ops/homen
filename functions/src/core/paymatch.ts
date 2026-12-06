// Matching a tenant's transfer receipt to one of their unpaid installments. Pure and shared.

import type { Halalas, Installment } from "./types";

export interface OpenInstallment extends Pick<Installment, "contractId" | "seq" | "dueDate" | "amount" | "status"> {
  id: string;
}

export interface ReceiptMatch {
  installmentId: string;
  /** "invoice": the invoice number was on the transfer; "amount": same amount; "oldest": a guess. */
  by: "invoice" | "amount" | "oldest";
}

/**
 * The installment a receipt most likely pays: one whose invoice number appears in the transfer's
 * reference or note; else the earliest unpaid one of the same amount; else the earliest unpaid one.
 */
export function matchReceipt(
  receipt: { amount: Halalas | null; reference?: string; note?: string },
  open: OpenInstallment[],
  invoiceNo: (i: { contractId: string; seq: number }) => string,
): ReceiptMatch | null {
  const list = open.filter((i) => i.status !== "paid").sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  if (!list.length) return null;
  const text = `${receipt.reference || ""} ${receipt.note || ""}`.toUpperCase();
  const byInvoice = list.find((i) => text.includes(invoiceNo(i)));
  if (byInvoice) return { installmentId: byInvoice.id, by: "invoice" };
  const byAmount = receipt.amount != null ? list.find((i) => i.amount === receipt.amount) : undefined;
  if (byAmount) return { installmentId: byAmount.id, by: "amount" };
  return { installmentId: list[0].id, by: "oldest" };
}
