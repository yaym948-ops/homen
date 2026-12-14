import { describe, expect, it } from "vitest";
import { gradeFromText, zoneFromText, zoneOf, zoneOfDistrict } from "../src/core/zones";
import { parseAdText } from "../src/core/adparse";

describe("zones", () => {
  it("reads the zone from the ad text", () => {
    expect(zoneFromText("فيلا للبيع شرق الرياض")).toBe("شرق");
    expect(zoneFromText("شقة شمالي جدة قريبة من البحر")).toBe("شمال");
    expect(zoneFromText("أرض في جنوب مدينة الرياض")).toBe("جنوب");
    expect(zoneFromText("مكتب في وسط الرياض")).toBe("وسط");
    expect(zoneFromText("تقع في الجهة الغربية من المدينة")).toBe("غرب");
  });
  it("ignores facades and streets", () => {
    expect(zoneFromText("فيلا واجهة شمالية شارع شرقي")).toBeUndefined();
    expect(zoneFromText("شقة بحي الملقا")).toBeUndefined();
  });
  it("maps known districts", () => {
    expect(zoneOfDistrict("الرياض", "الملقا")).toBe("شمال");
    expect(zoneOfDistrict("الرياض", "حي النسيم")).toBe("شرق");
    expect(zoneOfDistrict("الرياض", "السويدي")).toBe("غرب");
    expect(zoneOfDistrict("الرياض", "الشفا")).toBe("جنوب");
    expect(zoneOfDistrict("الرياض", "العليا")).toBe("وسط");
    expect(zoneOfDistrict("جدة", "أبحر الشمالية")).toBe("شمال");
    expect(zoneOfDistrict("جدة", "الحمراء")).toBe("وسط");
    expect(zoneOfDistrict("الرياض", "الحمراء")).toBe("شرق");
    expect(zoneOfDistrict("تبوك", "الملقا")).toBeUndefined();
  });
  it("prefers a zone set by hand", () => {
    expect(zoneOf({ zone: "غرب", city: "الرياض", district: "الملقا" })).toBe("غرب");
    expect(zoneOf({ city: "الرياض", district: "الياسمين" })).toBe("شمال");
    expect(zoneOf({ zone: "x", city: "أبها", district: "" })).toBeUndefined();
  });
  it("reads the class", () => {
    expect(gradeFromText("مكتب فئة أ في برج")).toBe("أ");
    expect(gradeFromText("مكاتب الفئة (ب)".replace(/[()]/g, ""))).toBe("ب");
    expect(gradeFromText("شقة درجة أولى")).toBe("أ");
    expect(gradeFromText("Office Class A")).toBe("أ");
    expect(gradeFromText("تصنيف: ج")).toBe("ج");
    expect(gradeFromText("فئة باهظة")).toBeUndefined();
    expect(gradeFromText("شقة فاخرة")).toBeUndefined();
  });
  it("parseAdText fills zone and grade", () => {
    expect(parseAdText("للإيجار مكتب فئة أ شرق الرياض حي الروضة 120 م2 السعر 90 ألف")).toMatchObject({ deal: "rent", category: "مكتب", city: "الرياض", zone: "شرق", grade: "أ" });
    expect(parseAdText("فيلا للبيع في الرياض حي النرجس بسعر 2 مليون")).toMatchObject({ zone: "شمال" });
    expect(parseAdText("فيلا للبيع في أبها")).not.toHaveProperty("zone");
  });
});
