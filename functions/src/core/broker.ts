import type { InvestFigures } from "./invest";
import { stripMapLinks } from "./maplink";
import { gradeOf, zoneOf, type ZoneOverrides } from "./zones";
/**
 * Real-estate broker tools: listing ads for WhatsApp, Instagram and X, and the district tally of
 * closed deals. Pure functions shared by the web app and the server.
 */

export type ListingDeal = "sale" | "rent";
export type ListingStatus = "active" | "closed";

export const LISTING_CATEGORIES = ["شقة", "فيلا", "دور", "دوبلكس", "أرض", "عمارة", "محل", "مكتب", "استراحة", "مستودع"] as const;
export const SAUDI_CITIES = ["الرياض", "جدة", "مكة المكرمة", "المدينة المنورة", "الدمام", "الخبر", "الظهران", "الأحساء", "الطائف", "بريدة", "عنيزة", "تبوك", "أبها", "خميس مشيط", "حائل", "جازان", "نجران", "الجبيل", "ينبع", "القطيف"] as const;

/** Card templates: the same specs in different dress, for the public card, its pictures and the story video. */
export type CardTheme = "classic" | "frame" | "inset" | "brand" | "collage" | "pricefirst" | "night" | "najdi" | "investor";
export const CARD_THEMES: { id: CardTheme; label: string; hint: string }[] = [
  { id: "classic", label: "هادئ", hint: "أبيض نظيف والصورة في الأعلى" },
  { id: "frame", label: "صورة كاملة", hint: "الصورة تملأ البطاقة" },
  { id: "inset", label: "تحريري", hint: "عنوان كبير تحت صورة بإطار" },
  { id: "brand", label: "لون المكتب", hint: "بلون هويتك" },
  { id: "collage", label: "كولاج", hint: "ثلاث صور في شبكة واحدة" },
  { id: "pricefirst", label: "السعر أولاً", hint: "السعر بخط كبير أعلى البطاقة" },
  { id: "night", label: "فاخر ليلي", hint: "أسود وذهبي" },
  { id: "najdi", label: "نجدي", hint: "الصورة من نافذة جدار طيني" },
  { id: "investor", label: "المستثمر", hint: "العائد والإشغال والدخل بخط كبير" },
];

/** The filters of the templates gallery; each template sits in one group besides «all». */
export type TemplateGroup = "all" | "calm" | "luxury" | "promo" | "invest" | "heritage";
export const TEMPLATE_GROUPS: { id: TemplateGroup; label: string }[] = [
  { id: "all", label: "الكل" },
  { id: "calm", label: "أنيق" },
  { id: "luxury", label: "فاخر" },
  { id: "promo", label: "تسويقي" },
  { id: "invest", label: "استثماري" },
  { id: "heritage", label: "تراثي" },
];
const GROUP_OF: Record<CardTheme, Exclude<TemplateGroup, "all">> = {
  classic: "calm", inset: "calm", frame: "luxury", night: "luxury", brand: "promo", collage: "promo", pricefirst: "promo", najdi: "heritage", investor: "invest",
};
export const themesInGroup = (g: TemplateGroup) => CARD_THEMES.filter((t) => g === "all" || GROUP_OF[t.id] === g);
/** The office colour used by the «brand» template when none is chosen. */
export const DEFAULT_BRAND_COLOR = "#1F4E8C";
export const isHexColor = (x: unknown): x is string => typeof x === "string" && /^#[0-9A-Fa-f]{6}$/.test(x);

/** What the public office page (/o/…) needs to dress itself like the office's cards. */
export const officeLook = (c?: { brokerCardTheme?: unknown; brokerBrandColor?: unknown } | null): { theme: CardTheme; brandColor?: string } =>
  ({ theme: cardThemeOf(c?.brokerCardTheme), ...(isHexColor(c?.brokerBrandColor) ? { brandColor: c!.brokerBrandColor as string } : {}) });
/** Retired templates, shown in the closest one still offered, so cards saved with them keep a similar look. */
const RETIRED: Record<string, CardTheme> = {
  poster: "brand", bold: "brand", magazine: "inset", blueprint: "classic", marine: "classic", palm: "classic", rose: "classic",
  hijazi: "najdi", arch: "najdi", sadu: "najdi", asiri: "najdi",
};
export const cardThemeOf = (x: unknown): CardTheme =>
  CARD_THEMES.some((t) => t.id === x) ? (x as CardTheme) : typeof x === "string" && RETIRED[x] ? RETIRED[x] : "classic";

export interface Listing {
  deal: ListingDeal;
  category: string;
  city: string;
  district: string;
  /** Part of the city (شمال/جنوب/شرق/غرب/وسط); when unset it is derived from the district. */
  zone?: string;
  /** Class: أ / ب / ج. */
  grade?: string;
  /** Asking price in halalas: the total for a sale, the yearly rent for a lease. */
  price: number;
  areaSqm?: number;
  rooms?: number;
  baths?: number;
  /** Short highlights, one per line or comma separated. */
  features?: string;
  /** Google Maps link to the property, shown as a map icon (taken out of a pasted ad's text). */
  mapUrl?: string;
  contactPhone?: string;
  /** REGA advertising licence number (رقم ترخيص الإعلان), shown on every ad when set. */
  adLicense?: string;
  /** Brokerage commission (السعي) in percent of the price; DEFAULT_COMMISSION_PCT when unset. */
  commissionPct?: number;
  status: ListingStatus;
  /** Price before the last reduction (halalas); ads show it struck through while it is above `price`. */
  previousPrice?: number;
  /** When the price was last reduced (ms); restarts the stale clock. */
  repricedAt?: number;
  /** Final price in halalas once sold or rented. */
  closedPrice?: number;
  closedAt?: number;
  /** Small JPEG data URL of the property photo for the card; the full photo is in listingPhotos/{id}. */
  thumb?: string;
  /** Extra photos: ids of docs in listingPhotos (besides the cover, whose id is the listing id). */
  gallery?: string[];
  /** Mirrored to publicListings/{cid}_{id} for the public listing page. */
  published?: boolean;
  /** A phone-shot animated photo or 360° turn; its frames are in listingMedia/{id}. */
  media?: ListingMediaKind;
  /** Design of the public card and its share pictures; missing = classic. */
  cardTheme?: CardTheme;
  /** Management contract created from this rental after it closed. */
  contractId?: string;
  /** Managed unit this rental was listed for (suggested when its tenant leaves). */
  unitId?: string;
  /** Investor figures of a sale (income, expenses, occupancy, units): the «المستثمر» template and the page's summary. */
  invest?: InvestFigures;
  createdAt: number;
  createdBy: string;
  createdByName?: string;
}

/** Most extra photos a listing keeps besides its cover. */
export const GALLERY_MAX = 6;

/** publicListings/{cid}_{id}: what anyone with the link can see. No commission or staff data. */
export interface PublicListing {
  cid: string;
  listingId: string;
  deal: ListingDeal;
  category: string;
  city: string;
  district: string;
  /** Part of the city and class, shown on the public page. */
  zone?: string;
  grade?: string;
  price: number;
  previousPrice?: number;
  /** When the price was last cut (ms), while it is reduced: the client's page marks it «نزل السعر». */
  repricedAt?: number;
  areaSqm?: number;
  rooms?: number;
  baths?: number;
  features?: string;
  mapUrl?: string;
  contactPhone?: string;
  adLicense?: string;
  status: ListingStatus;
  companyName: string;
  companyLogo?: string;
  photoCount: number;
  /** Investor figures, on a sale only. */
  invest?: InvestFigures;
  /** Set when the page has an animated photo or 360° turn (publicListings/{key}/media/main). */
  media?: ListingMediaKind;
  cardTheme?: CardTheme;
  /** The office colour, for the «brand» template. */
  brandColor?: string;
  views: number;
  /** Taps on the card's WhatsApp and call buttons, and visitors' shares (see web/src/lib/cardStats.ts). */
  waTaps?: number;
  callTaps?: number;
  shares?: number;
  updatedAt: number;
}

/** "spin": frames taken while turning around (dragged to look around); "motion": a short live photo. */
export type ListingMediaKind = "spin" | "motion";
export const MEDIA_MAX_FRAMES = 36;

export const publicKey = (cid: string, id: string) => `${cid}_${id}`;

export type AdPlatform = "whatsapp" | "instagram" | "x";
export const X_LIMIT = 280;

const DEAL_LABEL: Record<ListingDeal, string> = { sale: "للبيع", rent: "للإيجار" };
export const dealLabel = (d: ListingDeal) => DEAL_LABEL[d];

/** "1,250,000" from halalas, whole riyals. */
export const riyalText = (h: number) => Math.round(h / 100).toLocaleString("en-US");

/** A hashtag from Arabic or Latin words: spaces become underscores, punctuation is dropped. */
export function hashtag(s: string): string {
  const t = s.trim().replace(/\s+/g, "_").replace(/[^\p{L}\p{N}_]/gu, "");
  return t ? `#${t}` : "";
}

function featureList(f?: string | string[]): string[] {
  return stripMapLinks(Array.isArray(f) ? f.join("\n") : typeof f === "string" ? f : "")
    .split(/[\n،,]+/)
    .map((x) => x.trim())
    .filter(Boolean)
    .slice(0, 6);
}

export function adTitle(l: Pick<Listing, "deal" | "category" | "district" | "city">): string {
  return `${DEAL_LABEL[l.deal]}: ${l.category} في ${l.district}، ${l.city}`;
}

function priceLine(l: Listing): string {
  return `${riyalText(l.price)} ريال${l.deal === "rent" ? " سنوياً" : ""}`;
}

/** True while the listing carries a price reduction worth announcing. */
export const isReduced = (l: Pick<Listing, "price" | "previousPrice">) => !!l.previousPrice && l.previousPrice > l.price;

/** «بدلاً من 1,200,000» for a reduced price; WhatsApp strikes the old price through. */
function wasLine(l: Listing, strike: boolean): string {
  if (!isReduced(l)) return "";
  const old = riyalText(l.previousPrice!);
  return `🔻 سعر مخفّض، بدلاً من ${strike ? `~${old}~` : old} ريال`;
}

function specs(l: Listing): string[] {
  const out: string[] = [];
  if (l.areaSqm) out.push(`${l.areaSqm} م²`);
  if (l.rooms) out.push(`${l.rooms} غرف`);
  if (l.baths) out.push(`${l.baths} دورات مياه`);
  return out;
}

export function adHashtags(l: Listing): string[] {
  const tags = [hashtag(`عقارات ${l.city}`), hashtag(`${l.category} ${DEAL_LABEL[l.deal]}`), hashtag(`${l.category} ${l.city}`), hashtag(`حي ${l.district.replace(/^حي\s+/, "")}`), "#عقار", "#السعودية"];
  return [...new Set(tags.filter(Boolean))];
}

/** Ready-to-post text for one platform. `company` signs the ad. */
/** "📍 شرق الرياض · فئة أ" for ads; empty when neither is known. */
export function placeLine(l: Listing, overrides?: ZoneOverrides): string {
  const z = zoneOf(l, overrides);
  const g = gradeOf(l, overrides);
  const parts = [z ? `${z} ${l.city}` : "", g ? `فئة ${g}` : ""].filter(Boolean);
  return parts.length ? parts.join(" · ") : "";
}

const MAP_LINE = "🗺️ الموقع على الخريطة: ";

/**
 * Drops the map link line from an ad. WhatsApp previews the first link in a
 * message, so when the listing or client page link follows (and that page has
 * its own map button), the map link would put Google Maps' picture on top.
 */
export function withoutMapLine(text: string): string {
  return text.split("\n").filter((line) => !line.startsWith(MAP_LINE)).join("\n");
}

export function adText(l: Listing, platform: AdPlatform, company?: string, overrides?: ZoneOverrides): string {
  const place = placeLine(l, overrides);
  const feats = featureList(l.features);
  const sp = specs(l);
  const licence = l.adLicense ? `رقم ترخيص الإعلان: ${l.adLicense}` : "";
  if (platform === "whatsapp") {
    return [
      `🏠 *${adTitle(l)}*`,
      place ? `📍 ${place}` : "",
      "",
      `💰 السعر: *${priceLine(l)}*`,
      wasLine(l, true),
      l.areaSqm ? `📐 المساحة: ${l.areaSqm} م²` : "",
      l.rooms || l.baths ? `🛏️ ${[l.rooms ? `${l.rooms} غرف` : "", l.baths ? `${l.baths} دورات مياه` : ""].filter(Boolean).join(" · ")}` : "",
      ...feats.map((f) => `✅ ${f}`),
      l.mapUrl ? `${MAP_LINE}${l.mapUrl}` : "",
      "",
      l.contactPhone ? `📞 للتواصل: ${l.contactPhone}` : "",
      company ? `🏢 ${company}` : "",
      licence,
    ]
      .filter((x, i, a) => x !== "" || (a[i - 1] !== "" && i > 0))
      .join("\n")
      .trim();
  }
  if (platform === "instagram") {
    return [
      `🏠 ${adTitle(l)}`,
      place ? `📍 ${place}` : "",
      "",
      `💰 ${priceLine(l)}`,
      wasLine(l, false),
      sp.length ? `📐 ${sp.join(" · ")}` : "",
      ...feats.map((f) => `▫️ ${f}`),
      "",
      l.contactPhone ? `📞 ${l.contactPhone}` : "",
      company ? `🏢 ${company}` : "",
      licence,
      "",
      adHashtags(l).join(" "),
    ]
      .filter((x, i, a) => x !== "" || (a[i - 1] !== "" && i > 0))
      .join("\n")
      .trim();
  }
  // X: one short post within the character limit; hashtags are dropped first, then features.
  const head = `🏠 ${adTitle(l)}${place ? `\n📍 ${place}` : ""}`;
  const body = [`💰 ${priceLine(l)}`, wasLine(l, false), sp.length ? sp.join(" | ") : "", l.contactPhone ? `📞 ${l.contactPhone}` : "", licence].filter(Boolean);
  const tags = adHashtags(l).slice(0, 3).join(" ");
  const feat = feats.slice(0, 2).join("، ");
  for (const parts of [[head, ...body, feat, tags], [head, ...body, tags], [head, ...body]]) {
    const t = parts.filter(Boolean).join("\n");
    if ([...t].length <= X_LIMIT) return t;
  }
  return [...[head, ...body].join("\n")].slice(0, X_LIMIT).join("");
}

/** Share links that open each app with the text filled in (the user picks the group or channel). */
export function shareUrl(platform: "whatsapp" | "x", text: string): string {
  return platform === "whatsapp" ? `https://wa.me/?text=${encodeURIComponent(text)}` : `https://x.com/intent/post?text=${encodeURIComponent(text)}`;
}

export interface DistrictTally {
  district: string;
  city: string;
  deals: number;
  /** Sum of closed prices, halalas. */
  value: number;
  /** Average price per m² for sales with an area, halalas; null when none. */
  perSqm: number | null;
}

/** Closed deals grouped by district, most deals first (ties: higher value first). */
export function districtTally(listings: Listing[], deal?: ListingDeal): DistrictTally[] {
  const map = new Map<string, DistrictTally & { sqmSum: number; sqmPrice: number }>();
  for (const l of listings) {
    if (l.status !== "closed" || (deal && l.deal !== deal)) continue;
    const key = `${l.city}|${l.district}`;
    const t = map.get(key) || { district: l.district, city: l.city, deals: 0, value: 0, perSqm: null, sqmSum: 0, sqmPrice: 0 };
    const price = l.closedPrice ?? l.price;
    t.deals += 1;
    t.value += price;
    if (l.deal === "sale" && l.areaSqm) {
      t.sqmSum += l.areaSqm;
      t.sqmPrice += price;
    }
    map.set(key, t);
  }
  return [...map.values()]
    .map(({ sqmSum, sqmPrice, ...t }) => ({ ...t, perSqm: sqmSum ? Math.round(sqmPrice / sqmSum) : null }))
    .sort((a, b) => b.deals - a.deals || b.value - a.value);
}

/* ───────── Market analysis (AI estimate) ───────── */

export interface MarketRange {
  low: number;
  typical: number;
  high: number;
}

/** What the analysis returns; amounts in whole riyals. */
export interface MarketReport {
  city: string;
  district: string;
  category: string;
  deal: ListingDeal;
  summary: string;
  /** Sale: riyals per m². Rent: yearly rent in riyals for a typical unit. */
  priceUnit: "sqm" | "annual";
  range: MarketRange | null;
  trend: "up" | "flat" | "down" | "unknown";
  trendNote: string;
  topDistricts: { name: string; note: string }[];
  tips: string[];
  confidence: "low" | "medium" | "high";
  sources: { title: string; url: string }[];
  createdAt: number;
}

/** Cache key for one question, so the same area is not researched twice in a week. */
export function marketKey(q: { city: string; district: string; category: string; deal: ListingDeal }): string {
  const n = (s: string) => s.trim().replace(/\s+/g, " ").replace(/^حي\s+/, "");
  return [q.deal, n(q.city), n(q.district) || "*", n(q.category)].join("|");
}

/* ───────── Leads (interested buyers and tenants) ───────── */

/**
 * Where a client is in the deal: new → contacted → viewing → negotiating, then closed (won) or
 * lost. Older records only use new / contacted / closed.
 */
export type LeadStatus = "new" | "contacted" | "viewing" | "negotiating" | "closed" | "lost";
export const LEAD_STAGES: LeadStatus[] = ["new", "contacted", "viewing", "negotiating", "closed", "lost"];
/** Stages of a client still looking, in order. */
export const OPEN_STAGES: LeadStatus[] = ["new", "contacted", "viewing", "negotiating"];
export const isOpenLead = (s: LeadStatus) => s !== "closed" && s !== "lost";
/** Moves an open client forward to `to`, never back; a closed or lost client keeps its stage. */
export const advanceStage = (cur: LeadStatus, to: LeadStatus): LeadStatus =>
  !isOpenLead(cur) ? cur : OPEN_STAGES.indexOf(to) > OPEN_STAGES.indexOf(cur) || !isOpenLead(to) ? to : cur;
/** Ready reasons for a lost client. */
export const LOST_REASONS = ["اشترى أو استأجر من غيرنا", "الميزانية لا تكفي", "توقف عن البحث", "لا يرد على الاتصال"] as const;

export interface Lead {
  name: string;
  phone: string;
  deal: ListingDeal;
  city: string;
  /** Empty = any type. */
  categories: string[];
  /** Wanted districts; empty = anywhere in the city. */
  districts: string[];
  /** Wanted parts of the city (شمال، شرق…); empty = any. */
  zones?: string[];
  /** Wanted class (أ/ب/ج); unset = any. */
  grade?: string;
  /** Budget in halalas (sale: total, rent: yearly); 0 = no bound. */
  budgetMin: number;
  budgetMax: number;
  notes?: string;
  status: LeadStatus;
  /** Why the client was lost (status "lost"). */
  lostReason?: string;
  /** Last time the broker reached the client (a sent offer or a logged call), ms. */
  contactedAt?: number;
  createdAt: number;
  createdBy: string;
  /** "office": sent by a visitor from the public office page («أبحث عن عقار»). */
  source?: "office";
  /** Ids of the broker's own lists (leadLists) the client is in. */
  lists?: string[];
  /** The client's own page (/c/{token}): fitting listings that update themselves. */
  linkToken?: string;
  /** listingId → time of the price cut the client was told about (see core/pricedrop.ts). */
  priceTold?: Record<string, number>;
}

/* ───────── Client lists (قوائم العملاء) ───────── */

export const LIST_COLORS = ["brand", "gold", "rose", "violet", "sky", "green", "slate"] as const;
export type LeadListColor = (typeof LIST_COLORS)[number];
/** companies/{cid}/leadLists/{id}: a group the broker sorts clients into (مميزون، مستثمرون…). */
export interface LeadList {
  name: string;
  color: LeadListColor;
  createdAt: number;
}
export const MAX_LISTS = 20;

export type LeadSort = "recent" | "contact" | "budget" | "viewing" | "name";
export const LEAD_SORTS: { key: LeadSort; label: string }[] = [
  { key: "recent", label: "الأحدث إضافة" },
  { key: "contact", label: "الأقدم تواصلاً" },
  { key: "viewing", label: "أقرب معاينة" },
  { key: "budget", label: "الأعلى ميزانية" },
  { key: "name", label: "الاسم" },
];

/** Orders clients for the list; `nextViewing` gives a client's next booked viewing (ms), if any. */
export function sortLeads<T extends Pick<Lead, "name" | "createdAt" | "contactedAt" | "budgetMax" | "budgetMin"> & { id: string }>(rows: T[], by: LeadSort, nextViewing?: (id: string) => number | undefined): T[] {
  const r = [...rows];
  const budget = (x: T) => x.budgetMax || x.budgetMin || 0;
  if (by === "recent") r.sort((a, b) => b.createdAt - a.createdAt);
  else if (by === "contact") r.sort((a, b) => (a.contactedAt ?? a.createdAt) - (b.contactedAt ?? b.createdAt));
  else if (by === "budget") r.sort((a, b) => budget(b) - budget(a));
  else if (by === "name") r.sort((a, b) => a.name.localeCompare(b.name, "ar"));
  else if (by === "viewing") {
    const at = (x: T) => nextViewing?.(x.id) ?? Infinity;
    r.sort((a, b) => at(a) - at(b) || b.createdAt - a.createdAt);
  }
  return r;
}

/** A visitor's request from the office page that nobody has answered yet. */
export const isOfficeRequest = (l: Pick<Lead, "source" | "status">) => l.source === "office" && l.status === "new";

/** Public office page name: Latin letters, digits and dashes (homen1.web.app/o/alnakheel). */
export const isOfficeSlug = (s: string) => /^[a-z0-9][a-z0-9-]{2,29}$/.test(s) && !s.endsWith("-");
/** Office page names that would clash with app routes or look official. */
export const RESERVED_SLUGS = ["admin", "app", "api", "login", "signup", "homen", "support", "help", "o", "l"];

/** How far above the budget a listing may be priced and still be suggested (negotiation room). */
export const BUDGET_STRETCH = 0.1;

const norm = (s: string) => s.trim().replace(/^حي\s+/, "").replace(/\s+/g, " ");

/** Splits "النرجس، الملقا, حي العارض" into clean district names. */
export function parseDistricts(s: string): string[] {
  return [...new Set(s.split(/[\n،,]+/).map(norm).filter(Boolean))];
}

/** Whether an active listing fits what a lead is looking for. */
export function matchesLead(l: Listing, lead: Lead, overrides?: ZoneOverrides): boolean {
  if (l.status !== "active" || !isOpenLead(lead.status)) return false;
  if (l.deal !== lead.deal || norm(l.city) !== norm(lead.city)) return false;
  if (lead.categories.length && !lead.categories.includes(l.category)) return false;
  if (lead.districts.length && !lead.districts.map(norm).includes(norm(l.district))) return false;
  if (lead.zones?.length) { const z = zoneOf(l, overrides); if (!z || !lead.zones.includes(z)) return false; }
  if (lead.grade && gradeOf(l, overrides) !== lead.grade) return false;
  if (lead.budgetMax > 0 && l.price > lead.budgetMax * (1 + BUDGET_STRETCH)) return false;
  if (lead.budgetMin > 0 && l.price < lead.budgetMin) return false;
  return true;
}

/** A short personal message to send one listing to one lead, followed by the WhatsApp ad. */
export function leadMessage(l: Listing, lead: Pick<Lead, "name">, company?: string, overrides?: ZoneOverrides): string {
  const first = lead.name.trim().split(/\s+/)[0] || "";
  return `السلام عليكم ${first}،\nعندنا عرض يناسب طلبك:\n\n${adText(l, "whatsapp", company, overrides)}`;
}

/** Days a new client request keeps alerting about listings it suits (web: «طلبات تطابق عروضك»). */
export const NEW_REQUEST_DAYS = 14;

/** Answer to any client request with up to 3 fitting listings: a page request gets the office-page thanks, others a plain greeting. */
export function requestReply(lead: Pick<Lead, "name" | "deal" | "city" | "categories" | "source">, matches: { l: Listing; link?: string }[], company?: string): string {
  if (lead.source === "office" || !matches.length) return officeReply(lead, matches, company);
  const first = lead.name.trim().split(/\s+/)[0] || "";
  const lines = matches.slice(0, 3).map(({ l, link }) => `• ${l.category} في ${l.district} · ${(l.price / 100).toLocaleString("en-US")} ريال${l.deal === "rent" ? " سنوياً" : ""}${link ? `\n${link}` : ""}`);
  return `السلام عليكم ${first}،\nعندنا ${matches.length > 1 ? "عروض تناسب" : "عرض يناسب"} طلبك:\n\n${lines.join("\n\n")}\n\nأي واحد يناسبك نرتب لك معاينة؟`;
}

/** First answer to a request from the office page: thanks, then up to 3 fitting listings (with links) or a promise to send. */
export function officeReply(lead: Pick<Lead, "name" | "deal" | "city" | "categories">, matches: { l: Listing; link?: string }[], company?: string): string {
  const first = lead.name.trim().split(/\s+/)[0] || "";
  const head = `السلام عليكم ${first}،\nشكراً لطلبك من صفحة ${company || "مكتبنا"}.`;
  if (!matches.length) {
    return `${head}\nنبحث لك الآن عن ${lead.categories[0] ?? "عقار"} ${dealLabel(lead.deal)} في ${lead.city}، ونرسل لك ما يناسبك فور توفره.`;
  }
  const lines = matches.slice(0, 3).map(({ l, link }) => `• ${l.category} في ${l.district} · ${(l.price / 100).toLocaleString("en-US")} ريال${l.deal === "rent" ? " سنوياً" : ""}${link ? `\n${link}` : ""}`);
  return `${head}\nهذه عروض تناسب ما تبحث عنه:\n\n${lines.join("\n\n")}\n\nأي واحد يناسبك نرتب لك معاينة؟`;
}

/** WhatsApp link to a lead's own number with the message ready. */
export function leadWhatsAppUrl(phone: string, text: string): string {
  return `https://wa.me/${phone.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;
}

/* ───────── One message to a whole list ───────── */

/** Written in a group message, replaced by each client's first name. */
export const NAME_TOKEN = "{الاسم}";

/** The group message for one client: {الاسم} → first name, no stray space before punctuation. */
export function personalize(text: string, lead: Pick<Lead, "name">): string {
  const first = lead.name.trim().split(/\s+/)[0] || "";
  return text.split(NAME_TOKEN).join(first).replace(/[ \t]+([،,.!؟])/g, "$1").replace(/^[ \t]+/gm, "").trim();
}

/** Opening lines offered for a group message. */
export function broadcastTemplate(company?: string): string {
  return `السلام عليكم ${NAME_TOKEN}،${company ? ` معك ${company}.` : ""}\n`;
}

/* ───────── Follow-up ───────── */

export const FOLLOW_UP_DAYS = 7;
const DAY = 86_400_000;

/** Whole days since the client was last contacted (or added, if never). */
export const daysSinceContact = (lead: Pick<Lead, "contactedAt" | "createdAt">, now: number) =>
  Math.max(0, Math.floor((now - (lead.contactedAt ?? lead.createdAt)) / DAY));

/** An open client not reached for FOLLOW_UP_DAYS or more. */
export const needsFollowUp = (lead: Pick<Lead, "status" | "contactedAt" | "createdAt">, now: number) =>
  isOpenLead(lead.status) && daysSinceContact(lead, now) >= FOLLOW_UP_DAYS;

/** A short check-in message: is the client still looking? */
export function followUpMessage(lead: Pick<Lead, "name" | "deal" | "categories" | "districts" | "city">, company?: string): string {
  const first = lead.name.trim().split(/\s+/)[0] || "";
  const what = lead.categories.length ? lead.categories.join(" أو ") : "عقار";
  const where = lead.districts.length ? `في ${lead.districts.join("، ")}` : `في ${lead.city}`;
  return `السلام عليكم ${first}،${company ? ` معك ${company}.` : ""}\nهل ما زلت تبحث عن ${what} ${dealLabel(lead.deal)} ${where}؟ أخبرنا إن تغيّر شيء في طلبك لنرسل لك الأنسب.`;
}

/* ───────── Viewings (معاينات) ───────── */

export type ViewingStatus = "scheduled" | "done" | "noshow" | "cancelled";
/** The client's reaction after a viewing that took place. */
export type ViewingOutcome = "interested" | "thinking" | "not";

export interface Viewing {
  leadId: string;
  leadName: string;
  leadPhone: string;
  listingId: string;
  /** adTitle of the listing when booked, so the viewing reads well if the listing changes. */
  listingTitle: string;
  /** Appointment time, ms. */
  at: number;
  status: ViewingStatus;
  outcome?: ViewingOutcome;
  notes?: string;
  /** When the reminder was last sent on WhatsApp, ms. */
  remindedAt?: number;
  createdAt: number;
  createdBy: string;
  createdByName?: string;
}

const RIYADH = 3 * 3_600_000;
/** YYYY-MM-DD of a moment in Riyadh. */
export const riyadhDay = (ms: number) => new Date(ms + RIYADH).toISOString().slice(0, 10);
/** Builds a moment from a Riyadh date (YYYY-MM-DD) and time (HH:MM). */
export const riyadhTime = (day: string, time: string) => Date.parse(`${day}T${time}:00+03:00`);

const WEEKDAYS = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
const MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];

/** "5:30 م" in Riyadh time. */
export function timeText(ms: number): string {
  const d = new Date(ms + RIYADH);
  const h = d.getUTCHours(), m = d.getUTCMinutes();
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "ص" : "م"}`;
}

/** "الأحد 14 ديسمبر" in Riyadh, or اليوم / غداً relative to `now`. */
export function dayText(ms: number, now?: number): string {
  const day = riyadhDay(ms);
  if (now !== undefined) {
    if (day === riyadhDay(now)) return "اليوم";
    if (day === riyadhDay(now + 86_400_000)) return "غداً";
    if (day === riyadhDay(now - 86_400_000)) return "أمس";
  }
  const d = new Date(ms + RIYADH);
  return `${WEEKDAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

/** WhatsApp text confirming a booked viewing. */
export function viewingMessage(v: Pick<Viewing, "leadName" | "listingTitle" | "at">, company?: string, link?: string): string {
  const first = v.leadName.trim().split(/\s+/)[0] || "";
  return [
    `السلام عليكم ${first}،${company ? ` معك ${company}.` : ""}`,
    `نؤكد موعد معاينة ${v.listingTitle}`,
    `📅 ${dayText(v.at)} الساعة ${timeText(v.at)}`,
    ...(link ? [`التفاصيل والصور: ${link}`] : []),
    "إن احتجت تغيير الموعد أخبرنا.",
  ].join("\n");
}

/** WhatsApp reminder on the day of (or the day before) a viewing. */
export function viewingReminder(v: Pick<Viewing, "leadName" | "listingTitle" | "at">, now: number, company?: string): string {
  const first = v.leadName.trim().split(/\s+/)[0] || "";
  const when = dayText(v.at, now);
  return `السلام عليكم ${first}،${company ? ` معك ${company}.` : ""}\nتذكير بموعد معاينة ${v.listingTitle} ${when === "اليوم" || when === "غداً" ? when : `يوم ${when}`} الساعة ${timeText(v.at)}. بانتظارك.`;
}

export interface ViewingGroups<T> {
  /** Booked for today (Riyadh), by time. */
  today: T[];
  /** Booked for a later day, soonest first. */
  upcoming: T[];
  /** Booked for an earlier day and never marked: the broker should record what happened. */
  pending: T[];
  /** Done, no-show or cancelled, latest first. */
  past: T[];
}

export function groupViewings<T extends Pick<Viewing, "at" | "status">>(rows: T[], now: number): ViewingGroups<T> {
  const today = riyadhDay(now);
  const g: ViewingGroups<T> = { today: [], upcoming: [], pending: [], past: [] };
  for (const v of rows) {
    if (v.status !== "scheduled") g.past.push(v);
    else {
      const d = riyadhDay(v.at);
      (d === today ? g.today : d > today ? g.upcoming : g.pending).push(v);
    }
  }
  const asc = (a: T, b: T) => a.at - b.at;
  g.today.sort(asc); g.upcoming.sort(asc); g.pending.sort(asc);
  g.past.sort((a, b) => b.at - a.at);
  return g;
}

/** The stage a client moves to after a viewing is recorded. */
export function stageAfterViewing(cur: LeadStatus, status: ViewingStatus, outcome?: ViewingOutcome): LeadStatus {
  if (status === "done" && outcome === "interested") return advanceStage(cur, "negotiating");
  return cur;
}

/* ───────── Commission (السعي) ───────── */

/** Default commission percent: 2.5% of a sale (the regulated cap), 5% of a year's rent. */
export const COMMISSION_DEFAULTS: Record<ListingDeal, number> = { sale: 2.5, rent: 5 };

export const commissionPctOf = (l: Pick<Listing, "deal" | "commissionPct">) => l.commissionPct ?? COMMISSION_DEFAULTS[l.deal];

/** Commission in halalas: on the closed price once closed, else on the asking price. */
export function commissionOf(l: Pick<Listing, "deal" | "price" | "closedPrice" | "commissionPct">): number {
  return Math.round(((l.closedPrice ?? l.price) * commissionPctOf(l)) / 100);
}

const riyadhMonth = (ms: number) => new Date(ms + 3 * 3_600_000).toISOString().slice(0, 7);

export interface CommissionSummary {
  /** Earned this month / this year (closed deals), halalas. */
  month: number;
  year: number;
  /** Expected from listings still on offer, halalas. */
  pipeline: number;
  /** Deals closed this year. */
  deals: number;
  /** Last six months, oldest first: [YYYY-MM, halalas]. */
  byMonth: [string, number][];
}

export function commissionSummary(listings: Listing[], now: number): CommissionSummary {
  const ym = riyadhMonth(now);
  const [y, m] = ym.split("-").map(Number);
  const months = Array.from({ length: 6 }, (_, i) => new Date(Date.UTC(y, m - 1 - (5 - i), 1)).toISOString().slice(0, 7));
  const by = new Map(months.map((k) => [k, 0]));
  let month = 0, year = 0, pipeline = 0, deals = 0;
  for (const l of listings) {
    const c = commissionOf(l);
    if (l.status === "active") { pipeline += c; continue; }
    if (!l.closedAt) continue;
    const k = riyadhMonth(l.closedAt);
    if (k === ym) month += c;
    if (k.slice(0, 4) === ym.slice(0, 4)) { year += c; deals++; }
    if (by.has(k)) by.set(k, by.get(k)! + c);
  }
  return { month, year, pipeline, deals, byMonth: [...by] };
}

export interface BrokerCommission extends Omit<CommissionSummary, "byMonth"> {
  uid: string;
  name: string;
}

/** Per broker (whoever added the listing), highest earners this year first. */
export function commissionByBroker(listings: Listing[], now: number): BrokerCommission[] {
  const groups = new Map<string, Listing[]>();
  for (const l of listings) groups.set(l.createdBy, [...(groups.get(l.createdBy) ?? []), l]);
  return [...groups].map(([uid, ls]) => {
    const { byMonth: _, ...s } = commissionSummary(ls, now);
    return { uid, name: ls.find((l) => l.createdByName)?.createdByName ?? "", ...s };
  }).sort((a, b) => b.year - a.year || b.pipeline - a.pipeline);
}

/* ───────── Broker insights ───────── */

export interface BrokerStats {
  /** Listings on offer now, and their asking total (halalas). */
  active: number;
  activeValue: number;
  activeByDeal: Record<ListingDeal, number>;
  /** Active listings on offer for STALE_DAYS (by deal) or more. */
  stale: number;
  /** Per month of `months` (YYYY-MM, Riyadh): deals closed and their value (halalas). */
  dealsByMonth: number[];
  valueByMonth: number[];
  /** Deals closed inside the window, their value, and the mean days from listing to close. */
  deals: number;
  dealsValue: number;
  avgDaysToClose: number | null;
  /** Districts with the most deals in the window, then the most active listings. */
  topDistricts: { district: string; deals: number; active: number }[];
  /** Leads by status, plus how many are due a follow-up. */
  leads: Record<LeadStatus, number>;
  followUp: number;
}

export function brokerStats(listings: Listing[], leads: Lead[], months: string[], now: number, staleDays: Record<ListingDeal, number> = STALE_DAYS): BrokerStats {
  const idx = new Map(months.map((m, i) => [m, i]));
  const dealsByMonth = months.map(() => 0);
  const valueByMonth = months.map(() => 0);
  const activeByDeal: Record<ListingDeal, number> = { sale: 0, rent: 0 };
  const districts = new Map<string, { deals: number; active: number }>();
  const tally = (d: string) => { const k = d.trim() || "—"; if (!districts.has(k)) districts.set(k, { deals: 0, active: 0 }); return districts.get(k)!; };
  let active = 0, activeValue = 0, days = 0, timed = 0, stale = 0;
  for (const l of listings) {
    if (l.status === "active") {
      active++;
      activeValue += l.price;
      activeByDeal[l.deal]++;
      if (isStale(l, now, staleDays)) stale++;
      tally(l.district).active++;
      continue;
    }
    if (!l.closedAt) continue;
    const i = idx.get(riyadhMonth(l.closedAt));
    if (i === undefined) continue;
    dealsByMonth[i]++;
    valueByMonth[i] += l.closedPrice ?? l.price;
    tally(l.district).deals++;
    if (l.createdAt && l.closedAt >= l.createdAt) { days += (l.closedAt - l.createdAt) / DAY; timed++; }
  }
  const counts: Record<LeadStatus, number> = { new: 0, contacted: 0, viewing: 0, negotiating: 0, closed: 0, lost: 0 };
  let followUp = 0;
  for (const lead of leads) {
    if (lead.status in counts) counts[lead.status]++;
    if (needsFollowUp(lead, now)) followUp++;
  }
  return {
    active,
    activeValue,
    activeByDeal,
    stale,
    dealsByMonth,
    valueByMonth,
    deals: dealsByMonth.reduce((a, b) => a + b, 0),
    dealsValue: valueByMonth.reduce((a, b) => a + b, 0),
    avgDaysToClose: timed ? Math.round(days / timed) : null,
    topDistricts: [...districts]
      .map(([district, v]) => ({ district, ...v }))
      .sort((a, b) => b.deals - a.deals || b.active - a.active)
      .slice(0, 5),
    leads: counts,
    followUp,
  };
}

/* ───────── Days on market ───────── */

/** An active listing older than this (days, by deal) is flagged so the broker reviews its price or withdraws it. */
export const STALE_DAYS: Record<ListingDeal, number> = { sale: 60, rent: 30 };

/** Whole days a listing has been (or was, until closing) on offer. */
export const daysOnMarket = (l: Pick<Listing, "status" | "createdAt" | "closedAt">, now: number) =>
  Math.max(0, Math.floor(((l.status === "closed" && l.closedAt ? l.closedAt : now) - l.createdAt) / DAY));

/** The company's thresholds when set and sensible, else the defaults. */
export function staleDaysOf(company?: { brokerStaleDays?: { sale: number; rent: number } } | null): Record<ListingDeal, number> {
  const c = company?.brokerStaleDays;
  const ok = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 7 && (n as number) <= 365;
  return { sale: ok(c?.sale) ? c!.sale : STALE_DAYS.sale, rent: ok(c?.rent) ? c!.rent : STALE_DAYS.rent };
}

/** Active and untouched for the deal's threshold; a price reduction restarts the count. */
export const isStale = (l: Pick<Listing, "deal" | "status" | "createdAt" | "closedAt" | "repricedAt">, now: number, days: Record<ListingDeal, number> = STALE_DAYS) =>
  l.status === "active" && Math.floor((now - (l.repricedAt ?? l.createdAt)) / DAY) >= days[l.deal];

/** Arabic day count: «يوم»، «يومان»، «3 أيام»، «15 يوماً». */
export const daysText = (n: number) => (n === 1 ? "يوم واحد" : n === 2 ? "يومان" : n >= 3 && n <= 10 ? `${n} أيام` : `${n} يوماً`);

/* ───────── Price vs. market ───────── */

/** A market analysis older than this is not used for the comparison. */
export const MARKET_MAX_AGE_DAYS = 180;
/** Within this share of the typical price counts as "in the market". */
export const MARKET_FAIR_PCT = 10;

export interface MarketPosition {
  /** Where the comparison comes from: an AI market analysis, or the company's own closed deals. */
  source: "market" | "deals";
  /** Compared value and typical value, whole riyals (per m² for sales with an area, else per year / total). */
  value: number;
  typical: number;
  low?: number;
  high?: number;
  perSqm: boolean;
  /** Percent above (+) or below (−) the typical price, rounded. */
  diffPct: number;
  level: "high" | "fair" | "low";
  /** Number of own deals compared, for source "deals". */
  deals?: number;
  /** Analysis date (ms) for source "market". */
  at?: number;
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

function position(value: number, typical: number, base: Omit<MarketPosition, "value" | "typical" | "diffPct" | "level">): MarketPosition | null {
  if (!(value > 0) || !(typical > 0)) return null;
  const diffPct = Math.round(((value - typical) / typical) * 100);
  const above = diffPct > MARKET_FAIR_PCT || (base.high !== undefined && value > base.high);
  const below = diffPct < -MARKET_FAIR_PCT || (base.low !== undefined && value < base.low);
  return { ...base, value: Math.round(value), typical: Math.round(typical), diffPct, level: above ? "high" : below ? "low" : "fair" };
}

/**
 * How an active listing's asking price compares with its district: first a recent market analysis
 * for the same deal, city, district and type; otherwise the median of at least two of the
 * company's closed deals there. Sales are compared per m² when the listing has an area.
 */
export function marketPosition(
  l: Pick<Listing, "deal" | "city" | "district" | "category" | "price" | "areaSqm">,
  reports: Pick<MarketReport, "city" | "district" | "category" | "deal" | "priceUnit" | "range" | "createdAt">[],
  closed: Pick<Listing, "deal" | "city" | "district" | "category" | "price" | "closedPrice" | "areaSqm" | "status">[],
  now: number,
): MarketPosition | null {
  const key = marketKey(l);
  const report = reports
    .filter((r) => r.range && marketKey(r) === key && now - r.createdAt <= MARKET_MAX_AGE_DAYS * 86_400_000)
    .sort((a, b) => b.createdAt - a.createdAt)[0];
  const riyals = l.price / 100;
  if (report?.range) {
    const perSqm = report.priceUnit === "sqm";
    const value = perSqm ? (l.areaSqm ? riyals / l.areaSqm : 0) : riyals;
    const p = position(value, report.range.typical, { source: "market", perSqm, low: report.range.low, high: report.range.high, at: report.createdAt });
    if (p) return p;
  }
  const same = closed.filter((c) => c.status === "closed" && marketKey(c) === key);
  const bySqm = l.deal === "sale" && !!l.areaSqm;
  const vals = same
    .map((c) => (c.closedPrice ?? c.price) / 100 / (bySqm ? c.areaSqm || 0 : 1))
    .filter((v) => Number.isFinite(v) && v > 0);
  if (vals.length < 2) return null;
  return position(bySqm ? riyals / l.areaSqm! : riyals, median(vals), { source: "deals", perSqm: bySqm, deals: vals.length });
}
