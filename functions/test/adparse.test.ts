import { describe, expect, it } from "vitest";
import { parseAdText } from "../src/core/adparse";

describe("parseAdText", () => {
  it("reads a WhatsApp villa ad", () => {
    const p = parseAdText(`🏡 فيلا للبيع في حي الملقا بالرياض
المساحة: 400 م²
5 غرف نوم و 6 دورات مياه
✅ مسبح
✅ مجلس رجال مستقل
السعر: 2,500,000 ريال
للتواصل: 055 123 4567
رقم ترخيص الإعلان: 7200123456`);
    expect(p).toMatchObject({ deal: "sale", category: "فيلا", city: "الرياض", district: "الملقا", price: 250_000_000, areaSqm: 400, rooms: 5, baths: 6, contactPhone: "0551234567", adLicense: "7200123456" });
    expect(p.features).toBe("مسبح\nمجلس رجال مستقل");
  });
  it("reads a short rent ad with words and Arabic digits", () => {
    const p = parseAdText("شقه للايجار حي النرجس - الرياض، غرفتين وحمامين، الايجار ٤٥ ألف سنوي، واتس +966 55 987 6543");
    expect(p).toMatchObject({ deal: "rent", category: "شقة", district: "النرجس", city: "الرياض", rooms: 2, baths: 2, price: 4_500_000, contactPhone: "0559876543" });
  });
  it("handles millions, Jeddah spelling, land, and ignores دورات مياه as a floor", () => {
    const p = parseAdText("ارض للبيع في جده حي الياقوت مساحة 625 متر بسعر 1.2 مليون");
    expect(p).toMatchObject({ deal: "sale", category: "أرض", city: "جدة", district: "الياقوت", areaSqm: 625, price: 120_000_000 });
    expect(parseAdText("شقة فيها 3 دورات مياه").category).toBe("شقة");
    expect(parseAdText("دورات مياه نظيفة").category).toBeUndefined();
  });
  it("returns nothing for unrelated text", () => {
    expect(parseAdText("مرحبا كيف الحال")).toEqual({});
  });
});

import { findAds, splitAds } from "../src/core/adparse";

describe("findAds", () => {
  it("splits an exported WhatsApp group (Android and iOS) and drops chit-chat", () => {
    const chat = `12/05/2026, 10:15 - أبو فهد: شقة للإيجار حي النرجس الرياض
3 غرف، الإيجار 45 ألف
12/05/2026, 10:16 - سعد: صباح الخير يا شباب
12/05/2026, 10:20 - مكتب الديار: فيلا للبيع في حي الملقا بالرياض بسعر 2.5 مليون
‎[13/05/2026, 9:01:12 م] خالد: ارض للبيع حي الياقوت جده 625 متر بسعر 1,200,000 ريال
‎[13/05/2026, 9:02:00 م] خالد: <Media omitted>`;
    const ads = findAds(chat);
    expect(ads.map((a) => [a.parsed.category, a.parsed.deal, a.parsed.district, a.parsed.price])).toEqual([
      ["شقة", "rent", "النرجس", 4_500_000], ["فيلا", "sale", "الملقا", 250_000_000], ["أرض", "sale", "الياقوت", 120_000_000],
    ]);
    expect(ads[0].missing).toEqual([]);
  });
  it("splits plain text on separator lines or double blank lines", () => {
    expect(splitAds("شقة للبيع في حي العارض بسعر 900 ألف\n-----\nفيلا للإيجار حي حطين 150 ألف ريال")).toHaveLength(2);
    expect(splitAds("شقة للبيع في حي العارض\n\nالسعر 900 ألف\n\n\nفيلا للإيجار حي حطين 150 ألف ريال")).toHaveLength(2);
  });
  it("reports missing required fields", () => {
    const [a] = findAds("شقة للبيع بسعر 700 ألف ريال، للتواصل 0551234567\n---\nتمام");
    expect(a.missing).toEqual(["city", "district"]);
  });
});
