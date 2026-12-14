import { describe, expect, it } from "vitest";
import { demandStep, districtDemand, districtPrices, gapStep, medianBudget, priceBreaks, priceStep, type PricePoint } from "../src/core/pricemap";

const R = 100; // halalas per riyal
const sale = (district: string, riyals: number, areaSqm?: number, extra: Partial<PricePoint> = {}): PricePoint =>
  ({ city: "الرياض", district, deal: "sale", category: "فيلا", price: riyals * R, areaSqm, from: "own", ...extra });

describe("district price map", () => {
  it("sales: median price per m² per district, keyed by folded name", () => {
    const m = districtPrices([
      sale("النرجس", 2_000_000, 400), sale("حي النرجس", 3_000_000, 500), sale("نرجس", 2_400_000, 400, { from: "market" }),
      sale("الملقا", 5_000_000, 500),
    ], "الرياض", "sale");
    const n = m.get("نرجس")!;
    expect(n.n).toBe(3); expect(n.own).toBe(2); expect(n.market).toBe(1);
    expect(n.median).toBe(6000 * R); expect(n.low).toBe(5500 * R); expect(n.high).toBe(6000 * R);
    expect(m.get("ملقا")!.median).toBe(10_000 * R);
  });
  it("skips other cities, deals, types, missing area for sales and silly prices", () => {
    const m = districtPrices([
      sale("النرجس", 2_000_000), sale("النرجس", 2_000_000, 400, { city: "جدة" }), sale("النرجس", 2_000_000, 400, { deal: "rent" }),
      sale("النرجس", 2_000_000, 400, { category: "شقة" }), sale("النرجس", 2_000, 400), sale("الياسمين", 1_500_000, 300),
    ], "الرياض", "sale", "فيلا");
    expect(m.has("نرجس")).toBe(false);
    expect(m.get("ياسمين")!.median).toBe(5000 * R);
  });
  it("rent uses the yearly amount", () => {
    const m = districtPrices([sale("العليا", 60_000, undefined, { deal: "rent" }), sale("العليا", 80_000, 120, { deal: "rent" }), sale("العليا", 900, 90, { deal: "rent" })], "الرياض", "rent");
    expect(m.get("عليا")).toMatchObject({ n: 2, median: 70_000 * R });
  });
  it("colour classes by quantile", () => {
    const ps = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((v) => ({ district: String(v), n: 1, own: 1, market: 0, median: v * 1000, low: 0, high: 0 }));
    const b = priceBreaks(ps);
    expect(b).toHaveLength(4);
    expect(priceStep(1000, b)).toBe(0); expect(priceStep(10_000, b)).toBe(4);
    expect(priceBreaks([])).toEqual([]);
  });
});

describe("district demand map", () => {
  const lead = (districts: string[], extra: Record<string, unknown> = {}) => ({ name: "ع", city: "الرياض", deal: "rent" as const, categories: [], districts, budgetMax: 50_000_00, open: true, ...extra });
  it("counts open clients per named district once, and supply beside it", () => {
    const { map, wide } = districtDemand([
      lead(["النرجس", "حي النرجس", "الملقا"], { name: "أ" }), lead(["نرجس"], { name: "ب", budgetMax: 70_000_00 }), lead(["النرجس"], { open: false }),
      lead(["النرجس"], { deal: "sale" }), lead(["النرجس"], { city: "جدة" }), lead([], { zones: ["شمال"] }), lead(["النرجس"], { categories: ["فيلا"] }),
    ], [{ city: "الرياض", deal: "rent", category: "شقة", district: "النرجس", active: true }, { city: "الرياض", deal: "rent", category: "شقة", district: "العليا", active: true }, { city: "الرياض", deal: "rent", district: "العليا", active: false }], "الرياض", "rent", "شقة");
    const n = map.get("نرجس")!;
    expect(n.leads).toBe(2); expect(n.listings).toBe(1); expect(n.names).toEqual(["أ", "ب"]);
    expect(medianBudget(n)).toBe(60_000_00);
    expect(map.get("ملقا")!.leads).toBe(1);
    expect(map.get("عليا")).toMatchObject({ leads: 0, listings: 1 });
    expect(wide).toBe(1);
  });
  it("classes", () => {
    expect([0, 1, 2, 3, 5, 12].map(demandStep)).toEqual([-1, 0, 1, 2, 3, 4]);
    expect(gapStep({ leads: 4, listings: 0 })).toBe(2); expect(gapStep({ leads: 2, listings: 1 })).toBe(1);
    expect(gapStep({ leads: 1, listings: 1 })).toBe(0); expect(gapStep({ leads: 0, listings: 4 })).toBe(-2);
  });
});
