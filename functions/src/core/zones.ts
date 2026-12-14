/**
 * Where a listing sits in its city (north, east…) and its class (فئة أ/ب/ج).
 * Pure: the zone comes from the ad text ("شرق الرياض") or, failing that, from a district map
 * for the big cities. Brokers can always change it by hand.
 */

export const ZONES = ["شمال", "جنوب", "شرق", "غرب", "وسط"] as const;
export type Zone = (typeof ZONES)[number];
export const GRADES = ["أ", "ب", "ج"] as const;
export type Grade = (typeof GRADES)[number];

const fold = (s: string) => s.replace(/[ً-ْـ]/g, "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").trim();
/** District key: folded, without a leading "حي" or "ال". */
const key = (s: string) => fold(s).replace(/^حي\s+/, "").replace(/^ال/, "").replace(/\s+/g, " ");

// Built-in maps only where they were checked district by district (Riyadh and Jeddah, by the usual
// municipal sides of the city). Doubtful districts are left out on purpose: they show as "بلا جهة" and
// the office classifies them, or pastes an official list, in «الأحياء والجهات».
const MAP: Record<string, Record<Zone, string>> = {
  الرياض: {
    شمال: "الملقا الياسمين النرجس العارض القيروان حطين الصحافة الربيع الندى النفل العقيق الوادي الغدير المصيف التعاون الازدهار المرسلات الفلاح النخيل الواحة صلاح_الدين المروج الملك_فهد المغرزات بنبان الخير الرحمانية الملك_سلمان",
    شرق: "الروضة الريان النسيم الحمراء القدس المونسية الرمال اشبيلية الخليج النهضة الملك_فيصل قرطبة غرناطة اليرموك الأندلس السلام الجزيرة الربوة المنار الروابي النظيم الفيحاء السعادة الشرق المعيزيلة الندوة الجنادرية القادسية النسيم_الشرقي النسيم_الغربي الملك_عبدالعزيز السلي الصفا",
    غرب: "العريجاء العريجاء_الغربية العريجاء_الوسطى السويدي السويدي_الغربي ظهرة_لبن نمار طويق الحزم ديراب لبن شبرا البديعة عرقة المهدية ظهرة_البديعة هجرة_وادي_لبن العوالي",
    جنوب: "الشفا العزيزية الدار_البيضاء المنصورية بدر المروة عكاظ منفوحة الفيصلية اليمامة عتيقة الحائر المصانع الجرادية",
    وسط: "العليا السليمانية الملز المربع الورود الملك_عبدالله المعذر الوزارات الفوطة الديرة البطحاء المرقب جرير الضباط الفاروق الناصرية المحمدية الوشام",
  },
  جدة: {
    شمال: "أبحر_الشمالية أبحر_الجنوبية الشاطئ المحمدية النعيم الزهراء البساتين الحمدانية السامر الياقوت الصواري الفنار المرجان الخالدية السلامة الصفا المروة الأجاويد النهضة الربوة البوادي اللؤلؤ الرحاب",
    جنوب: "الخمرة الأمير_فواز السنابل غليل السبيل الثغر الصناعية المحجر القريات الجوهرة الوزيرية النزلة_اليمانية النزلة_الشرقية",
    شرق: "الحرازات قويزة الأجواد أم_السلم الجامعة التيسير المنتزهات بريمان أبرق_الرغامة",
    غرب: "",
    وسط: "البلد الحمراء الرويس البغدادية الشرفية الكندرة العزيزية مشرفة الفيصلية الروضة الأندلس بني_مالك العمارية الهنداوية",
  },
};

const INDEX: Record<string, Map<string, Zone>> = Object.fromEntries(Object.entries(MAP).map(([city, zones]) => {
  const m = new Map<string, Zone>();
  for (const z of ZONES) for (const d of zones[z].split(" ").filter(Boolean)) m.set(key(d.replace(/_/g, " ")), z);
  return [fold(city), m];
}));

/**
 * A company's own district classification: city → district → zone ("" = no zone).
 * Kept on the company doc (districtZones); it overrides the built-in map.
 */
export type ZoneOverrides = Record<string, Record<string, string>>;

const isZone = (z: unknown): z is Zone => typeof z === "string" && (ZONES as readonly string[]).includes(z);
const isGrade = (g: unknown): g is Grade => typeof g === "string" && (GRADES as readonly string[]).includes(g);

/** An override value is "zone", "zone|grade" or "|grade" (zone "" = none). */
export function decodeOwn(v: string | undefined): { zone?: Zone; grade?: Grade; none: boolean } {
  const [z = "", g = ""] = (v ?? "").split("|");
  return { zone: isZone(z) ? z : undefined, grade: isGrade(g) ? g : undefined, none: z === "" };
}
export const encodeOwn = (zone: Zone | "" | undefined, grade?: Grade | "") => (grade ? `${zone ?? ""}|${grade}` : zone ?? "");

/** The company's own entry for a district, if any. */
function ownEntry(city: string, district: string, overrides?: ZoneOverrides): string | undefined {
  const own = overrides && Object.entries(overrides).find(([c]) => fold(c) === fold(city))?.[1];
  return own ? Object.entries(own).find(([d]) => key(d) === key(district))?.[1] : undefined;
}

/** Zone of a district: the company's own choice first, then the built-in Riyadh / Jeddah map. */
export function zoneOfDistrict(city: string | undefined, district: string | undefined, overrides?: ZoneOverrides): Zone | undefined {
  if (!city || !district) return undefined;
  const own = ownEntry(city, district, overrides);
  const built = INDEX[fold(city)]?.get(key(district));
  if (own === undefined) return built;
  const d = decodeOwn(own);
  // "|أ" keeps the built-in zone and only sets a class.
  if (own.startsWith("|")) return built;
  return d.zone;
}

/** Class the company gave a district (أ/ب/ج), if any. */
export function gradeOfDistrict(city: string | undefined, district: string | undefined, overrides?: ZoneOverrides): Grade | undefined {
  if (!city || !district) return undefined;
  return decodeOwn(ownEntry(city, district, overrides)).grade;
}

/** A listing's class: its own, else its district's. */
export function gradeOf(l: { grade?: string; city?: string; district?: string }, overrides?: ZoneOverrides): Grade | undefined {
  return isGrade(l.grade) ? l.grade : gradeOfDistrict(l.city, l.district, overrides);
}

/** Cities with a built-in district map. */
export const MAPPED_CITIES = Object.keys(MAP);

/**
 * An official or own district list pasted by the office, in either shape:
 *   "شمال: الملقا، الياسمين"     (a side, then its districts)
 *   "الملقا - شمال أ"           (a district, then its side and optional class)
 * Unknown lines are returned in `skipped` so nothing is lost silently.
 */
export function parseDistrictList(text: string): { rows: { district: string; zone?: Zone; grade?: Grade }[]; skipped: string[] } {
  const rows = new Map<string, { district: string; zone?: Zone; grade?: Grade }>();
  const skipped: string[] = [];
  const clean = (d: string) => d.trim().replace(/^حي\s+/, "").replace(/\s+/g, " ");
  for (const raw of text.replace(/\r/g, "").split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    const head = line.match(/^(شمال|جنوب|شرق|غرب|وسط)\s*[:：\-–]\s*(.+)$/);
    if (head) {
      for (const d of head[2].split(/[،,؛;]+/).map(clean).filter(Boolean)) rows.set(key(d), { ...rows.get(key(d)), district: d, zone: head[1] as Zone });
      continue;
    }
    const m = line.match(/^(.+?)\s*[:：\-–|،,\t]\s*(شمال|جنوب|شرق|غرب|وسط)?\s*(?:(?:فئة|الفئة)\s*)?([أبج])?\s*$/);
    if (m && (m[2] || m[3]) && clean(m[1])) {
      const d = clean(m[1]);
      rows.set(key(d), { district: d, ...(m[2] ? { zone: m[2] as Zone } : {}), ...(m[3] ? { grade: m[3] as Grade } : {}) });
      continue;
    }
    skipped.push(line);
  }
  return { rows: [...rows.values()], skipped };
}

/** Districts to show for a city in the settings: built-in, then the company's own, then any seen in its data. */
export interface DistrictRow { district: string; zone?: Zone; builtIn?: Zone; grade?: Grade; own: boolean }
export function districtsFor(city: string, overrides: ZoneOverrides = {}, seen: string[] = []): DistrictRow[] {
  const out = new Map<string, DistrictRow>();
  const builtIn = MAP[city] ?? Object.entries(MAP).find(([c]) => fold(c) === fold(city))?.[1];
  if (builtIn) for (const z of ZONES) for (const d of builtIn[z].split(" ").filter(Boolean)) { const name = d.replace(/_/g, " "); out.set(key(name), { district: name, zone: z, builtIn: z, own: false }); }
  const own = Object.entries(overrides).find(([c]) => fold(c) === fold(city))?.[1] ?? {};
  for (const [d, v] of Object.entries(own)) {
    const k = key(d); const prev = out.get(k); const o = decodeOwn(v);
    out.set(k, { district: prev?.district ?? d.trim().replace(/^حي\s+/, ""), zone: v.startsWith("|") ? prev?.builtIn : o.zone, builtIn: prev?.builtIn, grade: o.grade, own: true });
  }
  for (const d of seen) { const name = d.trim().replace(/^حي\s+/, ""); if (name && !out.has(key(name))) out.set(key(name), { district: name, own: false }); }
  return [...out.values()];
}

const L = "\\p{L}";
const ZONE_WORD: [Zone, string][] = [["شمال", "شمال|الشمال|شمالي"], ["جنوب", "جنوب|الجنوب|جنوبي"], ["شرق", "شرق|الشرق|شرقي"], ["غرب", "غرب|الغرب|غربي"], ["وسط", "وسط|الوسط|قلب"]];
/** Words that make "شمال/شرقي…" a facade or street direction, not a part of the city. */
const FACING = /(?:واجهه|واجهتين|واجهات|الواجهه|شارع|الشارع|ركن|زاويه|مدخل|اتجاه|تطل|مطله|على)\s*(?:\S+\s+)?$/;

/**
 * Zone written in the ad: "شرق الرياض", "شمال جدة", "الجهة الشمالية", "المنطقة الشرقية من المدينة".
 * Ignores facades and streets ("واجهة شمالية", "شارع شرقي").
 */
export function zoneFromText(input: string, cities: readonly string[] = Object.keys(MAP)): Zone | undefined {
  const f = fold(input);
  const cityRe = cities.map((c) => fold(c).replace(/^ال/, "")).join("|");
  let best: { z: Zone; at: number } | undefined;
  const take = (z: Zone, at: number) => { if (!best || at < best.at) best = { z, at }; };
  for (const [z, words] of ZONE_WORD) {
    // "شرق الرياض", "شمالي جدة", "جنوب مدينة الرياض"
    const city = new RegExp(`(?<!${L})(?:${words})\\s+(?:مدينه\\s+)?(?:ال)?(?:${cityRe})(?!${L})`, "u");
    const m1 = f.match(city);
    if (m1 && !FACING.test(f.slice(0, m1.index))) take(z, m1.index!);
    // "الجهة الشمالية", "المنطقة الشرقية", "الحي الغربي", "في شمال المدينة"
    const adj = z === "وسط" ? "الوسطي|الوسطى|الوسط" : { شمال: "الشماليه", جنوب: "الجنوبيه", شرق: "الشرقيه", غرب: "الغربيه" }[z];
    const m2 = f.match(new RegExp(`(?:الجهه|المنطقه|الناحيه|القطاع)\\s+(?:${adj})`, "u")) ?? f.match(new RegExp(`(?:في|ب)\\s*(?:${words})\\s+(?:المدينه|البلد)`, "u"));
    if (m2) take(z, m2.index!);
  }
  return best?.z;
}

const GRADE_WORD: [Grade, RegExp][] = [
  ["أ", /(?:فئه|الفئه|فئة|درجه|الدرجه|تصنيف|كلاس|class|grade)\s*[:：]?\s*(?:ا|أ|a|اولي|الاولي|اولى|الاولى|ممتازه)(?![\p{L}\d])|(?<!\p{L})(?:فئه|درجه)\s+اولي(?!\p{L})/iu],
  ["ب", /(?:فئه|الفئه|فئة|درجه|الدرجه|تصنيف|كلاس|class|grade)\s*[:：]?\s*(?:ب|b|ثانيه|الثانيه)(?![\p{L}\d])/iu],
  ["ج", /(?:فئه|الفئه|فئة|درجه|الدرجه|تصنيف|كلاس|class|grade)\s*[:：]?\s*(?:ج|c|ثالثه|الثالثه)(?![\p{L}\d])/iu],
];

/** Class written in the ad: "فئة أ", "درجة أولى", "Class A". */
export function gradeFromText(input: string): Grade | undefined {
  const f = fold(input);
  let best: { g: Grade; at: number } | undefined;
  for (const [g, re] of GRADE_WORD) { const m = f.match(re); if (m && (!best || m.index! < best.at)) best = { g, at: m.index! }; }
  return best?.g;
}

/** A listing's zone: the one set on it, else from its district. */
export function zoneOf(l: { zone?: string; city?: string; district?: string }, overrides?: ZoneOverrides): Zone | undefined {
  if (isZone(l.zone)) return l.zone;
  return zoneOfDistrict(l.city, l.district, overrides);
}

export const ZONE_LABEL: Record<Zone, string> = { شمال: "الشمال", جنوب: "الجنوب", شرق: "الشرق", غرب: "الغرب", وسط: "الوسط" };
