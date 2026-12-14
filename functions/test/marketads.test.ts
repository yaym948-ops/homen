import { describe, expect, it } from "vitest";
import { adKey, cleanUrl, clipBookmarklet, findMarketAds, marketAsListing, readClip, sourceOf } from "../src/core/marketads";
import { matchesLead, type Lead } from "../src/core/broker";

const ad1 = "للإيجار شقة في حي الملقا شمال الرياض ٣ غرف السعر 60 ألف سنوي للتواصل 0551112233";
const ad2 = "للبيع فيلا في حي النرجس الرياض بسعر 2 مليون ريال جوال 0559998877";

describe("market ads", () => {
  it("detects the site", () => {
    expect(sourceOf("https://sa.aqar.fm/ad/123")).toBe("aqar");
    expect(sourceOf("https://haraj.com.sa/1234")).toBe("haraj");
    expect(sourceOf("https://www.bayut.sa/x")).toBe("bayut");
    expect(sourceOf("https://example.com/x")).toBe("other");
    expect(sourceOf(undefined, "منشور في حراج")).toBe("haraj");
  });
  it("cleans links and rejects other schemes", () => {
    expect(cleanUrl("https://haraj.com.sa/1?utm_source=x&id=2#top")).toBe("https://haraj.com.sa/1?id=2");
    expect(cleanUrl("javascript:alert(1)")).toBeUndefined();
  });
  it("finds several ads and flags repeats", () => {
    const f = findMarketAds(`${ad1}\n\n${ad2}\n\n${ad1}`);
    expect(f).toHaveLength(3);
    expect(f[0].ad.city).toBe("الرياض");
    expect(f[0].ad.zone).toBe("شمال");
    expect(f.map((x) => x.duplicate)).toEqual([false, false, true]);
    const again = findMarketAds(ad2, [f[1].ad.key]);
    expect(again[0].duplicate).toBe(true);
  });
  it("same ad with different wording keeps one key", () => {
    const a = findMarketAds(ad1)[0].ad;
    const b = findMarketAds("شقة للإيجار حي الملقا الرياض 3 غرف 60,000 ريال سنوياً 0551112233")[0].ad;
    expect(adKey(b)).toBe(adKey(a));
  });
  it("takes a clipped page whole and keeps its link", () => {
    const f = findMarketAds("شقة مفروشة حي الياسمين الرياض", [], "https://sa.aqar.fm/ad/9?utm_x=1");
    expect(f).toHaveLength(1);
    expect(f[0].ad.source).toBe("aqar");
    expect(f[0].ad.url).toBe("https://sa.aqar.fm/ad/9");
  });
  it("matches clients like an own listing", () => {
    const ad = { ...findMarketAds(ad1)[0].ad, status: "new" as const };
    const l = marketAsListing(ad)!;
    const lead: Lead = { name: "س", phone: "1", deal: "rent", city: "الرياض", categories: ["شقة"], districts: [], zones: ["شمال"], budgetMin: 0, budgetMax: 7000000, status: "new", createdAt: 0, createdBy: "x" };
    expect(matchesLead(l, lead)).toBe(true);
    expect(marketAsListing({ ...ad, status: "dismissed" })).toBeNull();
  });
  it("bookmarklet round trip", () => {
    const b = clipBookmarklet("https://homen1.web.app");
    expect(b.startsWith("javascript:")).toBe(true);
    const hash = "#clip=" + encodeURIComponent(JSON.stringify({ t: ad1, u: "https://haraj.com.sa/5", h: "عنوان" }));
    expect(readClip(hash)).toEqual({ text: `عنوان\n${ad1}`, url: "https://haraj.com.sa/5" });
    expect(readClip("#clip=%%%")).toBeNull();
  });
});

import { parseFound } from "../src/marketsearch";
describe("market search output", () => {
  it("reads the ads block", () => {
    expect(parseFound('نتائج\n<ads>{"ads":[{"title":"شقة","url":"https://sa.aqar.fm/1","text":"شقة للإيجار"}]}</ads>')).toHaveLength(1);
    expect(parseFound("لا شيء")).toEqual([]);
    expect(parseFound("<ads>{bad}</ads>")).toEqual([]);
  });
});

import { officeReply } from "../src/core/broker";
describe("office reply", () => {
  const lead = { name: "سلمان الزائر", deal: "rent" as const, city: "الرياض", categories: ["شقة"] };
  it("lists matches with links", () => {
    const t = officeReply(lead, [{ l: { deal: "rent", category: "شقة", city: "الرياض", district: "الملقا", price: 5500000, status: "active", createdAt: 0, createdBy: "" }, link: "https://x/l/1" }], "الديار");
    expect(t).toContain("السلام عليكم سلمان");
    expect(t).toContain("صفحة الديار");
    expect(t).toContain("• شقة في الملقا · 55,000 ريال سنوياً\nhttps://x/l/1");
  });
  it("promises to send when nothing fits", () => {
    expect(officeReply(lead, [])).toContain("نبحث لك الآن عن شقة للإيجار في الرياض");
  });
});

import { marketClientMessage, marketToListing, unsentMarketMatches } from "../src/core/marketads";
describe("market ads to clients and own listings", () => {
  const ad = { ...findMarketAds("للإيجار شقة في حي الملقا شمال الرياض ٣ غرف السعر 60 ألف سنوي للتواصل 0551112233\nhttps://sa.aqar.fm/ad/1")[0].ad, status: "new" as const, via: "paste" as const, createdAt: 0, createdBy: "u" };
  it("message hides the advertiser", () => {
    const t = marketClientMessage(ad, { name: "ريم علي" }, "الديار");
    expect(t).toContain("السلام عليكم ريم");
    expect(t).toContain("شقة للإيجار في الملقا");
    expect(t).toContain("60,000 ريال سنوياً");
    expect(t).not.toContain("0551112233");
    expect(t).not.toContain("aqar");
  });
  it("own listing drops the advertiser phone", () => {
    const l = marketToListing(ad, "u1", "7200000001", 5)!;
    expect(l).toMatchObject({ deal: "rent", category: "شقة", district: "الملقا", price: 6000000, adLicense: "7200000001", status: "active", createdBy: "u1", createdAt: 5 });
    expect(l.contactPhone).toBeUndefined();
  });
  it("unsent matches skip leads already sent", () => {
    const lead = { id: "L1", name: "س", phone: "1", deal: "rent" as const, city: "الرياض", categories: [], districts: [], budgetMin: 0, budgetMax: 0, status: "new" as const, createdAt: 0, createdBy: "x" };
    expect(unsentMarketMatches([ad], [lead], (l, x) => matchesLead(l, x))).toHaveLength(1);
    expect(unsentMarketMatches([{ ...ad, sentTo: ["L1"] }], [lead], (l, x) => matchesLead(l, x))).toHaveLength(0);
  });
});
