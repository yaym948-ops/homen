import { describe, expect, it } from "vitest";
import { checkoutCleaningId, coverage, nextCycle, oneTimePrice, type Plan } from "../src/core/hosting";

const plan: Plan & { id: string } = { id: "p8", name: "8 تنظيفات", cleaningsPerMonth: 8, price: 60000, extraPrice: 9000, active: true, sort: 1 };
const pricing = { oneTimePrice: 15000, perBedroom: 5000 };

describe("hosting packages", () => {
  it("starts a cycle today and renews right after the current one", () => {
    const first = nextCycle({ cycles: [] }, plan, "2026-12-04");
    expect(first).toMatchObject({ start: "2026-12-04", end: "2027-01-03", quota: 8 });
    const second = nextCycle({ cycles: [first] }, plan, "2026-12-20");
    expect(second).toMatchObject({ start: "2027-01-04", end: "2027-02-03" });
    expect(nextCycle({ cycles: [first] }, plan, "2027-02-10").start).toBe("2027-02-10"); // lapsed: from today
  });

  it("covers cleanings inside the cycle until the quota is used", () => {
    const unit = { cycles: [nextCycle({ cycles: [] }, plan, "2026-12-04")], bedrooms: 2 };
    expect(coverage(unit, "2026-12-10", 7, pricing)).toMatchObject({ billing: "package", price: 0 });
    expect(coverage(unit, "2026-12-10", 8, pricing)).toMatchObject({ billing: "unpaid", price: 9000 });
    expect(coverage(unit, "2027-01-10", 0, pricing)).toMatchObject({ billing: "unpaid", price: 20000 }); // outside: one-time price
  });

  it("prices one-time cleanings by bedrooms", () => {
    expect(oneTimePrice(pricing, 1)).toBe(15000);
    expect(oneTimePrice(pricing, 3)).toBe(25000);
  });

  it("keeps cleaning ids stable and safe", () => {
    const id = checkoutCleaningId("u1", "abc@airbnb.com", "2026-12-10");
    expect(id).toBe(checkoutCleaningId("u1", "abc@airbnb.com", "2026-12-10"));
    expect(id).toMatch(/^u1_[A-Za-z0-9]+$/);
  });
});

import { cancelOutcome, freeCancelDeadline, usesQuota } from "../src/core/hosting";

describe("cancelling a cleaning", () => {
  const at = (s: string) => Date.parse(s + "+03:00");
  const base = { date: "2026-12-10", price: 15000 };
  it("free until noon the day before", () => {
    expect(freeCancelDeadline("2026-12-10")).toBe(at("2026-12-09T12:00:00"));
    const early = cancelOutcome({ ...base, status: "scheduled", billing: "paid" }, at("2026-12-09T11:59:00"));
    expect(early).toMatchObject({ allowed: true, free: true, effect: "refund", refund: 15000 });
    const late = cancelOutcome({ ...base, status: "scheduled", billing: "paid" }, at("2026-12-09T12:00:00"));
    expect(late).toMatchObject({ allowed: true, free: false, effect: "no_refund", refund: 0 });
  });
  it("package cleanings give the quota back only in time", () => {
    expect(cancelOutcome({ ...base, status: "scheduled", billing: "package", price: 0 }, at("2026-12-08T09:00:00"))).toMatchObject({ effect: "quota_back" });
    expect(cancelOutcome({ ...base, status: "scheduled", billing: "package", price: 0 }, at("2026-12-10T08:00:00"))).toMatchObject({ effect: "counts" });
    expect(usesQuota({ billing: "package", status: "cancelled", lateCancel: true })).toBe(true);
    expect(usesQuota({ billing: "package", status: "cancelled" })).toBe(false);
    expect(usesQuota({ billing: "paid", status: "scheduled" })).toBe(false);
  });
  it("unpaid cleanings cancel freely at any time; started or past ones cannot", () => {
    expect(cancelOutcome({ ...base, status: "awaiting_payment", billing: "unpaid" }, at("2026-12-10T08:00:00"))).toMatchObject({ allowed: true, free: true, effect: "nothing_due" });
    expect(cancelOutcome({ ...base, status: "in_progress", billing: "paid" }, at("2026-12-01T08:00:00")).allowed).toBe(false);
    expect(cancelOutcome({ ...base, status: "scheduled", billing: "paid" }, at("2026-12-10T12:00:00")).allowed).toBe(false);
  });
});

import { canRenew, careMonthly, careState, nextCareCycle } from "../src/core/hosting";

describe("company care contracts", () => {
  const cyc = (start: string, end: string) => ({ start, end, visits: 4, maintenance: true, amount: 1, orderId: "o", paymentId: "p" });
  it("prices maintenance as an add-on", () => {
    expect(careMonthly({ price: 40000, maintenancePrice: 15000 }, true)).toBe(55000);
    expect(careMonthly({ price: 40000, maintenancePrice: 15000 }, false)).toBe(40000);
  });
  it("states follow the paid months", () => {
    expect(careState({ cycles: [] }, "2026-12-04")).toBe("pending");
    expect(careState({ cycles: [cyc("2026-11-20", "2026-12-19")] }, "2026-12-04")).toBe("active");
    expect(careState({ cycles: [cyc("2026-10-01", "2026-10-31")] }, "2026-12-04")).toBe("lapsed");
    expect(careState({ cycles: [cyc("2026-10-01", "2026-10-31")], stopped: true }, "2026-12-04")).toBe("stopped");
    expect(careState({ cycles: [cyc("2026-11-20", "2026-12-19")], stopped: true }, "2026-12-04")).toBe("active");
  });
  it("renews back to back, only in the last 10 days", () => {
    const c = { cycles: [cyc("2026-11-20", "2026-12-19")] };
    expect(nextCareCycle(c, "2026-12-15")).toEqual({ start: "2026-12-20", end: "2027-01-19" });
    expect(nextCareCycle({ cycles: [] }, "2026-12-04")).toEqual({ start: "2026-12-04", end: "2027-01-03" });
    expect(canRenew(c, "2026-12-04")).toBe(false);
    expect(canRenew(c, "2026-12-09")).toBe(true);
  });
});

import { renewalDue } from "../src/core/hosting";

describe("care renewal reminder", () => {
  const cyc = (start: string, end: string) => ({ start, end, visits: 4, maintenance: false, amount: 1, orderId: "o", paymentId: "p" });
  const c = { cycles: [cyc("2026-11-20", "2026-12-19")] };
  it("fires once, 5 days before the paid month ends", () => {
    expect(renewalDue(c, "2026-12-14")?.end).toBe("2026-12-19");
    expect(renewalDue(c, "2026-12-13")).toBeNull();
    expect(renewalDue({ ...c, renewalReminded: "2026-12-19" }, "2026-12-14")).toBeNull();
    expect(renewalDue({ ...c, stopped: true }, "2026-12-14")).toBeNull();
    // paid ahead: the last month ends later
    expect(renewalDue({ cycles: [...c.cycles, cyc("2026-12-20", "2027-01-19")] }, "2026-12-14")).toBeNull();
  });
});
