import { describe, expect, it } from "vitest";
import { adHashtags, adText, districtTally, hashtag, marketKey, shareUrl, X_LIMIT, type Listing } from "../src/core/broker";

const base: Listing = {
  deal: "sale", category: "فيلا", city: "الرياض", district: "الملقا", price: 250_000_000, areaSqm: 400, rooms: 5, baths: 6,
  features: "مسبح، مجلس رجال\nقريبة من الخدمات", contactPhone: "0551234567", adLicense: "7200123456", status: "active", createdAt: 1, createdBy: "u",
};

describe("broker ads", () => {
  it("hashtags drop punctuation and join words", () => {
    expect(hashtag("عقارات الرياض")).toBe("#عقارات_الرياض");
    expect(hashtag(" حي النرجس! ")).toBe("#حي_النرجس");
    expect(hashtag("  ")).toBe("");
  });
  it("whatsapp ad has bold title, price, features, contact and licence", () => {
    const t = adText(base, "whatsapp", "شركة الديار");
    expect(t.startsWith("🏠 *للبيع: فيلا في الملقا، الرياض*")).toBe(true);
    expect(t).toContain("*2,500,000 ريال*");
    expect(t).toContain("✅ مسبح");
    expect(t).toContain("✅ قريبة من الخدمات");
    expect(t).toContain("📞 للتواصل: 0551234567");
    expect(t).toContain("رقم ترخيص الإعلان: 7200123456");
    expect(t).not.toMatch(/\n\n\n/);
  });
  it("rent shows yearly price; instagram carries hashtags", () => {
    const t = adText({ ...base, deal: "rent", price: 6_000_000 }, "instagram");
    expect(t).toContain("60,000 ريال سنوياً");
    expect(t).toContain("#عقارات_الرياض");
    expect(t).toContain("#فيلا_للإيجار");
    expect(adHashtags(base)).toContain("#حي_الملقا");
  });
  it("x post stays within the limit", () => {
    const long = { ...base, features: "ميزة طويلة جداً ".repeat(40) };
    for (const l of [base, long]) expect([...adText(l, "x", "شركة")].length).toBeLessThanOrEqual(X_LIMIT);
    expect(adText(base, "x")).toContain("2,500,000 ريال");
  });
  it("optional fields are left out cleanly", () => {
    const t = adText({ ...base, areaSqm: undefined, rooms: undefined, baths: undefined, features: "", contactPhone: undefined, adLicense: undefined }, "whatsapp");
    expect(t).not.toContain("📐");
    expect(t).not.toContain("📞");
    expect(t).not.toContain("ترخيص");
  });
  it("share urls encode the text", () => {
    expect(shareUrl("whatsapp", "أ ب")).toBe("https://wa.me/?text=%D8%A3%20%D8%A8");
    expect(shareUrl("x", "a&b")).toBe("https://x.com/intent/post?text=a%26b");
  });
});

describe("district tally", () => {
  it("counts closed deals per district with price per m²", () => {
    const rows: Listing[] = [
      { ...base, status: "closed", closedPrice: 200_000_000, areaSqm: 400 },
      { ...base, status: "closed", price: 100_000_000, areaSqm: 200 },
      { ...base, status: "closed", district: "النرجس", areaSqm: undefined },
      { ...base, status: "active", district: "العليا" },
      { ...base, status: "closed", deal: "rent", district: "العليا", price: 5_000_000 },
    ];
    const t = districtTally(rows, "sale");
    expect(t.map((x) => x.district)).toEqual(["الملقا", "النرجس"]);
    expect(t[0]).toMatchObject({ deals: 2, value: 300_000_000, perSqm: 500_000 });
    expect(t[1].perSqm).toBeNull();
    expect(districtTally(rows).length).toBe(3);
  });
  it("market key normalises the district", () => {
    expect(marketKey({ deal: "sale", city: " الرياض", district: "حي  الملقا", category: "فيلا" })).toBe("sale|الرياض|الملقا|فيلا");
    expect(marketKey({ deal: "rent", city: "جدة", district: "", category: "شقة" })).toBe("rent|جدة|*|شقة");
  });
});

import { leadMessage, leadWhatsAppUrl, matchesLead, parseDistricts, type Lead } from "../src/core/broker";

describe("leads", () => {
  const lead: Lead = { name: "فهد العتيبي", phone: "966551112222", deal: "sale", city: "الرياض", categories: ["فيلا"], districts: ["الملقا", "النرجس"], budgetMin: 0, budgetMax: 240_000_000, status: "new", createdAt: 1, createdBy: "u" };
  it("parses districts", () => {
    expect(parseDistricts("حي النرجس، الملقا ,  الملقا\nالعارض")).toEqual(["النرجس", "الملقا", "العارض"]);
  });
  it("matches on deal, city, type, district and budget with 10% room", () => {
    expect(matchesLead(base, lead)).toBe(true); // 2.5M vs 2.4M budget: within 10%
    expect(matchesLead({ ...base, price: 270_000_000 }, lead)).toBe(false);
    expect(matchesLead({ ...base, district: "حي العليا" }, lead)).toBe(false);
    expect(matchesLead({ ...base, district: "حي الملقا" }, lead)).toBe(true);
    expect(matchesLead({ ...base, category: "شقة" }, lead)).toBe(false);
    expect(matchesLead(base, { ...lead, categories: [], districts: [] })).toBe(true);
    expect(matchesLead({ ...base, deal: "rent" }, lead)).toBe(false);
    expect(matchesLead({ ...base, status: "closed" }, lead)).toBe(false);
    expect(matchesLead(base, { ...lead, status: "closed" })).toBe(false);
    expect(matchesLead(base, { ...lead, budgetMin: 300_000_000, budgetMax: 0 })).toBe(false);
    expect(matchesLead(base, { ...lead, budgetMax: 0 })).toBe(true);
  });
  it("message greets by first name and carries the ad", () => {
    const m = leadMessage(base, lead, "الديار");
    expect(m.startsWith("السلام عليكم فهد،")).toBe(true);
    expect(m).toContain("*للبيع: فيلا في الملقا، الرياض*");
    expect(leadWhatsAppUrl("+966 55 111 2222", "مرحبا")).toBe("https://wa.me/966551112222?text=%D9%85%D8%B1%D8%AD%D8%A8%D8%A7");
  });
});

import { commissionByBroker, commissionOf, commissionSummary } from "../src/core/broker";

describe("commission", () => {
  it("defaults to 2.5% and uses the closed price", () => {
    expect(commissionOf({ deal: "sale", price: 100_000_000 })).toBe(2_500_000);
    expect(commissionOf({ deal: "rent", price: 6_000_000 })).toBe(300_000);
    expect(commissionOf({ deal: "sale", price: 100_000_000, closedPrice: 90_000_000, commissionPct: 2 })).toBe(1_800_000);
  });
  it("sums month, year, pipeline and six months", () => {
    const now = Date.UTC(2026, 11, 8, 12);
    const rows: Listing[] = [
      { ...base, price: 100_000_000 }, // active → pipeline 2.5M h
      { ...base, status: "closed", closedPrice: 200_000_000, closedAt: Date.UTC(2026, 11, 2) },
      { ...base, status: "closed", closedPrice: 40_000_000, commissionPct: 5, closedAt: Date.UTC(2026, 6, 10) },
      { ...base, status: "closed", closedPrice: 40_000_000, closedAt: Date.UTC(2025, 11, 31, 22) }, // 1 Jan 2026 Riyadh
      { ...base, status: "closed", closedPrice: 40_000_000, closedAt: Date.UTC(2025, 11, 20) },
    ];
    const s = commissionSummary(rows, now);
    expect(s.pipeline).toBe(2_500_000);
    expect(s.month).toBe(5_000_000);
    expect(s.year).toBe(5_000_000 + 2_000_000 + 1_000_000);
    expect(s.byMonth.map(([k]) => k)).toEqual(["2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"]);
    expect(s.byMonth[0][1]).toBe(2_000_000);
    expect(s.byMonth[5][1]).toBe(5_000_000);
    expect(s.deals).toBe(3);
  });
  it("splits by broker", () => {
    const now = Date.UTC(2026, 11, 8);
    const rows: Listing[] = [
      { ...base, createdBy: "a", createdByName: "أحمد", price: 100_000_000 },
      { ...base, createdBy: "b", createdByName: "سارة", status: "closed", closedPrice: 100_000_000, closedAt: now },
      { ...base, createdBy: "a", deal: "rent", status: "closed", closedPrice: 6_000_000, closedAt: now },
    ];
    const r = commissionByBroker(rows, now);
    expect(r.map((x) => [x.name, x.year, x.pipeline, x.deals])).toEqual([["سارة", 2_500_000, 0, 1], ["أحمد", 300_000, 2_500_000, 1]]);
  });
});

import { daysSinceContact, followUpMessage, needsFollowUp } from "../src/core/broker";

describe("follow-up", () => {
  const now = Date.UTC(2026, 11, 8);
  const d = 86_400_000;
  const lead = { name: "سعد الحربي", deal: "rent" as const, city: "الرياض", categories: ["شقة"], districts: [], status: "new" as const, createdAt: now - 10 * d };
  it("counts from the last contact, else creation", () => {
    expect(daysSinceContact(lead, now)).toBe(10);
    expect(needsFollowUp(lead, now)).toBe(true);
    expect(needsFollowUp({ ...lead, contactedAt: now - 3 * d }, now)).toBe(false);
    expect(needsFollowUp({ ...lead, contactedAt: now - 7 * d }, now)).toBe(true);
    expect(needsFollowUp({ ...lead, status: "closed" }, now)).toBe(false);
  });
  it("writes a check-in", () => {
    const m = followUpMessage(lead, "مكتب الديار");
    expect(m).toContain("سعد");
    expect(m).toContain("مكتب الديار");
    expect(m).toContain("شقة للإيجار في الرياض");
  });
});

import { brokerStats } from "../src/core/broker";

describe("brokerStats", () => {
  const D = 86_400_000;
  const now = Date.UTC(2026, 11, 9, 9);
  const base = { category: "شقة", city: "الرياض", createdBy: "u1" };
  const L = (o: Partial<Listing>): Listing => ({ ...base, deal: "sale", district: "النرجس", price: 100_000_00, status: "active", createdAt: now - 30 * D, ...o } as Listing);
  const lead = (o: Partial<Lead>): Lead => ({ name: "س", phone: "0500000000", deal: "sale", city: "الرياض", categories: [], districts: [], budgetMin: 0, budgetMax: 0, status: "new", createdAt: now, createdBy: "u1", ...o });
  const months = ["2026-10", "2026-11", "2026-12"];

  it("counts active listings, deals per month, average days and districts", () => {
    const s = brokerStats([
      L({}),
      L({ deal: "rent", district: "الملقا", price: 50_000_00 }),
      L({ status: "closed", district: "الملقا", closedPrice: 90_000_00, createdAt: now - 20 * D, closedAt: now - 2 * D }),
      L({ status: "closed", district: "الملقا", createdAt: Date.UTC(2026, 9, 1), closedAt: Date.UTC(2026, 9, 11) }),
      L({ status: "closed", closedAt: Date.UTC(2025, 0, 1) }), // outside the window
    ], [], months, now);
    expect(s.active).toBe(2);
    expect(s.activeValue).toBe(150_000_00);
    expect(s.activeByDeal).toEqual({ sale: 1, rent: 1 });
    expect(s.stale).toBe(1); // the rental is 30 days old
    expect(s.dealsByMonth).toEqual([1, 0, 1]);
    expect(s.valueByMonth).toEqual([100_000_00, 0, 90_000_00]);
    expect(s.deals).toBe(2);
    expect(s.dealsValue).toBe(190_000_00);
    expect(s.avgDaysToClose).toBe(14);
    expect(s.topDistricts[0]).toEqual({ district: "الملقا", deals: 2, active: 1 });
  });

  it("tallies leads and follow-ups; no closed deals means no average", () => {
    const s = brokerStats([], [lead({}), lead({ status: "contacted", contactedAt: now - 8 * D }), lead({ status: "closed", createdAt: now - 90 * D })], months, now);
    expect(s.leads).toEqual({ new: 1, contacted: 1, viewing: 0, negotiating: 0, closed: 1, lost: 0 });
    expect(s.followUp).toBe(1);
    expect(s.avgDaysToClose).toBeNull();
    expect(s.deals).toBe(0);
  });
});

import { daysOnMarket, daysText, isStale } from "../src/core/broker";

describe("days on market", () => {
  const D = 86_400_000, now = Date.UTC(2026, 11, 9);
  it("counts from creation to now, or to closing", () => {
    expect(daysOnMarket({ status: "active", createdAt: now - 5.5 * D }, now)).toBe(5);
    expect(daysOnMarket({ status: "closed", createdAt: now - 90 * D, closedAt: now - 70 * D }, now)).toBe(20);
  });
  it("flags only active listings: sales after 60 days, rentals after 30", () => {
    expect(isStale({ deal: "sale", status: "active", createdAt: now - 60 * D }, now)).toBe(true);
    expect(isStale({ deal: "sale", status: "active", createdAt: now - 59 * D }, now)).toBe(false);
    expect(isStale({ deal: "rent", status: "active", createdAt: now - 30 * D }, now)).toBe(true);
    expect(isStale({ deal: "rent", status: "active", createdAt: now - 29 * D }, now)).toBe(false);
    expect(isStale({ deal: "sale", status: "closed", createdAt: now - 200 * D, closedAt: now }, now)).toBe(false);
  });
  it("words the count", () => {
    expect([1, 2, 3, 10, 11, 0].map(daysText)).toEqual(["يوم واحد", "يومان", "3 أيام", "10 أيام", "11 يوماً", "0 يوماً"]);
  });
});

import { isReduced, staleDaysOf } from "../src/core/broker";

describe("stale settings and price reductions", () => {
  const D = 86_400_000, now = Date.UTC(2026, 11, 9);
  it("uses the company's thresholds when valid", () => {
    expect(staleDaysOf(undefined)).toEqual({ sale: 60, rent: 30 });
    expect(staleDaysOf({ brokerStaleDays: { sale: 90, rent: 14 } })).toEqual({ sale: 90, rent: 14 });
    expect(staleDaysOf({ brokerStaleDays: { sale: 2, rent: 1000 } })).toEqual({ sale: 60, rent: 30 });
    expect(isStale({ deal: "sale", status: "active", createdAt: now - 70 * D }, now, { sale: 90, rent: 30 })).toBe(false);
  });
  it("a price reduction restarts the stale clock", () => {
    expect(isStale({ deal: "sale", status: "active", createdAt: now - 100 * D, repricedAt: now - 5 * D }, now)).toBe(false);
  });
  it("ads announce a reduced price with the old one", () => {
    const l = { deal: "sale", category: "فيلا", city: "الرياض", district: "النرجس", price: 1_100_000_00, previousPrice: 1_250_000_00, status: "active", createdAt: now, createdBy: "u" } as Listing;
    expect(isReduced(l)).toBe(true);
    expect(adText(l, "whatsapp")).toContain("🔻 سعر مخفّض، بدلاً من ~1,250,000~ ريال");
    expect(adText(l, "instagram")).toContain("بدلاً من 1,250,000 ريال");
    expect(adText(l, "x")).toContain("سعر مخفّض");
    expect(adText({ ...l, previousPrice: 1_000_000_00 }, "whatsapp")).not.toContain("مخفّض");
  });
});

import { advanceStage, dayText, groupViewings, isOpenLead, matchesLead, needsFollowUp, riyadhTime, stageAfterViewing, timeText, viewingMessage, viewingReminder, type Lead } from "../src/core/broker";

describe("lead stages and viewings", () => {
  it("advances forward only, and keeps closed or lost clients", () => {
    expect(advanceStage("new", "viewing")).toBe("viewing");
    expect(advanceStage("negotiating", "viewing")).toBe("negotiating");
    expect(advanceStage("viewing", "lost")).toBe("lost");
    expect(advanceStage("closed", "viewing")).toBe("closed");
    expect(advanceStage("lost", "contacted")).toBe("lost");
    expect(isOpenLead("negotiating")).toBe(true);
    expect(isOpenLead("lost")).toBe(false);
  });
  it("lost clients get no matches and no follow-up", () => {
    const lead: Lead = { name: "فهد", phone: "966551112222", deal: "sale", city: "الرياض", categories: [], districts: [], budgetMin: 0, budgetMax: 0, status: "lost", createdAt: 0, createdBy: "u" };
    expect(matchesLead(base, lead)).toBe(false);
    expect(needsFollowUp(lead, 30 * 86_400_000)).toBe(false);
    expect(matchesLead(base, { ...lead, status: "viewing" })).toBe(true);
  });
  it("formats Riyadh times and days", () => {
    const at = riyadhTime("2026-12-13", "17:30");
    expect(timeText(at)).toBe("5:30 م");
    expect(timeText(riyadhTime("2026-12-13", "00:05"))).toBe("12:05 ص");
    expect(dayText(at)).toBe("الأحد 13 ديسمبر");
    expect(dayText(at, riyadhTime("2026-12-13", "08:00"))).toBe("اليوم");
    expect(dayText(at, riyadhTime("2026-12-12", "23:00"))).toBe("غداً");
  });
  it("messages carry the listing, day and time", () => {
    const v = { leadName: "فهد العتيبي", listingTitle: "فيلا في الملقا", at: riyadhTime("2026-12-13", "17:30") };
    const m = viewingMessage(v, "الديار", "https://x/l/1");
    expect(m).toContain("السلام عليكم فهد،");
    expect(m).toContain("الأحد 13 ديسمبر الساعة 5:30 م");
    expect(m).toContain("https://x/l/1");
    expect(viewingReminder(v, riyadhTime("2026-12-12", "20:00"))).toContain("غداً الساعة 5:30 م");
  });
  it("groups viewings into today, upcoming, pending and past", () => {
    const now = riyadhTime("2026-12-13", "12:00");
    const rows = [
      { id: "a", at: riyadhTime("2026-12-13", "18:00"), status: "scheduled" as const },
      { id: "b", at: riyadhTime("2026-12-13", "09:00"), status: "scheduled" as const },
      { id: "c", at: riyadhTime("2026-12-15", "10:00"), status: "scheduled" as const },
      { id: "d", at: riyadhTime("2026-12-10", "10:00"), status: "scheduled" as const },
      { id: "e", at: riyadhTime("2026-12-11", "10:00"), status: "done" as const },
    ];
    const g = groupViewings(rows, now);
    expect(g.today.map((x) => x.id)).toEqual(["b", "a"]);
    expect(g.upcoming.map((x) => x.id)).toEqual(["c"]);
    expect(g.pending.map((x) => x.id)).toEqual(["d"]);
    expect(g.past.map((x) => x.id)).toEqual(["e"]);
  });
  it("an interested client moves to negotiating", () => {
    expect(stageAfterViewing("viewing", "done", "interested")).toBe("negotiating");
    expect(stageAfterViewing("viewing", "done", "not")).toBe("viewing");
    expect(stageAfterViewing("closed", "done", "interested")).toBe("closed");
  });
});

import { marketPosition } from "../src/core/broker";

describe("price vs market", () => {
  const now = Date.UTC(2026, 11, 13);
  const villa = { deal: "sale" as const, city: "الرياض", district: "الملقا", category: "فيلا", price: 300_000_000, areaSqm: 400 };
  const rep = { city: "الرياض", district: "حي الملقا", category: "فيلا", deal: "sale" as const, priceUnit: "sqm" as const, range: { low: 5500, typical: 6250, high: 7000 }, createdAt: now - 10 * 864e5 };
  it("compares per m² with a recent analysis", () => {
    const p = marketPosition(villa, [rep], [], now)!;
    expect(p).toMatchObject({ source: "market", value: 7500, typical: 6250, diffPct: 20, level: "high", perSqm: true });
    expect(marketPosition({ ...villa, price: 250_000_000 }, [rep], [], now)!.level).toBe("fair");
    expect(marketPosition({ ...villa, price: 200_000_000 }, [rep], [], now)!.level).toBe("low");
  });
  it("ignores old analyses, other districts, and sales without area", () => {
    expect(marketPosition(villa, [{ ...rep, createdAt: now - 200 * 864e5 }], [], now)).toBeNull();
    expect(marketPosition(villa, [{ ...rep, district: "النرجس" }], [], now)).toBeNull();
    expect(marketPosition({ ...villa, areaSqm: undefined }, [rep], [], now)).toBeNull();
  });
  it("falls back to the median of own closed deals (two or more)", () => {
    const c = (price: number, areaSqm?: number) => ({ ...villa, price, closedPrice: price, areaSqm, status: "closed" as const });
    expect(marketPosition(villa, [], [c(240_000_000, 400)], now)).toBeNull();
    const p = marketPosition(villa, [], [c(240_000_000, 400), c(260_000_000, 400), c(1, undefined)], now)!;
    expect(p).toMatchObject({ source: "deals", typical: 6250, deals: 2, level: "high" });
    const rent = { deal: "rent" as const, city: "جدة", district: "الروضة", category: "شقة", price: 4_000_000 };
    const r = marketPosition(rent, [], [{ ...rent, price: 4_000_000, status: "closed" as const }, { ...rent, price: 4_400_000, status: "closed" as const }], now)!;
    expect(r).toMatchObject({ value: 40000, typical: 42000, diffPct: -5, level: "fair", perSqm: false });
  });
});
