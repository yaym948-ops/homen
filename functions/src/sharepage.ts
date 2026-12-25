// Listing links (/l/<key>) on the full deploy: the same visitor page, with the listing's short title and
// office in its header, so WhatsApp and other chat apps preview the listing itself. Hosting sends /l/** here
// only when functions are deployed (the web-only deploy drops function rewrites and serves the static page).
import { onRequest } from "firebase-functions/v2/https";
import { db } from "./admin";
import { isListingKey, isVisitorPage, listingPreviewHtml, type PreviewListing } from "./core/sharepage";

// HOMEN_PAGES_ORIGIN: only for a local run against a local copy of the built site.
const ORIGIN = process.env.HOMEN_PAGES_ORIGIN || `https://${process.env.GCLOUD_PROJECT}.web.app`;
const PAGE_TTL = 5 * 60_000;
const pages = new Map<string, { html: string; at: number }>();

/** A visitor page from Hosting (the office's own header if it has one), kept for a few minutes. */
async function visitorPage(path: string): Promise<string | null> {
  const kept = pages.get(path);
  if (kept && Date.now() - kept.at < PAGE_TTL) return kept.html;
  try {
    const r = await fetch(ORIGIN + path, { signal: AbortSignal.timeout(4000) });
    const html = r.ok ? await r.text() : "";
    if (!isVisitorPage(html)) return kept?.html ?? null;
    pages.set(path, { html, at: Date.now() });
    return html;
  } catch {
    return kept?.html ?? null;
  }
}

export const sharePage = onRequest({ memory: "256MiB", timeoutSeconds: 15 }, async (req, res) => {
  const key = /^\/l\/([^/?#]+)\/?$/.exec(req.path)?.[1] ?? "";
  const cid = key.slice(0, key.lastIndexOf("_"));
  const page = (isListingKey(key) && cid && (await visitorPage(`/s/${cid}.html`))) || (await visitorPage("/l.html"));
  if (!page) { res.status(503).set("Retry-After", "5").send("حاول بعد لحظات"); return; }
  let html = page;
  if (isListingKey(key)) {
    try {
      const d = (await db.doc(`publicListings/${key}`).get()).data() as PreviewListing | undefined;
      if (d && d.category && d.deal) html = listingPreviewHtml(page, d);
    } catch { /* the plain page still opens the listing */ }
  }
  res.set("Cache-Control", "public, max-age=60, s-maxage=300").type("html").send(html);
});
