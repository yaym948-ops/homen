import { describe, expect, it } from "vitest";
import { digitsOnly, ejarNumber, shortAddress, ejarSchedule, ejarSheet, ejarSheetText, type EjarSheetInput } from "../src/core/ejarsheet";

const base: EjarSheetInput = {
  contract: { tenantName: "سالم العتيبي", tenantPhone: "966500000001", unitName: "شقة 4", startDate: "2027-01-01", endDate: "2027-12-31", totalAmount: 4_800_000, frequency: 3, vat: false },
  tenant: { nationalId: "1012345678" },
  owner: { name: "فهد القحطاني", phone: "966511111111" },
  unit: { areaSqm: 140, bedrooms: 3 },
  property: { name: "عمارة الياسمين", city: "الرياض", district: "الياسمين" },
  installments: [{ dueDate: "2027-01-01", amount: 1_200_000 }, { dueDate: "2027-04-01", amount: 1_200_000 }],
};
const row = (s: ReturnType<typeof ejarSheet>, title: string, label: string) => s.find((x) => x.title === title)?.rows.find((r) => r.label === label)?.value;

describe("ejarSheet", () => {
  it("lays out the four sections in Ejar's order", () => {
    expect(ejarSheet(base).map((s) => s.title)).toEqual(["المؤجر", "المستأجر", "العقار والوحدة", "العقد"]);
  });
  it("writes phones the local way and money without halalas", () => {
    const s = ejarSheet(base);
    expect(row(s, "المستأجر", "الجوال")).toBe("0500000001");
    expect(row(s, "المؤجر", "الجوال")).toBe("0511111111");
    expect(row(s, "العقد", "قيمة العقد (ريال)")).toBe("48000");
    expect(row(s, "العقد", "دورية الدفع")).toBe("ربع سنوي");
    expect(row(s, "العقار والوحدة", "المساحة (م²)")).toBe("140");
  });
  it("marks what homeN does not keep as missing (null)", () => {
    const s = ejarSheet(base);
    expect(row(s, "المؤجر", "رقم الهوية")).toBeNull();
    expect(row(s, "العقار والوحدة", "رقم الصك")).toBeNull();
    expect(row(s, "العقار والوحدة", "العنوان الوطني")).toBeNull();
  });
  it("falls back to the contract's owner name and leaves unknown fields missing", () => {
    const s = ejarSheet({ ...base, owner: undefined, tenant: undefined, unit: undefined, contract: { ...base.contract, ownerName: "مالك العقد" } });
    expect(row(s, "المؤجر", "الاسم")).toBe("مالك العقد");
    expect(row(s, "المؤجر", "الجوال")).toBeNull();
    expect(row(s, "المستأجر", "رقم الهوية")).toBeNull();
    expect(row(s, "العقار والوحدة", "المساحة (م²)")).toBeNull();
  });
  it("says whether VAT applies", () => {
    expect(row(ejarSheet({ ...base, contract: { ...base.contract, vat: true } }), "العقد", "ضريبة القيمة المضافة")).toBe("تُضاف 15%");
    expect(row(ejarSheet(base), "العقد", "ضريبة القيمة المضافة")).toBe("لا");
  });
});

describe("ejarSheetText", () => {
  it("puts every value and the schedule in one text, missing ones flagged", () => {
    const t = ejarSheetText(ejarSheet(base), base.installments);
    expect(t).toContain("المستأجر\nالاسم: سالم العتيبي");
    expect(t).toContain("رقم الصك: (أدخله في إيجار)");
    expect(t).toContain("جدول الدفعات\n1) 2027-01-01 — 12000 ريال\n2) 2027-04-01 — 12000 ريال");
  });
});

describe("ejarNumber", () => {
  it("cleans a pasted number", () => {
    expect(ejarNumber(" ١٠٢٣٤٥٦٧٨٩٠ ")).toBe("10234567890");
    expect(ejarNumber("10234 56789")).toBe("1023456789");
  });
  it("refuses empty or overlong input", () => {
    expect(ejarNumber("   ")).toBeNull();
    expect(ejarNumber("1".repeat(41))).toBeNull();
  });
});

describe("ejarSchedule", () => {
  it("uses the contract's own installments, in order", () => {
    expect(ejarSchedule(base.contract, [{ seq: 2, dueDate: "2027-04-01", amount: 5 }, { seq: 1, dueDate: "2027-01-01", amount: 7 }]))
      .toEqual([{ dueDate: "2027-01-01", amount: 7 }, { dueDate: "2027-04-01", amount: 5 }]);
  });
  it("works the schedule out from the contract when it has none", () => {
    const s = ejarSchedule(base.contract, []);
    expect(s).toHaveLength(4);
    expect(s[0]).toEqual({ dueDate: "2027-01-01", amount: 1_200_000 });
    expect(s[3].dueDate).toBe("2027-10-01");
  });
});

describe("owner ID and deed number", () => {
  it("fills them in when homeN has them", () => {
    const s = ejarSheet({ ...base, owner: { ...base.owner, nationalId: "1098765432" }, property: { ...base.property, deedNumber: "310112045678" } });
    expect(row(s, "المؤجر", "رقم الهوية")).toBe("1098765432");
    expect(row(s, "العقار والوحدة", "رقم الصك")).toBe("310112045678");
  });
});

describe("digitsOnly", () => {
  it("keeps digits, Arabic ones made Latin", () => {
    expect(digitsOnly(" ١٠٩٨ 765-432 ")).toBe("1098765432");
    expect(digitsOnly("")).toBe("");
  });
});

describe("shortAddress", () => {
  it("cleans a typed short address", () => {
    expect(shortAddress(" rrrd ٢٩٢٩ ")).toBe("RRRD2929");
    expect(shortAddress("")).toBe("");
  });
  it("refuses anything that is not 4 letters and 4 digits", () => {
    expect(shortAddress("RRR2929")).toBeNull();
    expect(shortAddress("RRRD29290")).toBeNull();
    expect(shortAddress("2929RRRD")).toBeNull();
  });
  it("fills the national address line of the sheet", () => {
    const s = ejarSheet({ ...base, property: { ...base.property, shortAddress: "RRRD2929" } });
    expect(row(s, "العقار والوحدة", "العنوان الوطني")).toBe("RRRD2929");
  });
});
