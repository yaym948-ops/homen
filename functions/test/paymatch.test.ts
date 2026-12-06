import { describe, expect, it } from "vitest";
import { receiptDraft } from "../src/core/docread";
import { invoiceNumber } from "../src/core/invoice";
import { matchReceipt, type OpenInstallment } from "../src/core/paymatch";

const inst = (id: string, contractId: string, seq: number, dueDate: string, amount: number, status: OpenInstallment["status"] = "due"): OpenInstallment => ({ id, contractId, seq, dueDate, amount, status });

describe("matchReceipt", () => {
  const open = [inst("a", "abcdef1", 3, "2026-12-01", 500000, "late"), inst("b", "abcdef1", 4, "2027-03-01", 500000, "upcoming"), inst("c", "zzz9999", 1, "2026-11-15", 250000)];

  it("prefers the invoice number written on the transfer", () => {
    expect(matchReceipt({ amount: 250000, note: "سداد inv-abcdef-04" }, open, invoiceNumber)).toEqual({ installmentId: "b", by: "invoice" });
  });
  it("then the earliest installment of the same amount", () => {
    expect(matchReceipt({ amount: 500000 }, open, invoiceNumber)).toEqual({ installmentId: "a", by: "amount" });
  });
  it("else the earliest unpaid one", () => {
    expect(matchReceipt({ amount: 123 }, open, invoiceNumber)).toEqual({ installmentId: "c", by: "oldest" });
    expect(matchReceipt({ amount: null }, open, invoiceNumber)?.by).toBe("oldest");
  });
  it("skips paid installments and returns null when none are open", () => {
    expect(matchReceipt({ amount: 250000 }, [inst("c", "z", 1, "2026-01-01", 250000, "paid")], invoiceNumber)).toBeNull();
  });
});

describe("receiptDraft", () => {
  it("converts riyals, dates and Arabic digits", () => {
    const d = receiptDraft({ isReceipt: true, amount: 5000.5, date: { calendar: "gregorian", year: 2026, month: 12, day: 3 }, payerName: " محمد ", bank: "الراجحي", reference: "FT ٢٣٤ 567", note: null });
    expect(d).toEqual({ isReceipt: true, amount: 500050, date: "2026-12-03", payerName: "محمد", bank: "الراجحي", reference: "FT234567", note: "" });
  });
  it("drops a zero amount", () => {
    expect(receiptDraft({ isReceipt: false, amount: 0, date: null, payerName: null, bank: null, reference: null, note: null }).amount).toBeNull();
  });
});
