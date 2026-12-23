import { describe, expect, it } from "vitest";
import { bookingDays, bookingMessage, bookingSlots, licenceNumber } from "../src/core/booking";

describe("licenceNumber", () => {
  it("keeps the digits of a licence number", () => expect(licenceNumber(" 7200-123 456 ")).toBe("7200123456"));
  it("turns Arabic digits into Latin ones", () => expect(licenceNumber("٧٢٠٠١٢٣٤٥٦")).toBe("7200123456"));
  it("gives nothing without digits", () => {
    expect(licenceNumber("")).toBeNull();
    expect(licenceNumber(undefined)).toBeNull();
    expect(licenceNumber("لا يوجد")).toBeNull();
  });
});

describe("bookingDays", () => {
  // 2026-12-23 20:30 Riyadh (17:30 UTC) is a Wednesday.
  const now = Date.UTC(2026, 11, 23, 17, 30);
  it("offers the next four days in Riyadh, starting tomorrow", () => {
    const d = bookingDays(now);
    expect(d.map((x) => x.iso)).toEqual(["2026-12-24", "2026-12-25", "2026-12-26", "2026-12-27"]);
    expect(d[0]).toMatchObject({ weekday: "الخميس", day: 24 });
    expect(d[3].weekday).toBe("الأحد");
  });
  it("uses the Riyadh date late at night", () => {
    // 23:30 Riyadh on the 23rd is 20:30 UTC; 00:30 Riyadh on the 24th is 21:30 UTC on the 23rd.
    expect(bookingDays(Date.UTC(2026, 11, 23, 21, 30))[0].iso).toBe("2026-12-25");
  });
});

describe("bookingSlots", () => {
  it("runs hourly from 9 in the morning to 10 at night", () => {
    const s = bookingSlots();
    expect(s[0]).toEqual({ hour: 9, label: "9:00 – 10:00 صباحاً" });
    expect(s.find((x) => x.hour === 16)!.label).toBe("4:00 – 5:00 مساءً");
    expect(s.find((x) => x.hour === 12)!.label).toBe("12:00 – 1:00 ظهراً");
    expect(s[s.length - 1].hour).toBe(21);
  });
});

describe("bookingMessage", () => {
  it("names the property, the day, the time and the link", () => {
    const m = bookingMessage("فيلا للبيع في حي الملقا", { iso: "2026-12-28", weekday: "الاثنين", day: 28, month: "ديسمبر" }, 16, "https://homen1.web.app/l/x");
    expect(m).toBe("السلام عليكم، أرغب بحجز معاينة لـ: فيلا للبيع في حي الملقا\nاليوم: الاثنين 28 ديسمبر\nالوقت: 4:00 – 5:00 مساءً\nhttps://homen1.web.app/l/x");
  });
});
