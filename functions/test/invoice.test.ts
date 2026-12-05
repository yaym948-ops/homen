import { describe, expect, it } from "vitest";
import { invoiceNumber, isVatNumber, vatSplit, zatcaQr } from "../src/core/invoice";

describe("tenant invoices", () => {
  it("numbers, VAT numbers and the VAT split", () => {
    expect(invoiceNumber({ contractId: "abcDEF123", seq: 3 })).toBe("INV-ABCDEF-03");
    expect(isVatNumber("300000000000003")).toBe(true);
    expect(isVatNumber("310000000000002")).toBe(false);
    expect(vatSplit(115000)).toEqual({ net: 100000, vat: 15000 });
    const s = vatSplit(1000001);
    expect(s.net + s.vat).toBe(1000001);
  });

  it("encodes the ZATCA QR as TLV", () => {
    const b64 = zatcaQr({ seller: "شركة البيانات", vatNumber: "300000000000003", time: new Date("2026-01-01T06:00:00.000Z"), total: 115000, vat: 15000 });
    const bytes = Buffer.from(b64, "base64");
    const out: string[] = [];
    for (let i = 0; i < bytes.length; ) {
      const tag = bytes[i], len = bytes[i + 1];
      expect(tag).toBe(out.length + 1);
      out.push(bytes.subarray(i + 2, i + 2 + len).toString("utf8"));
      i += 2 + len;
    }
    expect(out).toEqual(["شركة البيانات", "300000000000003", "2026-01-01T06:00:00Z", "1150.00", "150.00"]);
  });
});
