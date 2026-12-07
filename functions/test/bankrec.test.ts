import { describe, expect, it } from "vitest";
import { fold, parseStatement, payerFromDescription, reconcile, type RecInstallment } from "../src/core/bankrec";
import { invoiceNumber } from "../src/core/invoice";

describe("parseStatement", () => {
  it("reads credits under an Arabic header, skipping debits and title rows", () => {
    const { lines, error } = parseStatement([
      ["كشف حساب", null],
      ["التاريخ", "الوصف", "مدين", "دائن", "الرصيد"],
      ["2026-12-03", "حوالة واردة من سالم احمد الغامدي", null, "9,000.00", 50000],
      ["03/12/2026", "رسوم", 5, null, 49995],
      [new Date("2026-12-04T00:00:00Z"), "إيداع نقدي", "", 1500.5, 1],
    ]);
    expect(error).toBeUndefined();
    expect(lines.map((l) => [l.date, l.amount, l.description])).toEqual([
      ["2026-12-03", 900000, "حوالة واردة من سالم احمد الغامدي"],
      ["2026-12-04", 150050, "إيداع نقدي"],
    ]);
  });
  it("reads a signed amount column and gives identical lines different keys", () => {
    const { lines } = parseStatement([["Date", "Description", "Amount", "Reference"], ["2026-12-01", "TRF", 100, "FT1"], ["2026-12-01", "TRF", 100, "FT1"], ["2026-12-01", "POS", -50, ""]]);
    expect(lines).toHaveLength(2);
    expect(lines[0].description).toBe("TRF — FT1");
    expect(lines[0].key).not.toBe(lines[1].key);
    expect(parseStatement([["Date", "Description", "Amount", "Reference"], ["2026-12-01", "TRF", 100, "FT1"]]).lines[0].key).toBe(lines[0].key);
  });
  it("says when it cannot find the columns", () => {
    expect(parseStatement([["a", "b"]]).error).toBeTruthy();
  });
});

describe("reconcile", () => {
  const I = (id: string, tenantName: string, dueDate: string, amount: number, seq = 1, contractId = "abcdef12"): RecInstallment => ({ id, contractId, seq, dueDate, amount, tenantName, unitName: "شقة" });
  const open = [
    I("a", "سالم أحمد الغامدي", "2026-12-01", 900000, 2),
    I("b", "فاطمة علي", "2026-12-05", 900000, 1, "zz99aa11"),
    I("c", "خالد", "2026-11-20", 450000, 3, "kk11"),
  ];
  const line = (key: string, date: string, amount: number, description: string) => ({ key, date, amount, description });

  it("auto-matches by the tenant's name and amount", () => {
    expect(reconcile([line("1", "2026-12-03", 900000, "حوالة من سالم احمد")], open, [], invoiceNumber)[0]).toMatchObject({ status: "auto", installmentId: "a" });
  });
  it("auto-matches by invoice number", () => {
    expect(reconcile([line("1", "2026-12-06", 900000, "TRF inv-zz99aa-01")], open, [], invoiceNumber)[0]).toMatchObject({ status: "auto", installmentId: "b" });
  });
  it("auto-matches a WhatsApp receipt by reference", () => {
    const r = reconcile([line("1", "2026-12-06", 900000, "TRANSFER FT26120577")], open, [{ id: "cl", installmentId: "b", amount: 900000, date: "2026-12-05", reference: "FT26120577", payerName: "" }], invoiceNumber)[0];
    expect(r).toMatchObject({ status: "auto", installmentId: "b", claimId: "cl" });
  });
  it("only suggests when the amount fits several and nothing names the tenant", () => {
    const r = reconcile([line("1", "2026-12-04", 900000, "TRANSFER")], open, [], invoiceNumber)[0];
    expect(r.status).toBe("suggest");
    expect(r.candidates).toEqual(["b", "a"]);
  });
  it("never uses one installment twice, and says when nothing fits", () => {
    const r = reconcile([line("1", "2026-12-03", 900000, "سالم احمد"), line("2", "2026-12-04", 900000, "سالم احمد")], [open[0]], [], invoiceNumber);
    expect(r.map((x) => x.status)).toEqual(["auto", "none"]);
    expect(reconcile([line("1", "2026-12-03", 777, "x")], open, [], invoiceNumber)[0].status).toBe("none");
  });
  it("does not auto-match a name too far from the due date", () => {
    expect(reconcile([line("1", "2027-04-01", 900000, "سالم احمد")], [open[0]], [], invoiceNumber)[0].status).not.toBe("auto");
  });
  it("folds Arabic spelling", () => {
    expect(fold("فاطمة أحمد")).toBe(fold("فاطمه احمد"));
  });
});

describe("bank formats and learned names", () => {
  it("reads a debit/credit indicator column and English month dates", () => {
    const { lines } = parseStatement([
      ["Posting Date", "Narrative", "Amount", "Dr/Cr", "Balance"],
      ["03 Dec 2026", "INWARD TRANSFER SALEM AHMED ALGHAMDI", "9,000.00", "CR", "1"],
      ["04-DEC-26", "POS PURCHASE", "50.00", "DR", "1"],
      ["2026-12-05 10:31", "CASH DEPOSIT", "100", "Credit", "1"],
    ]);
    expect(lines.map((l) => [l.date, l.amount])).toEqual([["2026-12-03", 900000], ["2026-12-05", 10000]]);
  });
  it("takes the payer's name out of bank jargon", () => {
    expect(payerFromDescription("INWARD TRANSFER SARIE FROM SALEM AHMED ALGHAMDI REF FT1234 ALRAJHI")).toBe("SALEM AHMED ALGHAMDI");
    expect(payerFromDescription("حوالة واردة من سالم أحمد عبر مصرف الراجحي")).toBe("سالم احمد");
    expect(payerFromDescription("CASH DEPOSIT 12345")).toBeNull();
  });
  it("matches by an English or learned name", () => {
    const inst = { id: "a", contractId: "c1", seq: 1, dueDate: "2026-12-01", amount: 900000, tenantName: "سالم أحمد الغامدي", unitName: "شقة", aliases: ["SALEM AHMED ALGHAMDI"] };
    const r = reconcile([{ key: "1", date: "2026-12-02", amount: 900000, description: "INWARD TRANSFER SALEM ALGHAMDI" }], [inst, { ...inst, id: "b", tenantName: "آخر", aliases: [] }], [], invoiceNumber);
    expect(r[0]).toMatchObject({ status: "auto", installmentId: "a" });
  });
});
