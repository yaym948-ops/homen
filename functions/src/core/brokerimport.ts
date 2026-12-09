// Excel import for the broker section: listings and interested clients. Pure and shared (the
// browser runs it, tests cover it). Nothing that exists is changed: a listing that matches an
// existing one (deal, city, district, type, price) and a client already saved with the same phone
// and deal are skipped.

import { LISTING_CATEGORIES, parseDistricts, type Lead, type Listing, type ListingDeal } from "./broker";
import { colKey, num, text, type Cell, type ImportIssue, type Row } from "./dataimport";
import { normalizePhone } from "./messages";

export const BROKER_SHEETS = {
  listings: { name: "العروض", cols: ["الصفقة*", "نوع العقار*", "المدينة*", "الحي*", "السعر*", "المساحة م²", "الغرف", "دورات المياه", "المميزات", "جوال التواصل", "رقم ترخيص الإعلان", "الحالة", "نسبة السعي %"] },
  leads: { name: "العملاء المهتمون", cols: ["الاسم*", "الجوال*", "يبحث عن*", "المدينة*", "نوع العقار", "الأحياء", "الميزانية من", "الميزانية إلى", "ملاحظات"] },
} as const;

export const BROKER_EXAMPLES: Record<keyof typeof BROKER_SHEETS, Cell[]> = {
  listings: ["بيع", "فيلا", "الرياض", "الملقا", 2500000, 400, 5, 6, "مسبح، مجلس رجال", "0551234567", "7200123456", "معروض", 2.5],
  leads: ["فهد العتيبي", "0551112222", "شراء", "الرياض", "فيلا، دوبلكس", "الملقا، النرجس", 1800000, 2600000, "يفضّل الواجهة الشمالية"],
};

export type ImportedListing = Omit<Listing, "createdAt" | "createdBy">;
export type ImportedLead = Omit<Lead, "createdAt" | "createdBy">;

export interface BrokerPlan {
  listings: ImportedListing[];
  leads: ImportedLead[];
  errors: ImportIssue[];
  skipped: ImportIssue[];
}

const DEAL: Record<string, ListingDeal> = { بيع: "sale", للبيع: "sale", شراء: "sale", sale: "sale", buy: "sale", إيجار: "rent", ايجار: "rent", للإيجار: "rent", للايجار: "rent", استئجار: "rent", rent: "rent" };
const parseDeal = (v: Cell): ListingDeal | null => DEAL[text(v).toLowerCase()] ?? null;
const CATS = LISTING_CATEGORIES as readonly string[];
const g = (r: Row, c: string) => r[colKey(c)];
const blank = (r: Row) => Object.values(r).every((v) => text(v) === "");
const n = (s: string) => s.trim().replace(/^حي\s+/, "").replace(/\s+/g, " ");
export const listingKey = (l: Pick<Listing, "deal" | "city" | "district" | "category" | "price">) => [l.deal, n(l.city), n(l.district), l.category, l.price].join("|");
const halalas = (v: number) => Math.round(v * 100);
const pos = (v: Cell) => { const x = num(v); return x != null && x > 0 ? x : undefined; };

export function planBrokerImport(
  sheets: { listings: Row[]; leads: Row[] },
  existing: { listings: Pick<Listing, "deal" | "city" | "district" | "category" | "price">[]; leads: Pick<Lead, "phone" | "deal">[] },
): BrokerPlan {
  const plan: BrokerPlan = { listings: [], leads: [], errors: [], skipped: [] };
  const seenL = new Set(existing.listings.map(listingKey));
  sheets.listings.forEach((r, i) => {
    const row = i + 2, sheet = BROKER_SHEETS.listings.name;
    if (blank(r)) return;
    const err = (message: string) => plan.errors.push({ sheet, row, message });
    const deal = parseDeal(g(r, "الصفقة"));
    if (!deal) return err("الصفقة: اكتب بيع أو إيجار");
    const category = text(g(r, "نوع العقار"));
    if (!CATS.includes(category)) return err(`نوع العقار: واحد من ${CATS.join("، ")}`);
    const city = text(g(r, "المدينة")), district = n(text(g(r, "الحي")));
    if (!city || !district) return err("المدينة والحي مطلوبان");
    const price = num(g(r, "السعر"));
    if (!price || price <= 0) return err("السعر مطلوب");
    const phoneRaw = text(g(r, "جوال التواصل"));
    if (phoneRaw && !normalizePhone(phoneRaw)) return err("جوال التواصل غير صحيح");
    const pct = num(g(r, "نسبة السعي %"));
    if (pct != null && (pct < 0 || pct > 10)) return err("نسبة السعي بين 0 و10");
    const st = text(g(r, "الحالة"));
    const closed = /مباع|مؤجر|مغلق|تم/.test(st);
    const l: ImportedListing = {
      deal, category, city, district, price: halalas(price),
      ...(pos(g(r, "المساحة م²")) ? { areaSqm: Math.round(pos(g(r, "المساحة م²"))!) } : {}),
      ...(pos(g(r, "الغرف")) ? { rooms: Math.round(pos(g(r, "الغرف"))!) } : {}),
      ...(pos(g(r, "دورات المياه")) ? { baths: Math.round(pos(g(r, "دورات المياه"))!) } : {}),
      features: text(g(r, "المميزات")), contactPhone: phoneRaw, adLicense: text(g(r, "رقم ترخيص الإعلان")),
      ...(pct != null ? { commissionPct: pct } : {}),
      status: closed ? "closed" : "active",
      ...(closed ? { closedPrice: halalas(price) } : {}),
    };
    const k = listingKey(l);
    if (seenL.has(k)) return plan.skipped.push({ sheet, row, message: "عرض موجود مسبقاً" });
    seenL.add(k);
    plan.listings.push(l);
  });

  const seenP = new Set(existing.leads.map((x) => `${x.phone}|${x.deal}`));
  sheets.leads.forEach((r, i) => {
    const row = i + 2, sheet = BROKER_SHEETS.leads.name;
    if (blank(r)) return;
    const err = (message: string) => plan.errors.push({ sheet, row, message });
    const name = text(g(r, "الاسم"));
    if (!name) return err("الاسم مطلوب");
    const phone = normalizePhone(text(g(r, "الجوال")));
    if (!phone) return err("الجوال غير صحيح");
    const deal = parseDeal(g(r, "يبحث عن"));
    if (!deal) return err("يبحث عن: اكتب شراء أو استئجار");
    const city = text(g(r, "المدينة"));
    if (!city) return err("المدينة مطلوبة");
    const categories = parseDistricts(text(g(r, "نوع العقار")));
    const bad = categories.filter((c) => !CATS.includes(c));
    if (bad.length) return err(`نوع العقار غير معروف: ${bad.join("، ")}`);
    const min = num(g(r, "الميزانية من")) ?? 0, max = num(g(r, "الميزانية إلى")) ?? 0;
    if (min < 0 || max < 0 || (max > 0 && min > max)) return err("الميزانية غير صحيحة");
    const k = `${phone}|${deal}`;
    if (seenP.has(k)) return plan.skipped.push({ sheet, row, message: "العميل موجود مسبقاً" });
    seenP.add(k);
    plan.leads.push({ name, phone, deal, city, categories, districts: parseDistricts(text(g(r, "الأحياء"))), budgetMin: halalas(min), budgetMax: halalas(max), notes: text(g(r, "ملاحظات")), status: "new" });
  });
  return plan;
}
