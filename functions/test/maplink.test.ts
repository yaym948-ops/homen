import { describe, expect, it } from "vitest";
import { cleanMapUrl, findMapLink, splitMapLinks, stripMapLinks } from "../src/core/maplink";
import { parseAdText } from "../src/core/adparse";
import { adText, withoutMapLine, type Listing } from "../src/core/broker";
import { findMarketAds } from "../src/core/marketads";

describe("cleanMapUrl", () => {
  it("keeps a plain maps link", () => {
    expect(cleanMapUrl(" https://maps.app.goo.gl/AbC123 ")).toBe("https://maps.app.goo.gl/AbC123");
  });
  it("pulls the link out of a shared message", () => {
    expect(cleanMapUrl("Dropped pin\nhttps://maps.google.com/?q=24.7,46.6.")).toBe("https://maps.google.com/?q=24.7,46.6");
    expect(cleanMapUrl("موقع العمارة: https://maps.apple.com/?ll=21.5,39.2")).toBe("https://maps.apple.com/?ll=21.5,39.2");
  });
  it("turns coordinates into a maps link", () => {
    expect(cleanMapUrl("24.7136, 46.6753")).toBe("https://www.google.com/maps?q=24.7136,46.6753");
    expect(cleanMapUrl("24.7136،46.6753")).toBe("https://www.google.com/maps?q=24.7136,46.6753");
    expect(cleanMapUrl("95, 46")).toBeNull();
  });
  it("upgrades http and rejects other schemes and junk", () => {
    expect(cleanMapUrl("http://goo.gl/maps/x")).toBe("https://goo.gl/maps/x");
    expect(cleanMapUrl("javascript:alert(1)")).toBeNull();
    expect(cleanMapUrl("حي النرجس")).toBeNull();
    expect(cleanMapUrl("https://x.com/" + "a".repeat(600))).toBeNull();
  });
  it("empty means no link", () => {
    expect(cleanMapUrl("")).toBe("");
    expect(cleanMapUrl("   ")).toBe("");
  });
});

describe("map links inside ad text", () => {
  const ad = "فيلا للبيع في حي الملقا بالرياض\n📍 الموقع: https://maps.app.goo.gl/AbC123xyz\n✅ مسبح\nاللوكيشن 👇\nhttps://www.google.com/maps?q=24.7,46.6.\nhttps://haraj.com.sa/1234";
  it("finds and splits Google Maps links", () => {
    expect(findMapLink(ad)).toBe("https://maps.app.goo.gl/AbC123xyz");
    expect(splitMapLinks(ad).filter((p) => "map" in p)).toHaveLength(2);
    expect(findMapLink("للتواصل https://haraj.com.sa/1")).toBeUndefined();
  });
  it("strips the links and the words that only introduced them", () => {
    const t = stripMapLinks(ad);
    expect(t).not.toMatch(/google|goo\.gl|الموقع:|اللوكيشن/);
    expect(t).toContain("✅ مسبح");
    expect(t).toContain("https://haraj.com.sa/1234");
    expect(stripMapLinks("قريبة من الخدمات https://goo.gl/maps/xyz")).toBe("قريبة من الخدمات");
  });
  it("the ad parser moves the link out of the features", () => {
    const p = parseAdText("فيلا للبيع في حي الملقا بالرياض\nالسعر 2,500,000 ريال\n✅ مسبح\n📍 https://maps.app.goo.gl/AbC123xyz");
    expect(p.mapUrl).toBe("https://maps.app.goo.gl/AbC123xyz");
    expect(p.features).toBe("مسبح");
  });
  it("the WhatsApp ad shows the map line once, not inside the features", () => {
    const l = { deal: "sale", category: "فيلا", city: "الرياض", district: "الملقا", price: 250000000, features: "مسبح\nhttps://goo.gl/maps/xyz", mapUrl: "https://maps.app.goo.gl/AbC123xyz", status: "active", createdAt: 0, createdBy: "x" } as Listing;
    const t = adText(l, "whatsapp");
    expect(t).toContain("🗺️ الموقع: https://maps.app.goo.gl/AbC123xyz");
    expect(t).not.toContain("على الخريطة");
    expect(t).not.toContain("goo.gl/maps");
  });
  it("drops the map line, in the new wording and in ads saved with the old one", () => {
    const now = "🏠 شقة\n🗺️ الموقع: https://maps.app.goo.gl/a\n📞 055";
    const old = "🏠 شقة\n🗺️ الموقع على الخريطة: https://maps.app.goo.gl/a\n📞 055";
    expect(withoutMapLine(now)).toBe("🏠 شقة\n📞 055");
    expect(withoutMapLine(old)).toBe("🏠 شقة\n📞 055");
  });
  it("a market ad's own link is not the map link", () => {
    const [a] = findMarketAds("فيلا للبيع في حي الملقا بالرياض السعر 2,500,000 ريال\nhttps://maps.app.goo.gl/AbC123xyz");
    expect(a.ad.url).toBeUndefined();
    expect(a.ad.mapUrl).toBe("https://maps.app.goo.gl/AbC123xyz");
  });
});
