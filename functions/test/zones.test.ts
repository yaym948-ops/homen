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

import { districtsFor } from "../src/core/zones";
import { matchesLead, type Lead, type Listing } from "../src/core/broker";
import { parseLeadText } from "../src/core/adparse";

describe("company zone overrides", () => {
  const own = { الرياض: { الملقا: "غرب", "حي الجديد": "جنوب", العليا: "" } };
  it("overrides the built-in map", () => {
    expect(zoneOfDistrict("الرياض", "الملقا", own)).toBe("غرب");
    expect(zoneOfDistrict("الرياض", "الجديد", own)).toBe("جنوب");
    expect(zoneOfDistrict("الرياض", "العليا", own)).toBeUndefined();
    expect(zoneOfDistrict("الرياض", "النسيم", own)).toBe("شرق");
    expect(zoneOf({ city: "الرياض", district: "الملقا" }, own)).toBe("غرب");
  });
  it("lists districts for a city", () => {
    const r = districtsFor("الرياض", own, ["حي التجربة"]);
    expect(r.find((x) => x.district === "الملقا")).toMatchObject({ zone: "غرب", builtIn: "شمال", own: true });
    expect(r.find((x) => x.district === "الجديد")).toMatchObject({ zone: "جنوب", own: true });
    expect(r.find((x) => x.district === "التجربة")).toMatchObject({ own: false });
    expect(districtsFor("العلا")).toEqual([]);
  });
});

describe("leads by zone and class", () => {
  const l = { deal: "rent", category: "مكتب", city: "الرياض", district: "الروضة", price: 9_000_000, status: "active", grade: "أ" } as Listing;
  const lead = { name: "س", phone: "0500000000", deal: "rent", city: "الرياض", categories: [], districts: [], budgetMin: 0, budgetMax: 0, status: "new" } as unknown as Lead;
  it("filters by zone and class", () => {
    expect(matchesLead(l, { ...lead, zones: ["شرق"] })).toBe(true);
    expect(matchesLead(l, { ...lead, zones: ["شمال"] })).toBe(false);
    expect(matchesLead(l, { ...lead, zones: ["شمال"] }, { الرياض: { الروضة: "شمال" } })).toBe(true);
    expect(matchesLead(l, { ...lead, grade: "أ" })).toBe(true);
    expect(matchesLead(l, { ...lead, grade: "ب" })).toBe(false);
  });
  it("reads them from a request", () => {
    expect(parseLeadText("أبغى مكتب فئة أ شرق الرياض للإيجار")).toMatchObject({ zones: ["شرق"], grade: "أ" });
  });
});

import { adText } from "../src/core/broker";
describe("ad text place line", () => {
  const l = { deal: "rent", category: "مكتب", city: "الرياض", district: "الروضة", price: 9_000_000, status: "active", grade: "أ", createdAt: 0, createdBy: "x" } as Listing;
  it("adds zone and class", () => {
    expect(adText(l, "whatsapp")).toContain("📍 شرق الرياض · فئة أ");
    expect(adText(l, "instagram", undefined, { الرياض: { الروضة: "غرب" } })).toContain("📍 غرب الرياض · فئة أ");
    expect(adText(l, "x")).toContain("📍 شرق الرياض");
    expect(adText({ ...l, city: "الزلفي", district: "المنهل", grade: undefined }, "whatsapp")).not.toContain("📍");
  });
});

import { gradeOf, gradeOfDistrict, MAPPED_CITIES, parseDistrictList } from "../src/core/zones";
import { SAUDI_CITIES } from "../src/core/broker";
describe("district classes and all cities", () => {
  const own = { الرياض: { الملقا: "|أ", العليا: "غرب|ب", الشفا: "" } };
  it("class only keeps built-in zone", () => {
    expect(zoneOfDistrict("الرياض", "الملقا", own)).toBe("شمال");
    expect(gradeOfDistrict("الرياض", "الملقا", own)).toBe("أ");
    expect(zoneOfDistrict("الرياض", "العليا", own)).toBe("غرب");
    expect(gradeOf({ city: "الرياض", district: "العليا" }, own)).toBe("ب");
    expect(gradeOf({ grade: "ج", city: "الرياض", district: "العليا" }, own)).toBe("ج");
    expect(zoneOfDistrict("الرياض", "الشفا", own)).toBeUndefined();
    const r = districtsFor("الرياض", own);
    expect(r.find((x) => x.district === "الملقا")).toMatchObject({ zone: "شمال", grade: "أ", own: true });
  });
  it("built-in maps only for checked cities; others are left to the office", () => {
    expect(MAPPED_CITIES).toEqual(["الرياض", "جدة", "الدمام", "الخبر", "الظهران", "مكة المكرمة", "المدينة المنورة", "الأحساء", "الطائف", "بريدة", "تبوك", "أبها", "خميس مشيط", "الجبيل", "القطيف", "ينبع", "حائل", "جازان", "نجران", "عنيزة"]);
    expect(zoneOfDistrict("الاحساء", "الكوت")).toBe("وسط");
    expect(zoneOfDistrict("ابها", "وسط المدينة")).toBe("وسط");
    expect(zoneOfDistrict("عنيزة", "وسط المدينة")).toBe("وسط");
    expect(zoneOfDistrict("الدمام", "حي الشاطئ الغربي")).toBe("شمال");
    expect(zoneOfDistrict("الدمام", "العدامة")).toBe("وسط");
    expect(zoneOfDistrict("الخبر", "الثقبة")).toBe("وسط");
    expect(zoneOfDistrict("مكة المكرمة", "العزيزية")).toBe("شرق");
    expect(zoneOfDistrict("مكة", "الزاهر")).toBe(undefined);
    expect(zoneOfDistrict("المدينة المنورة", "الحرم الشريف")).toBe("وسط");
    expect(zoneOfDistrict("المدينة المنورة", "ذو الحليفة")).toBe("غرب");
    expect(zoneOfDistrict("الزلفي", "المنتزه")).toBe(undefined);
    expect(SAUDI_CITIES.length).toBeGreaterThan(2);
    expect(zoneOfDistrict("الزلفي", "الفيصلية")).toBeUndefined();
    expect(zoneOfDistrict("جدة", "النزلة اليمانية")).toBe("جنوب");
    expect(zoneOfDistrict("الدمام", "الشاطئ الغربي", { الدمام: { "الشاطئ الغربي": "غرب" } })).toBe("غرب");
  });
  it("reads a pasted district list in both shapes", () => {
    const r = parseDistrictList("شمال: الشاطئ الغربي، الشاطئ الشرقي\nحي الفيصلية - جنوب\nالعدامة: وسط ب\nالبادية | فئة أ\nكلام غير مفهوم");
    expect(r.rows).toEqual([
      { district: "الشاطئ الغربي", zone: "شمال" }, { district: "الشاطئ الشرقي", zone: "شمال" },
      { district: "الفيصلية", zone: "جنوب" }, { district: "العدامة", zone: "وسط", grade: "ب" }, { district: "البادية", grade: "أ" },
    ]);
    expect(r.skipped).toEqual(["كلام غير مفهوم"]);
  });
  it("matching by district class", () => {
    const l = { deal: "rent", category: "مكتب", city: "الرياض", district: "الملقا", price: 1, status: "active" } as Listing;
    const lead = { name: "س", phone: "0", deal: "rent", city: "الرياض", categories: [], districts: [], budgetMin: 0, budgetMax: 0, status: "new", grade: "أ" } as unknown as Lead;
    expect(matchesLead(l, lead)).toBe(false);
    expect(matchesLead(l, lead, own)).toBe(true);
  });
});

import { isOfficeSlug } from "../src/core/broker";
describe("office page name", () => {
  it("accepts short latin names and rejects the rest", () => {
    expect(isOfficeSlug("alnakheel")).toBe(true);
    expect(isOfficeSlug("diyar-re")).toBe(true);
    expect(isOfficeSlug("ab")).toBe(false);
    expect(isOfficeSlug("-abc")).toBe(false);
    expect(isOfficeSlug("abc-")).toBe(false);
    expect(isOfficeSlug("Abc")).toBe(false);
    expect(isOfficeSlug("الديار")).toBe(false);
  });
});
