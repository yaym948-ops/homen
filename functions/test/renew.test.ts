import { describe, expect, it } from "vitest";
import { renewalDates } from "../src/core/dates";

describe("renewalDates", () => {
  it("keeps whole years whole", () => {
    expect(renewalDates({ startDate: "2026-09-01", endDate: "2027-08-31" })).toEqual({ startDate: "2027-09-01", endDate: "2028-08-31" });
    expect(renewalDates({ startDate: "2025-01-01", endDate: "2026-12-31" })).toEqual({ startDate: "2027-01-01", endDate: "2028-12-31" });
  });
  it("copies the length in days otherwise", () => {
    expect(renewalDates({ startDate: "2026-01-01", endDate: "2026-06-30" })).toEqual({ startDate: "2026-07-01", endDate: "2026-12-28" });
  });
});
