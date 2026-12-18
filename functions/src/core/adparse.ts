/**
 * Reads a pasted property ad (WhatsApp, X, Haraj…) and pulls out the listing fields it can find.
 * Pure and rule based: no AI, works offline. Anything it misses the broker fills in the form.
 */
import { LISTING_CATEGORIES, SAUDI_CITIES, type ListingDeal } from "./broker";
import { findMapLink, stripMapLinks } from "./maplink";
import { gradeFromText, zoneFromText, zoneOfDistrict, type Grade, type Zone } from "./zones";

export interface ParsedAd {
  deal?: ListingDeal;
  category?: string;
  city?: string;
  district?: string;
  /** Part of the city: from the text ("شرق الرياض") or the district. */
  zone?: Zone;
  /** Class: "فئة أ", "درجة أولى". */
  grade?: Grade;
  /** Halalas. */
  price?: number;
  areaSqm?: number;
  rooms?: number;
  baths?: number;
  contactPhone?: string;
  adLicense?: string;
  features?: string;
  /** Google Maps link found in the text (it is left out of the features). */
  mapUrl?: string;
}

/** Field keys found, in form order (for the "we found…" summary). */
export const PARSED_LABELS: Record<keyof ParsedAd, string> = {
  deal: "نوع الصفقة", category: "نوع العقار", city: "المدينة", district: "الحي", zone: "الجهة", grade: "الفئة", price: "السعر", areaSqm: "المساحة",
  rooms: "الغرف", baths: "دورات المياه", contactPhone: "الجوال", adLicense: "رقم الترخيص", features: "المميزات", mapUrl: "الموقع على الخريطة",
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

  // Zone and class.
  const zone = zoneFromText(text, SAUDI_CITIES) ?? zoneOfDistrict(out.city, out.district);
  if (zone) out.zone = zone;
  const grade = gradeFromText(text);
  if (grade) out.grade = grade;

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
  const map = findMapLink(input);
  if (map) out.mapUrl = map;
  const features = stripMapLinks(text).split(/\r?\n/).map((s) => s.trim())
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

/** Split text into messages; for an exported chat each keeps its sender. */
export function splitMessages(input: string): { text: string; sender?: string }[] {
  const lines = input.replace(/\r\n?/g, "\n").split("\n");
  let parts: { text: string; sender?: string }[];
  if (lines.filter((l) => WA_HEADER.test(l)).length >= 2) {
    parts = [];
    for (const l of lines) {
      const m = l.match(WA_HEADER);
      if (m) parts.push({ text: l.replace(WA_HEADER, ""), sender: m[1].replace(/[\u200e\u202a-\u202e~]/g, "").trim() });
      else if (parts.length) parts[parts.length - 1].text += "\n" + l;
    }
  } else {
    parts = input.replace(/\r\n?/g, "\n").split(/\n\s*(?:[-=_*~•ـ]{3,}|#{3,})\s*\n|\n\s*\n\s*\n+/).map((text) => ({ text }));
  }
  return parts.map((p) => ({ ...p, text: p.text.replace(NOISE, "").replace(/\u200e/g, "").trim() })).filter((p) => p.text.length >= 15);
}

/** Split text into separate ad texts. */
export const splitAds = (input: string) => splitMessages(input).map((m) => m.text);

/** "مطلوب / أبغى / أبحث عن…": a client asking, not an offer. */
export const isRequest = (text: string) =>
  /(?<!\p{L})(?:مطلوب|مطلوبه|ابغى|ابغي|ابغا|ابي|ابى|نبي|نبغى|نبغي|ابحث|نبحث|احتاج|نحتاج|ودي|يبحث|ادور|ندور|اريد|نريد)(?!\p{L})/u.test(fold(text));

/** The fields a listing cannot be saved without. */
export const REQUIRED_FIELDS = ["deal", "category", "city", "district", "price"] as const;

export interface FoundAd { text: string; parsed: ParsedAd; missing: (typeof REQUIRED_FIELDS)[number][] }

/** Ads in a file that look like property offers (a deal word plus a type or a price); chit-chat is dropped. */
export function findAds(input: string): FoundAd[] {
  return splitAds(input)
    .map((text) => { const parsed = parseAdText(text); return { text, parsed, missing: REQUIRED_FIELDS.filter((k) => parsed[k] == null) }; })
    .filter((a) => a.parsed.deal && (a.parsed.category || a.parsed.price) && !isRequest(a.text));
}

/* ───────── Client requests → interested clients (leads) ───────── */

export interface ParsedLead {
  deal: ListingDeal;
  city?: string;
  categories: string[];
  districts: string[];
  zones?: string[];
  grade?: string;
  /** Halalas; 0 = no bound. */
  budgetMin: number;
  budgetMax: number;
  phone?: string;
  name?: string;
}

const AMOUNT = "(\\d[\\d,،٬.]*)\\s*(مليون|الف|ك(?!\\p{L}))?";
const toHalalasAmount = (num: string, mult?: string) => {
  let v = toNumber(num);
  if (mult === "مليون") v *= 1_000_000;
  else if (mult) v *= 1_000;
  else if (v < 1_000) v *= 1_000; // "حدود 50" means 50 thousand
  return Math.round(v * 100);
};

export function parseLeadText(input: string, sender?: string): ParsedLead {
  const text = input.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660));
  const f = fold(text);
  const ad = parseAdText(input);
  const deal: ListingDeal = ad.deal ?? (/(?<!\p{L})(?:شراء|للشراء|تمليك|اشتري|نشتري)(?!\p{L})/u.test(f) ? "sale" : /سنوي|شهري|ايجار|استئجار|استاجر/.test(f) ? "rent" : "sale");

  const categories: string[] = [];
  for (const [cat, words] of CATEGORY_WORDS) {
    const m = f.match(word(`(?:${words})`));
    if (m && !(cat === "دور" && /^دور(?:ات|ه)? (?:مياه|المياه)/.test(f.slice(m.index!)))) categories.push(cat);
  }

  // Districts: "حي X", "أحياء: X، Y", or "في الX أو الY" (not a city).
  const districts: string[] = [];
  const add = (d: string) => {
    const w = d.replace(/[^\p{L}\s]/gu, "").trim().split(/\s+/).slice(0, 2);
    const cut = w.findIndex((x, i) => i > 0 && (CITY_FIRST_WORDS.has(fold(x).replace(/^ب/, "")) || /^(?:او|أو|حدود|بحدود|ميزانيه|ميزانية|بسعر|السعر|للايجار|للإيجار|للبيع)$/.test(x)));
    const name = (cut > 0 ? w.slice(0, cut) : w).join(" ");
    if (name.length >= 2 && !CITY_FIRST_WORDS.has(fold(name).replace(/^ب/, "")) && !districts.includes(name)) districts.push(name);
  };
  const listRe = /(?<!\p{L})(?:حي|احياء|الاحياء|أحياء|الأحياء)\s*[:：]?\s*([^\n.\d]{2,80})/gu;
  for (const m of text.matchAll(listRe)) {
    m[1].split(/\s*(?:،|,|\/|(?<!\p{L})(?:او|أو)(?!\p{L})|(?<!\p{L})و(?=ال))\s*/u).map((x) => x.replace(/^حي\s+/, "")).forEach(add);
  }
  if (!districts.length) {
    for (const m of text.matchAll(/(?<!\p{L})في\s+(ال\p{L}{2,})((?:\s*(?:،|,|او|أو)\s*ال\p{L}{2,})*)/gu)) {
      [m[1], ...m[2].split(/\s*(?:،|,|او|أو)\s*/).filter(Boolean)].forEach((x) => { if (!CITY_FIRST_WORDS.has(fold(x)) && !CATEGORY_WORDS.some(([, w]) => word(`(?:${w})`).test(fold(x)))) add(x); });
    }
  }

  // Budget: "من X إلى Y", else "حدود / ميزانية / لا تتجاوز X", else any amount with a currency or a thousand word.
  let budgetMin = 0, budgetMax = 0;
  const range = f.match(new RegExp(`من\\s*${AMOUNT}\\s*(?:ريال)?\\s*(?:الي|حتي|-)\\s*${AMOUNT}`, "u"));
  if (range) { budgetMin = toHalalasAmount(range[1], range[2] ?? range[4]); budgetMax = toHalalasAmount(range[3], range[4]); }
  else {
    const cap = f.match(new RegExp(`(?:حدود|بحدود|ميزانيه|الميزانيه|ميزانيتي|لا تتجاوز|لا يتجاوز|ما يتجاوز|اقل من|الي|سقف|ماكس)\\s*[:：]?\\s*${AMOUNT}`, "u"));
    if (cap) budgetMax = toHalalasAmount(cap[1], cap[2]);
    else if (ad.price) budgetMax = ad.price;
  }
  if (budgetMax < 100_000 || budgetMax > 100_000_000_000) budgetMax = 0;
  if (budgetMin > budgetMax && budgetMax) budgetMin = 0;

  const senderPhone = sender && /^[+\d\s-]{9,}$/.test(sender) ? sender.replace(/\D/g, "").replace(/^966/, "0") : undefined;
  const name = sender && !senderPhone ? sender : undefined;
  const zone = zoneFromText(text, SAUDI_CITIES);
  return { deal, ...(ad.city ? { city: ad.city } : {}), categories, districts, ...(zone ? { zones: [zone] } : {}), ...(ad.grade ? { grade: ad.grade } : {}), budgetMin, budgetMax, ...(ad.contactPhone || senderPhone ? { phone: ad.contactPhone ?? senderPhone } : {}), ...(name ? { name } : {}) };
}

export interface FoundLead { text: string; lead: ParsedLead; missing: ("phone" | "city")[] }

/** Client requests in a text or an exported chat. */
export function findRequests(input: string): FoundLead[] {
  return splitMessages(input)
    .filter((m) => isRequest(m.text))
    .map(({ text, sender }) => { const lead = parseLeadText(text, sender); return { text, lead, missing: (["phone", "city"] as const).filter((k) => !lead[k]) }; })
    .filter((r) => r.lead.categories.length || r.lead.districts.length || r.lead.budgetMax);
}
