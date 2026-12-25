import { describe, expect, it } from "vitest";
import { linkTitle, type Listing } from "../src/core/broker";

const base: Pick<Listing, "deal" | "category" | "district" | "city" | "price"> = { deal: "sale", category: "فيلا", city: "الرياض", district: "الملقا", price: 250_000_000 };

describe("short title that travels with a listing's link", () => {
  it("names the property, where it is and its price", () => {
    expect(linkTitle(base)).toBe("فيلا للبيع · الملقا، الرياض · 2,500,000 ريال");
  });
  it("says a rent is yearly", () => {
    expect(linkTitle({ ...base, deal: "rent", category: "شقة", price: 6_500_000 })).toBe("شقة للإيجار · الملقا، الرياض · 65,000 ريال سنوياً");
  });
  it("leaves out what is missing instead of showing blanks", () => {
    expect(linkTitle({ ...base, district: "" })).toBe("فيلا للبيع · الرياض · 2,500,000 ريال");
    expect(linkTitle({ ...base, price: 0 })).toBe("فيلا للبيع · الملقا، الرياض");
  });
});
