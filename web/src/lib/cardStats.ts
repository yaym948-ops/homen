import { collection, doc, documentId, getDocs, increment, query, setDoc, updateDoc, where } from "firebase/firestore";
import { db } from "./firebase";

/**
 * Card statistics, counted in the visitor's browser (there is no server step): each public card keeps
 * running totals on its own doc (views, WhatsApp taps, call taps, shares) and one small doc per day in
 * publicListings/{key}/days/{yyyymmdd}. The rules only let a visitor add one to a counter, and only the
 * office can read the days. A visitor is counted once per visit for each thing they do.
 */

/** Where a visit came from: the app adds ?s=… to the links it shares. */
export const SOURCES = { wa: "واتساب", post: "صورة المنشور", story: "صورة القصة", video: "فيديو القصة", office: "صفحة المكتب", share: "مشاركة زائر", direct: "رابط مباشر" } as const;
export type Source = keyof typeof SOURCES;
export type Tap = "wa" | "call" | "share";
const TOTAL: Record<Tap, "waTaps" | "callTaps" | "shares"> = { wa: "waTaps", call: "callTaps", share: "shares" };

/** One day of a card: views, taps, and views by source (s_wa, s_post…). */
export type Day = { id: string; v?: number; wa?: number; call?: number; share?: number } & Partial<Record<`s_${Source}`, number>>;

/** Today (Riyadh) as yyyymmdd, or `back` days before it. */
export function dayKey(back = 0, now = Date.now()) {
  return new Date(now + 3 * 3_600_000 - back * 86_400_000).toISOString().slice(0, 10).replace(/-/g, "");
}

/** The link with where it was shared from, so the card can tell the office which channel brought the visit. */
export const tagged = (url: string, s: Source) => `${url}${url.includes("?") ? "&" : "?"}s=${s}`;

/** The source this visit came from, read from the address and then removed from it (so a visitor who
 *  shares the page passes on a clean link). Remembered for the page, as it may be asked again. */
let taken: { path: string; src: Source } | null = null;
export function takeSource(): Source {
  try {
    const u = new URL(location.href);
    const s = u.searchParams.get("s");
    if (s === null) return taken?.path === u.pathname ? taken.src : "direct";
    u.searchParams.delete("s");
    history.replaceState(history.state, "", u.pathname + (u.search === "?" ? "" : u.search) + u.hash);
    taken = { path: u.pathname, src: s in SOURCES ? (s as Source) : "direct" };
    return taken.src;
  } catch { return "direct"; }
}

/** True the first time in this visit for this card and thing (sessionStorage), false after. */
function firstTime(key: string, what: string) {
  const k = `homen.counted.${key}.${what}`;
  try { if (sessionStorage.getItem(k)) return false; sessionStorage.setItem(k, "1"); } catch { /* private mode: count anyway */ }
  return true;
}

export async function countView(key: string, src: Source) {
  if (!firstTime(key, "view")) return;
  await Promise.all([
    updateDoc(doc(db, "publicListings", key), { views: increment(1) }),
    setDoc(doc(db, "publicListings", key, "days", dayKey()), { v: increment(1), [`s_${src}`]: increment(1) }, { merge: true }),
  ]).catch(() => null);
}

export function countTap(key: string, tap: Tap) {
  if (!firstTime(key, tap)) return;
  void Promise.all([
    updateDoc(doc(db, "publicListings", key), { [TOTAL[tap]]: increment(1) }),
    setDoc(doc(db, "publicListings", key, "days", dayKey()), { [tap]: increment(1) }, { merge: true }),
  ]).catch(() => null);
}

/** The card's days from `days` ago until today, oldest first (missing days left out). */
export async function loadDays(key: string, days: number): Promise<Day[]> {
  const s = await getDocs(query(collection(db, "publicListings", key, "days"), where(documentId(), ">=", dayKey(days - 1))));
  return s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Day, "id">) })).sort((a, b) => a.id.localeCompare(b.id));
}

/** Sums of a run of days. */
export function sumDays(ds: Day[]) {
  const t = { v: 0, wa: 0, call: 0, share: 0, src: {} as Record<Source, number> };
  for (const d of ds) {
    t.v += d.v || 0; t.wa += d.wa || 0; t.call += d.call || 0; t.share += d.share || 0;
    for (const s of Object.keys(SOURCES) as Source[]) t.src[s] = (t.src[s] || 0) + (d[`s_${s}`] || 0);
  }
  return t;
}

/** Contacts (WhatsApp or call) per 100 views, rounded; null with too few views to mean much. */
export const contactRate = (views: number, contacts: number) => (views >= 5 ? Math.round((contacts / views) * 100) : null);
