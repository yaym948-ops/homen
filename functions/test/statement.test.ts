import { describe, expect, it } from "vitest";
import { buildStatement, fee, feeVatPct, monthRange, previousMonth } from "../src/core/statement";

const inst = (paidOn: string, amount: number, extra: Record<string, unknown> = {}) => ({
  paidAt: Date.parse(`${paidOn}T10:00:00+03:00`),
  dueDate: paidOn,
  amount,
  status: "paid" as const,
  unitName: "شقة 1",
  tenantName: "فهد",
  seq: 1,
  count: 12,
  ...extra,
});

describe("owner statement", () => {
  it("charges the fee on what was collected, per payment", () => {
    expect(fee(100_000, 5)).toBe(5_000);
    expect(fee(333, 5)).toBe(17);
    expect(fee(100_000, 0)).toBe(0);
  });

  it("splits opening balance and the month, and the balance carries over", () => {
    const input = {
      feePct: 10,
      installments: [inst("2026-04-20", 300_000), inst("2026-05-03", 300_000), inst("2026-05-28", 100_000, { paidAmount: 50_000 }), inst("2026-06-01", 300_000)],
      expenses: [
        { date: "2026-04-25", amount: 20_000, category: "صيانة", propertyName: "برج" },
        { date: "2026-05-10", amount: 15_000, category: "كهرباء", propertyName: "برج", description: "فاتورة مايو" },
      ],
      payouts: [
        { date: "2026-04-30", amount: 200_000, method: "transfer" as const },
        { date: "2026-05-31", amount: 100_000, method: "transfer" as const, reference: "TRX1" },
      ],
    };
    const may = buildStatement({ ...input, ...monthRange("2026-05") });
    // April: 300000 - 30000 fee - 20000 expense - 200000 payout = 50000
    expect(may.opening).toBe(50_000);
    expect(may.collected).toBe(350_000); // partial payment counts what was paid
    expect(may.fee).toBe(35_000);
    expect(may.expenses).toBe(15_000);
    expect(may.net).toBe(300_000);
    expect(may.payouts).toBe(100_000);
    expect(may.closing).toBe(250_000);
    expect(may.collections).toHaveLength(2);
    expect(may.payoutLines[0].label).toBe("تحويل بنكي — TRX1");
    const june = buildStatement({ ...input, ...monthRange("2026-06") });
    expect(june.opening).toBe(may.closing);
    expect(june.collected).toBe(300_000);
  });

  it("adds VAT on the fee when the office charges it, and carries it into the balance", () => {
    expect(feeVatPct({ vatNumber: "310000000000003", feeVat: true })).toBe(15);
    expect(feeVatPct({ vatNumber: "310000000000003" })).toBe(0);
    expect(feeVatPct({ feeVat: true })).toBe(0);
    const input = { feePct: 10, vatPct: 15, installments: [inst("2026-04-20", 300_000), inst("2026-05-03", 300_000)], expenses: [], payouts: [] };
    const may = buildStatement({ ...input, ...monthRange("2026-05") });
    expect(may.fee).toBe(30_000);
    expect(may.feeVat).toBe(4_500);
    expect(may.net).toBe(265_500);
    expect(may.opening).toBe(265_500); // April's payment, after fee and its VAT
    expect(may.closing).toBe(531_000);
    expect(buildStatement({ ...input, vatPct: 0, ...monthRange("2026-05") }).feeVat).toBe(0);
  });

  it("uses the Riyadh day of the payment", () => {
    // 22:30 UTC on May 31 is June 1 in Riyadh.
    const s = buildStatement({ feePct: 0, ...monthRange("2026-05"), installments: [{ ...inst("2026-05-31", 1000), paidAt: Date.parse("2026-05-31T22:30:00Z") }], expenses: [], payouts: [] });
    expect(s.collected).toBe(0);
    expect(s.opening).toBe(0);
  });

  it("month helpers", () => {
    expect(monthRange("2026-02")).toEqual({ from: "2026-02-01", to: "2026-02-28" });
    expect(monthRange("2028-02").to).toBe("2028-02-29");
    expect(previousMonth("2026-01-01")).toBe("2025-12");
  });
});
