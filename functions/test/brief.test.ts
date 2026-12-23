import { describe, expect, it } from "vitest";
import { smartBrief, type BriefInput } from "../src/core/brief";

const T = "2026-12-23";
const ms = (d: string) => Date.parse(`${d}T09:00:00Z`);
const empty: BriefInput = { today: T, properties: [], units: [], contracts: [], installments: [], expenses: [] };
const one = (i: Partial<BriefInput>, key: string) => smartBrief({ ...empty, ...i }).find((n) => n.key === key);

describe("collection", () => {
  const inst = (due: string, paid?: string) => ({ unitId: "u1", dueDate: due, amount: 100_000, status: paid ? "paid" as const : "late" as const, ...(paid ? { paidAt: ms(paid) } : {}) });
  it("compares the share collected on time with the 30 days before", () => {
    const n = one({ installments: [inst("2026-12-01", "2026-12-02"), inst("2026-12-10"), inst("2026-11-01", "2026-11-05"), inst("2026-11-10", "2026-11-12")] }, "collection");
    expect(n?.tone).toBe("watch");
    expect(n?.text).toBe("حصّلت 50% من الدفعات المستحقة خلال آخر 30 يوماً، مقابل 100% في الثلاثين يوماً قبلها.");
  });
  it("counts a payment made after the window closed as late for that window", () => {
    const n = one({ installments: [inst("2026-12-01", "2026-12-02"), inst("2026-11-10", "2026-12-01")] }, "collection");
    expect(n?.tone).toBe("good");
    expect(n?.text).toContain("100%");
    expect(n?.text).toContain("مقابل 0%");
  });
  it("says nothing without dues in both windows", () => {
    expect(one({ installments: [inst("2026-12-01", "2026-12-02")] }, "collection")).toBeUndefined();
  });
});

describe("overdue", () => {
  it("compares what is overdue now with 30 days ago", () => {
    const n = one({ installments: [
      { unitId: "u1", dueDate: "2026-11-01", amount: 1_000_000, status: "late" },
      { unitId: "u1", dueDate: "2026-12-01", amount: 2_400_000, status: "late" },
    ] }, "overdue");
    expect(n?.tone).toBe("watch");
    expect(n?.text).toBe("المتأخرات 34,000 ريال، ارتفعت من 10,000 ريال قبل 30 يوماً.");
  });
  it("says plainly when there was nothing overdue before", () => {
    const n = one({ installments: [{ unitId: "u1", dueDate: "2026-12-15", amount: 1_200_000, status: "late" }] }, "overdue");
    expect(n?.tone).toBe("watch");
    expect(n?.text).toBe("المتأخرات 12,000 ريال، ولم تكن هناك متأخرات قبل 30 يوماً.");
  });
  it("follows an agreed extension", () => {
    expect(one({ installments: [{ unitId: "u1", dueDate: "2026-12-01", extendedUntil: "2027-01-15", amount: 1_000_000, status: "late" }] }, "overdue")).toBeUndefined();
  });
});

describe("expenses", () => {
  const ex = (date: string, amount: number, category = "صيانة") => ({ date, amount, category, propertyId: "p1", propertyName: "برج النخيل" });
  it("flags the category that rose most against its 3-month average", () => {
    const n = one({ expenses: [ex("2026-12-10", 520_000), ex("2026-11-01", 450_000), ex("2026-10-01", 450_000), ex("2026-09-01", 450_000), ex("2026-12-05", 10_000, "مياه")] }, "expenses");
    expect(n?.tone).toBe("watch");
    expect(n?.text).toBe("ارتفعت مصروفات الصيانة 16% عن متوسط الأشهر الثلاثة السابقة (5,200 مقابل 4,500 ريال).");
  });
  it("ignores small changes", () => {
    expect(one({ expenses: [ex("2026-12-10", 47_000), ex("2026-11-01", 40_000), ex("2026-10-01", 40_000), ex("2026-09-01", 40_000)] }, "expenses")).toBeUndefined();
  });
});

describe("vacancy", () => {
  it("names units empty for more than 30 days, longest first", () => {
    const n = one({
      properties: [{ id: "p1", name: "عمارة الورود" }],
      units: [{ id: "u1", name: "شقة 1", propertyId: "p1", status: "vacant", mode: "long" }, { id: "u2", name: "شقة 2", propertyId: "p1", status: "vacant", mode: "long" }, { id: "u3", name: "شقة 3", propertyId: "p1", status: "vacant", mode: "long" }],
      contracts: [
        { unitId: "u1", startDate: "2025-10-01", endDate: "2026-10-09", status: "ended", totalAmount: 1 },
        { unitId: "u2", startDate: "2025-11-01", endDate: "2026-11-10", status: "ended", totalAmount: 1 },
        { unitId: "u3", startDate: "2025-12-15", endDate: "2026-12-10", status: "ended", totalAmount: 1 },
      ],
    }, "vacancy");
    expect(n?.text).toBe("وحدتان شاغرتان منذ أكثر من 30 يوماً، أطولها شقة 1 في عمارة الورود (75 يوماً).");
  });
});

describe("expiring", () => {
  it("counts contracts ending within 60 days and the yearly rent at stake", () => {
    const c = (end: string) => ({ unitId: "u1", startDate: "2026-01-01", endDate: end, status: "active" as const, totalAmount: 3_650_000 });
    const n = one({ contracts: [c("2027-01-10"), c("2027-02-20"), c("2027-05-01")] }, "expiring");
    expect(n?.tone).toBe("info");
    expect(n?.text).toMatch(/^عقدان ينتهيان خلال 60 يوماً، إيجارهما السنوي [\d,]+ ريال\.$/);
  });
});

describe("occupancy", () => {
  it("compares occupied long-stay units now and 30 days ago", () => {
    const units = ["u1", "u2", "u3", "u4"].map((id) => ({ id, name: id, propertyId: "p1", status: "rented" as const, mode: "long" as const }));
    const n = one({ units, contracts: [
      { unitId: "u1", startDate: "2026-01-01", endDate: "2027-06-01", status: "active", totalAmount: 1 },
      { unitId: "u2", startDate: "2026-01-01", endDate: "2027-06-01", status: "active", totalAmount: 1 },
      { unitId: "u3", startDate: "2026-12-10", endDate: "2027-12-01", status: "active", totalAmount: 1 },
    ] }, "occupancy");
    expect(n?.tone).toBe("good");
    expect(n?.text).toBe("الإشغال 75% (3 من 4 وحدات)، ارتفع من 50% قبل 30 يوماً.");
  });
});

describe("expense share", () => {
  it("names the property whose expenses eat most of what it brought in", () => {
    const n = one({
      properties: [{ id: "p1", name: "برج النخيل" }, { id: "p2", name: "عمارة الورود" }],
      units: [{ id: "u1", name: "1", propertyId: "p1", status: "rented", mode: "long" }, { id: "u2", name: "2", propertyId: "p2", status: "rented", mode: "long" }],
      installments: [
        { unitId: "u1", dueDate: "2026-11-01", amount: 1_000_000, status: "paid", paidAt: ms("2026-11-01") },
        { unitId: "u2", dueDate: "2026-11-01", amount: 1_000_000, status: "paid", paidAt: ms("2026-11-01") },
      ],
      expenses: [{ date: "2026-11-15", amount: 380_000, category: "صيانة", propertyId: "p2", propertyName: "عمارة الورود" }, { date: "2026-11-15", amount: 50_000, category: "صيانة", propertyId: "p1", propertyName: "برج النخيل" }],
    }, "expenseShare");
    expect(n?.text).toBe("مصروفات عمارة الورود 38% مما حصّلته خلال 90 يوماً، وهي الأعلى بين العقارات.");
  });
});

describe("order", () => {
  it("puts what needs attention first and gives nothing for no data", () => {
    expect(smartBrief(empty)).toEqual([]);
  });
});

describe("owner voice", () => {
  const inst = (due: string, paid?: string) => ({ unitId: "u1", dueDate: due, amount: 100_000, status: paid ? "paid" as const : "late" as const, ...(paid ? { paidAt: ms(paid) } : {}) });
  it("speaks of the collection without addressing the office", () => {
    const notes = smartBrief({ ...empty, installments: [inst("2026-12-01", "2026-12-02"), inst("2026-12-10"), inst("2026-11-01", "2026-11-05"), inst("2026-11-10", "2026-11-12")] }, "owner");
    expect(notes.find((n) => n.key === "collection")?.text).toBe("حُصّل 50% من الدفعات المستحقة خلال آخر 30 يوماً، مقابل 100% في الثلاثين يوماً قبلها.");
  });
  it("says what the expenses took from what was collected", () => {
    const notes = smartBrief({
      ...empty,
      properties: [{ id: "p1", name: "عمارة الياسمين" }],
      units: [{ id: "u1", name: "شقة 1", propertyId: "p1", status: "rented", mode: "long" }],
      installments: [{ unitId: "u1", dueDate: "2026-12-01", amount: 1_000_000, status: "paid", paidAt: ms("2026-12-01") }],
      expenses: [{ date: "2026-12-05", amount: 500_000, category: "صيانة", propertyId: "p1", propertyName: "عمارة الياسمين" }],
    }, "owner");
    expect(notes.find((n) => n.key === "expenseShare")?.text).toBe("مصروفات عمارة الياسمين 50% مما حُصّل خلال 90 يوماً.");
  });
});
