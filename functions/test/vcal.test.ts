import { describe, expect, it } from "vitest";
import { buildIcs, foldLine, googleCalendarUrl, icsText, icsTime, isFeedToken, viewingEvent } from "../src/core/vcal";

const v = { id: "v1", leadName: "فهد العتيبي", leadPhone: "966551112222", listingTitle: "شقة للإيجار في الملقا", at: Date.parse("2026-12-20T17:00:00+03:00"), status: "scheduled" as const, notes: "اللقاء عند البوابة، الدور 2" };

describe("calendar files", () => {
  it("formats UTC times and escapes text", () => {
    expect(icsTime(Date.parse("2026-12-20T17:00:00+03:00"))).toBe("20261220T140000Z");
    expect(icsText("أ، ب; ج,د\nهـ")).toBe(String.raw`أ، ب\; ج\,د\nهـ`);
  });
  it("folds long Arabic lines at 75 bytes without breaking letters", () => {
    const line = "SUMMARY:" + "معاينة شقة ".repeat(12);
    const folded = foldLine(line);
    const parts = folded.split("\r\n");
    expect(parts.length).toBeGreaterThan(1);
    for (const [i, p] of parts.entries()) expect(new TextEncoder().encode(p).length).toBeLessThanOrEqual(75);
    expect(parts.map((p, i) => (i ? p.slice(1) : p)).join("")).toBe(line);
  });
  it("builds a viewing event with the client's phone and an alert", () => {
    const e = viewingEvent(v, { district: "الملقا", city: "الرياض" }, { alarmMinutes: 60 });
    expect(e.title).toBe("معاينة: شقة للإيجار في الملقا — فهد العتيبي");
    expect(e.description).toContain("الجوال: 0551112222");
    expect(e.location).toBe("الملقا، الرياض");
    const ics = buildIcs([e], { name: "معاينات", now: 0 });
    const flat = ics.replace(/\r\n /g, "");
    expect(flat).toContain("DTSTART:20261220T140000Z");
    expect(flat).toContain("DTEND:20261220T144500Z");
    expect(flat).toContain("UID:viewing-v1@homen1.web.app");
    expect(flat).toContain("TRIGGER:-PT60M");
    expect(flat).toContain("ملاحظات: اللقاء عند البوابة، الدور 2");
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
  });
  it("marks cancelled viewings so subscribed calendars drop them", () => {
    const ics = buildIcs([viewingEvent({ ...v, status: "cancelled" }, undefined, { alarmMinutes: 60 })], { name: "x", feed: true });
    expect(ics).toContain("STATUS:CANCELLED");
    expect(ics).not.toContain("VALARM");
    expect(ics).toContain("REFRESH-INTERVAL;VALUE=DURATION:PT1H");
  });
  it("links to Google Calendar and checks feed tokens", () => {
    const u = new URL(googleCalendarUrl(viewingEvent(v)));
    expect(u.searchParams.get("dates")).toBe("20261220T140000Z/20261220T144500Z");
    expect(u.searchParams.get("text")).toContain("فهد");
    expect(isFeedToken("A".repeat(32))).toBe(true);
    expect(isFeedToken("A".repeat(24))).toBe(false);
  });
});
