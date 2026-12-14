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
  الدمام: {
    شمال: "الشاطئ_الشرقي الشاطئ_الغربي الحمراء المنار النور الفرسان الريان الفيصلية الكوثر",
    جنوب: "الشعلة العزيزية المريكبات الروضة بدر النهضة الأنوار طيبة",
    شرق: "الخليج البحيرة الواحة الجامعيين",
    غرب: "ضاحية_الملك_فهد الأمانة النخيل الفيحاء الندى الصفا الإسكان",
    وسط: "الدواسر الجلوية العدامة البادية القادسية المزروعية الأثير",
  },
  الخبر: {
    شمال: "الخبر_الشمالية الراكة_الشمالية الراكة_الجنوبية",
    جنوب: "الخبر_الجنوبية الحزام_الذهبي الحزام_الأخضر اليرموك الخزامى الروابي الجوهرة العزيزية الأمواج الأندلس البندرية",
    شرق: "الكورنيش الصدفة",
    غرب: "الثقبة التحلية الهدا الجسر قرطبة",
    وسط: "العقربية العليا",
  },
  الظهران: {
    شمال: "الدوحة_الشمالية القصور",
    جنوب: "الدوحة_الجنوبية هجر الحرس_الوطني",
    شرق: "",
    غرب: "",
    وسط: "الجامعة",
  },
  "مكة المكرمة": {
    شمال: "العمرة النوارية التنعيم العدل جبل_النور",
    جنوب: "المسفلة الكعكية بطحاء_قريش الشوقية ولي_العهد الملاوي العوالي",
    شرق: "العزيزية النسيم الشرائع المعابدة الخالدية",
    غرب: "الزاهر جرول العتيبية الرصيفة الهجرة الزايدي الحمراء",
    وسط: "أجياد الشبيكة الحجون",
  },
  "المدينة المنورة": {
    شمال: "سيد_الشهداء العيون الجرف الخالدية الدفاع البيداء",
    جنوب: "قباء العوالي العزيزية شوران",
    شرق: "الحرة_الشرقية العريض",
    غرب: "الحرة_الغربية العاقول الإسكان سلطانة الدويمة",
    وسط: "المركزية",
  },
  الأحساء: {
    شمال: "المبرز العيوني الخالدية",
    جنوب: "المزروع",
    شرق: "المحمدية",
    غرب: "محاسن عين_نجم",
    وسط: "الكوت الرفعة النعاثل الصالحية",
  },
  الطائف: {
    شمال: "الحوية القمرية الوشحاء أم_العراد",
    جنوب: "شهار المثناة الشفا",
    شرق: "الشرقية النسيم",
    غرب: "الهدا الردف",
    وسط: "الفيصلية الخالدية جبرة السلامة نخب",
  },
  بريدة: {
    شمال: "الإسكان الريان الرحاب النقع الشماس",
    جنوب: "الهلالية الضاحي الخبيب الفاخرية",
    شرق: "الصفراء الأخضر الخليج",
    غرب: "الفايزية النهضة السالمية",
    وسط: "الحميدية الجردة",
  },
  عنيزة: {
    شمال: "الريان الفاخرية الإسكان",
    جنوب: "الضبط المنتزه",
    شرق: "السلام الجامعيين",
    غرب: "الملك_خالد النهضة",
    وسط: "الخالدية",
  },
  تبوك: {
    شمال: "الفيصلية المروج الريان المصيف",
    جنوب: "العزيزية الورود الصفا",
    شرق: "السليمانية النخيل الربوة",
    غرب: "الروضة القادسية المنتزه",
    وسط: "الخالدية البوادي",
  },
  أبها: {
    شمال: "المحالة الوردتين السودة",
    جنوب: "شمسان الضباب",
    شرق: "الخالدية الموظفين المروج",
    غرب: "أبو_خيال الأندلس",
    وسط: "المنسك المفتاحة القابل السد الربوة",
  },
  "خميس مشيط": {
    شمال: "الراقي الضيافة",
    جنوب: "ذهبان الصقور",
    شرق: "الموسى الدوحة الكوثر",
    غرب: "الشفاء المروج",
    وسط: "الخالدية الربوة العزيزية",
  },
  حائل: {
    شمال: "النقرة المطار",
    جنوب: "الخماشية البادية",
    شرق: "السمراء العزيزية",
    غرب: "لبدة الزبارة",
    وسط: "الوسيطاء المنتزه النصر",
  },
  جازان: {
    شمال: "المطار الروضة",
    جنوب: "الشاطئ الكورنيش",
    شرق: "الصفا الجبل",
    غرب: "السويس",
    وسط: "",
  },
  نجران: {
    شمال: "الفيصلية الفهد",
    جنوب: "شعب_رير دحضة",
    شرق: "الأمير_مشعل الخالدية",
    غرب: "الجربة",
    وسط: "الشرفة الحضن",
  },
  الجبيل: {
    شمال: "الحويلات جلمودة",
    جنوب: "الفناتير الدانة الطوية",
    شرق: "الدفي",
    غرب: "الفيحاء الأندلس",
    وسط: "الجبيل_البلد",
  },
  ينبع: {
    شمال: "السميري الشرم",
    جنوب: "ينبع_الصناعية الشاطئ",
    شرق: "النخيل الصريف",
    غرب: "",
    وسط: "ينبع_البحر الجابرية",
  },
  القطيف: {
    شمال: "صفوى العوامية",
    جنوب: "سيهات",
    شرق: "تاروت",
    غرب: "القديح أم_الحمام الجارودية",
    وسط: "القلعة الشريعة مياس الشويكة المجيدية الناصرة البحاري",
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
