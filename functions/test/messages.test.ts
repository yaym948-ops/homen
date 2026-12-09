import { describe, expect, it } from "vitest";

import { manualReminderText, waUrl } from "../src/core/messages";

describe("manual WhatsApp reminder", () => {
  const p = { tenantName: "سالم", unitName: "شقة 101", amount: 12_000_00, dueDate: "2026-12-01", company: "الديار" };
  it("words an overdue payment", () => {
    const t = manualReminderText(p, "2026-12-09");
    expect(t).toContain("كانت مستحقة بتاريخ 2026-12-01 ولم تُسدد بعد");
    expect(t).toContain("12,000 ريال");
    expect(t.endsWith("الديار")).toBe(true);
  });
  it("words an upcoming payment", () => {
    expect(manualReminderText(p, "2026-11-28")).toContain("المستحقة بتاريخ 2026-12-01.");
  });
  it("builds the wa.me link", () => {
    expect(waUrl("966550000001", "مرحبا")).toBe("https://wa.me/966550000001?text=%D9%85%D8%B1%D8%AD%D8%A8%D8%A7");
  });
});
