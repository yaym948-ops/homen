import { describe, expect, it } from "vitest";
import { BROKER_EXAMPLES, BROKER_SHEETS, planBrokerImport } from "../src/core/brokerimport";
import { colKey, type Row } from "../src/core/dataimport";

const row = (k: keyof typeof BROKER_SHEETS, vals: unknown[]): Row => Object.fromEntries(BROKER_SHEETS[k].cols.map((c, i) => [colKey(c), vals[i] as never]));

describe("broker import", () => {
  it("plans the example rows", () => {
    const p = planBrokerImport({ listings: [row("listings", BROKER_EXAMPLES.listings)], leads: [row("leads", BROKER_EXAMPLES.leads)] }, { listings: [], leads: [] });
    expect(p.errors).toEqual([]);
    expect(p.listings[0]).toMatchObject({ deal: "sale", category: "فيلا", district: "الملقا", price: 250_000_000, areaSqm: 400, rooms: 5, baths: 6, status: "active", commissionPct: 2.5 });
    expect(p.leads[0]).toMatchObject({ phone: "966551112222", deal: "sale", categories: ["فيلا", "دوبلكس"], districts: ["الملقا", "النرجس"], budgetMin: 180_000_000, budgetMax: 260_000_000, status: "new" });
  });
  it("reports errors with row numbers and skips duplicates", () => {
    const p = planBrokerImport(
      {
        listings: [row("listings", ["تبادل", "فيلا", "الرياض", "الملقا", 1]), row("listings", ["إيجار", "قصر", "جدة", "الروضة", 50000]), {}, row("listings", ["للإيجار", "شقة", "جدة", "حي الروضة", "50,000 ريال", "", "", "", "", "123"]), row("listings", ["بيع", "فيلا", "الرياض", "حي الملقا", 2500000]), row("listings", ["إيجار", "شقة", "جدة", "الروضة", 40000, "", "", "", "", "", "", "مؤجر"])],
        leads: [row("leads", ["سارة", "0553334444", "استئجار", "جدة", "", "", 0, 0]), row("leads", ["مكرر", "+966553334444", "إيجار", "جدة"]), row("leads", ["خطأ", "0553334445", "استئجار", "جدة", "", "", 9, 5]), row("leads", ["نوع", "0553334446", "شراء", "جدة", "قصر"])],
      },
      { listings: [{ deal: "sale", city: "الرياض", district: "الملقا", category: "فيلا", price: 250_000_000 }], leads: [] },
    );
    expect(p.errors.map((e) => `${e.sheet}:${e.row}`)).toEqual(["العروض:2", "العروض:3", "العروض:5", "العملاء المهتمون:4", "العملاء المهتمون:5"]);
    expect(p.errors[2].message).toContain("جوال");
    expect(p.skipped.map((e) => `${e.sheet}:${e.row}`)).toEqual(["العروض:6", "العملاء المهتمون:3"]);
    expect(p.listings).toHaveLength(1);
    expect(p.listings[0]).toMatchObject({ status: "closed", closedPrice: 4_000_000, deal: "rent" });
    expect(p.leads).toHaveLength(1);
    expect(p.leads[0]).toMatchObject({ categories: [], districts: [], budgetMax: 0 });
  });
});
