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

const MAP: Record<string, Record<Zone, string>> = {
  الرياض: {
    شمال: "الملقا الياسمين النرجس العارض القيروان حطين الصحافة الربيع الندى النفل العقيق الوادي الغدير المصيف التعاون الازدهار المرسلات الفلاح النخيل الواحة صلاح_الدين المروج الملك_فهد المغرزات بنبان الخير الرائد الرحمانية الملك_سلمان",
    شرق: "الروضة الريان النسيم الحمراء القدس المونسية الرمال اشبيلية الخليج النهضة الملك_فيصل قرطبة غرناطة اليرموك الأندلس السلام الجزيرة الربوة المنار الروابي النظيم الفيحاء السعادة الشرق المعيزيلة الندوة الجنادرية القادسية النسيم_الشرقي النسيم_الغربي الملك_عبدالعزيز السلي الصفا",
    غرب: "العريجاء العريجاء_الغربية العريجاء_الوسطى السويدي السويدي_الغربي ظهرة_لبن نمار طويق الحزم ديراب لبن شبرا البديعة عرقة المهدية ظهرة_البديعة الفاخرية هجرة_وادي_لبن العوالي",
    جنوب: "الشفا العزيزية الدار_البيضاء المنصورية بدر المروة عكاظ منفوحة الفيصلية اليمامة عتيقة الدريهمية الحائر المصانع الجرادية",
    وسط: "العليا السليمانية الملز المربع الورود الملك_عبدالله المعذر الوزارات الفوطة الديرة البطحاء المرقب جرير الضباط الفاروق الناصرية المحمدية الرحمانية_الغربية الوشام",
  },
  جدة: {
    شمال: "أبحر_الشمالية أبحر_الجنوبية الشاطئ المحمدية النعيم الزهراء البساتين الحمدانية السامر الياقوت الصواري الفنار المرجان الخالدية السلامة الصفا المروة الأجاويد النهضة الربوة البوادي اللؤلؤ الفردوس أبرق_الرغامة الرحاب",
    جنوب: "الخمرة الأمير_فواز السنابل غليل السبيل الثغر الصناعية المحجر القريات الجوهرة الوزيرية",
    شرق: "الحرازات قويزة الأجواد أم_السلم الجامعة الفيحاء التيسير المنتزهات بريمان",
    غرب: "الكورنيش الشاطئ_الشمالي أبحر",
    وسط: "البلد الحمراء الرويس البغدادية الشرفية الكندرة العزيزية مشرفة الفيصلية الروضة الأندلس النزلة بني_مالك",
  },
};

const INDEX: Record<string, Map<string, Zone>> = Object.fromEntries(Object.entries(MAP).map(([city, zones]) => {
  const m = new Map<string, Zone>();
  for (const z of ZONES) for (const d of zones[z].split(" ")) m.set(key(d.replace(/_/g, " ")), z);
  return [fold(city), m];
}));

/** Zone of a known district in Riyadh or Jeddah, else undefined. */
export function zoneOfDistrict(city: string | undefined, district: string | undefined): Zone | undefined {
  if (!city || !district) return undefined;
  return INDEX[fold(city)]?.get(key(district));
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
export function zoneOf(l: { zone?: string; city?: string; district?: string }): Zone | undefined {
  if (l.zone && (ZONES as readonly string[]).includes(l.zone)) return l.zone as Zone;
  return zoneOfDistrict(l.city, l.district);
}

export const ZONE_LABEL: Record<Zone, string> = { شمال: "الشمال", جنوب: "الجنوب", شرق: "الشرق", غرب: "الغرب", وسط: "الوسط" };
