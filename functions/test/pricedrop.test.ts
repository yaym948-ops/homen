import { describe, expect, it } from "vitest";
import type { Lead, Listing } from "../src/core/broker";
import { dropAudience, dropSince, priceDropMessage, recentDrop, type DropLead } from "../src/core/pricedrop";

const DAY = 86_400_000;
const now = 100 * DAY;
const listing: Listing & { id: string } = { id: "L1", deal: "sale", category: "فيلا", city: "الرياض", district: "الملقا", price: 200000000, previousPrice: 230000000, repricedAt: now - DAY, status: "active", createdAt: 0, createdBy: "x" };
const base: Lead = { name: "سارة العتيبي", phone: "966500000001", deal: "sale", city: "الرياض", categories: ["فيلا"], districts: [], budgetMin: 0, budgetMax: 0, status: "contacted", createdAt: 0, createdBy: "x" };
const lead = (id: string, p: Partial<DropLead> = {}): DropLead => ({ ...base, id, ...p });

describe("price drop", () => {
  it("is recent for two weeks after a cut on an active listing", () => {
    expect(recentDrop(listing, now)).toBe(true);
    expect(recentDrop({ ...listing, repricedAt: now - 15 * DAY }, now)).toBe(false);
    expect(recentDrop({ ...listing, status: "closed" }, now)).toBe(false);
    expect(recentDrop({ ...listing, previousPrice: undefined }, now)).toBe(false);
  });

  it("tells the clients who care, strongest reason first, once per cut", () => {
    const leads = [
      lead("fits"),
      lead("budget", { budgetMax: 190000000 }), // 2.0M fits only within the 10% stretch, 2.3M did not
      lead("sent", { categories: ["شقة"], sentListings: ["L1"] }),
      lead("liked", { categories: ["شقة"] }),
      lead("viewing", { categories: ["شقة"] }),
      lead("told", { priceTold: { L1: now - DAY } }),
      lead("toldBefore", { priceTold: { L1: now - 30 * DAY } }),
      lead("closed", { status: "closed", sentListings: ["L1"] }),
      lead("other", { categories: ["شقة"] }),
    ];
    const marks = { liked: { liked: ["L1"] }, viewing: { viewing: ["L1"], liked: ["L1"] } };
    const got = dropAudience(listing, leads, marks).map((t) => `${t.lead.id}:${t.reason}`);
    expect(got).toEqual(["viewing:viewing", "liked:liked", "sent:sent", "budget:budget", "fits:fits", "toldBefore:fits"]);
    expect(dropAudience({ ...listing, previousPrice: undefined }, leads, marks)).toEqual([]);
  });

  it("writes the message with the old price struck through", () => {
    const t = priceDropMessage(listing, { name: "سارة العتيبي" }, "https://x/l/1", "الديار");
    expect(t).toContain("السلام عليكم سارة،");
    expect(t).toContain("نزل سعر فيلا للبيع في الملقا");
    expect(t).toContain("من ~2,300,000~ إلى *2,000,000 ريال* (أقل بـ 300,000 ريال)");
    expect(t).toContain("https://x/l/1");
    expect(t.endsWith("الديار")).toBe(true);
    expect(priceDropMessage({ ...listing, deal: "rent", price: 5000000, previousPrice: 5500000 }, { name: "x" })).toContain("*50,000 ريال* سنوياً");
  });

  it("marks the cut on the client's page only if it came after their last visit", () => {
    const pub = { price: listing.price, previousPrice: listing.previousPrice, status: "active" as const, repricedAt: now - DAY };
    expect(dropSince(pub, undefined, now)).toBe(true);
    expect(dropSince(pub, now - 2 * DAY, now)).toBe(true);
    expect(dropSince(pub, now - 1000, now)).toBe(false);
  });
});
