// The header of a listing link's page, filled in with that listing, so a chat app's preview
// (WhatsApp, X, Telegram) shows the listing's short title instead of the generic one.
// Pure text work here; src/sharepage.ts fetches the page and the listing.
import { linkTitle, type Listing } from "./broker";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export type PreviewListing = Pick<Listing, "deal" | "category" | "district" | "city" | "price"> & { companyName?: string };

/** The visitor page `html` with its title and description set for this listing; the rest of the page as it is. */
export function listingPreviewHtml(html: string, l: PreviewListing): string {
  const title = esc(linkTitle(l));
  const office = esc((l.companyName || "").trim());
  let out = html
    .replace(/<title>[^<]*<\/title>/, () => `<title>${title}</title>`)
    .replace(/<meta property="og:title"[^>]*>/, () => `<meta property="og:title" content="${title}" />`)
    .replace(/\s*<meta name="description"[^>]*>/g, "")
    .replace(/\s*<meta property="og:description"[^>]*>/g, "");
  if (office) {
    out = out.replace(/(<meta property="og:title"[^>]*>)/, (m) => `${m}\n    <meta property="og:description" content="${office}" />\n    <meta name="description" content="${office}" />`);
  }
  return out;
}

/** A publicListings key as the app writes it: companyId_listingId, letters, digits, - and _. */
export const isListingKey = (k: string) => /^[A-Za-z0-9_-]{3,200}$/.test(k);

/** Hosting answers a missing file with the app's own page; only a visitor page (built from share-main) may be used. */
export const isVisitorPage = (html: string) => /\/assets\/share-[^"']+\.js/.test(html) && /<meta property="og:title"/.test(html);
