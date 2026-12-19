import { dealLabel, isOpenLead, isReduced, matchesLead, riyalText, type Lead, type Listing, type PublicListing } from "./broker";
import { firstName } from "./clientlink";
import type { ZoneOverrides } from "./zones";

/**
 * «نزل السعر»: when the office cuts a listing's price, the clients who care are told.
 * Those are open clients who liked it or asked to view it on their page, who were already sent it,
 * whose request it fits, or whose budget it fits only now. Each is told once per cut
 * (lead.priceTold[listingId] = the cut's time), and the client's page marks it «نزل السعر».
 */

/** Days a price cut keeps alerting the office and stays marked on the client's page. */
export const PRICE_DROP_DAYS = 14;

/** True while a listing's last price cut is recent enough to announce. */
export function recentDrop(l: Pick<Listing, "price" | "previousPrice" | "repricedAt" | "status">, now = Date.now()): boolean {
  return l.status === "active" && isReduced(l) && !!l.repricedAt && now - l.repricedAt <= PRICE_DROP_DAYS * 86_400_000;
}

/** Why the client should hear about the cut, strongest first. */
export type DropReason = "viewing" | "liked" | "sent" | "budget" | "fits";
export const DROP_REASON_LABEL: Record<DropReason, string> = {
  viewing: "طلب معاينته",
  liked: "أعجبه",
  sent: "أرسلته له",
  budget: "صار ضمن ميزانيته",
  fits: "يطابق طلبه",
};

export interface DropLead extends Lead {
  id: string;
  sentListings?: string[];
  /** listingId → time of the price cut the client was told about. */
  priceTold?: Record<string, number>;
}

/** The client's marks on their page, by lead id. */
export type DropMarks = Record<string, { liked?: string[]; viewing?: string[]; passed?: string[] } | undefined>;

export interface DropTarget<T extends DropLead = DropLead> {
  lead: T;
  reason: DropReason;
}

/** Open clients to tell about this listing's latest cut who have not been told yet. */
export function dropAudience<T extends DropLead>(l: Listing & { id: string }, leads: T[], marks: DropMarks = {}, overrides?: ZoneOverrides): DropTarget<T>[] {
  if (!isReduced(l) || !l.repricedAt) return [];
  const before = { ...l, price: l.previousPrice! };
  const out: DropTarget<T>[] = [];
  for (const lead of leads) {
    if (!isOpenLead(lead.status)) continue;
    if ((lead.priceTold?.[l.id] ?? 0) >= l.repricedAt) continue;
    const m = marks[lead.id];
    const fits = matchesLead(l, lead, overrides);
    const reason: DropReason | null =
      m?.viewing?.includes(l.id) ? "viewing"
      : m?.liked?.includes(l.id) ? "liked"
      : lead.sentListings?.includes(l.id) ? "sent"
      : fits && !matchesLead(before, lead, overrides) ? "budget"
      : fits ? "fits"
      : null;
    if (reason) out.push({ lead, reason });
  }
  const rank: DropReason[] = ["viewing", "liked", "sent", "budget", "fits"];
  return out.sort((a, b) => rank.indexOf(a.reason) - rank.indexOf(b.reason));
}

/** The WhatsApp message: old price struck through (WhatsApp ~…~), new price bold, the saving, and the link. */
export function priceDropMessage(l: Pick<Listing, "deal" | "category" | "district" | "city" | "price" | "previousPrice">, lead: Pick<Lead, "name">, link?: string, company?: string): string {
  const per = l.deal === "rent" ? " سنوياً" : "";
  const saved = (l.previousPrice ?? l.price) - l.price;
  return [
    `السلام عليكم ${firstName(lead.name)}،`,
    `خبر حلو 👇 نزل سعر ${l.category} ${dealLabel(l.deal)} في ${l.district}`,
    `من ~${riyalText(l.previousPrice ?? l.price)}~ إلى *${riyalText(l.price)} ريال*${per}${saved > 0 ? ` (أقل بـ ${riyalText(saved)} ريال)` : ""}`,
    link ?? "",
    company ? `\n${company}` : "",
  ].filter((x, i) => x || i === 4).join("\n").trim();
}

/** For the client's page: the cut is new to the client when it happened after their last visit. */
export function dropSince(l: Pick<PublicListing, "price" | "previousPrice" | "status"> & { repricedAt?: number }, since: number | undefined, now = Date.now()): boolean {
  return recentDrop(l, now) && (since === undefined || (l.repricedAt ?? 0) > since);
}
