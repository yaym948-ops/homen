import { describe, expect, it } from "vitest";
import { buildStatement, ownerStatementText, statementHasActivity } from "../src/core/statement";

const s = buildStatement({
  feePct: 5, vatPct: 15, from: "2026-11-01", to: "2026-11-30",
  installments: [{ contractId: "c", unitId: "u", seq: 1, dueDate: "2026-11-05", amount: 1000000, status: "paid", paidAt: Date.UTC(2026, 10, 6, 9), paidAmount: 1000000 } as never],
  expenses: [{ ownerId: "o", date: "2026-11-10", amount: 50000, category: "صيانة", description: "سباكة" } as never],
  payouts: [{ ownerId: "o", date: "2026-11-20", amount: 500000 } as never],
});

describe("owner statement message", () => {
  it("lists the month's figures and the link", () => {
    const t = ownerStatementText({ ownerName: "عبدالله محمد", office: "الديار", month: "نوفمبر 2026", s, url: "https://x/ow/abc" });
    expect(t).toContain("السلام عليكم عبدالله،");
    expect(t).toContain("لشهر نوفمبر 2026");
    expect(t).toContain("المحصّل من الإيجارات: 10,000 ريال");
    expect(t).toContain("العمولة وضريبتها والمصاريف: 1,075 ريال");
    expect(t).toContain("المحوَّل لكم: 5,000 ريال");
    expect(t).toContain("https://x/ow/abc");
  });
  it("says when the owner owes the office, and skips the link line without one", () => {
    const owes = { ...s, closing: -12345, payouts: 0 };
    const t = ownerStatementText({ ownerName: "نورة", office: "الديار", month: "نوفمبر 2026", s: owes });
    expect(t).toContain("الرصيد المستحق عليكم: 123.45 ريال");
    expect(t).not.toContain("الكشف التفصيلي");
    expect(t).not.toContain("المحوَّل");
  });
  it("knows an empty month", () => {
    expect(statementHasActivity(s)).toBe(true);
    expect(statementHasActivity({ ...s, collected: 0, expenses: 0, payouts: 0, closing: 0 })).toBe(false);
  });
});
