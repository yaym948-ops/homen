import { describe, expect, it } from "vitest";
import { isListingKey, isVisitorPage, listingPreviewHtml } from "../src/core/sharepage";

// The shape of web/dist/l.html's head after the build (see web/vite.config.ts plainHeader).
const page = `<!doctype html><html lang="ar" dir="rtl"><head>
    <title>عرض عقاري</title>
    <meta property="og:type" content="website" />
    <meta property="og:locale" content="ar_SA" />
    <meta property="og:title" content="عرض عقاري" />
    <meta name="twitter:card" content="summary" />
    <script type="module" crossorigin src="/assets/share-abc.js"></script>
  </head><body><div id="root"></div></body></html>`;

const listing = { deal: "rent" as const, category: "شقة", district: "الملقا", city: "الرياض", price: 6_500_000, companyName: "مكتب الديار العقاري" };

describe("a listing link's preview header (served by the sharePage function)", () => {
  it("titles the preview with the listing's short title", () => {
    const out = listingPreviewHtml(page, listing);
    expect(out).toContain("<title>شقة للإيجار · الملقا، الرياض · 65,000 ريال سنوياً</title>");
    expect(out).toContain('<meta property="og:title" content="شقة للإيجار · الملقا، الرياض · 65,000 ريال سنوياً" />');
    expect(out).not.toContain("عرض عقاري");
  });
  it("puts the advertiser's name under the title", () => {
    const out = listingPreviewHtml(page, listing);
    expect(out).toContain('<meta property="og:description" content="مكتب الديار العقاري" />');
    expect(out).toContain('<meta name="description" content="مكتب الديار العقاري" />');
  });
  it("adds no description when the office has no name", () => {
    expect(listingPreviewHtml(page, { ...listing, companyName: "" })).not.toContain("description");
  });
  it("replaces an office page's own description instead of adding a second one", () => {
    const office = page.replace('<meta property="og:title"', '<meta property="og:description" content="قديم" />\n    <meta property="og:title"');
    const out = listingPreviewHtml(office, listing);
    expect(out.match(/og:description/g)?.length).toBe(1);
    expect(out).not.toContain("قديم");
  });
  it("escapes what the broker typed", () => {
    const out = listingPreviewHtml(page, { ...listing, district: '"><script>x</script>', companyName: "A & B" });
    expect(out).not.toContain("<script>x");
    expect(out).toContain("&quot;&gt;&lt;script&gt;");
    expect(out).toContain("A &amp; B");
  });
  it("keeps the rest of the page, so the listing still opens as before", () => {
    expect(listingPreviewHtml(page, listing)).toContain('<script type="module" crossorigin src="/assets/share-abc.js"></script>');
  });
});

describe("what the function accepts", () => {
  it("takes only listing keys made of the characters the app writes", () => {
    expect(isListingKey("designco_L1")).toBe(true);
    expect(isListingKey("a/b")).toBe(false);
    expect(isListingKey("")).toBe(false);
    expect(isListingKey("x".repeat(300))).toBe(false);
  });
  it("uses a fetched page only if it is a visitor page, not the app's own", () => {
    expect(isVisitorPage(page)).toBe(true);
    expect(isVisitorPage(page.replace("share-abc", "index-abc"))).toBe(false);
  });
});
