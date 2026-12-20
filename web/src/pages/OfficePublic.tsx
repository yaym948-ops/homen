import { addDoc, collection, doc, getDoc, getDocs, limit, query, where } from "firebase/firestore";
import { MapIcon } from "../components/MapLink";
import { BadgeCheck, Rotate3d, BedDouble, CheckCircle2, Loader2, MapPin, Navigation, Ruler, Search, SearchCheck } from "lucide-react";
import { WaIcon } from "../components/BrandIcons";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import { cardThemeOf, dealLabel, isHexColor, publicKey, type CardTheme, type ListingDeal, type PublicListing } from "../../../functions/src/core/broker";
import { GRADES, ZONES } from "../../../functions/src/core/zones";
import { LISTING_CATEGORIES } from "../../../functions/src/core/broker";
import { Mark } from "../components/Logo";
import { ErrorNote, Field, Modal, Money } from "../components/ui";
import { DimLine, JoinNudge, MOTIF, SKINS } from "../components/ListingCard";
import { brandVars, luminance, mixColor, paletteOf } from "../lib/cardThemes";
import { db, errorText } from "../lib/firebase";
import { normalizePhone, toHalalas } from "../lib/format";

/** The office page link: by its chosen name when it has one, else by the company id. */
export const officeUrl = (cid: string, slug?: string) => `${location.origin}/o/${slug || cid}`;

/** Public catalogue of an office: every published active listing, with filters for visitors. */
export function OfficePage() {
  const { cid: param = "" } = useParams();
  const [office, setOffice] = useState<{ cid: string; phone: string; named: boolean; about?: string; address?: string; fal?: string; mapUrl?: string; theme?: string; brandColor?: string } | undefined>(undefined);
  const [asking, setAsking] = useState(false);
  const [rows, setRows] = useState<PublicListing[] | null | undefined>(undefined);
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const [deal, setDeal] = useState<"" | ListingDeal>("");
  const [city, setCity] = useState("");
  const [zone, setZone] = useState("");
  const [grade, setGrade] = useState("");
  const [category, setCategory] = useState("");
  const [q, setQ] = useState("");

  // "/o/alnakheel" (a chosen name) or "/o/<company id>"; either way find the WhatsApp number.
  useEffect(() => {
    (async () => {
      const named = await getDoc(doc(db, "offices", param)).catch(() => null);
      const info = (x?: Record<string, unknown>) => ({ phone: (x?.phone as string) || "", about: x?.about as string | undefined, address: x?.address as string | undefined, fal: x?.fal as string | undefined, mapUrl: x?.mapUrl as string | undefined, theme: x?.theme as string | undefined, brandColor: x?.brandColor as string | undefined });
      if (named?.exists()) return setOffice({ cid: named.data().cid as string, named: true, ...info(named.data()) });
      const byCid = await getDocs(query(collection(db, "offices"), where("cid", "==", param), limit(1))).catch(() => null);
      const d = byCid?.docs[0];
      setOffice({ cid: param, named: !!d, ...info(d?.data()) });
    })();
  }, [param]);
  const cid = office?.cid ?? "";

  useEffect(() => {
    if (!cid) return;
    getDocs(query(collection(db, "publicListings"), where("cid", "==", cid), where("status", "==", "active")))
      .then(async (s) => {
        const list = s.docs.map((d) => d.data() as PublicListing).sort((a, b) => b.updatedAt - a.updatedAt);
        setRows(list);
        if (list[0]) document.title = `عروض ${list[0].companyName || "المكتب"}`;
        for (const l of list.filter((x) => x.photoCount > 0).slice(0, 60)) {
          const key = publicKey(l.cid, l.listingId);
          getDoc(doc(db, "publicListings", key, "photos", "0")).then((p) => { const d = p.data()?.data as string | undefined; if (d) setThumbs((t) => ({ ...t, [key]: d })); }).catch(() => undefined);
        }
      })
      .catch(() => setRows(null));
  }, [cid]);

  const all = rows ?? [];
  const cities = useMemo(() => [...new Set(all.map((l) => l.city))], [all]);
  const categories = useMemo(() => [...new Set(all.map((l) => l.category))], [all]);
  const term = q.trim();
  const shown = all.filter((l) => (!deal || l.deal === deal) && (!city || l.city === city) && (!zone || l.zone === zone) && (!grade || l.grade === grade) && (!category || l.category === category) && (!term || `${l.category} ${l.district} ${l.city} ${l.features ?? ""}`.includes(term)));
  const company = all[0]?.companyName || "";
  // The page dresses itself in the office's card template and colour.
  const theme = officeTheme(office?.theme, all);
  const brand = isHexColor(office?.brandColor) ? office!.brandColor : all.find((l) => isHexColor(l.brandColor))?.brandColor;
  const look = lookOf(theme, brand);
  const classic = theme === "classic";
  const phone = office?.phone || all.find((l) => l.contactPhone)?.contactPhone || "";
  const waHref = phone ? `https://wa.me/${phone}?text=${encodeURIComponent(`السلام عليكم، أتواصل من صفحة عروض ${company || "المكتب"}\n${location.href}`)}` : "";
  const extras = (
    <>
      {waHref && <a href={waHref} target="_blank" rel="noreferrer" className="fixed bottom-5 start-5 z-30 flex h-14 w-14 items-center justify-center rounded-full bg-[#25D366] text-white shadow-xl ring-4 ring-white transition hover:scale-105" aria-label="واتساب المكتب" data-office-wa><WaIcon className="h-7 w-7" /></a>}
      {office?.named && <AskModal open={asking} onClose={() => setAsking(false)} cid={cid} company={company} cities={[...new Set(all.map((l) => l.city))]} />}
    </>
  );
  const askBtn = office?.named ? <button className={classic ? "btn-gold" : "btn ring-1 ring-black/10"} style={classic ? undefined : { background: look.accent, color: look.btnInk }} onClick={() => setAsking(true)} data-office-ask><SearchCheck className="h-4 w-4" /> أبحث عن عقار</button> : null;
  const logo = all.find((l) => l.companyLogo)?.companyLogo;
  const zonesHere = ZONES.filter((z) => all.some((l) => l.zone === z && (!city || l.city === city)));
  const gradesHere = GRADES.filter((g) => all.some((l) => l.grade === g));
  const pill = (on: boolean) => ({
    className: `rounded px-3.5 py-1.5 text-sm font-semibold ring-1 transition ${on ? `${classic ? "tab-active" : ""} ring-transparent` : "bg-white text-slate-600 ring-slate-200 hover:ring-slate-300"}`,
    style: on && !classic ? { background: look.pill, color: look.pillInk } : undefined,
  });

  if (rows === undefined || office === undefined) return <div className="flex min-h-screen items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-brand-500" /></div>;
  if (rows === null || rows.length === 0) return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center" data-office-empty>
      <Mark className="h-12 w-12" />
      <h1 className="text-xl font-bold">لا عروض منشورة الآن</h1>
      <p className="text-sm text-slate-500">{askBtn ? "أخبرنا بما تبحث عنه ونرسل لك ما يناسبك فور توفره." : "عُد لاحقاً، أو تواصل مع المكتب مباشرة."}</p>
      {askBtn}
      {extras}
    </div>
  );

  return (
    <div className={`min-h-screen overflow-x-clip ${classic ? "bg-sand-50" : ""}`} style={classic ? undefined : { background: look.page, ...(theme === "brand" || theme === "poster" ? brandVars(brand, theme) : {}) }} data-office data-office-theme={theme}>
      {classic ? (
        <header className="hero-dusk relative overflow-hidden text-white" data-hero>
          <div className="najdi-light pointer-events-none absolute inset-0 opacity-70" />
          <div className="relative mx-auto max-w-6xl px-4 pb-16 pt-10 sm:px-8 sm:pt-14">
            <div className="flex items-center gap-4">
              {logo ? <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-white p-2 shadow-lg"><img src={logo} alt="" className="max-h-full max-w-full object-contain" /></span> : <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-white/10 ring-1 ring-white/20"><Mark className="h-10 w-10" tone="light" /></span>}
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#F1D78C]">عروض عقارية</p>
                <h1 className="truncate text-2xl font-bold !text-white sm:text-4xl" data-office-name>{company || "المكتب العقاري"}</h1>
                <p className="mt-1 text-sm text-white/70"><span className="num">{all.length}</span> عرض متاح · {cities.join("، ")}</p>
                {office?.fal && <p className="mt-2 inline-flex items-center gap-1 rounded bg-white/10 px-2.5 py-0.5 text-xs text-white/85 ring-1 ring-white/20" data-office-fal><BadgeCheck className="h-3.5 w-3.5 text-[#F1D78C]" /> رخصة فال <span className="num">{office.fal}</span></p>}
              </div>
            </div>
            {office?.about && <p className="mt-5 max-w-2xl text-[15px] leading-7 text-white/85" data-office-about>{office.about}</p>}
            {(askBtn || waHref) && (
              <div className="mt-6 flex flex-wrap gap-2">
                {askBtn}
                {waHref && <a href={waHref} target="_blank" rel="noreferrer" className="btn inline-flex items-center gap-2 rounded-xl bg-white/10 px-4 py-2 text-sm font-semibold text-white ring-1 ring-white/25 hover:bg-white/20" data-office-wa-hero><WaIcon className="h-4 w-4" /> واتساب المكتب</a>}
              </div>
            )}
            <span className="sadu-gold absolute inset-x-4 bottom-6 h-[6px] opacity-60 sm:inset-x-8" aria-hidden="true" />
          </div>
        </header>
      ) : (
        <OfficeHero theme={theme} brand={brand} look={look} logo={logo} name={company || "المكتب العقاري"} count={all.length} cities={cities.join("، ")} fal={office?.fal} about={office?.about} photos={all.map((l) => thumbs[publicKey(l.cid, l.listingId)]).filter(Boolean).slice(0, 3)}
          actions={(askBtn || waHref) && (
            <>
              {askBtn}
              {waHref && <a href={waHref} target="_blank" rel="noreferrer" className={`btn inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold ring-1 ${look.dark ? "bg-white/10 ring-white/25 hover:bg-white/20" : "bg-black/[0.04] ring-black/15 hover:bg-black/[0.08]"}`} style={{ color: look.ink }} data-office-wa-hero><WaIcon className="h-4 w-4" /> واتساب المكتب</a>}
            </>
          )} />
      )}

      <main className={`relative mx-auto max-w-6xl px-4 pb-28 sm:px-8 ${!classic && paletteOf(theme).motif ? "pt-6" : "-mt-8"}`}>
        <div className="card mb-6 space-y-3 p-4" data-office-filters>
          <div className="flex flex-wrap items-center gap-2">
            <label className="relative min-w-[12rem] flex-1">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input className="input ps-9" placeholder="ابحث بالحي أو النوع" value={q} onChange={(e) => setQ(e.target.value)} data-office-search />
            </label>
            {cities.length > 1 && <select className="input w-auto" value={city} onChange={(e) => { setCity(e.target.value); setZone(""); }} aria-label="المدينة" data-office-city><option value="">كل المدن</option>{cities.map((c) => <option key={c}>{c}</option>)}</select>}
            {categories.length > 1 && <select className="input w-auto" value={category} onChange={(e) => setCategory(e.target.value)} aria-label="نوع العقار" data-office-category><option value="">كل الأنواع</option>{categories.map((c) => <option key={c}>{c}</option>)}</select>}
          </div>
          <div className="chips items-center">
            {(["", "sale", "rent"] as const).map((d) => <button key={d || "all"} {...pill(deal === d)} onClick={() => setDeal(d)} data-office-deal={d || "all"}>{d ? dealLabel(d) : "الكل"}</button>)}
            {zonesHere.length > 0 && <span className="mx-1 h-5 w-px bg-slate-200" aria-hidden="true" />}
            {zonesHere.map((z) => <button key={z} {...pill(zone === z)} onClick={() => setZone(zone === z ? "" : z)} data-office-zone={z}>{z}{city ? ` ${city}` : ""}</button>)}
            {gradesHere.length > 0 && <span className="mx-1 h-5 w-px bg-slate-200" aria-hidden="true" />}
            {gradesHere.map((g) => <button key={g} {...pill(grade === g)} onClick={() => setGrade(grade === g ? "" : g)} data-office-grade={g}>فئة {g}</button>)}
          </div>
        </div>

        {shown.length === 0 ? (
          <div className="py-16 text-center text-slate-500">
            <p>لا عروض بهذا الفرز.</p>
            {askBtn && <p className="mt-3 text-sm">لم تجد ما تريد؟ <button className="font-bold text-brand-700 underline" onClick={() => setAsking(true)} data-office-ask-empty>أخبرنا بطلبك</button> ونرسل لك ما يناسبك.</p>}
          </div>
        ) : (
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3" data-office-list>
            {shown.map((l) => {
              const key = publicKey(l.cid, l.listingId);
              return <li key={key} className="reveal in"><OfficeCard l={l} thumb={thumbs[key]} theme={theme} brand={brand} /></li>;
            })}
          </ul>
        )}
        {askBtn && shown.length > 0 && (
          <div className="card mt-8 flex flex-wrap items-center justify-between gap-3 p-5" data-office-ask-card>
            <div><div className="font-bold">لم تجد ما تبحث عنه؟</div><div className="text-sm text-slate-500">اترك طلبك، ونرسل لك العروض المناسبة على واتساب فور نزولها.</div></div>
            {askBtn}
          </div>
        )}
        {(office?.address || office?.mapUrl) && (
          <div className="card mt-6 flex flex-wrap items-center justify-between gap-3 p-5" data-office-location>
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-transparent text-brand-700 ring-1 ring-inset ring-slate-200 dark:ring-white/15"><MapPin className="h-5 w-5" /></span>
              <div><div className="font-bold">موقع المكتب</div><div className="text-sm text-slate-500">{office.address || "على الخريطة"}</div></div>
            </div>
            {office.mapUrl && /^https:\/\//.test(office.mapUrl) && <a href={office.mapUrl} target="_blank" rel="noopener noreferrer nofollow" className="btn-ghost" data-office-map><Navigation className="h-4 w-4" /> الاتجاهات</a>}
          </div>
        )}
        {extras}
        <div className="mt-10"><JoinNudge where="office" /></div>
      </main>
    </div>
  );
}

/** The office page's template: the office's saved default, else the one most of its cards use. */
export function officeTheme(saved: unknown, rows: Pick<PublicListing, "cardTheme">[]): CardTheme {
  if (typeof saved === "string" && saved) return cardThemeOf(saved);
  const n = new Map<CardTheme, number>();
  for (const l of rows) { const t = cardThemeOf(l.cardTheme); n.set(t, (n.get(t) ?? 0) + 1); }
  return [...n].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "classic";
}

export type Look = { bg: string; ink: string; muted: string; accent: string; btnInk: string; page: string; pill: string; pillInk: string; dark: boolean };
/** Dark or white text, whichever reads better on `c` (WCAG contrast). */
const inkOn = (c: string) => { const L = luminance(c); return (L + 0.05) / 0.0557 >= 1.05 / (L + 0.05) ? "#111113" : "#FFFFFF"; };

/** The colours of the page's top band and controls, taken from the template's palette. */
export function lookOf(theme: CardTheme, brand?: string): Look {
  const p = paletteOf(theme, brand);
  let bg = p.footBg, ink = p.footText, muted = p.footMuted, accent = p.accent;
  if (theme === "brand") { bg = p.bg; ink = p.ink; muted = p.muted; accent = p.ink; }
  else if (theme === "poster" || theme === "blueprint") { bg = p.bg; ink = "#FFFFFF"; muted = "rgba(255,255,255,0.72)"; }
  else if (theme === "magazine") { bg = "#FFFFFF"; ink = "#111111"; muted = "#707070"; accent = "#C8102E"; }
  const dark = luminance(bg) < 0.4;
  const page = theme === "brand" || theme === "poster" ? mixColor(p.tint ?? p.bg, "#FFFFFF", 0.9)
    : luminance(p.bg) > 0.4 ? mixColor(p.bg, "#FFFFFF", 0.55) : mixColor(bg, "#FFFFFF", 0.9);
  const pill = dark ? bg : ink;
  return { bg, ink, muted, accent, btnInk: inkOn(accent), page, pill, pillInk: inkOn(pill), dark };
}

/** The top band, shaped like the template: an arch window, a poster, a blueprint plate, a photo collage… */
function OfficeHero({ theme, brand, look, logo, name, count, cities, fal, about, photos, actions }: {
  theme: CardTheme; brand?: string; look: Look; logo?: string; name: string; count: number; cities: string; fal?: string; about?: string; photos: string[]; actions: ReactNode;
}) {
  const p = paletteOf(theme, brand);
  const { layout, motif } = p;
  const arch = layout === "arch", poster = layout === "poster", plan = layout === "blueprint", full = !!p.full, mag = layout === "titleTop";
  const backdrop = (poster || full) && photos[0];
  const logoBox = logo
    ? <span className={`flex shrink-0 items-center justify-center rounded-2xl bg-white p-2 shadow-lg ${arch ? "h-14 w-14" : "h-16 w-16"}`} data-office-logo><img src={logo} alt="" className="max-h-full max-w-full object-contain" /></span>
    : <span className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl ring-1 ${look.dark ? "bg-white/10 ring-white/20" : "bg-black/5 ring-black/10"}`}><Mark className="h-10 w-10" tone={look.dark ? "light" : "color"} /></span>;
  const info = (
    <div className={`min-w-0 ${arch ? "text-center" : ""}`}>
      <p className="text-sm font-semibold" style={{ color: look.accent }}>{plan ? <>عروض عقارية <span dir="ltr" className="ms-2 font-mono text-[10px] tracking-[0.25em] opacity-70">PLAN</span></> : "عروض عقارية"}</p>
      <h1 className={`font-bold ${mag ? "mt-1 text-4xl leading-[1.05] sm:text-6xl" : "truncate text-2xl sm:text-4xl"}`} style={{ color: look.ink }} data-office-name>{name}</h1>
      {!poster && <p className="mt-1 text-sm" style={{ color: look.muted }}><span className="num">{count}</span> عرض متاح · {cities}</p>}
      {poster && cities && <p className="mt-1 text-sm" style={{ color: look.muted }}>{cities}</p>}
      {fal && <p className={`mt-2 inline-flex items-center gap-1 rounded px-2.5 py-0.5 text-xs ring-1 ${look.dark ? "bg-white/10 ring-white/20" : "bg-black/[0.04] ring-black/10"}`} style={{ color: look.ink }} data-office-fal><BadgeCheck className="h-3.5 w-3.5" style={{ color: look.accent }} /> رخصة فال <span className="num">{fal}</span></p>}
    </div>
  );
  const corner = ["-start-1 -top-1 border-s-2 border-t-2", "-end-1 -top-1 border-e-2 border-t-2", "-start-1 -bottom-1 border-s-2 border-b-2", "-end-1 -bottom-1 border-e-2 border-b-2"];

  return (
    <header className={`relative overflow-hidden ${plan ? "bp-grid" : ""}`} style={{ backgroundColor: look.bg, color: look.ink }} data-office-hero={theme} data-office-layout={layout ?? (full ? "full" : "plain")}>
      {backdrop && (
        <>
          <img src={photos[0]} alt="" className="absolute inset-0 h-full w-full object-cover" data-office-hero-photo />
          {poster && <span className="absolute inset-0 mix-blend-color" style={{ background: p.tint }} aria-hidden="true" />}
          <span className="absolute inset-0" style={{ background: poster ? `linear-gradient(to top, ${look.bg} 12%, ${look.bg}d9 50%, ${look.bg}73)` : "linear-gradient(to top, rgba(0,0,0,.92), rgba(0,0,0,.6) 55%, rgba(0,0,0,.2))" }} aria-hidden="true" />
        </>
      )}
      {!backdrop && !plan && !mag && look.dark && <div className="najdi-light pointer-events-none absolute inset-0 opacity-60" />}
      <div className={`relative mx-auto max-w-6xl px-4 sm:px-8 ${motif ? "pb-14" : "pb-16"} ${backdrop && full ? "pt-28 sm:pt-40" : "pt-10 sm:pt-14"}`}>
        {layout === "collage" && photos.length > 0 ? (
          <div className="grid items-center gap-8 sm:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
            <div>
              <div className="flex items-center gap-4">{logoBox}{info}</div>
              {about && <p className="mt-5 max-w-2xl text-[15px] leading-7" style={{ color: look.muted }} data-office-about>{about}</p>}
              {actions && <div className="mt-6 flex flex-wrap gap-2">{actions}</div>}
            </div>
            <div className="relative" data-office-mosaic>
              <span className="absolute -bottom-3 -end-3 h-full w-full rounded-2xl" style={{ background: look.accent }} aria-hidden="true" />
              <div className={`relative grid h-56 gap-2 overflow-hidden rounded-2xl sm:h-64 ${photos.length > 1 ? "grid-cols-[3fr_2fr] grid-rows-2" : ""}`}>
                {photos.map((src, i) => <img key={i} src={src} alt="" className={`h-full w-full object-cover ${i === 0 && photos.length > 1 ? "row-span-2" : ""} ${photos.length === 2 && i === 1 ? "row-span-2" : ""}`} />)}
              </div>
            </div>
          </div>
        ) : arch ? (
          <div className="flex flex-col items-center text-center">
            <span className="rounded-t-full p-[5px] pb-0" style={{ background: look.accent, boxShadow: `0 0 0 10px ${mixColor(look.bg, "#FFFFFF", 0.1)}` }} data-office-arch>
              <span className="flex h-36 w-28 items-end justify-center rounded-t-full pb-5" style={{ background: p.bg }}>{logoBox}</span>
            </span>
            <div className="mt-7">{info}</div>
            <div className="mt-4 flex items-center justify-center gap-2" style={{ color: look.accent }} aria-hidden="true"><span className="h-px w-16 bg-current" /><span className="h-2.5 w-2.5 rotate-45 bg-current" /><span className="h-px w-16 bg-current" /></div>
            {about && <p className="mt-4 max-w-2xl text-[15px] leading-7" style={{ color: look.muted }} data-office-about>{about}</p>}
            {actions && <div className="mt-6 flex flex-wrap justify-center gap-2">{actions}</div>}
          </div>
        ) : (
          <>
            <div className={`relative flex items-center gap-4 ${plan ? "w-fit max-w-full p-5 sm:p-6" : ""}`}>
              {plan && corner.map((c) => <span key={c} className={`pointer-events-none absolute h-5 w-5 ${c}`} style={{ borderColor: look.accent }} aria-hidden="true" />)}
              {!mag && logoBox}{info}{mag && <span className="ms-auto hidden sm:block">{logoBox}</span>}
            </div>
            {mag && <div className="mt-4 h-1.5" style={{ background: look.ink }} aria-hidden="true" />}
            {poster && (
              <div className="mt-6 flex items-end gap-3" data-office-big-count>
                <span className="num font-display text-[clamp(4.5rem,22vw,9rem)] leading-[0.8] tracking-tight">{count}</span>
                <span className="pb-2 text-lg font-bold leading-tight" style={{ color: look.accent }}>عرض متاح<br />الآن</span>
              </div>
            )}
            {plan && <div className="mt-5 max-w-md"><DimLine label={`${count} عرض متاح`} /></div>}
            {about && <p className="mt-5 max-w-2xl text-[15px] leading-7" style={{ color: look.muted }} data-office-about>{about}</p>}
            {actions && <div className="mt-6 flex flex-wrap gap-2">{actions}</div>}
          </>
        )}
        {!motif && !mag && (theme === "night"
          ? <span className="sadu-gold absolute inset-x-4 bottom-6 h-[6px] opacity-60 sm:inset-x-8" aria-hidden="true" />
          : <span className={`absolute bottom-6 h-1 w-16 rounded-full ${arch ? "inset-x-0 mx-auto" : "start-4 sm:start-8"}`} style={{ background: look.accent }} aria-hidden="true" />)}
      </div>
      {motif && <span className={`pointer-events-none absolute inset-x-0 bottom-0 block ${MOTIF[motif][0]}`} aria-hidden="true" data-office-motif={motif} />}
    </header>
  );
}

/** One listing in the office grid, dressed in the office's template (a lighter cousin of the ad card). */
export function OfficeCard({ l, thumb, theme, brand }: { l: PublicListing; thumb?: string; theme: CardTheme; brand?: string }) {
  const key = publicKey(l.cid, l.listingId);
  const k = SKINS[theme];
  const p = paletteOf(theme, brand);
  const { layout, motif } = p;
  const full = !!k.overlay && !!thumb;
  const poster = layout === "poster" && !!thumb;
  const price = <>{l.price > 0 ? <Money h={l.price} /> : "عند التواصل"}{l.deal === "rent" && l.price > 0 && <span className="text-xs font-normal opacity-60"> / سنوياً</span>}{l.previousPrice && l.previousPrice > l.price && l.status === "active" && <span className="ms-1.5 align-middle text-xs font-normal line-through opacity-60" data-office-was><Money h={l.previousPrice} /></span>}</>;
  const deal = <span className={`rounded-full px-2.5 py-1 text-xs font-bold shadow ${k.deal(l.deal === "sale")}`} data-office-deal-tag>{dealLabel(l.deal)}</span>;
  const title = `${l.category} في ${l.district}`;
  const place = l.zone ? `${l.zone} ${l.city}` : l.city;
  const masthead = layout === "titleTop" || layout === "blueprint";
  return (
    <Link to={`/l/${key}?s=office`} className={`group flex h-full flex-col overflow-hidden rounded-[24px] border shadow-sm transition duration-300 hover:-translate-y-0.5 hover:shadow-lg ${k.card}`} data-office-card data-card-theme={theme}>
      {layout === "priceTop" && (
        <div className="relative bg-[#111113] px-4 py-3 text-white" data-office-card-price>
          <div className="font-display text-2xl leading-none">{price}</div>
          <span className="absolute bottom-0 start-4 h-1 w-10 rounded-t bg-[#F2C94C]" aria-hidden="true" />
        </div>
      )}
      {layout === "titleTop" && (
        <div className="px-4 pb-3 pt-4">
          <div className="flex items-center gap-2 text-xs font-bold"><span className="text-[#C8102E]">{dealLabel(l.deal)}</span><span className={k.muted}>· {l.category}</span></div>
          <h2 className={`mt-1 font-display text-xl leading-tight ${k.title}`}>{title}</h2>
          <div className="mt-2.5 h-1 bg-[#111111]" aria-hidden="true" />
        </div>
      )}
      {layout === "blueprint" && (
        <div className="flex items-center justify-between px-5 pt-4 text-xs font-bold">
          <span className="text-[#9FD3FF]">{dealLabel(l.deal)} · {l.category}</span>
          <span dir="ltr" className="font-mono text-[10px] tracking-[0.2em] text-white/60">PLAN</span>
        </div>
      )}
      <div className={`relative ${
        layout === "inset" ? "m-3 mb-0 overflow-hidden rounded-[18px]"
        : layout === "titleTop" ? "mx-4"
        : layout === "arch" ? "mx-8 mt-5 rounded-t-full bg-[#C98B4E] p-[4px] pb-0 shadow-[0_0_0_10px_#E6D8C1]"
        : layout === "blueprint" ? "mx-6 mt-3 bg-white p-1"
        : layout === "collage" ? "m-3 mb-0 overflow-hidden rounded-[14px]" : ""}`}>
        {layout === "blueprint" && ["-start-2.5 -top-2.5 border-s-2 border-t-2", "-end-2.5 -top-2.5 border-e-2 border-t-2", "-start-2.5 -bottom-2.5 border-s-2 border-b-2", "-end-2.5 -bottom-2.5 border-e-2 border-b-2"].map((c) => (
          <span key={c} className={`pointer-events-none absolute h-4 w-4 border-[#9FD3FF] ${c}`} aria-hidden="true" />
        ))}
        <div className={`relative overflow-hidden ${k.plain} ${layout === "arch" ? "aspect-square rounded-t-full" : full ? "aspect-[4/5]" : "aspect-[4/3]"}`}>
          {thumb ? <img src={thumb} alt="" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" /> : <div className="flex h-full items-center justify-center"><Mark className="h-12 w-12 opacity-60" tone="light" /></div>}
          {poster && (
            <>
              <span className="pointer-events-none absolute inset-0 bg-[color:var(--k-tint)] mix-blend-color" aria-hidden="true" data-card-tint />
              <span className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-[color:var(--k-bg)] to-transparent" aria-hidden="true" />
            </>
          )}
          {full && (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/55 to-transparent px-4 pb-4 pt-16 text-white" data-office-card-overlay>
              <h2 className="font-display text-xl leading-tight !text-white">{title}</h2>
              <div className="mt-1 font-display text-2xl leading-none">{price}</div>
            </div>
          )}
          {!masthead && layout !== "arch" && <span className="absolute start-3 top-3">{deal}</span>}
          {l.grade && <span className={`absolute top-3 rounded bg-[#F1D78C] px-2.5 py-1 text-xs font-bold text-ink-900 shadow ${layout === "arch" ? "inset-x-0 mx-auto w-fit" : "end-3"}`}>فئة {l.grade}</span>}
          {l.media && !full && <span className={`absolute bottom-3 start-3 inline-flex items-center gap-1 rounded bg-black/55 px-2 py-1 text-[11px] font-semibold text-white ${poster ? "hidden" : ""}`} data-office-media><Rotate3d className="h-3 w-3" />{l.media === "spin" ? "⁦360°⁩" : "متحركة"}</span>}
          {motif && <span className={`pointer-events-none absolute inset-x-0 bottom-0 block ${MOTIF[motif][0]}`} aria-hidden="true" />}
        </div>
        {layout === "collage" && <span className="absolute bottom-0 end-0 h-1.5 w-1/3 bg-[#E4572E]" aria-hidden="true" />}
      </div>
      <div className={`flex flex-1 flex-col p-4 ${layout === "arch" ? "text-center" : ""} ${layout === "blueprint" ? "pt-5" : ""}`}>
        {poster && <div className="relative z-10 -mt-12 whitespace-nowrap font-display text-[clamp(1.9rem,8vw,2.5rem)] leading-none text-white" data-office-card-price>{price}</div>}
        {layout === "arch" && <div className="mb-1 flex justify-center">{deal}</div>}
        {!full && layout !== "titleTop" && <h2 className={`font-bold ${poster ? "mt-3" : ""} ${k.title}`}>{title}</h2>}
        <p className={`mt-0.5 flex items-center gap-1 text-sm ${k.muted} ${layout === "arch" ? "justify-center" : ""}`}><MapPin className="h-3.5 w-3.5 shrink-0" />{place}{l.mapUrl && <MapIcon url={l.mapUrl} label="الموقع" inLink className="ms-1.5" />}</p>
        {layout === "arch" && <div className="mt-3 flex items-center justify-center gap-2 text-[#C98B4E]" aria-hidden="true"><span className="h-px w-10 bg-current" /><span className="h-2 w-2 rotate-45 bg-current" /><span className="h-px w-10 bg-current" /></div>}
        {!full && !poster && layout !== "priceTop" && <div className={`mt-2 font-display text-xl font-bold ${k.price}`} data-office-card-price>{price}</div>}
        {layout === "blueprint" && l.areaSqm ? <div className="mt-3"><DimLine label={`${l.areaSqm.toLocaleString("en-US")} م²`} /></div> : null}
        {((l.areaSqm && layout !== "blueprint") || l.rooms) ? (
          <div className={`mt-auto flex gap-3 pt-3 text-xs ${k.muted} ${layout === "arch" ? "justify-center" : ""}`}>
            {l.areaSqm && layout !== "blueprint" ? <span className="flex items-center gap-1"><Ruler className="h-3.5 w-3.5" /><span className="num">{l.areaSqm}</span> م²</span> : null}
            {l.rooms ? <span className="flex items-center gap-1"><BedDouble className="h-3.5 w-3.5" /><span className="num">{l.rooms}</span> غرف</span> : null}
          </div>
        ) : null}
      </div>
    </Link>
  );
}

/** «أبحث عن عقار»: a visitor leaves what they want; it lands in the office's clients as a new request. */
function AskModal({ open, onClose, cid, company, cities }: { open: boolean; onClose: () => void; cid: string; company: string; cities: string[] }) {
  const [f, setF] = useState({ name: "", phone: "", deal: "rent" as ListingDeal, city: cities[0] ?? "", category: "", zones: [] as string[], grade: "", budget: "", notes: "", website: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  const pill = (on: boolean) => `rounded px-3 py-1 text-sm font-semibold ring-1 transition ${on ? "tab-active ring-transparent" : "bg-white text-slate-600 ring-slate-200"}`;

  async function send() {
    setError("");
    const phone = normalizePhone(f.phone) ?? "";
    if (f.name.trim().length < 2) return setError("اكتب اسمك.");
    if (!/^[0-9]{9,15}$/.test(phone)) return setError("رقم الجوال غير صحيح.");
    if (f.website) return setDone(true); // filled by bots only
    setBusy(true);
    try {
      await addDoc(collection(db, "companies", cid, "leads"), {
        name: f.name.trim().slice(0, 60), phone, deal: f.deal, city: f.city.trim().slice(0, 40),
        categories: f.category ? [f.category] : [], districts: [], zones: f.zones, grade: f.grade,
        budgetMin: 0, budgetMax: f.budget ? toHalalas(f.budget) : 0, notes: f.notes.trim().slice(0, 500),
        status: "new", createdAt: Date.now(), createdBy: "public", source: "office",
      });
      setDone(true);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} title="أبحث عن عقار" onClose={onClose}>
      {done ? (
        <div className="space-y-3 py-6 text-center" data-ask-done>
          <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-500" />
          <div className="text-lg font-bold">وصل طلبك</div>
          <p className="text-sm text-slate-500">سيتواصل معك {company || "المكتب"} بالعروض المناسبة.</p>
          <button className="btn-primary" onClick={onClose}>تم</button>
        </div>
      ) : (
        <div className="space-y-3" data-ask-form>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="الاسم"><input className="input" value={f.name} onChange={(e) => set({ name: e.target.value })} data-ask-name /></Field>
            <Field label="الجوال (واتساب)"><input className="input" dir="ltr" inputMode="tel" placeholder="05XXXXXXXX" value={f.phone} onChange={(e) => set({ phone: e.target.value })} data-ask-phone /></Field>
          </div>
          <div className="chips">
            {(["rent", "sale"] as const).map((d) => <button key={d} type="button" className={pill(f.deal === d)} onClick={() => set({ deal: d })} data-ask-deal={d}>{d === "rent" ? "إيجار" : "شراء"}</button>)}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="المدينة"><input className="input" list="ask-cities" value={f.city} onChange={(e) => set({ city: e.target.value })} data-ask-city /><datalist id="ask-cities">{cities.map((c) => <option key={c} value={c} />)}</datalist></Field>
            <Field label="نوع العقار"><select className="input" value={f.category} onChange={(e) => set({ category: e.target.value })} data-ask-category><option value="">أي نوع</option>{LISTING_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></Field>
          </div>
          <Field label="الجهة المفضلة">
            <div className="chips">{ZONES.map((z) => <button key={z} type="button" className={pill(f.zones.includes(z))} onClick={() => set({ zones: f.zones.includes(z) ? f.zones.filter((x) => x !== z) : [...f.zones, z] })} data-ask-zone={z}>{z}</button>)}</div>
          </Field>
          <Field label="الفئة">
            <div className="chips">{["", ...GRADES].map((g) => <button key={g || "any"} type="button" className={pill(f.grade === g)} onClick={() => set({ grade: g })} data-ask-grade={g || "any"}>{g ? `فئة ${g}` : "أي فئة"}</button>)}</div>
          </Field>
          <Field label={f.deal === "rent" ? "أقصى إيجار سنوي (ريال)" : "أقصى ميزانية (ريال)"}><input className="input num" inputMode="numeric" value={f.budget} onChange={(e) => set({ budget: e.target.value.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632)).replace(/\D/g, "") })} data-ask-budget /></Field>
          <Field label="ملاحظات"><textarea className="input min-h-[4rem]" maxLength={500} placeholder="مثال: ٣ غرف، قريب من مدرسة" value={f.notes} onChange={(e) => set({ notes: e.target.value })} data-ask-notes /></Field>
          <input className="hidden" tabIndex={-1} autoComplete="off" value={f.website} onChange={(e) => set({ website: e.target.value })} aria-hidden="true" />
          {error && <ErrorNote text={error} />}
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-slate-400">يصل طلبك للمكتب فقط، ويتواصل معك على واتساب.</p>
            <button className="btn-gold" disabled={busy} onClick={send} data-ask-send>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null} أرسل الطلب</button>
          </div>
        </div>
      )}
    </Modal>
  );
}
