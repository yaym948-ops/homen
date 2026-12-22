import { describe, expect, it } from "vitest";
import { CARD_THEMES, cardThemeOf, officeLook } from "../src/core/broker";

describe("card templates", () => {
  it("has two heritage templates, Najdi and Hijazi, and sixteen in all", () => {
    const ids = CARD_THEMES.map((t) => t.id);
    expect(ids).toHaveLength(16);
    expect(ids).toEqual(expect.arrayContaining(["najdi", "hijazi"]));
    for (const gone of ["arch", "asiri", "sadu"]) expect(ids).not.toContain(gone);
  });
  it("moves cards saved with a retired template to its nearest heritage template", () => {
    expect(cardThemeOf("arch")).toBe("najdi");
    expect(cardThemeOf("sadu")).toBe("najdi");
    expect(cardThemeOf("asiri")).toBe("hijazi");
    expect(officeLook({ brokerCardTheme: "sadu" }).theme).toBe("najdi");
  });
  it("keeps current ids and falls back to classic for anything else", () => {
    expect(cardThemeOf("najdi")).toBe("najdi");
    expect(cardThemeOf("hijazi")).toBe("hijazi");
    expect(cardThemeOf("poster")).toBe("poster");
    expect(cardThemeOf("nope")).toBe("classic");
    expect(cardThemeOf(undefined)).toBe("classic");
  });
});
