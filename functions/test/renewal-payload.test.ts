import { describe, expect, it } from "vitest";
import { parseExtensionPayload, parseRenewalPayload, renewalPayload, TEMPLATES } from "../src/core/messages";

describe("renewal payload", () => {
  it("round-trips yes and no", () => {
    expect(parseRenewalPayload(renewalPayload("co1", "k9", true))).toEqual({ companyId: "co1", contractId: "k9", yes: true });
    expect(parseRenewalPayload(renewalPayload("co1", "k9", false))).toEqual({ companyId: "co1", contractId: "k9", yes: false });
  });
  it("rejects other payloads", () => {
    expect(parseRenewalPayload("EXT|co1|i1|7")).toBeNull();
    expect(parseRenewalPayload("REN|co1|k9|X")).toBeNull();
    expect(parseRenewalPayload("REN|co1|k9")).toBeNull();
  });
  it("is not taken as an extension", () => {
    expect(parseExtensionPayload(renewalPayload("co1", "k9", true))).toBeNull();
  });
  it("template has 4 params and 2 buttons", () => {
    const t = TEMPLATES.renewal_offer;
    expect(t.body.match(/\{\{\d\}\}/g)?.length).toBe(4);
    expect(t.buttons?.length).toBe(2);
  });
});
