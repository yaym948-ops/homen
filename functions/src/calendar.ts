// Calendar feed of the office's property viewings (المعاينات): a private link the phone's calendar
// subscribes to (webcal://…/cal/<token>.ics) and refreshes on its own.
import { onRequest } from "firebase-functions/v2/https";
import { col, db } from "./admin";
import type { Listing, Viewing } from "./core/broker";
import { buildIcs, isFeedToken, viewingEvent } from "./core/vcal";

/** calendarFeeds/{token}: written by the member from the app, read only here. */
export interface CalendarFeed {
  cid: string;
  uid: string;
  /** "mine": only viewings this member booked. */
  scope: "all" | "mine";
  createdAt: number;
}

const DAY = 86_400_000;

export const viewingsCalendar = onRequest(async (req, res) => {
  const token = /([A-Za-z0-9]+)(?:\.ics)?\/?$/.exec(req.path)?.[1] ?? "";
  if (!isFeedToken(token)) { res.status(404).send("not found"); return; }
  const feed = await db.doc(`calendarFeeds/${token}`).get();
  const f = feed.data() as CalendarFeed | undefined;
  if (!f) { res.status(404).send("not found"); return; }
  // The link stops working when its owner leaves the company or loses broker access.
  const user = (await db.doc(`users/${f.uid}`).get()).data();
  if (!user || user.companyId !== f.cid || !["admin", "agent"].includes(user.role)) { res.status(404).send("not found"); return; }
  const company = (await db.doc(`companies/${f.cid}`).get()).data() ?? {};
  const now = Date.now();
  const snap = await col(f.cid, "viewings").where("at", ">=", now - 30 * DAY).orderBy("at").limit(500).get();
  const rows = snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Viewing) }))
    .filter((v) => f.scope !== "mine" || v.createdBy === f.uid);
  const listingIds = [...new Set(rows.map((v) => v.listingId))];
  const listings = new Map<string, Listing>();
  for (let i = 0; i < listingIds.length; i += 100) {
    const refs = listingIds.slice(i, i + 100).map((id) => col(f.cid, "listings").doc(id));
    if (refs.length) for (const s of await db.getAll(...refs)) if (s.exists) listings.set(s.id, s.data() as Listing);
  }
  const events = rows.map((v) => {
    const l = listings.get(v.listingId);
    return viewingEvent(v, l ? { district: l.district, city: l.city } : undefined, {
      alarmMinutes: 60,
      updated: v.createdAt,
      ...(l?.published ? { link: `https://homen1.web.app/l/${f.cid}_${v.listingId}` } : {}),
    });
  });
  const name = `معاينات ${company.displayName || company.name || "homeN"}`;
  res.set("Content-Type", "text/calendar; charset=utf-8");
  res.set("Content-Disposition", 'inline; filename="viewings.ics"');
  res.set("Cache-Control", "private, max-age=600");
  res.status(200).send(buildIcs(events, { name, now, feed: true }));
});
