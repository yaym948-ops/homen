import { describe, expect, it } from "vitest";
import { ageInstallments, agingTotals, bucketOf, groupAging } from "../src/core/aging";

const inst = (o: Partial<{ status: string; dueDate: string; extendedUntil: string; amount: number; t: string }>) => ({
  status: "late", dueDate: "2026-12-01", amount: 1000, t: "a", ...o,
}) as any;

describe("aging", () => {
  it("buckets by days past due", () => {
    expect(bucketOf(0)).toBeNull();
    expect(bucketOf(1)).toBe("b30");
    expect(bucketOf(30)).toBe("b30");
    expect(bucketOf(31)).toBe("b60");
    expect(bucketOf(90)).toBe("b90");
    expect(bucketOf(91)).toBe("b90p");
    expect(bucketOf(400)).toBe("b90p");
  });

  it("ages only unpaid installments past due, using the extension date", () => {
    const today = "2026-12-15";
    const aged = ageInstallments([
      inst({ dueDate: "2026-12-01" }), // 14 days
      inst({ dueDate: "2026-08-01", status: "execution" }), // 136 days
      inst({ dueDate: "2026-12-15", status: "due" }), // due today → not overdue
      inst({ dueDate: "2026-10-01", status: "paid" }),
      inst({ dueDate: "2026-11-01", extendedUntil: "2026-12-20" }), // extended into the future
      inst({ dueDate: "2026-10-16", amount: 600, status: "warned" }), // 60 days
      inst({ dueDate: "2027-01-01", status: "upcoming" }),
    ], today);
    expect(aged.map((a) => [a.days, a.bucket, a.owed])).toEqual([
      [136, "b90p", 1000],
      [60, "b60", 600],
      [14, "b30", 1000],
    ]);
    const t = agingTotals(aged);
    expect(t.total).toBe(2600);
    expect(t.amount).toEqual({ b30: 1000, b60: 600, b90: 0, b90p: 1000 });
    expect(t.items).toBe(3);
    expect(t.oldestDays).toBe(136);
  });

  it("groups by a key, largest balance first", () => {
    const aged = ageInstallments([
      inst({ t: "x", amount: 500 }),
      inst({ t: "y", amount: 900 }),
      inst({ t: "x", amount: 700, dueDate: "2026-09-01" }),
    ], "2026-12-15");
    const g = groupAging(aged, (i: any) => ({ key: i.t, label: i.t.toUpperCase() }));
    expect(g.map((x) => [x.key, x.total, x.items, x.oldestDays])).toEqual([
      ["x", 1200, 2, 105],
      ["y", 900, 1, 14],
    ]);
    expect(g[0].count).toEqual({ b30: 1, b60: 0, b90: 0, b90p: 1 });
  });
});
