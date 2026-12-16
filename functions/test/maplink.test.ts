import { describe, expect, it } from "vitest";
import { cleanMapUrl } from "../src/core/maplink";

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
