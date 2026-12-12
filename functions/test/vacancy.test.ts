import { describe, expect, it } from "vitest";
import { categoryOf, vacancies, yearlyRentOf } from "../src/core/vacancy";

const P = [{ id: "p1", name: "عمارة النخيل", city: "الرياض", district: "الملقا" }];
const U = (id: string, extra = {}) => ({ id, propertyId: "p1", name: `شقة ${id}`, code: "x", mode: "long" as const, status: "rented" as const, ...extra });
const C = (id: string, unitId: string, startDate: string, endDate: string, extra = {}) => ({
  id, unitId, tenantId: "t", tenantName: "t", tenantPhone: "9665", unitName: "", startDate, endDate, totalAmount: 4_000_000, frequency: 12 as const, status: "active" as const, createdAt: 0, createdBy: "u", ...extra,
});
const today = "2026-12-12";

describe("vacancies", () => {
  it("yearly rent and category", () => {
    expect(yearlyRentOf({ totalAmount: 4_000_000, startDate: "2026-01-01", endDate: "2026-12-31" })).toBe(4_000_000);
    expect(yearlyRentOf({ totalAmount: 2_000_000, startDate: "2026-01-01", endDate: "2026-06-30" })).toBe(4_030_000);
    expect(categoryOf("فيلا 2")).toBe("فيلا");
    expect(categoryOf("وحدة 4", "مكتب الأعمال")).toBe("مكتب");
    expect(categoryOf("A1")).toBe("شقة");
  });
  it("suggests ending, not-renewing and vacant units; skips renewed, far, listed, short and dismissed", () => {
    const units = [U("a"), U("b"), U("c"), U("d"), U("e", { status: "vacant" }), U("f", { mode: "short" }), U("g"), U("h")];
    const contracts = [
      C("1", "a", "2026-01-20", "2027-01-19"),
      C("2", "b", "2026-01-01", "2026-12-31", { renewalAnswer: "no" }),
      C("3", "c", "2026-01-01", "2026-12-31", { renewalAnswer: "yes" }),
      C("4", "d", "2026-06-01", "2027-05-31"),
      C("5", "e", "2025-01-01", "2025-12-31", { status: "ended" }),
      C("6", "g", "2026-01-01", "2026-12-31"), C("7", "g", "2027-01-01", "2027-12-31"),
      C("8", "h", "2026-01-10", "2027-01-09"),
    ];
    const v = vacancies(units, contracts, P, [{ status: "active", deal: "rent", unitId: "h" }], today);
    expect(v.map((x) => [x.unitId, x.reason])).toEqual([["e", "vacant"], ["b", "notRenewing"], ["a", "ending"]]);
    expect(v[1]).toMatchObject({ daysLeft: 19, availableFrom: "2027-01-01", district: "الملقا", yearlyRent: 4_000_000 });
    expect(vacancies(units, contracts, P, [], today, ["b@2026-12-31", "e@2025-12-31"]).map((x) => x.unitId)).toEqual(["h", "a"]);
  });
});
