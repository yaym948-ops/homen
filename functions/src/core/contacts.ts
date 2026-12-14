import { normalizePhone } from "./messages";

/**
 * Clients from the phone's contacts: the Contact Picker (Android Chrome) or a .vcf file exported
 * from the phone (iPhone: Contacts → share; Android: Contacts → export). Keeps Saudi and other
 * valid numbers, one row per number, and drops numbers already in the clients list.
 */

export interface PhoneContact { name: string; phone: string }

/** Unfolds vCard lines ("\n " continues the previous line) and decodes QUOTED-PRINTABLE UTF-8 names. */
function unfold(text: string): string[] {
  return text.replace(/\r\n?/g, "\n").replace(/=\n/g, "").replace(/\n[ \t]/g, "").split("\n");
}
function qp(v: string): string {
  try {
    const bytes = v.replace(/=([0-9A-F]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)));
    return decodeURIComponent(escape(bytes));
  } catch {
    return v;
  }
}
const value = (line: string) => {
  const i = line.indexOf(":");
  const head = line.slice(0, i);
  const v = line.slice(i + 1).replace(/\\([,;\\])/g, "$1").trim();
  return /ENCODING=QUOTED-PRINTABLE/i.test(head) ? qp(v) : v;
};

/** Every contact with at least one valid mobile number in a .vcf file. */
export function parseVcf(text: string): PhoneContact[] {
  const out: PhoneContact[] = [];
  let name = "", n = "", phones: string[] = [];
  for (const line of unfold(text)) {
    const tag = line.split(/[;:]/)[0].toUpperCase();
    if (tag === "BEGIN") { name = ""; n = ""; phones = []; }
    else if (tag === "FN") name = value(line);
    else if (tag === "N") n = value(line).split(";").filter(Boolean).reverse().join(" ");
    else if (tag === "TEL" || /^ITEM\d+\.TEL$/.test(tag)) phones.push(value(line));
    else if (tag === "END") {
      const who = (name || n).trim().replace(/\s+/g, " ").slice(0, 60);
      for (const p of phones) out.push({ name: who, phone: p });
    }
  }
  return cleanContacts(out);
}

/** Normalises numbers, drops invalid ones and repeats (in the list and among `known` numbers). */
export function cleanContacts(list: { name?: string; phone?: string }[], known: Iterable<string> = []): PhoneContact[] {
  const seen = new Set(known);
  const out: PhoneContact[] = [];
  for (const c of list) {
    const phone = c.phone ? normalizePhone(c.phone) : null;
    if (!phone || seen.has(phone)) continue;
    seen.add(phone);
    out.push({ name: (c.name ?? "").trim().replace(/\s+/g, " ").slice(0, 60) || "عميل", phone });
  }
  return out;
}
