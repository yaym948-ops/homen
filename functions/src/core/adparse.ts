/**
 * Reads a pasted property ad (WhatsApp, X, Haraj…) and pulls out the listing fields it can find.
 * Pure and rule based: no AI, works offline. Anything it misses the broker fills in the form.
 */
import { LISTING_CATEGORIES, SAUDI_CITIES, type ListingDeal } from "./broker";

export interface ParsedAd {
  deal?: ListingDeal;
  category?: string;
  city?: string;
  district?: string;
  /** Halalas. */
  price?: number;
  areaSqm?: number;
  rooms?: number;
  baths?: number;
  contactPhone?: string;
  adLicense?: string;
  features?: string;
}

/** Field keys found, in form order (for the "we found…" summary). */
export const PARSED_LABELS: Record<keyof ParsedAd, string> = {
  deal: "نوع الصفقة", category: "نوع العقار", city: "المدينة", district: "الحي", price: "السعر", areaSqm: "المساحة",
  rooms: "الغرف", baths: "دورات المياه", contactPhone: "الجوال", adLicense: "رقم الترخيص", features: "المميزات",
};

const L = "\\p{L}";
/** Arabic letter-insensitive form: unify alef, teh marbuta, yeh; drop tatweel and harakat. */
const fold = (s: string) => s.replace(/[ً-ْـ]/g, "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي");
const CITY_FIRST_WORDS = new Set(SAUDI_CITIES.map((c) => fold(c.split(" ")[0])));
const word = (w: string) => new RegExp(`(?<!${L})${w}(?!${L})`, "u");

const CATEGORY_WORDS: [string, string][] = [
  ["شقة", "شقه|شقق"], ["فيلا", "فيلا|فيله|فلة|فله|فلل"], ["دوبلكس", "دوبلكس|دبلكس"], ["دور", "دور|الدور (?:الاول|الارضي|العلوي)"],
  ["أرض", "ارض|اراضي"], ["عمارة", "عماره|عمائر"], ["محل", "محل|محلات"], ["مكتب", "مكتب|مكاتب"],
  ["استراحة", "استراحه|استراحات"], ["مستودع", "مستودع|مستودعات"],
];
const SMALL: Record<string, number> = { واحد: 1, واحده: 1, اثنين: 2, ثلاث: 3, ثلاثه: 3, اربع: 4, اربعه: 4, خمس: 5, خمسه: 5, ست: 6, سته: 6, سبع: 7, سبعه: 7, ثمان: 8, ثماني: 8 };
const DUAL: [RegExp, "rooms" | "baths"][] = [[/غرفتين|غرفتان/, "rooms"], [/حمامين|دورتين|دورتي مياه/, "baths"]];

function toNumber(raw: string): number {
  return Number(raw.replace(/[,،٬\s](?=\d{3}(?!\d))/g, "").replace(/٫/g, "."));
}

export function parseAdText(input: string): ParsedAd {
  // Western digits, folded letters, one space; keep lines for features.
  const text = input.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0));
  const f = fold(text);
  const out: ParsedAd = {};

  // Deal: whichever comes first.
  const rent = f.search(/للايجار|للتاجير|ايجار سنوي|(?<!\p{L})ايجار(?!\p{L})/u);
  const sale = f.search(/للبيع|(?<!\p{L})بيع(?!\p{L})/u);
  if (rent >= 0 || sale >= 0) out.deal = rent >= 0 && (sale < 0 || rent < sale) ? "rent" : "sale";

  // Category: first mention wins.
  let best = Infinity;
  for (const [cat, words] of CATEGORY_WORDS) {
    const i = f.search(word(`(?:${words})`));
    if (i >= 0 && i < best && !(cat === "دور" && /^دور(?:ات|ه)? (?:مياه|المياه)/.test(f.slice(i)))) { best = i; out.category = cat; }
  }
  if (out.category && !(LISTING_CATEGORIES as readonly string[]).includes(out.category)) delete out.category;

  // City: a known city, else "مدينة X" / "في X".
  for (const c of SAUDI_CITIES) if (f.includes(fold(c)) || (c === "جدة" && /(?<!\p{L})جده(?!\p{L})/u.test(f))) { out.city = c; break; }

  // District: words after "حي", up to punctuation, a line end, or a city.
  const dm = text.match(/(?<!\p{L})حي\s+(?:ال)?([^\n،,.\-–|()\d]{2,40})/u);
  if (dm) {
    let d = dm[0].replace(/^حي\s+/, "").split(/\s+(?:في|ب|بمدينة|مدينة|شمال|جنوب|شرق|غرب|قريب|بالقرب|على|مساحة|المساحة|السعر|بسعر)(?!\p{L})/u)[0];
    const words = d.trim().split(/\s+/);
    const cityAt = words.findIndex((w, i) => i > 0 && CITY_FIRST_WORDS.has(fold(w).replace(/^ب/, "")));
    d = words.slice(0, cityAt > 0 ? Math.min(cityAt, 3) : 3).join(" ").replace(/[^\p{L}\s]/gu, "").trim();
    if (d.length >= 2) out.district = d;
  }

  // Phone: Saudi mobile, any spacing.
  const pm = text.match(/(?:\+?966|00966|(?<!\d)0)\s?5(?:[\s-]?\d){8}(?!\d)/);
  if (pm) { const digits = pm[0].replace(/\D/g, "").replace(/^00/, ""); out.contactPhone = digits.startsWith("966") ? "0" + digits.slice(3) : digits; }

  // REGA ad licence.
  const lm = f.match(/(?:ترخيص|رخصه|رقم الترخيص|رقم المعلن|فال)[^\d\n]{0,25}(\d{6,12})/);
  if (lm) out.adLicense = lm[1];

  // Price: a number with a currency or a thousand / million word; prefer one after a price keyword.
  const noPhone = pm ? f.replace(fold(pm[0]), " ") : f;
  const priceRe = /(\d[\d,،٬.]*)\s*(مليون|الف|ألف|ك(?!\p{L}))?\s*(ريال|ر\.?\s?س|﷼|SAR)?/gu;
  const candidates: { h: number; score: number; at: number }[] = [];
  for (const m of noPhone.matchAll(priceRe)) {
    const [all, num, mult, cur] = m;
    if (!mult && !cur) continue;
    let v = toNumber(num);
    if (!(v > 0)) continue;
    if (mult === "مليون") v *= 1_000_000;
    else if (mult) v *= 1_000;
    const before = noPhone.slice(Math.max(0, m.index! - 22), m.index!);
    const after = noPhone.slice(m.index! + all.length, m.index! + all.length + 12);
    if (/م2|م²|متر|م ?٢/.test(after) || /مساح\S*\s*[:：]?\s*$/u.test(before)) continue;
    const score = (/السعر|بسعر|المطلوب|السوم|الايجار|ايجار|القيمه|سعر/.test(before) ? 2 : 0) + (cur ? 1 : 0) + (mult ? 1 : 0);
    candidates.push({ h: Math.round(v * 100), score, at: m.index! });
  }
  const price = candidates.filter((c) => c.h >= 1_000_00).sort((a, b) => b.score - a.score || a.at - b.at)[0];
  if (price) out.price = price.h;

  // Area.
  const am = f.match(/(\d[\d,،٬.]*)\s*(?:م2|م²|م ?٢|متر مربع|مترمربع|متر|م(?!\p{L}))/u) ?? f.match(/المساحه\s*[:：]?\s*(\d[\d,،٬.]*)/);
  if (am) { const a = Math.round(toNumber(am[1])); if (a > 0 && a < 1_000_000) out.areaSqm = a; }

  // Rooms and baths: digits, a small number word, or a dual form.
  const count = (nouns: string) => {
    const m = f.match(new RegExp(`(\\d{1,2}|${Object.keys(SMALL).join("|")})\\s*(?:${nouns})`, "u")) ?? f.match(new RegExp(`(?:${nouns})\\s*[:：]?\\s*(\\d{1,2})(?!\\d)`, "u"));
    return m ? (SMALL[m[1]] ?? Number(m[1])) : undefined;
  };
  const rooms = count("غرف نوم|غرفه نوم|غرف|غرفه|غرفة");
  const baths = count("دورات مياه|دوره مياه|دورات|حمامات|حمام");
  for (const [re, key] of DUAL) if (re.test(f)) (key === "rooms" ? !rooms : !baths) && (out[key] = 2);
  if (rooms && rooms > 0 && rooms < 40) out.rooms = rooms;
  if (baths && baths > 0 && baths < 40) out.baths = baths;

  // Features: bullet / emoji lines that are not price, phone, licence or location lines.
  const features = text.split(/\r?\n/).map((s) => s.trim())
    .filter((s) => /^(?:[-–•▪*✔✅☑️🔹🔸◾️▫️⭐️✨📌]|\p{Extended_Pictographic})/u.test(s))
    .map((s) => s.replace(/^[^\p{L}\d]+/u, "").trim())
    .filter((s) => s.length > 1 && !/ريال|السعر|بسعر|للتواصل|جوال|واتس|ترخيص|رخصة|فال|(?<!\d)05\d|966|^حي\s|(?<!\p{L})حي\s|للبيع|للإيجار|للايجار|المدينة|مليون/u.test(s));
  if (features.length) out.features = features.slice(0, 12).join("\n");

  return out;
}

/* ───────── Many ads in one file (an exported WhatsApp chat, or ads separated by lines) ───────── */

/** "[12/05/2025, 10:15:32] Name: msg" (iOS) or "12/05/2025, 10:15 - Name: msg" (Android), Arabic digits allowed. */
const WA_HEADER = /^‎?\[?[\d٠-٩]{1,4}[/.\-][\d٠-٩]{1,2}[/.\-][\d٠-٩]{2,4}[،,]?\s+[\d٠-٩]{1,2}:[\d٠-٩]{2}(?::[\d٠-٩]{2})?(?:\s?[APap]\.?[Mm]\.?|\s?[صم])?\]?\s*(?:-\s*)?([^:]{1,60}?):\s?/u;
const NOISE = /<[^>]*(?:omitted|مستبعد|محذوف|attached)[^>]*>|‎?<?(?:image|video|document) omitted>?|تم حذف هذه الرسالة|This message was deleted|Messages and calls are end-to-end encrypted[^\n]*|الرسائل والمكالمات مشفرة[^\n]*/giu;

/** Split text into separate ad texts. */
export function splitAds(input: string): string[] {
  const lines = input.replace(/\r\n?/g, "\n").split("\n");
  let parts: string[];
  if (lines.filter((l) => WA_HEADER.test(l)).length >= 2) {
    parts = [];
    for (const l of lines) {
      if (WA_HEADER.test(l)) parts.push(l.replace(WA_HEADER, ""));
      else if (parts.length) parts[parts.length - 1] += "\n" + l;
    }
  } else {
    parts = input.replace(/\r\n?/g, "\n").split(/\n\s*(?:[-=_*~•ـ]{3,}|#{3,})\s*\n|\n\s*\n\s*\n+/);
  }
  return parts.map((p) => p.replace(NOISE, "").replace(/‎/g, "").trim()).filter((p) => p.length >= 15);
}

/** The fields a listing cannot be saved without. */
export const REQUIRED_FIELDS = ["deal", "category", "city", "district", "price"] as const;

export interface FoundAd { text: string; parsed: ParsedAd; missing: (typeof REQUIRED_FIELDS)[number][] }

/** Ads in a file that look like property offers (a deal word plus a type or a price); chit-chat is dropped. */
export function findAds(input: string): FoundAd[] {
  return splitAds(input)
    .map((text) => { const parsed = parseAdText(text); return { text, parsed, missing: REQUIRED_FIELDS.filter((k) => parsed[k] == null) }; })
    .filter((a) => a.parsed.deal && (a.parsed.category || a.parsed.price));
}
