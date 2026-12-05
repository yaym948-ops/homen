import { describe, expect, it } from "vitest";
import { contractDraft, hijriToGregorian, invoiceDraft, readDateToISO } from "../src/core/docread";
import { EXPENSE_CATEGORIES } from "../src/core/statement";

describe("reading documents", () => {
  it("converts Umm al-Qura Hijri dates", () => {
    expect(hijriToGregorian(1446, 9, 1)).toBe("2025-03-01"); // 1 Ramadan 1446
    expect(hijriToGregorian(1447, 1, 1)).toBe("2025-06-26"); // 1 Muharram 1447
    expect(hijriToGregorian(1447, 13, 1)).toBe(null);
    expect(readDateToISO({ calendar: "gregorian", year: 2026, month: 2, day: 30 })).toBe(null);
    expect(readDateToISO({ calendar: "gregorian", year: 2026, month: 2, day: 28 })).toBe("2026-02-28");
  });

  it("turns a read lease into form values", () => {
    const d = contractDraft({
      tenantName: " محمد العتيبي ", tenantPhone: "٠٥٥١٢٣٤٥٦٧", nationalId: "1 0 2 3", ejarNumber: "10 2030",
      startDate: { calendar: "hijri", year: 1447, month: 1, day: 1 }, endDate: { calendar: "gregorian", year: 2026, month: 6, day: 25 },
      totalAmount: null, annualRent: 36000, paymentsPerYear: 4, propertyName: "برج الياسمين", unitName: "شقة 12",
    });
    expect(d).toMatchObject({ tenantName: "محمد العتيبي", tenantPhone: "0551234567", nationalId: "1023", ejarNumber: "102030", startDate: "2025-06-26", endDate: "2026-06-25", total: "36000", frequency: "3", missing: [] });
    const m = contractDraft({ tenantName: null, tenantPhone: null, nationalId: null, ejarNumber: null, startDate: null, endDate: null, totalAmount: 5000, annualRent: null, paymentsPerYear: 5, propertyName: null, unitName: null });
    expect(m.missing).toEqual(["اسم المستأجر", "الجوال", "البداية", "النهاية", "دورية الدفع"]);
  });

  it("turns a read invoice into an expense", () => {
    const d = invoiceDraft({ vendor: "مؤسسة الصيانة", invoiceNumber: "٤٥", date: { calendar: "gregorian", year: 2026, month: 11, day: 20 }, total: 1150.5, vat: 150, category: "صيانة", description: "تغيير مضخة" }, EXPENSE_CATEGORIES, "2026-12-05");
    expect(d).toMatchObject({ date: "2026-11-20", amount: "1150.5", category: "صيانة", description: "تغيير مضخة — مؤسسة الصيانة (فاتورة 45)", missing: [] });
    const f = invoiceDraft({ vendor: null, invoiceNumber: null, date: { calendar: "gregorian", year: 2027, month: 1, day: 1 }, total: null, vat: null, category: "غير موجود", description: null }, EXPENSE_CATEGORIES, "2026-12-05");
    expect(f).toMatchObject({ date: "", category: "أخرى", missing: ["التاريخ", "المبلغ"] });
  });
});
