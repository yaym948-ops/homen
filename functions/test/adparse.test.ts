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
