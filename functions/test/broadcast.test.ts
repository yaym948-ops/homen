import { describe, expect, it } from "vitest";
import { NAME_TOKEN, broadcastTemplate, personalize } from "../src/core/broker";

describe("group message", () => {
  it("puts each client's first name in", () => {
    expect(personalize(`السلام عليكم ${NAME_TOKEN}، عندنا عروض جديدة`, { name: "نورة القحطاني" })).toBe("السلام عليكم نورة، عندنا عروض جديدة");
  });
  it("leaves no stray space when the name is empty", () => {
    expect(personalize(`السلام عليكم ${NAME_TOKEN}، أهلاً`, { name: "  " })).toBe("السلام عليكم، أهلاً");
  });
  it("replaces every token and keeps text without one", () => {
    expect(personalize(`${NAME_TOKEN} ${NAME_TOKEN}`, { name: "فهد" })).toBe("فهد فهد");
    expect(personalize("عرض جديد", { name: "فهد" })).toBe("عرض جديد");
  });
  it("opens with the name and office", () => {
    expect(personalize(broadcastTemplate("الديار") + "لدينا شقة", { name: "سارة" })).toBe("السلام عليكم سارة، معك الديار.\nلدينا شقة");
  });
});
