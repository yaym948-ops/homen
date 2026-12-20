import { dealLabel, isOpenLead, matchesLead, withoutMapLine, type Lead, type Listing, type PublicListing } from "./broker";

/**
 * The client's own page (/c/{token}): the office's published listings that fit the client's request,
 * always current. The page has no login, so it reads a copy of the request kept in clientLinks/{token}
 * (first name and what they want only — never the phone). The client can mark a listing as liked,
 * not suitable, or ask to view it; those marks land on the same document and alert the office.
 */
export const CLIENT_LINK_MAX_MARKS = 60;
export const CLIENT_ACTIONS = ["like", "pass", "viewing"] as const;
export type ClientAction = (typeof CLIENT_ACTIONS)[number];

export interface ClientWant {
  deal: Lead["deal"];
  city: string;
  categories: string[];
  districts: string[];
  zones?: string[];
  grade?: string;
  budgetMin: number;
  budgetMax: number;
}

export interface ClientLink {
  cid: string;
  leadId: string;
  /** First name only. */
  name: string;
  want: ClientWant;
  /** False once the client's request is closed or lost: the page then says so. */
  open: boolean;
  office: { name: string; phone?: string; slug?: string };
  theme?: string;
  brandColor?: string;
  updatedAt: number;
  // Written by the client from the page:
  liked?: string[];
  passed?: string[];
  viewing?: string[];
  /** Last visit, ms. */
  seenAt?: number;
  lastAction?: { kind: ClientAction; listingId: string; at: number };
}

export const firstName = (name: string) => name.trim().split(/\s+/)[0] || "";

/** The office's part of the link document, from the lead. */
export function clientLinkOf(cid: string, leadId: string, lead: Lead, office: ClientLink["office"], look: { theme?: string; brandColor?: string } = {}, now = Date.now()): Omit<ClientLink, "liked" | "passed" | "viewing" | "seenAt" | "lastAction"> {
  const want: ClientWant = { deal: lead.deal, city: lead.city, categories: lead.categories ?? [], districts: lead.districts ?? [], budgetMin: lead.budgetMin || 0, budgetMax: lead.budgetMax || 0 };
  if (lead.zones?.length) want.zones = lead.zones;
  if (lead.grade) want.grade = lead.grade;
  const out: Omit<ClientLink, "liked" | "passed" | "viewing" | "seenAt" | "lastAction"> = { cid, leadId, name: firstName(lead.name).slice(0, 40), want, open: isOpenLead(lead.status), office: { name: office.name.slice(0, 100) }, updatedAt: now };
  if (office.phone) out.office.phone = office.phone;
  if (office.slug) out.office.slug = office.slug;
  if (look.theme) out.theme = look.theme;
  if (look.brandColor) out.brandColor = look.brandColor;
  return out;
}

/** True when the office's part changed (so the copy is rewritten only when needed). */
export function sameClientLink(a: Partial<ClientLink> | undefined, b: Partial<ClientLink>): boolean {
  if (!a) return false;
  const pick = (x: Partial<ClientLink>) => JSON.stringify([x.cid, x.leadId, x.name, x.want, x.open, x.office, x.theme ?? null, x.brandColor ?? null]);
  return pick(a) === pick(b);
}

/** Published listings that fit the request, newest first; those marked «لا يناسبني» last. */
export function clientMatches(link: Pick<ClientLink, "want" | "passed">, rows: PublicListing[]): PublicListing[] {
  const lead = { ...link.want, name: "", phone: "", status: "new", createdAt: 0, createdBy: "" } as Lead;
  const passed = new Set(link.passed ?? []);
  return rows
    .filter((l) => matchesLead({ ...l, status: "active", createdAt: 0, createdBy: "" } as unknown as Listing, lead))
    .sort((a, b) => Number(passed.has(a.listingId)) - Number(passed.has(b.listingId)) || b.updatedAt - a.updatedAt);
}

/** Short words for the request, as chips: «شقة · للإيجار · شمال الرياض · حتى 60,000 ريال». */
export function wantChips(w: ClientWant): string[] {
  const money = (h: number) => `${Math.round(h / 100).toLocaleString("en-US")} ريال`;
  const budget = w.budgetMin && w.budgetMax ? `${money(w.budgetMin)} – ${money(w.budgetMax)}` : w.budgetMax ? `حتى ${money(w.budgetMax)}` : w.budgetMin ? `من ${money(w.budgetMin)}` : "";
  return [
    w.categories.length ? w.categories.join(" أو ") : "أي عقار",
    dealLabel(w.deal),
    w.districts.length ? `${w.districts.join("، ")} · ${w.city}` : w.zones?.length ? `${w.zones.join(" أو ")} ${w.city}` : w.city,
    w.grade ? `فئة ${w.grade}` : "",
    budget ? `${budget}${w.deal === "rent" ? " سنوياً" : ""}` : "",
  ].filter(Boolean);
}

/** WhatsApp message that sends the client their page. */
export function clientLinkMessage(lead: Pick<Lead, "name">, url: string, count: number, company?: string): string {
  const first = firstName(lead.name);
  return [
    `السلام عليكم ${first}،`,
    count ? `جهّزنا لك صفحة فيها ${count === 1 ? "العرض المناسب" : count === 2 ? "العرضين المناسبين" : `${count} عروض مناسبة`} لطلبك، وتتحدّث وحدها كلما نزل عرض جديد:` : "جهّزنا لك صفحة تظهر فيها العروض المناسبة لطلبك أول ما تنزل:",
    url,
    "",
    "اضغط ❤️ على ما يعجبك أو «أبغى أعاينه»، ويوصلنا مباشرة.",
    company ? `\n${company}` : "",
  ].join("\n").trim();
}

/** What a client just did, for the office's alert. */
export function clientActionText(kind: ClientAction, name: string, listing?: Pick<PublicListing, "category" | "district">): string {
  const what = listing ? `${listing.category} في ${listing.district}` : "عرض";
  return kind === "viewing" ? `${name} يطلب معاينة ${what}` : kind === "like" ? `${name} أعجبه ${what}` : `${name}: ${what} لا يناسبه`;
}

/** Adds the client's page to a message sent to them (once). */
export function withClientLink(text: string, url?: string): string {
  if (!url || text.includes(url)) return text;
  return `${withoutMapLine(text)}\n\n🔗 كل العروض المناسبة لك في صفحتك الخاصة، وتتحدّث وحدها:\n${url}`;
}
