import { describe, expect, it } from "vitest";
import { layoutCount, parsePropertyLines, unitNames } from "../src/core/bulk";
import { SAUDI_CITIES } from "../src/core/broker";

describe("unitNames", () => {
  it("numbers in sequence from a start", () => {
    expect(unitNames("شقة", { by: "seq", count: 3, start: 1 })).toEqual(["شقة 1", "شقة 2", "شقة 3"]);
    expect(unitNames("", { by: "seq", count: 2, start: 10 })).toEqual(["10", "11"]);
  });
  it("numbers by floor with a ground floor", () => {
    expect(unitNames("شقة", { by: "floor", floors: 2, perFloor: 2, ground: true })).toEqual(["شقة G1", "شقة G2", "شقة 101", "شقة 102", "شقة 201", "شقة 202"]);
    expect(layoutCount({ by: "floor", floors: 2, perFloor: 2, ground: true })).toBe(6);
  });
  it("skips names already in the property", () => {
    expect(unitNames("محل", { by: "seq", count: 3, start: 1 }, ["محل 2"])).toEqual(["محل 1", "محل 3"]);
  });
  it("caps silly counts", () => {
    expect(unitNames("شقة", { by: "seq", count: 99999, start: 1 })).toHaveLength(500);
    expect(unitNames("شقة", { by: "seq", count: -4, start: 1 })).toEqual([]);
  });
});

describe("parsePropertyLines", () => {
  it("reads tab, comma and Arabic comma rows in any order", () => {
    const rows = parsePropertyLines(
      "اسم العقار\tالمدينة\tالحي\tالوحدات\nعمارة النخيل\tالرياض\tالنرجس\t12\nمجمع الورود، جدة، حي الروضة، 8 محلات\nبرج السلام, ١٥, الدمام, العزيزية\nفيلا الياسمين",
      SAUDI_CITIES, { city: "الرياض" },
    );
    expect(rows).toEqual([
      { name: "عمارة النخيل", city: "الرياض", district: "النرجس", units: 12, kind: "شقة" },
      { name: "مجمع الورود", city: "جدة", district: "الروضة", units: 8, kind: "محل" },
      { name: "برج السلام", city: "الدمام", district: "العزيزية", units: 15, kind: "شقة" },
      { name: "فيلا الياسمين", city: "الرياض", district: "", units: 0, kind: "شقة" },
    ]);
  });
  it("matches city spellings and drops duplicates and blanks", () => {
    const rows = parsePropertyLines("أ - مكه - العزيزية\n\nأ - مكه - العزيزية\nب\tالمدينه\t5 مكاتب", SAUDI_CITIES);
    expect(rows.map((r) => [r.name, r.city, r.units, r.kind])).toEqual([["أ", "مكة المكرمة", 0, "شقة"], ["ب", "المدينة المنورة", 5, "مكتب"]]);
  });
});

import { allKinds, cleanKind, isBuiltInKind, kindOfName } from "../src/core/bulk";
describe("custom unit kinds", () => {
  it("tidies a typed kind", () => {
    expect(cleanKind("  معرض  تجاري 12 ")).toBe("معرض تجاري");
    expect(cleanKind("123")).toBe("");
  });
  it("reads the kind from a unit name", () => {
    expect(kindOfName("معرض 3")).toBe("معرض");
    expect(kindOfName("شاليه VIP 2")).toBe("شاليه VIP");
    expect(kindOfName("101")).toBe("");
    expect(kindOfName("الملحق")).toBe("");
  });
  it("lists built-in then custom kinds once", () => {
    expect(allKinds(["معرض", "شقة", "معرض", " شاليه "]).slice(-2)).toEqual(["معرض", "شاليه"]);
    expect(isBuiltInKind("شقة")).toBe(true);
    expect(isBuiltInKind("معرض")).toBe(false);
  });
  it("pasted lists take kinds the system doesn't know", () => {
    const rows = parsePropertyLines("مجمع الواحة، الرياض، 6 معارض\nاستراحات الربيع، 4 شاليهات\nبرج الفن، 5 ورش\nمركز النور، جدة، 3 بوثات", ["الرياض", "جدة"]);
    expect(rows.map((r) => [r.units, r.kind])).toEqual([[6, "معرض"], [4, "شاليه"], [5, "ورشة"], [3, "بوثات"]]);
  });
  it("matches the office's own kinds in a kind column", () => {
    const rows = parsePropertyLines("مجمع أ، الرياض، 4، كشك", ["الرياض"], {}, ["كشك"]);
    expect(rows[0]).toMatchObject({ units: 4, kind: "كشك", district: "" });
  });
});
