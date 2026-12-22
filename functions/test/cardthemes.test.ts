import { describe, expect, it } from "vitest";
import { CARD_THEMES, cardThemeOf, officeLook } from "../src/core/broker";

describe("card templates", () => {
  it("offers the eight approved templates, in order", () => {
    expect(CARD_THEMES.map((t) => t.label)).toEqual(["هادئ", "صورة كاملة", "تحريري", "لون المكتب", "كولاج", "السعر أولاً", "فاخر ليلي", "نجدي"]);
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
