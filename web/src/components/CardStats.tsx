import { collection, onSnapshot, query, where } from "firebase/firestore";
import { BarChart3, Eye, Phone, Share2, TrendingDown, TrendingUp } from "lucide-react";
import { WaIcon } from "./BrandIcons";
import { useEffect, useMemo, useState } from "react";
import { adTitle, publicKey, type Listing } from "../../../functions/src/core/broker";
import { SOURCES, contactRate, dayKey, loadDays, sumDays, type Day, type Source } from "../lib/cardStats";
import { db } from "../lib/firebase";
import type { WithId } from "../lib/hooks";

/** Running totals of a published card. */
export type Totals = { views: number; waTaps: number; callTaps: number; shares: number };

/** The totals of every published card of the office, by listing id, kept live. */
export function useCardTotals(cid: string | undefined): Map<string, Totals> {
  const [m, setM] = useState<Map<string, Totals>>(new Map());
  useEffect(() => {
    if (!cid) return;
    return onSnapshot(query(collection(db, "publicListings"), where("cid", "==", cid)), (s) => {
      setM(new Map(s.docs.map((d) => { const x = d.data(); return [x.listingId as string, { views: x.views || 0, waTaps: x.waTaps || 0, callTaps: x.callTaps || 0, shares: x.shares || 0 }]; })));
    }, () => null);
  }, [cid]);
  return m;
}

const n = (v: number) => <span className="num">{v.toLocaleString("en-US")}</span>;

/** One quiet line under a listing: views and contacts. */
export function StatLine({ t, className = "" }: { t?: Totals; className?: string }) {
  if (!t) return null;
  return (
    <span className={`inline-flex items-center gap-2.5 text-xs text-slate-500 ${className}`} data-card-stat-line>
      <span className="inline-flex items-center gap-1" title="مشاهدات البطاقة"><Eye className="h-3.5 w-3.5" />{n(t.views)}</span>
      <span className="inline-flex items-center gap-1" title="ضغطات واتساب"><WaIcon className="h-3.5 w-3.5 text-saudi-600" />{n(t.waTaps)}</span>
      {t.callTaps > 0 && <span className="inline-flex items-center gap-1" title="ضغطات الاتصال"><Phone className="h-3.5 w-3.5" />{n(t.callTaps)}</span>}
    </span>
  );
}

const dayLabel = (id: string) => `${Number(id.slice(6, 8))}/${Number(id.slice(4, 6))}`;

/** A card's statistics: totals since publishing, the last 30 days of views, the contact rate and the sources. */
export function CardStatsPanel({ cid, id, t }: { cid: string; id: string; t?: Totals }) {
  const [days, setDays] = useState<Day[] | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  useEffect(() => { loadDays(publicKey(cid, id), 30).then(setDays).catch(() => setDays([])); }, [cid, id, t?.views, t?.waTaps]);
  const series = useMemo(() => {
    const by = new Map((days || []).map((d) => [d.id, d]));
    return Array.from({ length: 30 }, (_, i) => { const k = dayKey(29 - i); const d = by.get(k); return { k, v: d?.v || 0, c: (d?.wa || 0) + (d?.call || 0) }; });
  }, [days]);
  const month = useMemo(() => sumDays(days || []), [days]);
  if (!t) return null;
  const max = Math.max(1, ...series.map((s) => s.v));
  const rate = contactRate(t.views, t.waTaps + t.callTaps);
  const sources = (Object.keys(SOURCES) as Source[]).map((s) => [s, month.src[s] || 0] as const).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  const srcMax = Math.max(1, ...sources.map(([, v]) => v));
  const h = hover !== null ? series[hover] : null;
  const tiles: [React.ComponentType<{ className?: string }>, string, number, string][] = [
    [Eye, "مشاهدة", t.views, "text-brand-600"], [WaIcon, "واتساب", t.waTaps, "text-saudi-600"], [Phone, "اتصال", t.callTaps, "text-slate-600"], [Share2, "مشاركة", t.shares, "text-slate-600"],
  ];
  return (
    <section className="rounded-2xl border border-slate-200 p-4 dark:border-white/10" data-card-stats>
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 font-bold"><BarChart3 className="h-4 w-4 text-brand-600" /> إحصائيات البطاقة</h3>
        {rate !== null && <span className="rounded-full bg-saudi-50 px-2.5 py-0.5 text-xs font-semibold text-saudi-800" data-contact-rate><span className="num">{rate}%</span> من الزوار تواصلوا</span>}
      </div>
      <div className="mt-3 grid grid-cols-4 gap-2">
        {tiles.map(([I, label, v, c]) => (
          <div key={label} className="rounded-xl bg-black/[0.035] px-2.5 py-2 dark:bg-white/[0.06]" data-stat={label}>
            <I className={`h-3.5 w-3.5 ${c}`} />
            <div className="mt-1 text-lg font-bold leading-tight">{n(v)}</div>
            <div className="text-[11px] text-slate-500">{label}</div>
          </div>
        ))}
      </div>
      <div className="mt-4">
        <div className="flex items-baseline justify-between text-xs text-slate-500">
          <span>المشاهدات في آخر ٣٠ يوماً</span>
          <span className="min-h-[1rem]" aria-live="polite" data-stat-hover>{h ? <><span className="num">{dayLabel(h.k)}</span>: <b className="text-ink-900 dark:text-white">{n(h.v)}</b> مشاهدة{h.c ? <> · <span className="num">{h.c}</span> تواصل</> : null}</> : <>المجموع {n(month.v)}</>}</span>
        </div>
        <div className="mt-2 flex h-20 items-end gap-[2px]" role="img" aria-label={`المشاهدات اليومية في آخر ٣٠ يوماً، المجموع ${month.v}`} onMouseLeave={() => setHover(null)} data-stat-bars>
          {series.map((s, i) => (
            <span key={s.k} className="flex h-full flex-1 items-end" onMouseEnter={() => setHover(i)} onClick={() => setHover(i)}>
              <span className={`block w-full rounded-t-[3px] transition-colors ${s.v ? (hover === i ? "bg-brand-700" : "bg-brand-500") : "bg-slate-200 dark:bg-white/10"}`} style={{ height: s.v ? `${Math.max(6, (s.v / max) * 100)}%` : "2px" }} />
            </span>
          ))}
        </div>
        <div className="mt-1 flex justify-between text-[10px] text-slate-400"><span className="num">{dayLabel(series[0].k)}</span><span>اليوم</span></div>
      </div>
      {sources.length > 0 && (
        <div className="mt-4" data-stat-sources>
          <div className="text-xs text-slate-500">من أين جاء الزوار (٣٠ يوماً)</div>
          <ul className="mt-2 space-y-1.5">
            {sources.map(([s, v]) => (
              <li key={s} className="flex items-center gap-2 text-sm" data-source={s}>
                <span className="w-24 shrink-0 truncate">{SOURCES[s]}</span>
                <span className="h-2 flex-1 overflow-hidden rounded-full bg-black/[0.05] dark:bg-white/10"><span className="block h-full rounded-full bg-brand-500" style={{ width: `${(v / srcMax) * 100}%` }} /></span>
                <span className="num w-8 text-end text-xs font-semibold">{v}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {t.views === 0 && <p className="mt-3 text-xs text-slate-500" data-stat-empty>لم يفتح أحد البطاقة بعد. شارك صورتها أو نص واتساب من تبويب «الإعلانات»، ونعرف من أين جاء كل زائر.</p>}
    </section>
  );
}

/** «This week» across the office's published cards: views and contacts against the week before, and the three cards doing best. */
export function CardsWeek({ cid, listings, totals }: { cid: string; listings: WithId<Listing>[]; totals: Map<string, Totals> }) {
  const live = useMemo(() => listings.filter((l) => l.published && l.status === "active" && totals.has(l.id)), [listings, totals]);
  const ids = live.map((l) => l.id).join(",");
  const [weeks, setWeeks] = useState<Map<string, { now: ReturnType<typeof sumDays>; before: ReturnType<typeof sumDays> }> | null>(null);
  const viewsKey = live.reduce((a, l) => a + (totals.get(l.id)?.views || 0) + (totals.get(l.id)?.waTaps || 0), 0);
  useEffect(() => {
    if (!ids) return setWeeks(new Map());
    let stop = false;
    const cut = dayKey(6);
    Promise.all(ids.split(",").map(async (id) => {
      const ds = await loadDays(publicKey(cid, id), 14).catch(() => [] as Day[]);
      return [id, { now: sumDays(ds.filter((d) => d.id >= cut)), before: sumDays(ds.filter((d) => d.id < cut)) }] as const;
    })).then((xs) => { if (!stop) setWeeks(new Map(xs)); });
    return () => { stop = true; };
  }, [cid, ids, viewsKey]);
  if (!live.length || !weeks) return null;
  const sum = (k: "now" | "before", f: (s: ReturnType<typeof sumDays>) => number) => [...weeks.values()].reduce((a, w) => a + f(w[k]), 0);
  const views = sum("now", (s) => s.v), before = sum("before", (s) => s.v);
  const contacts = sum("now", (s) => s.wa + s.call);
  const top = live.map((l) => ({ l, w: weeks.get(l.id)?.now })).filter((x) => x.w && x.w.v > 0).sort((a, b) => b.w!.v - a.w!.v).slice(0, 3);
  const delta = before ? Math.round(((views - before) / before) * 100) : null;
  return (
    <section className="card mb-6" data-cards-week>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-1.5 font-bold"><BarChart3 className="h-4 w-4 text-brand-600" /> أداء البطاقات هذا الأسبوع</h2>
        <div className="flex flex-wrap items-center gap-4 text-sm">
          <span data-week-views><Eye className="me-1 inline h-4 w-4 text-brand-600" /><b>{n(views)}</b> مشاهدة
            {delta !== null && delta !== 0 && <span className={`ms-1.5 inline-flex items-center gap-0.5 text-xs font-semibold ${delta > 0 ? "text-saudi-700" : "text-amber-700"}`} data-week-delta>{delta > 0 ? <TrendingUp className="h-3.5 w-3.5" /> : <TrendingDown className="h-3.5 w-3.5" />}<span className="num">{Math.abs(delta)}%</span></span>}
          </span>
          <span data-week-contacts><WaIcon className="me-1 inline h-4 w-4 text-saudi-600" /><b>{n(contacts)}</b> تواصل</span>
        </div>
      </div>
      {top.length > 0 ? (
        <ol className="mt-3 grid gap-2 sm:grid-cols-3" data-week-top>
          {top.map(({ l, w }, i) => (
            <li key={l.id} className="flex items-center gap-3 rounded-xl bg-black/[0.03] p-2.5 dark:bg-white/[0.05]" data-week-card>
              <span className="num flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-ink-950 text-xs font-bold text-white">{i + 1}</span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold">{adTitle(l)}</span>
                <span className="block text-xs text-slate-500">{n(w!.v)} مشاهدة · {n(w!.wa + w!.call)} تواصل</span>
              </span>
            </li>
          ))}
        </ol>
      ) : <p className="mt-2 text-sm text-slate-500">لا زيارات هذا الأسبوع بعد. شارك بطاقاتك من تبويب «الإعلانات».</p>}
    </section>
  );
}
