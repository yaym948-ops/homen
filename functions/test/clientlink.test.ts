import { describe, expect, it } from "vitest";
import type { Lead, PublicListing } from "../src/core/broker";
import { withClientLink, clientActionText, clientLinkMessage, clientLinkOf, clientMatches, sameClientLink, wantChips } from "../src/core/clientlink";

const lead: Lead = { name: "فهد بن سعد الدوسري", phone: "966550000000", deal: "rent", city: "الرياض", categories: ["شقة"], districts: [], zones: ["شمال"], budgetMin: 0, budgetMax: 6000000, status: "contacted", createdAt: 0, createdBy: "x" };
const pub = (id: string, p: Partial<PublicListing>): PublicListing => ({ cid: "c1", listingId: id, deal: "rent", category: "شقة", city: "الرياض", district: "النرجس", zone: "شمال", price: 5500000, status: "active", companyName: "الديار", photoCount: 0, views: 0, updatedAt: 1, ...p } as PublicListing);

describe("client page", () => {
  it("keeps the first name and the request only, never the phone", () => {
    const l = clientLinkOf("c1", "L1", lead, { name: "الديار", phone: "966551234567" }, {}, 5);
    expect(l.name).toBe("فهد");
    expect(JSON.stringify(l)).not.toContain("966550000000");
    expect(l.want).toEqual({ deal: "rent", city: "الرياض", categories: ["شقة"], districts: [], zones: ["شمال"], budgetMin: 0, budgetMax: 6000000 });
    expect(l.open).toBe(true);
    expect(clientLinkOf("c1", "L1", { ...lead, status: "lost" }, { name: "x" }).open).toBe(false);
  });
  it("notices when the request changed", () => {
    const a = clientLinkOf("c1", "L1", lead, { name: "الديار" }, {}, 1);
    expect(sameClientLink(a, clientLinkOf("c1", "L1", lead, { name: "الديار" }, {}, 2))).toBe(true);
    expect(sameClientLink(a, clientLinkOf("c1", "L1", { ...lead, budgetMax: 7000000 }, { name: "الديار" }))).toBe(false);
    expect(sameClientLink(a, clientLinkOf("c1", "L1", { ...lead, status: "closed" }, { name: "الديار" }))).toBe(false);
    expect(sameClientLink(undefined, a)).toBe(false);
  });
  it("matches published listings, newest first, «not for me» last", () => {
    const want = clientLinkOf("c1", "L1", lead, { name: "x" }).want;
    const rows = [pub("a", { updatedAt: 1 }), pub("b", { updatedAt: 3 }), pub("c", { updatedAt: 2 }), pub("far", { zone: "جنوب", district: "الشفا" }), pub("sale", { deal: "sale" }), pub("dear", { price: 9000000 })];
    expect(clientMatches({ want }, rows).map((x) => x.listingId)).toEqual(["b", "c", "a"]);
    expect(clientMatches({ want, passed: ["b"] }, rows).map((x) => x.listingId)).toEqual(["c", "a", "b"]);
  });
  it("words for the request, the message and the alert", () => {
    expect(wantChips(clientLinkOf("c1", "L1", lead, { name: "x" }).want)).toEqual(["شقة", "للإيجار", "شمال الرياض", "حتى 60,000 ريال سنوياً"]);
    const m = clientLinkMessage(lead, "https://homen1.web.app/c/abc", 3, "الديار");
    expect(m).toContain("السلام عليكم فهد");
    expect(m).toContain("3 عروض مناسبة");
    expect(m).toContain("https://homen1.web.app/c/abc");
    expect(clientLinkMessage(lead, "u", 0)).toContain("أول ما تنزل");
    expect(clientActionText("viewing", "فهد", { category: "شقة", district: "النرجس" })).toBe("فهد يطلب معاينة شقة في النرجس");
  });
  it("adds the client's page to a message once", () => {
    const t = withClientLink("السلام عليكم", "https://x/c/abc");
    expect(t).toBe("السلام عليكم\n\n🔗 كل العروض المناسبة لك في صفحتك الخاصة، وتتحدّث وحدها:\nhttps://x/c/abc");
    expect(withClientLink(t, "https://x/c/abc")).toBe(t);
    const ad = "🏠 *شقة للبيع*\n🗺️ الموقع على الخريطة: https://maps.app.goo.gl/abc\n📞 للتواصل: 055";
    const withPage = withClientLink(ad, "https://x/c/abc");
    expect(withPage).not.toContain("maps.app.goo.gl");
    expect(withPage).toContain("📞 للتواصل: 055");
    expect(withPage.match(/https:\/\//g)).toHaveLength(1);
    expect(withClientLink("hi")).toBe("hi");
  });
});
