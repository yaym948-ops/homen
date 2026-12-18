import { findAds, parseAdText, type ParsedAd } from "./adparse";
import { stripMapLinks } from "./maplink";
import { dealLabel, type Lead, type Listing, type ListingDeal } from "./broker";
import { gradeOf, zoneOf, type ZoneOverrides } from "./zones";

/**
 * Market ads: offers by other advertisers that the broker brings in from listing sites by hand
 * (pasted text, or the browser button on a page they are viewing) or from an AI web search. They
 * are kept apart from the office's own listings: used for matching clients and contacting the
 * advertiser, never published on the office page.
 */

export const AD_SOURCES = ["aqar", "haraj", "deal", "bayut", "wasalt", "whatsapp", "other"] as const;
export type AdSource = (typeof AD_SOURCES)[number];
export const SOURCE_LABEL: Record<AdSource, string> = {
  aqar: "عقار", haraj: "حراج", deal: "ديل", bayut: "بيوت", wasalt: "وصلت", whatsapp: "واتساب", other: "أخرى",
};

export type MarketAdStatus = "new" | "contacted" | "dismissed";
/** How the ad came in. */
export type MarketAdVia = "paste" | "clip" | "ai";

export interface MarketAd extends ParsedAd {
  /** The ad text as found (trimmed, at most MAX_TEXT). */
  text: string;
  url?: string;
  source: AdSource;
  via: MarketAdVia;
  status: MarketAdStatus;
  /** Dedupe key: same ad pasted twice or found on two sites. */
  key: string;
  createdAt: number;
  createdBy: string;
}

export const MAX_TEXT = 1500;

/** Site of an ad from its link, else from the words in the text. */
export function sourceOf(url?: string, text = ""): AdSource {
  let host = "";
  try { host = url ? new URL(url).hostname.toLowerCase() : ""; } catch { host = ""; }
  if (host) {
    if (/(^|\.)aqar\.fm$|(^|\.)sa\.aqar/.test(host)) return "aqar";
    if (/haraj/.test(host)) return "haraj";
    if (/(^|\.)deal\.(sa|app|com\.sa)$|dealapp/.test(host)) return "deal";
    if (/bayut/.test(host)) return "bayut";
    if (/wasalt/.test(host)) return "wasalt";
    if (/wa\.me|whatsapp/.test(host)) return "whatsapp";
    return "other";
  }
  if (/حراج/.test(text)) return "haraj";
  if (/تطبيق عقار|aqar\.fm/i.test(text)) return "aqar";
  if (/بيوت|bayut/i.test(text)) return "bayut";
  if (/وصلت|wasalt/i.test(text)) return "wasalt";
  return "other";
}

/** Strips tracking bits so the same page gives the same link. */
export function cleanUrl(url?: string): string | undefined {
  if (!url) return undefined;
  try {
    const u = new URL(url.trim());
    if (u.protocol !== "https:" && u.protocol !== "http:") return undefined;
    for (const k of [...u.searchParams.keys()]) if (/^(utm_|fbclid|gclid|ref|source|share)/i.test(k)) u.searchParams.delete(k);
    u.hash = "";
    return u.toString().slice(0, 400);
  } catch {
    return undefined;
  }
}

const words = (s?: string) => (s ?? "").replace(/^حي\s+/, "").replace(/\s+/g, "");

/** Same advertiser, place, type and price → same ad, whatever site or wording it came from. */
export function adKey(a: ParsedAd & { url?: string; text?: string }): string {
  const u = cleanUrl(a.url);
  const body = [a.deal ?? "", a.category ?? "", words(a.city), words(a.district), a.price ?? "", a.areaSqm ?? ""].join("|");
  if (a.contactPhone && (a.price || a.district)) return `p:${a.contactPhone}|${body}`;
  if (u) return `u:${u}`;
  if (a.price && a.district) return `b:${body}`;
  return `t:${(a.text ?? "").replace(/\s+/g, " ").trim().slice(0, 200)}`;
}

export interface MarketFound { ad: Omit<MarketAd, "status" | "createdAt" | "createdBy" | "via">; duplicate: boolean }

/** Ads in pasted text (one or many), with their site and whether they are already saved or repeated. */
export function findMarketAds(input: string, known: Iterable<string> = [], url?: string): MarketFound[] {
  const seen = new Set(known);
  let found = findAds(input);
  // Ads copied from sites are often separated by one blank line only: split finer when each part is an ad.
  if (found.length <= 1) {
    const parts = input.replace(/\r\n?/g, "\n").split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean);
    const finer = parts.flatMap((x) => findAds(x));
    if (parts.length >= 2 && finer.length >= 2 && finer.length === parts.length) found = finer;
  }
  // A single page clipped by the browser button may not look like a classic ad; still take it whole.
  const list = found.length ? found.map((f) => ({ text: f.text, parsed: f.parsed })) : input.trim() ? [{ text: input.trim(), parsed: parseAdText(input) }] : [];
  return list.map(({ text, parsed }) => {
    // The ad's own link, not a Google Maps link inside it (that one becomes the map icon).
    const u = cleanUrl(url ?? stripMapLinks(text).match(/https?:\/\/\S+/)?.[0]);
    const ad = { ...stripUndefined(parsed), text: text.trim().slice(0, MAX_TEXT), ...(u ? { url: u } : {}), source: sourceOf(u, text), key: "" };
    ad.key = adKey(ad);
    const duplicate = seen.has(ad.key);
    seen.add(ad.key);
    return { ad, duplicate };
  });
}

function stripUndefined<T extends object>(o: T): T {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== "")) as T;
}

/** A market ad seen as a listing, for matching clients (needs a deal, type, city and price). */
export function marketAsListing(a: Pick<MarketAd, "deal" | "category" | "city" | "district" | "zone" | "grade" | "price" | "areaSqm" | "status">): Listing | null {
  if (!a.deal || !a.category || !a.city || !a.price || a.status === "dismissed") return null;
  return { deal: a.deal as ListingDeal, category: a.category, city: a.city, district: a.district ?? "", zone: a.zone, grade: a.grade, price: a.price, areaSqm: a.areaSqm, status: "active", createdAt: 0, createdBy: "" } as Listing;
}

/** Bookmarklet: sends the selected text (or the page's main text) and the link to the market tab. */
export function clipBookmarklet(appOrigin: string): string {
  const js =
    "(function(){var s=String(window.getSelection()||'').trim();" +
    "if(!s){var m=document.querySelector('main,article,[role=main]')||document.body;s=(m.innerText||'').trim();}" +
    "s=s.replace(/\\n{3,}/g,'\\n\\n').slice(0,3000);" +
    `window.open('${appOrigin}/broker?tab=market#clip='+encodeURIComponent(JSON.stringify({t:s,u:location.href,h:document.title.slice(0,120)})),'_blank');})()`;
  return `javascript:${js}`;
}

/** Reads the clip the bookmarklet put in the link's #hash. */
export function readClip(hash: string): { text: string; url?: string } | null {
  const m = hash.match(/^#clip=(.+)$/);
  if (!m) return null;
  try {
    const o = JSON.parse(decodeURIComponent(m[1])) as { t?: unknown; u?: unknown; h?: unknown };
    const text = [typeof o.h === "string" ? o.h : "", typeof o.t === "string" ? o.t : ""].filter(Boolean).join("\n").slice(0, 3200);
    if (!text.trim()) return null;
    return { text, url: typeof o.u === "string" ? cleanUrl(o.u) : undefined };
  } catch {
    return null;
  }
}

/** A market ad described to a client: no advertiser link, phone or site, so contact stays with the office. */
export function marketClientMessage(a: Pick<MarketAd, "deal" | "category" | "city" | "district" | "zone" | "grade" | "price" | "areaSqm" | "rooms" | "baths">, lead: Pick<Lead, "name">, company?: string, overrides?: ZoneOverrides): string {
  const first = lead.name.trim().split(/\s+/)[0] || "";
  const l = { city: a.city ?? "", district: a.district ?? "", zone: a.zone, grade: a.grade };
  const z = zoneOf(l, overrides);
  const g = gradeOf(l, overrides);
  const lines = [
    `🏠 ${a.category ?? "عقار"}${a.deal ? ` ${dealLabel(a.deal)}` : ""}${a.district ? ` في ${a.district}` : ""}`,
    z || g ? `📍 ${[z && `${z} ${a.city ?? ""}`.trim(), g && `فئة ${g}`].filter(Boolean).join(" · ")}` : a.city ? `📍 ${a.city}` : "",
    a.price ? `💰 ${(a.price / 100).toLocaleString("en-US")} ريال${a.deal === "rent" ? " سنوياً" : ""}` : "",
    [a.areaSqm && `${a.areaSqm} م²`, a.rooms && `${a.rooms} غرف`, a.baths && `${a.baths} دورات مياه`].filter(Boolean).join(" · "),
  ].filter(Boolean);
  return `السلام عليكم ${first}،\nعندنا عرض قد يناسب طلبك:\n\n${lines.join("\n")}\n\nإن أعجبك نرتب لك المعاينة.${company ? `\n${company}` : ""}`;
}

/** The office's own listing made from a market ad once the owner agreed; never carries the advertiser's phone. */
export function marketToListing(a: MarketAd, by: string, adLicense?: string, now = Date.now()): Listing | null {
  if (!a.deal || !a.category || !a.city || !a.price) return null;
  const l: Listing = {
    deal: a.deal as ListingDeal, category: a.category, city: a.city, district: a.district ?? "", price: a.price,
    ...(a.zone ? { zone: a.zone } : {}), ...(a.grade ? { grade: a.grade } : {}),
    ...(a.areaSqm ? { areaSqm: a.areaSqm } : {}), ...(a.rooms ? { rooms: a.rooms } : {}), ...(a.baths ? { baths: a.baths } : {}),
    ...(a.features ? { features: a.features } : {}), ...(a.mapUrl ? { mapUrl: a.mapUrl } : {}), ...(adLicense ? { adLicense } : {}),
    status: "active", createdAt: now, createdBy: by,
  };
  return l;
}

/** New market ads that fit an open client and were not sent to them yet. */
export function unsentMarketMatches<T extends MarketAd & { sentTo?: string[] }>(ads: T[], leads: (Lead & { id: string })[], matches: (l: Listing, lead: Lead) => boolean): { ad: T; leads: (Lead & { id: string })[] }[] {
  return ads.flatMap((ad) => {
    const l = ad.status === "new" ? marketAsListing(ad) : null;
    if (!l) return [];
    const who = leads.filter((x) => !ad.sentTo?.includes(x.id) && matches(l, x));
    return who.length ? [{ ad, leads: who }] : [];
  });
}
