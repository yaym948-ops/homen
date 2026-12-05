// Rent invoices for tenants: numbering, VAT split and the ZATCA (Fatoora) QR code. Pure and shared.

import type { Halalas } from "./types";

export const VAT_RATE = 15;

/** Saudi VAT registration number: 15 digits, starting and ending with 3. */
export const isVatNumber = (v: string) => /^3\d{13}3$/.test(v);

export function invoiceNumber(i: { contractId: string; seq: number }) {
  return `INV-${i.contractId.slice(0, 6).toUpperCase()}-${String(i.seq).padStart(2, "0")}`;
}

/** Contract amounts are VAT-inclusive: the rent the tenant pays. */
export function vatSplit(total: Halalas, rate = VAT_RATE): { net: Halalas; vat: Halalas } {
  const net = Math.round((total * 100) / (100 + rate));
  return { net, vat: total - net };
}

function utf8(s: string): number[] {
  const out: number[] = [];
  for (const ch of s) {
    const c = ch.codePointAt(0)!;
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else { out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63)); }
  }
  return out;
}

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
function base64(bytes: number[]): string {
  let s = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const [a, b = 0, c = 0] = bytes.slice(i, i + 3);
    const n = (a << 16) | (b << 8) | c;
    s += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + (i + 1 < bytes.length ? B64[(n >> 6) & 63] : "=") + (i + 2 < bytes.length ? B64[n & 63] : "=");
  }
  return s;
}

/**
 * The QR payload of a simplified tax invoice (ZATCA phase 1): TLV of seller name, VAT number,
 * timestamp, total with VAT and VAT amount, base64-encoded.
 */
export function zatcaQr(f: { seller: string; vatNumber: string; time: Date; total: Halalas; vat: Halalas }): string {
  const fields = [f.seller, f.vatNumber, f.time.toISOString().replace(/\.\d{3}Z$/, "Z"), (f.total / 100).toFixed(2), (f.vat / 100).toFixed(2)];
  const bytes: number[] = [];
  fields.forEach((v, i) => {
    const b = utf8(v);
    bytes.push(i + 1, b.length, ...b);
  });
  return base64(bytes);
}
