import { describe, expect, it } from "vitest";
import { foldAr, searchScore } from "../src/core/search";

describe("quick search", () => {
  it("folds Arabic spellings", () => {
    expect(foldAr("أحمد  إبراهيم")).toBe("احمد ابراهيم");
    expect(foldAr("شقة ١٠١")).toBe("شقه 101");
    expect(foldAr("مُنى")).toBe("مني");
  });
  it("matches every word, in any field, ranking titles that start with the query", () => {
    expect(searchScore("سالم", ["سالم أحمد الغامدي", "شقة 101"])).toBe(90);
    expect(searchScore("الغامدي", ["سالم أحمد الغامدي"])).toBe(70);
    expect(searchScore("شقه 101", ["سالم", "شقة 101"])).toBe(30);
    expect(searchScore("احمد 102", ["سالم أحمد", "شقة 101"])).toBe(0);
    expect(searchScore("نخيل", ["برج النخيل"])).toBeGreaterThan(0);
    expect(searchScore("", ["x"])).toBe(0);
  });
  it("finds phones however they are typed", () => {
    expect(searchScore("0551234567", ["سالم"], "966551234567")).toBe(60);
    expect(searchScore("١٢٣٤٥", ["سالم"], "966551234567")).toBe(60);
    expect(searchScore("9999", ["سالم"], "966551234567")).toBe(0);
  });
});
