import { describe, expect, it } from "vitest";
import { investFromRecords, investSpecs, investSummary, validInvest } from "../src/core/invest";

describe("investSummary", () => {
  it("gives gross and net yield from the price", () => {
    // 3,000,000 SAR price; 246,000 income; 30,000 expenses.
    expect(investSummary(300_000_000, { income: 24_600_000, expenses: 3_000_000 })).toEqual({ gross: 8.2, netIncome: 21_600_000, net: 7.2 });
  });
  it("rounds to one decimal and treats missing expenses as none", () => {
    expect(investSummary(285_000_000, { income: 20_000_000 })).toEqual({ gross: 7.0, netIncome: 20_000_000, net: 7.0 });
  });
  it("has nothing to say without a price or income", () => {
    expect(investSummary(0, { income: 1 })).toBeNull();
    expect(investSummary(100, { income: 0 })).toBeNull();
    expect(investSummary(100, undefined)).toBeNull();
  });
});

describe("investFromRecords", () => {
  const units = [{ id: "u1" }, { id: "u2" }, { id: "u3" }, { id: "u4" }];
  const c = (unitId: string, startDate: string, endDate: string, totalAmount: number, status = "active") => ({ unitId, startDate, endDate, totalAmount, status });
  it("annualises active contracts running today and counts rented units", () => {
    const r = investFromRecords(units, [
      c("u1", "2026-01-01", "2026-12-31", 6_000_000), // a year: 60,000
      c("u2", "2026-07-01", "2027-06-30", 3_600_000), // a year: 36,000
      c("u3", "2026-10-01", "2027-03-31", 1_800_000), // half a year: 36,000 a year
      c("u4", "2025-01-01", "2025-12-31", 5_000_000), // ended last year
    ], "2026-12-23");
    expect(r).toEqual({ income: 13_200_000, occupancyPct: 75, units: 4 });
  });
  it("ignores ended contracts and units of other buildings", () => {
    const r = investFromRecords(units, [c("u1", "2026-01-01", "2026-12-31", 6_000_000, "ended"), c("x9", "2026-01-01", "2026-12-31", 9_000_000)], "2026-06-01");
    expect(r).toEqual({ income: 0, occupancyPct: 0, units: 4 });
  });
  it("counts a unit with two running contracts once", () => {
    const r = investFromRecords([{ id: "u1" }], [c("u1", "2026-01-01", "2026-12-31", 1_200_000), c("u1", "2026-06-01", "2027-05-31", 1_200_000)], "2026-07-01");
    expect(r.occupancyPct).toBe(100);
  });
});

describe("investSpecs", () => {
  it("shows yield, occupancy and income for the pictures", () => {
    expect(investSpecs(300_000_000, { income: 24_600_000, occupancyPct: 96 })).toEqual([["8.2%", "العائد السنوي"], ["96%", "الإشغال"], ["246,000", "الدخل السنوي"]]);
  });
  it("leaves out occupancy when unknown and uses units instead", () => {
    expect(investSpecs(300_000_000, { income: 24_600_000, units: 12 })).toEqual([["8.2%", "العائد السنوي"], ["12", "وحدة"], ["246,000", "الدخل السنوي"]]);
  });
  it("is empty without figures", () => {
    expect(investSpecs(300_000_000, undefined)).toEqual([]);
  });
});

describe("validInvest", () => {
  it("accepts whole non-negative figures and occupancy up to 100", () => {
    expect(validInvest({ income: 100, expenses: 0, occupancyPct: 100, units: 3 })).toBe(true);
  });
  it("rejects a missing income, negatives, fractions and occupancy over 100", () => {
    expect(validInvest({ income: 0 })).toBe(false);
    expect(validInvest({ income: 100, expenses: -1 })).toBe(false);
    expect(validInvest({ income: 100.5 })).toBe(false);
    expect(validInvest({ income: 100, occupancyPct: 101 })).toBe(false);
  });
  it("rounds an exact half up (7.25% → 7.3%), not down by a floating-point slip", () => {
    expect(investSummary(240_000_000, { income: 17_400_000 })!.gross).toBe(7.3);
  });
});
