import { describe, expect, it } from "vitest";
import { addDays, addMonths, utcToRiyadhDate } from "../src/core/dates";
import { checkoutTaskId, isBlock, parseICal } from "../src/core/ical";
import { TEMPLATES, normalizePhone, parseExtensionPayload, extensionPayload, render, rentParams } from "../src/core/messages";
import { decide } from "../src/core/reminders";
import { contractMonths, generateSchedule } from "../src/core/schedule";
import { DEFAULT_REMINDERS, type Installment } from "../src/core/types";

describe("dates", () => {
  it("clamps month ends", () => {
    expect(addMonths("2026-01-31", 1)).toBe("2026-02-28");
    expect(addMonths("2028-01-31", 1)).toBe("2028-02-29");
    expect(addMonths("2026-01-31", 2, 31)).toBe("2026-03-31");
    expect(addMonths("2026-11-15", 3)).toBe("2027-02-15");
  });
  it("adds days across years", () => {
    expect(addDays("2026-12-30", 5)).toBe("2027-01-04");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });
  it("converts UTC to Riyadh dates", () => {
    expect(utcToRiyadhDate(new Date("2026-05-01T22:00:00Z"))).toBe("2026-05-02");
  });
});

describe("schedule", () => {
  it("counts contract months", () => {
    expect(contractMonths("2026-01-01", "2026-12-31")).toBe(12);
    expect(contractMonths("2026-01-15", "2027-01-14")).toBe(12);
    expect(contractMonths("2026-01-01", "2026-07-01")).toBe(6);
  });
  it("splits a yearly contract into quarterly installments that add up exactly", () => {
    const s = generateSchedule({ startDate: "2026-01-31", endDate: "2027-01-30", totalAmount: 3_000_001, frequency: 3 });
    expect(s.map((x) => x.dueDate)).toEqual(["2026-01-31", "2026-04-30", "2026-07-31", "2026-10-31"]);
    expect(s.reduce((a, x) => a + x.amount, 0)).toBe(3_000_001);
    expect(s[0].amount).toBe(750_001);
  });
  it("supports monthly and single-payment contracts", () => {
    expect(generateSchedule({ startDate: "2026-01-01", endDate: "2026-12-31", totalAmount: 1_200_000, frequency: 1 })).toHaveLength(12);
    expect(generateSchedule({ startDate: "2026-01-01", endDate: "2026-12-31", totalAmount: 1_200_000, frequency: 12 })).toHaveLength(1);
  });
  it("rejects bad input", () => {
    expect(() => generateSchedule({ startDate: "2026-01-01", endDate: "2025-12-31", totalAmount: 100, frequency: 1 })).toThrow();
    expect(() => generateSchedule({ startDate: "2026-01-01", endDate: "2026-12-31", totalAmount: 10.5, frequency: 1 })).toThrow();
  });
});

const inst = (over: Partial<Installment> = {}): Installment => ({
  contractId: "c1",
  unitId: "u1",
  tenantName: "محمد",
  tenantPhone: "966500000000",
  unitName: "شقة 1",
  seq: 1,
  count: 4,
  dueDate: "2026-05-10",
  amount: 750_000,
  status: "upcoming",
  sent: [],
  ...over,
});

describe("reminders", () => {
  const s = DEFAULT_REMINDERS; // before 7, late +3, warning +10, grace 5

  it("stays quiet before the window", () => {
    expect(decide(inst(), s, "2026-05-02")).toMatchObject({ status: "upcoming" });
  });
  it("sends each stage once on its day", () => {
    expect(decide(inst(), s, "2026-05-03")).toMatchObject({ stage: "before", kind: "reminder_before", key: "before@2026-05-10" });
    expect(decide(inst({ sent: ["before@2026-05-10"] }), s, "2026-05-05").stage).toBeUndefined();
    expect(decide(inst({ sent: ["before@2026-05-10"] }), s, "2026-05-10")).toMatchObject({ stage: "due", kind: "reminder_due" });
    expect(decide(inst({ sent: ["before@2026-05-10", "due@2026-05-10"] }), s, "2026-05-13")).toMatchObject({ stage: "late", status: "late" });
    expect(decide(inst({ sent: ["late@2026-05-10"] }), s, "2026-05-20")).toMatchObject({ stage: "warning", kind: "final_warning" });
  });
  it("does not backfill old stages for a contract entered late", () => {
    expect(decide(inst(), s, "2026-05-14")).toMatchObject({ stage: "late" });
  });
  it("never jumps to execution without a final warning", () => {
    expect(decide(inst(), s, "2026-06-30")).toMatchObject({ stage: "warning", kind: "final_warning" });
  });
  it("waits the full grace period after a late warning", () => {
    const warned = inst({ sent: ["warning@2026-05-10"], warnedOn: "2026-05-28", status: "warned" });
    expect(decide(warned, s, "2026-05-30")).toEqual({ status: "warned", effectiveDue: "2026-05-10" });
    expect(decide(warned, s, "2026-06-02")).toMatchObject({ stage: "execution", status: "execution" });
  });
  it("holds the warning for approval when configured", () => {
    expect(decide(inst(), { ...s, warningNeedsApproval: true }, "2026-05-20")).toMatchObject({ stage: "warning", needsApproval: true });
  });
  it("restarts the timeline from an approved extension", () => {
    const ext = inst({ extendedUntil: "2026-05-24", sent: ["before@2026-05-10", "due@2026-05-10", "late@2026-05-10"] });
    expect(decide(ext, s, "2026-05-20")).toMatchObject({ stage: "before", effectiveDue: "2026-05-24" });
    expect(decide(ext, s, "2026-05-24")).toMatchObject({ stage: "due" });
  });
  it("does nothing once paid", () => {
    expect(decide(inst({ status: "paid" }), s, "2026-06-30")).toEqual({ status: "paid", effectiveDue: "2026-05-10" });
  });
});

describe("messages", () => {
  it("normalizes Saudi numbers", () => {
    expect(normalizePhone("0551234567")).toBe("966551234567");
    expect(normalizePhone("+966 55 123 4567")).toBe("966551234567");
    expect(normalizePhone("551234567")).toBe("966551234567");
    expect(normalizePhone("12")).toBeNull();
  });
  it("round-trips extension payloads and rejects tampering", () => {
    expect(parseExtensionPayload(extensionPayload("abc", "c1_001", 7))).toEqual({ companyId: "abc", installmentId: "c1_001", days: 7 });
    expect(parseExtensionPayload("EXT|abc|c1_001|900")).toBeNull();
    expect(parseExtensionPayload("EXT|a/b|c|7")).toBeNull();
  });
  it("renders the final warning with the deadline", () => {
    const body = render("final_warning", rentParams("final_warning", { tenantName: "محمد", unitName: "شقة 1", amount: 750_000, date: "2026-05-10", company: "x", extra: "2026-05-25" }));
    expect(body).toContain("7,500");
    expect(body).toContain("2026-05-25");
    expect(body).toContain("ناجز");
  });
});

describe("templates follow Meta's rules", () => {
  for (const t of Object.values(TEMPLATES)) {
    it(t.name, () => {
      const nums = [...t.body.matchAll(/\{\{(\d+)\}\}/g)].map((m) => +m[1]);
      expect(nums).toEqual(nums.map((_, i) => i + 1)); // {{1}}, {{2}}… in reading order, once each
      expect(t.body.trim()).not.toMatch(/^\{\{|\}\}[.،!؟]?$/); // no parameter at the start or end
    });
  }
});

describe("ical", () => {
  const feed = [
    "BEGIN:VCALENDAR",
    "BEGIN:VEVENT",
    "UID:abc@airbnb",
    "DTSTART;VALUE=DATE:20260510",
    "DTEND;VALUE=DATE:20260513",
    "SUMMARY:Reserved",
    "END:VEVENT",
    "BEGIN:VEVENT",
    "UID:blk",
    "DTSTART;VALUE=DATE:20260520",
    "DTEND;VALUE=DATE:20260522",
    "SUMMARY:Airbnb (Not available)",
    "END:VEVENT",
    "BEGIN:VEVENT",
    "UID:t1",
    "DTSTART:20260601T120000Z",
    "DTEND:20260603T220000Z",
    "SUMMARY:Guest\\, family",
    " continued",
    "END:VEVENT",
    "BEGIN:VEVENT",
    "UID:x",
    "STATUS:CANCELLED",
    "DTSTART;VALUE=DATE:20260701",
    "DTEND;VALUE=DATE:20260702",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");

  it("reads stays and their check-out days", () => {
    const ev = parseICal(feed);
    expect(ev).toHaveLength(3);
    expect(ev[0]).toMatchObject({ uid: "abc@airbnb", end: "2026-05-13" });
    expect(isBlock(ev[1])).toBe(true);
    expect(ev[2]).toMatchObject({ end: "2026-06-04", summary: "Guest, familycontinued" });
  });
  it("makes stable task ids that change when the check-out moves", () => {
    const [a] = parseICal(feed);
    expect(checkoutTaskId("cal1", a)).toBe(checkoutTaskId("cal1", a));
    expect(checkoutTaskId("cal1", a)).not.toBe(checkoutTaskId("cal1", { ...a, end: "2026-05-14" }));
    expect(checkoutTaskId("cal1", a)).toMatch(/^[A-Za-z0-9_]+$/);
  });
});
