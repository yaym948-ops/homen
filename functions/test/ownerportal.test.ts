import { describe, expect, it } from "vitest";
import { ownerPortalInvite, ownerPortalSnapshot, sameOwnerPortal } from "../src/core/ownerportal";

const inst = (paidOn: string, amount: number) => ({ paidAt: Date.parse(`${paidOn}T10:00:00+03:00`), dueDate: paidOn, amount, status: "paid" as const, unitName: "شقة 1", tenantName: "فهد", seq: 1, count: 4 });
const base = {
  cid: "c1", ownerId: "o1", owner: { name: "عبدالله محمد", managementFeePct: 10 },
  office: { displayName: "مكتب الديار", officePhone: "055 123 4567", logoUrl: "javascript:alert(1)" }, vatPct: 15,
  properties: [{ id: "p1", name: "عمارة النخيل" }, { id: "p2", name: "فيلا" }],
  units: [{ propertyId: "p1", status: "rented" as const }, { propertyId: "p1", status: "vacant" as const }, { propertyId: "p9", status: "rented" as const }],
  installments: [inst("2026-10-05", 100_000), inst("2026-12-02", 100_000)],
  expenses: [{ date: "2026-11-10", amount: 5_000, category: "صيانة", propertyName: "عمارة النخيل" }],
  payouts: [{ date: "2026-11-20", amount: 50_000, method: "transfer" as const }],
  today: "2026-12-14", now: 1,
};

describe("owner portal", () => {
  it("has a month for each month since the first activity, newest first, with VAT on the fee", () => {
    const p = ownerPortalSnapshot(base);
    expect(p.months.map((m) => m.ym)).toEqual(["2026-12", "2026-11", "2026-10"]);
    expect(p.months[2]).toMatchObject({ collected: 100_000, fee: 10_000, feeVat: 1_500, net: 88_500, closing: 88_500 });
    expect(p.months[1]).toMatchObject({ opening: 88_500, expenses: 5_000, payouts: 50_000, closing: 33_500 });
    expect(p.balance).toBe(33_500 + 88_500);
    expect(p.properties).toEqual([{ name: "عمارة النخيل", units: 2, rented: 1 }, { name: "فيلا", units: 0, rented: 0 }]);
    expect(p.office).toEqual({ name: "مكتب الديار", phone: "0551234567" }); // unsafe logo dropped
  });
  it("keeps only this month when there is no activity, and stops at 12 months", () => {
    expect(ownerPortalSnapshot({ ...base, installments: [], expenses: [], payouts: [] }).months.map((m) => m.ym)).toEqual(["2026-12"]);
    expect(ownerPortalSnapshot({ ...base, installments: [inst("2023-01-01", 1000)] }).months).toHaveLength(12);
  });
  it("compares without the refresh time, and writes an invite", () => {
    expect(sameOwnerPortal(ownerPortalSnapshot(base), ownerPortalSnapshot({ ...base, now: 99 }))).toBe(true);
    expect(sameOwnerPortal(undefined, ownerPortalSnapshot(base))).toBe(false);
    expect(ownerPortalInvite(ownerPortalSnapshot(base), "https://x/ow/abc")).toContain("السلام عليكم عبدالله");
  });
  it("carries the smart report's notes (tone and text only, at most six)", () => {
    const note = (k: number) => ({ key: `k${k}`, tone: "watch" as const, area: "payments" as const, text: `ملاحظة ${k}` });
    const p = ownerPortalSnapshot({ ...base, notes: [0, 1, 2, 3, 4, 5, 6].map(note) });
    expect(p.notes).toHaveLength(6);
    expect(p.notes[0]).toEqual({ tone: "watch", text: "ملاحظة 0" });
    expect(ownerPortalSnapshot(base).notes).toEqual([]);
    expect(sameOwnerPortal(ownerPortalSnapshot(base), p)).toBe(false);
  });
});
