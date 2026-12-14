import { describe, expect, it } from "vitest";
import { isPortalToken, newPortalToken, nextPayment, payStatus, portalInvite, portalSnapshot, samePortal } from "../src/core/portal";

const contract = { tenantName: "سالم أحمد الغامدي", unitName: "شقة 12", startDate: "2026-01-01", endDate: "2026-12-31", ejarNumber: "10293847", totalAmount: 4_000_000, frequency: 3 as const, status: "active" as const };
const inst = (seq: number, dueDate: string, extra: Record<string, unknown> = {}) => ({ id: `i${seq}`, seq, dueDate, amount: 1_000_000, status: "upcoming" as const, ...extra });

describe("tenant portal", () => {
  it("tokens are 24 letters/digits and random", () => {
    let n = 0; const rnd = (k: number) => Uint8Array.from({ length: k }, () => (n = (n * 73 + 41) % 256));
    const t = newPortalToken(rnd);
    expect(isPortalToken(t)).toBe(true);
    expect(newPortalToken(rnd)).not.toBe(t);
    expect(isPortalToken("short")).toBe(false); expect(isPortalToken("a".repeat(23) + "/")).toBe(false);
  });
  it("payment status by day, following an approved extension", () => {
    expect(payStatus({ status: "paid", dueDate: "2026-01-01" }, "2026-06-01")).toBe("paid");
    expect(payStatus({ status: "due", dueDate: "2026-05-01" }, "2026-06-01")).toBe("late");
    expect(payStatus({ status: "upcoming", dueDate: "2026-06-10" }, "2026-06-01")).toBe("due");
    expect(payStatus({ status: "upcoming", dueDate: "2026-07-01" }, "2026-06-01")).toBe("upcoming");
    expect(payStatus({ status: "late", dueDate: "2026-05-20", extendedUntil: "2026-06-05" }, "2026-06-01")).toBe("due");
  });
  it("snapshot keeps only the tenant's own terms and schedule", () => {
    const s = portalSnapshot("co1", "c1", { ...contract, ownerName: "سري" } as typeof contract, [
      inst(2, "2026-04-01"), inst(1, "2026-01-01", { status: "paid", paidAt: 5, paidAmount: 900_000, invoiceToken: "tok" }), inst(3, "2026-07-01"), inst(4, "2026-10-01"),
    ], { displayName: "دار الديار", phone: "+966 50 000 0000" }, "2026-04-05", 99);
    expect(s.office).toEqual({ name: "دار الديار", phone: "966500000000" });
    expect(s.payments.map((p) => [p.seq, p.status])).toEqual([[1, "paid"], [2, "late"], [3, "upcoming"], [4, "upcoming"]]);
    expect(s.payments[0]).toMatchObject({ amount: 900_000, invoiceToken: "tok", paidAt: 5 });
    expect(JSON.stringify(s)).not.toContain("سري");
    expect(s.ended).toBeUndefined();
    expect(nextPayment(s)?.seq).toBe(2);
    expect(samePortal(s, { ...s, updatedAt: 1000 })).toBe(true);
    expect(samePortal(s, { ...s, payments: s.payments.slice(1) })).toBe(false);
    expect(portalSnapshot("co1", "c1", { ...contract, status: "ended" } as never, [], {}, "2026-04-05", 1)).toMatchObject({ ended: true, office: { name: "المكتب" } });
  });
  it("invite message", () => {
    const m = portalInvite({ tenantName: "سالم أحمد", unitName: "شقة 12", office: { name: "دار الديار" } }, "https://homen1.web.app/t/x");
    expect(m).toContain("أهلاً سالم"); expect(m).toContain("https://homen1.web.app/t/x");
  });
});
