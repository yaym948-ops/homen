// Quick search (⌘K): forgiving Arabic matching over names, units and phones.

/** Folds the spellings people mix up: hamza forms, taa marbuta, alef maqsura, tatweel, diacritics, Arabic digits. */
export function foldAr(s: string): string {
  return s
    .replace(/[ً-ْـ]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

const digits = (s: string) => s.replace(/\D/g, "");
/** Phone digits without the country code or leading zero, so 0551234567 and 966551234567 meet. */
const phoneCore = (s: string) => digits(s).replace(/^(966|00966)/, "").replace(/^0/, "");

/**
 * How well `query` matches an item described by `fields` (first field = its title): 0 = no match.
 * Every word of the query must appear in some field. A title that starts with the query ranks first.
 */
export function searchScore(query: string, fields: (string | undefined | null)[], phone?: string): number {
  const q = foldAr(query);
  if (!q) return 0;
  const qd = phoneCore(q);
  if (phone && qd.length >= 4 && /^[\d\s+]+$/.test(q)) return phoneCore(phone).includes(qd) ? 60 : 0;
  const hay = fields.map((f) => foldAr(f || ""));
  const words = q.split(" ");
  if (!words.every((w) => hay.some((h) => h.includes(w) || h.replace(/^ال/, "").includes(w.replace(/^ال/, ""))))) return 0;
  const title = hay[0];
  if (title === q) return 100;
  if (title.startsWith(q)) return 90;
  if (title.split(" ").some((t) => t.startsWith(words[0]))) return 70;
  if (title.includes(q)) return 50;
  return 30;
}
