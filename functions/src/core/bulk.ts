// Adding many properties and units at once: unit naming and pasted lists.

export const UNIT_KINDS = ["شقة", "محل", "مكتب", "فيلا", "دور", "غرفة", "استوديو", "مستودع"] as const;
/** Most kinds an office may add of its own (معرض، شاليه، ورشة…). */
export const MAX_CUSTOM_KINDS = 30;

/** A unit kind as typed, tidied: one line, no digits, at most 20 letters; "" when nothing usable is left. */
export function cleanKind(s: string): string {
  return s.replace(/[0-9٠-٩#\-_/]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 20).trim();
}

export const isBuiltInKind = (k: string) => (UNIT_KINDS as readonly string[]).includes(k.trim());

/** The kind in a unit's name: «معرض 3» → «معرض», «شقة G1» → «شقة»; "" for a bare number. */
export function kindOfName(name: string): string {
  const words = name.trim().split(/\s+/);
  while (words.length && /[0-9٠-٩]/.test(words[words.length - 1])) words.pop();
  return words.length && words.length < name.trim().split(/\s+/).length ? cleanKind(words.join(" ")) : "";
}

/** Built-in kinds then the office's own, each once. */
export function allKinds(custom: readonly string[] = []): string[] {
  const out: string[] = [...UNIT_KINDS];
  for (const k of custom) { const c = cleanKind(k); if (c && !out.includes(c)) out.push(c); }
  return out;
}
/** Most units one request may create (keeps a slip of the keyboard from making 10,000 units). */
export const MAX_BULK_UNITS = 500;
/** Most properties one paste may create. */
export const MAX_BULK_PROPERTIES = 100;

export type UnitLayout =
  | { by: "seq"; count: number; start: number }
  | { by: "floor"; floors: number; perFloor: number; ground?: boolean };

/**
 * Unit names: «شقة 1، شقة 2…» in sequence, or by floor «شقة 101، 102… 201» (ground floor «G1، G2»).
 * The kind prefix can be empty for bare numbers. Names already taken are skipped, not duplicated.
 */
export function unitNames(kind: string, layout: UnitLayout, taken: Iterable<string> = []): string[] {
  const used = new Set([...taken].map((s) => s.trim()));
  const pre = kind.trim() ? kind.trim() + " " : "";
  const out: string[] = [];
  const push = (n: string) => { const name = pre + n; if (!used.has(name)) { used.add(name); out.push(name); } };
  if (layout.by === "seq") {
    const count = clampInt(layout.count, 0, MAX_BULK_UNITS), start = clampInt(layout.start, 0, 99999);
    for (let i = 0; i < count; i++) push(String(start + i));
  } else {
    const floors = clampInt(layout.floors, 0, 99), per = clampInt(layout.perFloor, 0, 99);
    if (layout.ground) for (let u = 1; u <= per; u++) push("G" + u);
    for (let f = 1; f <= floors; f++) for (let u = 1; u <= per; u++) push(String(f * 100 + u));
  }
  return out.slice(0, MAX_BULK_UNITS);
}

export const layoutCount = (l: UnitLayout) =>
  l.by === "seq" ? clampInt(l.count, 0, MAX_BULK_UNITS) : clampInt(l.floors, 0, 99) * clampInt(l.perFloor, 0, 99) + (l.ground ? clampInt(l.perFloor, 0, 99) : 0);

function clampInt(n: number, lo: number, hi: number) {
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.floor(n))) : lo;
}

export interface PropertyRow { name: string; city: string; district: string; units: number; kind: string }

const HEADER = new Set(["اسم العقار", "العقار", "الاسم", "المدينة", "الحي", "الوحدات", "عدد الوحدات", "name", "city", "district", "units"]);
const AR_DIGITS = /[٠-٩]/g;
const toLatin = (s: string) => s.replace(AR_DIGITS, (d) => String(d.charCodeAt(0) - 0x0660));

/**
 * One property per line, pasted from Excel / Sheets / notes:
 *   name ⇥ city ⇥ district ⇥ unit count ⇥ unit kind   (tabs, commas «،» «,» or « - » between)
 * Only the name is needed. A number anywhere after the name is the unit count; a known city or unit
 * kind is recognised wherever it sits, and what is left becomes the district. A header row is skipped.
 */
export function parsePropertyLines(text: string, cities: readonly string[], defaults: { city?: string; kind?: string } = {}, custom: readonly string[] = []): PropertyRow[] {
  const matchKind = (s: string) => matchKindIn(s, custom);
  const rows: PropertyRow[] = [];
  const seen = new Set<string>();
  for (const raw of text.split(/\r?\n/)) {
    const cells = raw.split(/\t|[،,;؛|]| - /).map((c) => c.trim()).filter(Boolean);
    if (!cells.length) continue;
    const name = cells[0].slice(0, 100);
    if (rows.length === 0 && cells.some((c) => HEADER.has(c.toLowerCase()))) continue;
    let city = "", district = "", kind = "", units = 0;
    for (const c of cells.slice(1)) {
      const n = toLatin(c).replace(/\s*(وحدة|وحدات|شقة|شقق|units?)\s*$/i, "");
      const lat = toLatin(c);
      if (!units && /^\d{1,4}$/.test(n.trim())) { units = Number(n.trim()); if (/شق/.test(c)) kind ||= "شقة"; continue; }
      if (!units && /^\d{1,4}\s*\S+$/.test(lat.trim())) {
        const m = lat.trim().match(/^(\d{1,4})\s*(\S+)$/)!;
        // «8 محلات» — a count with a word is a count of that kind, even one the system doesn't know yet.
        const k = matchKind(m[2]) || (/^[\u0600-\u06FF]{2,}$/.test(m[2]) && !cities.some((x) => sameCity(x, m[2])) ? cleanKind(m[2]) : "");
        if (k) { units = Number(m[1]); kind ||= k; continue; }
      }
      const cityHit = cities.find((x) => sameCity(x, c));
      if (cityHit && !city) { city = cityHit; continue; }
      const k = matchKind(c);
      if (k && !kind) { kind = k; continue; }
      if (!district) district = c.replace(/^حي\s+/, "").slice(0, 60);
    }
    const key = `${name}|${city || defaults.city || ""}|${district}`;
    if (seen.has(key)) continue;
    seen.add(key);
    rows.push({ name, city: city || defaults.city || "", district, units: Math.min(units, MAX_BULK_UNITS), kind: kind || defaults.kind || "شقة" });
    if (rows.length >= MAX_BULK_PROPERTIES) break;
  }
  return rows;
}

const norm = (s: string) => s.trim().replace(/^ال/, "").replace(/[ةه]$/, "").replace(/[أإآ]/g, "ا");
const sameCity = (a: string, b: string) => norm(a) === norm(b) || norm(a.split(" ")[0]) === norm(b);
const PLURAL: Record<string, string> = {
  شقق: "شقة", محلات: "محل", مكاتب: "مكتب", فلل: "فيلا", فيلات: "فيلا", ادوار: "دور", أدوار: "دور", غرف: "غرفة", استوديوهات: "استوديو", مستودعات: "مستودع",
  معارض: "معرض", شاليهات: "شاليه", استراحات: "استراحة", ورش: "ورشة", مخازن: "مخزن", عمائر: "عمارة", اراضي: "أرض", أراضي: "أرض", اجنحة: "جناح", أجنحة: "جناح", دوبلكسات: "دوبلكس", ملاحق: "ملحق",
};
function matchKindIn(s: string, custom: readonly string[]): string {
  const t = s.trim();
  const kinds = allKinds(custom);
  if (kinds.includes(t)) return t;
  if (PLURAL[t]) return PLURAL[t];
  return kinds.find((k) => norm(k) === norm(t)) ?? "";
}
