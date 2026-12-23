import { describe, expect, it } from "vitest";
import { cardFigures } from "../src/core/cardfigures";

const base = { deal: "rent" as const, price: 6_000_000, category: "شقة" };

describe("cardFigures", () => {
  it("lists area, rooms, baths, zone then type, up to four", () => {
    expect(cardFigures({ ...base, areaSqm: 1250, rooms: 4, baths: 3, zone: "شمال" })).toEqual([
      { value: "1,250 م²", label: "المساحة" },
      { value: "4", label: "غرف" },
      { value: "3", label: "دورات مياه" },
      { value: "شمال", label: "الجهة" },
    ]);
  });

  it("fills a sparse listing with the type", () => {
    expect(cardFigures({ ...base, areaSqm: 600 })).toEqual([
      { value: "600 م²", label: "المساحة" },
      { value: "شقة", label: "النوع" },
    ]);
  });

  it("puts a sale's investor figures first, the return marked, then the area", () => {
    const f = cardFigures({ ...base, deal: "sale", price: 300_000_000, areaSqm: 900, rooms: 12, invest: { income: 24_000_000, occupancyPct: 95 } });
    expect(f).toEqual([
      { value: "8%", label: "العائد السنوي", accent: true },
      { value: "95%", label: "الإشغال" },
      { value: "240,000", label: "الدخل السنوي" },
      { value: "900 م²", label: "المساحة" },
    ]);
  });

  it("ignores investor figures on a rental", () => {
    const f = cardFigures({ ...base, areaSqm: 120, invest: { income: 24_000_000 } });
    expect(f.some((x) => x.accent)).toBe(false);
  });

  it("respects a smaller maximum", () => {
    expect(cardFigures({ ...base, areaSqm: 120, rooms: 3, baths: 2 }, 3)).toHaveLength(3);
  });
});
