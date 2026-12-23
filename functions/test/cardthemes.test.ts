import { describe, expect, it } from "vitest";
import { CARD_THEMES, TEMPLATE_GROUPS, cardThemeOf, officeLook, themesInGroup } from "../src/core/broker";

describe("card templates", () => {
  it("offers the nine templates, in order", () => {
    expect(CARD_THEMES.map((t) => t.label)).toEqual(["هادئ", "صورة كاملة", "تحريري", "لون المكتب", "كولاج", "السعر أولاً", "فاخر ليلي", "نجدي", "المستثمر"]);
  });
  it("shows cards saved with a retired template in the closest one left", () => {
    expect(cardThemeOf("poster")).toBe("brand");
    expect(cardThemeOf("bold")).toBe("brand");
    expect(cardThemeOf("magazine")).toBe("inset");
    expect(cardThemeOf("blueprint")).toBe("classic");
    expect(cardThemeOf("marine")).toBe("classic");
    expect(cardThemeOf("palm")).toBe("classic");
    expect(cardThemeOf("rose")).toBe("classic");
    expect(cardThemeOf("hijazi")).toBe("najdi");
    expect(cardThemeOf("arch")).toBe("najdi");
    expect(cardThemeOf("sadu")).toBe("najdi");
    expect(cardThemeOf("asiri")).toBe("najdi");
    expect(officeLook({ brokerCardTheme: "poster", brokerBrandColor: "#005535" })).toEqual({ theme: "brand", brandColor: "#005535" });
  });
  it("keeps current ids and falls back to the quiet template for anything else", () => {
    for (const t of CARD_THEMES) expect(cardThemeOf(t.id)).toBe(t.id);
    expect(cardThemeOf("nope")).toBe("classic");
    expect(cardThemeOf(undefined)).toBe("classic");
  });
});

describe("template groups", () => {
  it("lists the gallery's filters in order", () => {
    expect(TEMPLATE_GROUPS.map((g) => g.label)).toEqual(["الكل", "أنيق", "فاخر", "تسويقي", "استثماري", "تراثي"]);
  });
  it("puts every template in exactly one group besides «all»", () => {
    const ids = TEMPLATE_GROUPS.filter((g) => g.id !== "all").flatMap((g) => themesInGroup(g.id).map((t) => t.id));
    expect(ids.sort()).toEqual(CARD_THEMES.map((t) => t.id).sort());
  });
  it("filters by group, keeping the picker's order", () => {
    expect(themesInGroup("all").map((t) => t.id)).toEqual(CARD_THEMES.map((t) => t.id));
    expect(themesInGroup("calm").map((t) => t.id)).toEqual(["classic", "inset"]);
    expect(themesInGroup("luxury").map((t) => t.id)).toEqual(["frame", "night"]);
    expect(themesInGroup("promo").map((t) => t.id)).toEqual(["brand", "collage", "pricefirst"]);
    expect(themesInGroup("heritage").map((t) => t.id)).toEqual(["najdi"]);
    expect(themesInGroup("invest").map((t) => t.id)).toEqual(["investor"]);
  });
});
