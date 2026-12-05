import { describe, expect, it } from "vitest";
import { parseDate, parseFrequency, planImport, type Existing } from "../src/core/dataimport";

const none: Existing = { owners: [], properties: [], units: [], tenants: [], activeUnitIds: [] };

describe("Excel import", () => {
  it("parses dates in the forms people type", () => {
    expect(parseDate("2026-01-31")).toBe("2026-01-31");
    expect(parseDate("2026/1/5")).toBe("2026-01-05");
    expect(parseDate("31/01/2026")).toBe("2026-01-31");
    expect(parseDate(new Date(Date.UTC(2026, 0, 31)))).toBe("2026-01-31");
    expect(parseDate(46053)).toBe("2026-01-31");
    expect(parseDate("١٤٤٦/٠٩/٠١")).toBe("2025-03-01");
    expect(parseDate("2026-02-30")).toBeNull();
    expect(parseFrequency("ربع سنوي")).toBe(3);
    expect(parseFrequency(12)).toBe(12);
  });

  it("links owners, properties, units and contracts by name and phone", () => {
    const p = planImport(
      {
        owners: [{ "اسم المالك": "عبدالله", "الجوال": "0551234567", "نسبة الإدارة %": 0.07 }],
        units: [
          { "العقار": "برج النخيل", "جوال المالك": "0551234567", "الوحدة": "شقة 1" },
          { "العقار": "برج النخيل", "الوحدة": "شقة 2", "النوع": "قصير", "الغرف": 2 },
        ],
        contracts: [
          { "العقار": "برج النخيل", "الوحدة": "شقة 1", "اسم المستأجر": "سالم", "جوال المستأجر": "559876543", "تاريخ البداية": "2026-01-01", "تاريخ النهاية": "2026-12-31", "القيمة الإجمالية": "36,000", "دورية الدفع": "ربع سنوي" },
          { "العقار": "برج النخيل", "الوحدة": "شقة 1", "اسم المستأجر": "آخر", "جوال المستأجر": "0550000000", "تاريخ البداية": "2026-01-01", "تاريخ النهاية": "2026-12-31", "القيمة الإجمالية": 1000, "دورية الدفع": "شهري" },
          { "العقار": "برج النخيل", "الوحدة": "شقة 9", "اسم المستأجر": "x", "جوال المستأجر": "0550000001" },
        ],
      },
      none,
      "2026-05-10",
    );
    expect(p.owners).toMatchObject([{ phone: "966551234567", managementFeePct: 7 }]);
    expect(p.properties).toMatchObject([{ name: "برج النخيل", owner: { ref: "o0" } }]);
    expect(p.units.map((u) => [u.name, u.mode, u.bedrooms])).toEqual([["شقة 1", "long", undefined], ["شقة 2", "short", 2]]);
    expect(p.contracts).toHaveLength(1);
    // Jan and Apr installments are before the import date: recorded as paid, no reminders.
    expect(p.contracts[0]).toMatchObject({ unit: { ref: "u0" }, tenant: { ref: "t0" }, totalAmount: 3600000, frequency: 3, paidCount: 2 });
    expect(p.skipped.map((s) => s.row)).toEqual([3]);
    expect(p.errors.map((e) => [e.sheet, e.row])).toEqual([["العقود", 4]]);
  });

  it("reuses what exists and skips duplicates", () => {
    const p = planImport(
      {
        owners: [{ "اسم المالك": "عبدالله", "الجوال": "+966551234567" }],
        units: [{ "العقار": "برج  النخيل", "الوحدة": "شقة 1" }, { "العقار": "برج النخيل", "الوحدة": "شقة 3" }],
        contracts: [{ "العقار": "برج النخيل", "الوحدة": "شقة 3", "اسم المستأجر": "سالم", "جوال المستأجر": "0559876543", "تاريخ البداية": "2026-06-01", "تاريخ النهاية": "2027-05-31", "القيمة الإجمالية": 12000, "دورية الدفع": "سنوي", "دفعات مسددة": 0, "خاضع للضريبة": "نعم" }],
      },
      {
        owners: [{ id: "O1", phone: "966551234567" }],
        properties: [{ id: "P1", name: "برج النخيل" }],
        units: [{ id: "U1", propertyId: "P1", name: "شقة 1", status: "rented" }],
        tenants: [{ id: "T1", phone: "966559876543" }],
        activeUnitIds: ["U1"],
      },
      "2026-05-10",
    );
    expect(p.owners).toHaveLength(0);
    expect(p.properties).toHaveLength(0);
    expect(p.units).toMatchObject([{ name: "شقة 3", property: { id: "P1" } }]);
    expect(p.contracts).toMatchObject([{ unit: { ref: "u0" }, tenant: { id: "T1" }, paidCount: 0, vat: true }]);
    expect(p.tenants).toHaveLength(0);
    expect(p.skipped).toHaveLength(2);
    expect(p.errors).toHaveLength(0);
  });
});
