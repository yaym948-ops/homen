import { describe, expect, it } from "vitest";
import { checkFile, cleanName, DOC_KINDS, filterDocs, joinBytes, MAX_DOC_BYTES, MAX_DOC_PARTS, PART_BYTES, splitBytes, type ArchiveDoc } from "../src/core/archive";

const doc = (id: string, o: Partial<ArchiveDoc> = {}): ArchiveDoc & { id: string } => ({
  id, name: "مستند", kind: "other", mime: "application/pdf", size: 10, parts: 1,
  link: { type: "contract", id: "c1", label: "عقد شقة 3" }, ready: true, createdAt: 1, createdBy: "u", ...o,
});

describe("archive limits", () => {
  it("pins the spec's numbers", () => {
    expect(MAX_DOC_BYTES).toBe(10 * 1024 * 1024);
    expect(PART_BYTES).toBe(900_000);
    expect(MAX_DOC_PARTS).toBe(12);
    expect(DOC_KINDS.map((k) => k.label)).toEqual(["عقد", "صك", "هوية", "فاتورة", "صورة", "أخرى"]);
  });
  it("refuses files over 10 MB and other types", () => {
    expect(checkFile({ size: 11e6, type: "application/pdf" })).toMatch(/10/);
    expect(checkFile({ size: 1e5, type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" })).toBeTruthy();
    expect(checkFile({ size: 0, type: "application/pdf" })).toBeTruthy();
    expect(checkFile({ size: 1e5, type: "application/pdf" })).toBeNull();
    expect(checkFile({ size: 1e5, type: "image/jpeg" })).toBeNull();
  });
});

describe("splitBytes / joinBytes", () => {
  it("splits into 900 KB parts and joins back", () => {
    const b = new Uint8Array(2_000_000).map((_, i) => i % 251);
    const parts = splitBytes(b);
    expect(parts.map((p) => p.length)).toEqual([900_000, 900_000, 200_000]);
    expect(joinBytes(parts)).toEqual(b);
  });
  it("keeps a tiny file in one part", () => expect(splitBytes(new Uint8Array(5)).length).toBe(1));
});

describe("cleanName", () => {
  it("drops slashes and trims to 120", () => {
    const n = cleanName("a/b\\c".padEnd(300, "x"));
    expect(n.length).toBe(120);
    expect(n).not.toMatch(/[\\/]/);
  });
  it("falls back for an empty name", () => expect(cleanName("  ")).toBe("مستند"));
});

describe("filterDocs", () => {
  const list = [
    doc("a", { name: "صك الأرض", kind: "deed", createdAt: 1 }),
    doc("b", { name: "فاتورة كهرباء", kind: "invoice", createdAt: 3, link: { type: "property", id: "p", label: "فيلا النرجس" } }),
    doc("c", { name: "لم يكتمل", ready: false, createdAt: 5 }),
  ];
  it("hides docs not ready and puts newest first", () => expect(filterDocs(list, "", "all").map((d) => d.id)).toEqual(["b", "a"]));
  it("matches the name", () => expect(filterDocs(list, "صك", "all").map((d) => d.id)).toEqual(["a"]));
  it("matches the record label", () => expect(filterDocs(list, "فيلا", "all").map((d) => d.id)).toEqual(["b"]));
  it("filters by kind", () => expect(filterDocs(list, "", "invoice").map((d) => d.id)).toEqual(["b"]));
});
