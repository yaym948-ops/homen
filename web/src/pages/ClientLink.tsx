import { arrayRemove, arrayUnion, collection, doc, getDoc, onSnapshot, query, updateDoc, where } from "firebase/firestore";
import { CalendarCheck, Check, ChevronDown, Heart, Loader2, SearchCheck, Sparkles, TrendingDown, X } from "lucide-react";
import { WaIcon } from "../components/BrandIcons";
import { useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { isHexColor, publicKey, type PublicListing } from "../../../functions/src/core/broker";
import { clientMatches, wantChips, type ClientAction, type ClientLink } from "../../../functions/src/core/clientlink";
import { dropSince, recentDrop } from "../../../functions/src/core/pricedrop";
import { JoinNudge } from "../components/ListingCard";
import { brandVars } from "../lib/cardThemes";
import { db } from "../lib/firebase";
import { lookOf, OfficeCard, officeTheme, officeUrl } from "./OfficePublic";

/** A client's own page (/c/{token}): the office's listings that fit their request, live, with ❤ / view / not for me. */
export function ClientLinkPage() {
  const { token = "" } = useParams();
  const [link, setLink] = useState<ClientLink | null | undefined>(undefined);
  const [rows, setRows] = useState<PublicListing[] | undefined>(undefined);
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const [showPassed, setShowPassed] = useState(false);
  const [asked, setAsked] = useState<string | null>(null);
  // The visit before this one: listings changed since then are «جديد».
  const prevSeen = useRef<number | undefined>(undefined);
  const ref = doc(db, "clientLinks", token);

  useEffect(() => {
    const meta = document.createElement("meta");
    meta.name = "robots"; meta.content = "noindex";
    document.head.appendChild(meta);
    return () => meta.remove();
  }, []);

  useEffect(() => {
    if (!/^[A-Za-z0-9]{24}$/.test(token)) return setLink(null);
    getDoc(ref).then((s) => {
      const d = s.exists() ? (s.data() as ClientLink) : null;
      if (d) { prevSeen.current = d.seenAt; void updateDoc(ref, { seenAt: Date.now() }).catch(() => undefined); }
      setLink(d);
    }).catch(() => setLink(null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const cid = link?.cid;
  useEffect(() => {
    if (!cid) return;
    const asked = new Set<string>();
    return onSnapshot(query(collection(db, "publicListings"), where("cid", "==", cid), where("status", "==", "active")), (s) => {
      const list = s.docs.map((d) => d.data() as PublicListing);
      setRows(list);
      for (const l of list.filter((x) => x.photoCount > 0)) {
        const key = publicKey(l.cid, l.listingId);
        if (asked.has(key)) continue;
        asked.add(key);
        getDoc(doc(db, "publicListings", key, "photos", "0")).then((p) => { const d = p.data()?.data as string | undefined; if (d) setThumbs((t) => ({ ...t, [key]: d })); }).catch(() => undefined);
      }
      if (list[0]) document.title = `عروضك من ${list[0].companyName || "المكتب"}`;
    }, () => setRows([]));
  }, [cid]);

  const fits = useMemo(() => (link && rows ? clientMatches(link, rows) : []), [link, rows]);

  if (link === undefined || (link && rows === undefined)) return <div className="flex min-h-screen items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-slate-400" /></div>;
  if (!link) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center" data-client-missing>
        <SearchCheck className="h-10 w-10 text-slate-300" />
        <div className="text-lg font-bold">الرابط غير صالح</div>
        <p className="text-sm text-slate-500">ربما أُلغي هذا الرابط. اطلب من المكتب رابطاً جديداً.</p>
      </div>
    );
  }

  const theme = officeTheme(link.theme, rows ?? []);
  const brand = isHexColor(link.brandColor) ? link.brandColor : undefined;
  const look = lookOf(theme, brand);
  const classic = theme === "classic";
  const passed = new Set(link.passed ?? []), liked = new Set(link.liked ?? []), viewing = new Set(link.viewing ?? []);
  // A listing the client set aside comes back to the list when its price drops after their last visit.
  const cutSince = (l: PublicListing) => dropSince(l, prevSeen.current);
  const back = (l: PublicListing) => passed.has(l.listingId) && prevSeen.current != null && cutSince(l);
  const shown = fits.filter((l) => !passed.has(l.listingId) || back(l)).sort((a, b) => Number(cutSince(b)) - Number(cutSince(a)));
  const hidden = fits.filter((l) => passed.has(l.listingId) && !back(l));
  const cut = (l: PublicListing) => recentDrop(l);
  const fresh = (l: PublicListing) => prevSeen.current != null && l.updatedAt > prevSeen.current && !cut(l);
  const newCount = shown.filter(fresh).length;
  const cutCount = prevSeen.current != null ? shown.filter(cutSince).length : 0;
  const officeHref = officeUrl(link.cid, link.office.slug);
  const wa = (text: string) => (link.office.phone ? `https://wa.me/${link.office.phone}?text=${encodeURIComponent(text)}` : "");

  async function mark(l: PublicListing, kind: ClientAction) {
    const id = l.listingId;
    const at = Date.now();
    const off = kind === "like" && liked.has(id);
    const change: Record<string, unknown> =
      kind === "like" ? (off ? { liked: arrayRemove(id) } : { liked: arrayUnion(id), passed: arrayRemove(id) })
      : kind === "pass" ? { passed: arrayUnion(id), liked: arrayRemove(id) }
      : { viewing: arrayUnion(id), liked: arrayUnion(id), passed: arrayRemove(id) };
    if (!off) change.lastAction = { kind, listingId: id, at };
    // Shown at once; the page writes it behind.
    setLink((x) => x && {
      ...x,
      liked: kind === "pass" || off ? (x.liked ?? []).filter((y) => y !== id) : [...new Set([...(x.liked ?? []), id])],
      passed: kind === "pass" ? [...new Set([...(x.passed ?? []), id])] : (x.passed ?? []).filter((y) => y !== id),
      viewing: kind === "viewing" ? [...new Set([...(x.viewing ?? []), id])] : x.viewing,
    });
    if (kind === "viewing") setAsked(id);
    await updateDoc(ref, change).catch(() => undefined);
  }

  const card = (l: PublicListing) => {
    const id = l.listingId;
    const key = publicKey(l.cid, id);
    const on = liked.has(id), view = viewing.has(id), out = passed.has(id) && !back(l);
    const btn = "inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-xs font-semibold ring-1 transition";
    return (
      <div key={key} className={`flex flex-col gap-2 ${out ? "opacity-60" : ""}`} data-client-card={id}>
        <div className="relative">
          {fresh(l) && !out && <span className="absolute -top-2 end-3 z-10 inline-flex items-center gap-1 rounded-full bg-[#E9C873] px-2.5 py-0.5 text-[11px] font-bold text-ink-900 shadow" data-client-new><Sparkles className="h-3 w-3" />جديد</span>}
          {cut(l) && <span className="absolute -top-2 end-3 z-10 inline-flex items-center gap-1 rounded-full bg-red-600 px-2.5 py-0.5 text-[11px] font-bold text-white shadow" data-client-cut><TrendingDown className="h-3 w-3" />نزل السعر{l.previousPrice ? <> · أقل بـ <span className="num">{Math.round((l.previousPrice - l.price) / 100).toLocaleString("en-US")}</span> ريال</> : null}</span>}
          <OfficeCard l={l} thumb={thumbs[key]} theme={theme} brand={brand} />
        </div>
        {back(l) && <p className="-mb-0.5 text-xs font-semibold text-red-700" data-client-back>قلت إنه لا يناسبك، ونزل سعره. تبغى تعيد النظر؟</p>}
        <div className="flex gap-1.5">
          <button className={`${btn} ${on ? "bg-rose-500 text-white ring-rose-500" : "bg-white text-rose-600 ring-rose-200 hover:bg-rose-50"}`} onClick={() => void mark(l, "like")} aria-pressed={on} data-client-like>
            <Heart className={`h-3.5 w-3.5 ${on ? "fill-current" : ""}`} /> {on ? "أعجبني" : "يعجبني"}
          </button>
          <button className={`${btn} ${view ? "bg-saudi-600 text-white ring-saudi-600" : "bg-white text-saudi-700 ring-saudi-200 hover:bg-saudi-50"}`} onClick={() => !view && void mark(l, "viewing")} disabled={view} data-client-viewing>
            {view ? <><Check className="h-3.5 w-3.5" /> طلبت معاينته</> : <><CalendarCheck className="h-3.5 w-3.5" /> أبغى أعاينه</>}
          </button>
          {!out && <button className={`${btn} max-w-[6.5rem] bg-white text-slate-500 ring-slate-200 hover:bg-slate-50`} onClick={() => void mark(l, "pass")} data-client-pass><X className="h-3.5 w-3.5" /> لا يناسبني</button>}
        </div>
        {asked === id && (
          <div className="rounded-xl bg-saudi-50 p-3 text-xs text-saudi-800 ring-1 ring-saudi-200" data-client-asked>
            وصل طلبك، وسيتواصل معك {link.office.name || "المكتب"} لتحديد موعد المعاينة.
            {wa(`السلام عليكم، أبغى أعاين ${l.category} في ${l.district}\n${location.origin}/l/${key}`) && <a className="ms-1 font-bold underline" href={wa(`السلام عليكم، أبغى أعاين ${l.category} في ${l.district}\n${location.origin}/l/${key}`)} target="_blank" rel="noreferrer">أو راسلهم الآن على واتساب</a>}
          </div>
        )}
      </div>
    );
  };

  const greeting = wa(`السلام عليكم، معك ${link.name} بخصوص طلبي\n${location.href}`);
  return (
    <div className={`min-h-screen overflow-x-clip ${classic ? "bg-sand-50" : ""}`} style={classic ? undefined : { background: look.page, ...(theme === "brand" || theme === "poster" ? brandVars(brand, theme) : {}) }} data-client-page data-client-theme={theme}>
      <header className={classic ? "hero-dusk relative overflow-hidden text-white" : "relative overflow-hidden"} style={classic ? undefined : { background: look.bg, color: look.ink }}>
        {classic && <div className="najdi-light pointer-events-none absolute inset-0 opacity-70" />}
        <div className="relative mx-auto max-w-5xl px-4 pb-10 pt-8 sm:px-8 sm:pt-12">
          <a href={officeHref} className="text-xs font-semibold opacity-75 hover:opacity-100" data-client-office>{link.office.name || "المكتب"}</a>
          <h1 className="mt-2 font-display text-3xl leading-tight sm:text-4xl" style={{ color: classic ? "#FFFFFF" : look.ink }} data-client-hello>أهلاً {link.name}،</h1>
          <p className="mt-2 max-w-xl text-sm leading-7" style={classic ? { color: "rgba(255,255,255,0.75)" } : { color: look.muted }}>
            {link.open ? "هذه العروض المناسبة لطلبك، والصفحة تتحدّث وحدها كلما نزل عرض جديد. اضغط «يعجبني» أو «أبغى أعاينه» ويوصلنا مباشرة." : "تم إغلاق هذا الطلب. يسعدنا نخدمك في أي طلب جديد."}
          </p>
          <ul className="mt-4 flex flex-wrap gap-1.5" data-client-want>
            {wantChips(link.want).map((c) => <li key={c} className="rounded-full px-3 py-1 text-xs font-semibold" style={classic ? { background: "rgba(255,255,255,0.12)", color: "#fff" } : look.dark ? { background: "rgba(255,255,255,0.14)", color: look.ink, boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.18)" } : { background: look.pill, color: look.pillInk }}>{c}</li>)}
          </ul>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 pb-28 pt-6 sm:px-8">
        {link.open ? (
          <>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-sm" data-client-count>
              <span className="font-bold">{shown.length ? <><span className="num">{shown.length}</span> {shown.length === 1 ? "عرض يناسبك" : "عروض تناسبك"}</> : "لا يوجد عرض مطابق الآن"}</span>
              {cutCount > 0 && <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-semibold text-red-700 ring-1 ring-red-200" data-client-cut-count><TrendingDown className="h-3 w-3" />نزل سعر <span className="num">{cutCount}</span> منذ زيارتك</span>}
              {newCount > 0 && <span className="inline-flex items-center gap-1 rounded-full bg-[#E9C873]/60 px-2.5 py-0.5 text-xs font-semibold text-ink-900" data-client-new-count><Sparkles className="h-3 w-3" /><span className="num">{newCount}</span> جديد منذ زيارتك</span>}
            </div>
            {shown.length ? (
              <div className="grid gap-x-5 gap-y-7 sm:grid-cols-2 lg:grid-cols-3" data-client-list>{shown.map(card)}</div>
            ) : (
              <div className="card p-6 text-center" data-client-empty>
                <SearchCheck className="mx-auto h-9 w-9 text-slate-300" />
                <p className="mt-2 text-sm text-slate-500">أول ما ينزل عرض يناسب طلبك يظهر هنا. احفظ الرابط وارجع له في أي وقت.</p>
                <a href={officeHref} className="btn-ghost mt-4 inline-flex">كل عروض المكتب</a>
              </div>
            )}
            {hidden.length > 0 && (
              <section className="mt-8">
                <button className="inline-flex items-center gap-1 text-sm font-semibold text-slate-500" onClick={() => setShowPassed(!showPassed)} aria-expanded={showPassed} data-client-passed-toggle>
                  <ChevronDown className={`h-4 w-4 transition ${showPassed ? "rotate-180" : ""}`} /> عروض قلت إنها لا تناسبك (<span className="num">{hidden.length}</span>)
                </button>
                {showPassed && <div className="mt-4 grid gap-x-5 gap-y-7 sm:grid-cols-2 lg:grid-cols-3" data-client-passed>{hidden.map(card)}</div>}
              </section>
            )}
          </>
        ) : (
          <div className="card p-6 text-center" data-client-closed>
            <p className="text-sm text-slate-500">تقدر تشوف كل عروض {link.office.name || "المكتب"} من صفحتهم.</p>
            <a href={officeHref} className="btn-primary mt-4 inline-flex">صفحة عروض المكتب</a>
          </div>
        )}
        <div className="mt-12"><JoinNudge where="office" /></div>
      </main>
      {greeting && <a href={greeting} target="_blank" rel="noreferrer" className="fixed bottom-5 start-5 z-30 flex h-14 w-14 items-center justify-center rounded-full bg-[#25D366] text-white shadow-xl ring-4 ring-white transition hover:scale-105" aria-label="واتساب المكتب" data-client-wa><WaIcon className="h-7 w-7" /></a>}
    </div>
  );
}
