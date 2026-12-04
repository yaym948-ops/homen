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
