import { describe, expect, it } from "vitest";
import { safeHref } from "../src/core/safeurl";

describe("safeHref", () => {
  it("keeps https links", () => {
    expect(safeHref("https://maps.app.goo.gl/AbC")).toBe("https://maps.app.goo.gl/AbC");
    expect(safeHref("  https://firebasestorage.googleapis.com/v0/b/x/o/c.pdf?alt=media ")).toBe("https://firebasestorage.googleapis.com/v0/b/x/o/c.pdf?alt=media");
    expect(safeHref("HTTPS://Example.com/a")).toBe("HTTPS://Example.com/a");
  });
  it("drops links that could run code or aren't web pages", () => {
    for (const bad of ["javascript:alert(1)", " JaVaScRiPt:alert(1)", "java\tscript:alert(1)", "data:text/html,<script>1</script>",
      "vbscript:x", "http://plain.example", "//evil.example", "/relative", "https:", "https:// space.example", "https://"]) {
      expect(safeHref(bad), bad).toBeUndefined();
    }
  });
  it("is undefined for nothing or non-text", () => {
    expect(safeHref("")).toBeUndefined();
    expect(safeHref(undefined)).toBeUndefined();
    expect(safeHref(null)).toBeUndefined();
    expect(safeHref(42)).toBeUndefined();
    expect(safeHref({ toString: () => "javascript:1" })).toBeUndefined();
  });
});
