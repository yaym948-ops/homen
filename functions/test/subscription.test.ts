import { describe, expect, it } from "vitest";
import {
  canAddUnits, isReadOnly, lockAtFor, periodPrice, planFits, purchaseFor, subReminderDue, reminderKey, subState, trialFor,
  type CompanySubscription,
} from "../src/core/subscription";

const small = { monthlyPrice: 29900, maxUnits: 50 };
const big = { monthlyPrice: 59900, maxUnits: 200 };
const paid = (over: Partial<CompanySubscription> = {}): CompanySubscription => ({
  period: "monthly", planId: "s", planName: "أساسية", maxUnits: 50, start: "2026-12-01", end: "2026-12-31", lockAt: lockAtFor("2026-12-31"), amount: 31000, ...over,
});

describe("company subscription", () => {
  it("gives a 14-day trial, then 7 days of grace, then read-only", () => {
    const t = trialFor("2026-12-05");
    expect(t).toMatchObject({ period: "trial", start: "2026-12-05", end: "2026-12-18", maxUnits: null });
    expect(subState(t, "2026-12-18")).toBe("trial");
    expect(subState(t, "2026-12-19")).toBe("grace");
    expect(subState(t, "2026-12-25")).toBe("grace");
    expect(subState(t, "2026-12-26")).toBe("readonly");
    expect(subState(undefined, "2026-12-26")).toBe("none");
    // lock at Riyadh midnight starting 2026-12-26 = 2026-12-25T21:00Z
    expect(new Date(t.lockAt).toISOString()).toBe("2026-12-25T21:00:00.000Z");
    expect(isReadOnly(t, Date.parse("2026-12-25T20:59:59Z"))).toBe(false);
    expect(isReadOnly(t, Date.parse("2026-12-25T21:00:00Z"))).toBe(true);
    expect(isReadOnly(undefined)).toBe(false);
  });

  it("prices yearly with the free months the admin sets", () => {
    expect(periodPrice(small, "monthly")).toBe(29900);
    expect(periodPrice(small, "yearly", { yearlyFreeMonths: 2 })).toBe(299000);
    expect(periodPrice(small, "yearly", { yearlyFreeMonths: 0 })).toBe(358800);
    expect(periodPrice(small, "yearly", { yearlyFreeMonths: 40 })).toBe(29900); // clamped to 11
  });

  it("checks the unit limit", () => {
    expect(planFits(small, 50)).toBe(true);
    expect(planFits(small, 51)).toBe(false);
    expect(planFits({ maxUnits: null }, 9999)).toBe(true);
    expect(canAddUnits(paid(), 49)).toBe(true);
    expect(canAddUnits(paid(), 50)).toBe(false);
    expect(canAddUnits(paid(), 45, 6)).toBe(false);
    expect(canAddUnits(trialFor("2026-12-05"), 500)).toBe(true);
    expect(canAddUnits(undefined, 500)).toBe(true);
  });

  it("starts today from a trial or after a lapse", () => {
    const p = purchaseFor(trialFor("2026-12-01"), small, null, "monthly", "2026-12-05");
    expect(p).toMatchObject({ start: "2026-12-05", end: "2027-01-04", amount: 29900, credit: 0, when: "now" });
    const y = purchaseFor(paid(), small, small, "yearly", "2027-01-20");
    expect(y).toMatchObject({ start: "2027-01-20", end: "2028-01-19", amount: 299000, when: "now" });
  });

  it("queues a renewal after the current end, only in its last 30 days", () => {
    const sub = paid({ start: "2026-12-01", end: "2027-11-30", period: "yearly", amount: 299000 });
    expect(typeof purchaseFor(sub, small, small, "monthly", "2026-12-10")).toBe("string");
    const p = purchaseFor(sub, small, small, "monthly", "2027-11-10");
    expect(p).toMatchObject({ start: "2026-12-01", end: "2027-12-31", amount: 29900, value: 328900, when: "after" });
  });

  it("upgrades now with credit for the unused days", () => {
    // 31-day month paid 31000; on Dec 21, 10 days (22..31) are unused → 10000 credit
    const p = purchaseFor(paid(), big, small, "monthly", "2026-12-21");
    expect(p).toMatchObject({ start: "2026-12-21", end: "2027-01-20", price: 59900, credit: 10000, amount: 49900, value: 59900, when: "now" });
  });

  it("sends reminders before the end and on the first day of grace, once each", () => {
    const s = paid();
    expect(subReminderDue(s, "2026-12-25")).toBe(null);
    expect(subReminderDue(s, "2026-12-26")).toBe("ending");
    expect(subReminderDue({ ...s, reminded: reminderKey(s, "2026-12-26", "ending") }, "2026-12-26")).toBe(null);
    expect(subReminderDue(s, "2027-01-01")).toBe("ended");
    const t = trialFor("2026-12-05"); // ends 12-18
    expect(subReminderDue(t, "2026-12-13")).toBe("ending");
    expect(subReminderDue(t, "2026-12-16")).toBe("ending");
  });
});
