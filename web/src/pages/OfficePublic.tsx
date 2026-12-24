import { addDoc, collection, doc, getDoc, getDocs, limit, query, where } from "firebase/firestore";
import { MapIcon } from "../components/MapLink";
import { BadgeCheck, Rotate3d, BedDouble, CheckCircle2, Loader2, MapPin, Navigation, Ruler, Search, SearchCheck } from "lucide-react";
import { WaIcon } from "../components/BrandIcons";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { dealLabel, publicKey, type ListingDeal, type PublicListing } from "../../../functions/src/core/broker";
import { GRADES, ZONES } from "../../../functions/src/core/zones";
import { LISTING_CATEGORIES } from "../../../functions/src/core/broker";
import { Mark } from "../components/Logo";
import { ErrorNote, Field, Modal, Money } from "../components/ui";
import { JoinNudge } from "../components/ListingCard";
import { db, errorText } from "../lib/firebase";
import { normalizePhone, toHalalas } from "../lib/format";

/** The office page link: by its chosen name when it has one, else by the company id. */
export const officeUrl = (cid: string, slug?: string) => `${location.origin}/o/${slug || cid}`;

/** Public catalogue of an office: every published active listing, with filters for visitors. */
export function OfficePage() {
  const { cid: param = "" } = useParams();
  const [office, setOffice] = useState<{ cid: string; phone: string; named: boolean; about?: string; address?: string; fal?: string; mapUrl?: string } | undefined>(undefined);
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
      const info = (x?: Record<string, unknown>) => ({ phone: (x?.phone as string) || "", about: x?.about as string | undefined, address: x?.address as string | undefined, fal: x?.fal as string | undefined, mapUrl: x?.mapUrl as string | undefined });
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
  // The floating WhatsApp button waits until the header (which has its own WhatsApp button) is scrolled away.
  const heroRef = useRef<HTMLElement>(null);
  const [floatWa, setFloatWa] = useState(false);
  useEffect(() => {
    const check = () => { const h = heroRef.current; setFloatWa(!h || h.getBoundingClientRect().bottom < 40); };
    check();
    window.addEventListener("scroll", check, { passive: true });
    return () => window.removeEventListener("scroll", check);
  }, [rows, office]);
  const cities = useMemo(() => [...new Set(all.map((l) => l.city))], [all]);
  const categories = useMemo(() => [...new Set(all.map((l) => l.category))], [all]);
  const term = q.trim();
  const shown = all.filter((l) => (!deal || l.deal === deal) && (!city || l.city === city) && (!zone || l.zone === zone) && (!grade || l.grade === grade) && (!category || l.category === category) && (!term || `${l.category} ${l.district} ${l.city} ${l.features ?? ""}`.includes(term)));
  const company = all[0]?.companyName || "";
  const phone = office?.phone || all.find((l) => l.contactPhone)?.contactPhone || "";
  const waHref = phone ? `https://wa.me/${phone}?text=${encodeURIComponent(`السلام عليكم، أتواصل من صفحة عروض ${company || "المكتب"}\n${location.href}`)}` : "";
  const extras = (
    <>
      {waHref && <a href={waHref} target="_blank" rel="noreferrer" tabIndex={floatWa ? 0 : -1} aria-hidden={!floatWa} className={`fixed bottom-4 start-4 z-30 flex h-12 w-12 items-center justify-center rounded-full bg-[#1A3828] text-white shadow-xl ring-4 ring-white transition duration-300 hover:scale-105 dark:ring-[#0B0D0C] sm:bottom-5 sm:start-5 sm:h-14 sm:w-14 ${floatWa ? "opacity-100" : "pointer-events-none translate-y-3 opacity-0"}`} aria-label="واتساب المكتب" data-office-wa={floatWa ? "on" : "off"}><WaIcon className="h-6 w-6 sm:h-7 sm:w-7" /></a>}
      {office?.named && <AskModal open={asking} onClose={() => setAsking(false)} cid={cid} company={company} cities={[...new Set(all.map((l) => l.city))]} />}
    </>
  );
  const askBtn = office?.named ? <button className="btn-gold" onClick={() => setAsking(true)} data-office-ask><SearchCheck className="h-4 w-4" /> أبحث عن عقار</button> : null;
  const logo = all.find((l) => l.companyLogo)?.companyLogo;
  const zonesHere = ZONES.filter((z) => all.some((l) => l.zone === z && (!city || l.city === city)));
  const gradesHere = GRADES.filter((g) => all.some((l) => l.grade === g));
  const pill = (on: boolean) => ({
    className: `rounded px-3.5 py-1.5 text-sm font-semibold ring-1 transition ${on ? "tab-active ring-transparent" : "bg-white text-slate-600 ring-slate-200 hover:ring-slate-300"}`,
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
    <div className="min-h-screen overflow-x-clip bg-sand-50" data-office>
      <header ref={heroRef} className="hero-dusk relative overflow-hidden text-white" data-hero>
          <div className="relative mx-auto max-w-6xl px-4 pb-14 pt-8 sm:px-8 sm:pb-16 sm:pt-14">
            <div className="flex items-center gap-4">
              {logo ? <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-white p-2 shadow-lg"><img src={logo} alt="" className="max-h-full max-w-full object-contain" /></span> : <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-white/10 ring-1 ring-white/20"><Mark className="h-10 w-10" tone="light" /></span>}
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#CBB07E]">عروض عقارية</p>
                <h1 className="truncate text-2xl font-bold !text-white sm:text-4xl" data-office-name>{company || "المكتب العقاري"}</h1>
                <p className="mt-1 text-sm text-white/70"><span className="num">{all.length}</span> عرض متاح · {cities.join("، ")}</p>
                {office?.fal && <p className="mt-2 inline-flex items-center gap-1 rounded bg-white/10 px-2.5 py-0.5 text-xs text-white/85 ring-1 ring-white/20" data-office-fal><BadgeCheck className="h-3.5 w-3.5 text-[#CBB07E]" /> رخصة فال <span className="num">{office.fal}</span></p>}
              </div>
            </div>
            {office?.about && <p className="mt-5 max-w-2xl text-[15px] leading-7 text-white/85" data-office-about>{office.about}</p>}
            {(askBtn || waHref) && (
              <div className={`mt-6 grid gap-2 [&>*]:justify-center sm:flex sm:flex-wrap ${askBtn && waHref ? "grid-cols-2" : "grid-cols-1"}`} data-office-hero-actions>
                {askBtn}
                {waHref && <a href={waHref} target="_blank" rel="noreferrer" className="btn inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-white/10 px-4 py-2 text-sm font-semibold text-white ring-1 ring-white/25 hover:bg-white/20" data-office-wa-hero><WaIcon className="h-4 w-4" /> واتساب المكتب</a>}
              </div>
            )}
          </div>
        </header>

      <main className={`relative mx-auto max-w-6xl px-4 pb-28 sm:px-8 -mt-8`}>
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
              return <li key={key} className="reveal in"><OfficeCard l={l} thumb={thumbs[key]} /></li>;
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

/** One listing in the office grid: a lighter cousin of the listing card, in the same design. */
export function OfficeCard({ l, thumb }: { l: PublicListing; thumb?: string }) {
  const key = publicKey(l.cid, l.listingId);
  const price = <>{l.price > 0 ? <Money h={l.price} /> : "عند التواصل"}{l.deal === "rent" && l.price > 0 && <span className="text-xs font-normal opacity-60"> / سنوياً</span>}</>;
  const was = l.previousPrice && l.previousPrice > l.price && l.status === "active" ? l.previousPrice : 0;
  const place = l.zone ? `${l.zone} ${l.city}` : l.city;
  return (
    <Link to={`/l/${key}?s=office`} className="group flex h-full flex-col overflow-hidden rounded-[24px] border border-[#CBB07E] bg-white text-[#0B0D0C] shadow-sm dark:border-[#CBB07E]/40 dark:text-[#F4ECE1] transition duration-300 hover:-translate-y-0.5 hover:shadow-lg dark:border-white/10" data-office-card>
      <div className={`relative overflow-hidden bg-[#0B0D0C] sm:aspect-[4/3] ${thumb ? "aspect-[16/10]" : "aspect-[3/1]"}`} data-office-photo>
        {thumb ? <img src={thumb} alt="" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" /> : <div className="flex h-full items-center justify-center"><Mark className="h-9 w-9 opacity-60 sm:h-12 sm:w-12" tone="light" /></div>}
        <span className="absolute start-3 top-3 rounded-full bg-white/95 px-2.5 py-1 text-xs font-bold text-[#0B0D0C] shadow ring-1 ring-[#CBB07E] dark:bg-black/60 dark:text-[#F4ECE1] dark:ring-[#CBB07E]/60" data-office-deal-tag>{dealLabel(l.deal)}</span>
        {l.grade && <span className="absolute end-3 top-3 rounded bg-[#CBB07E] px-2.5 py-1 text-xs font-bold text-ink-900 shadow">فئة {l.grade}</span>}
        {l.media && <span className="absolute bottom-3 start-3 inline-flex items-center gap-1 rounded bg-black/55 px-2 py-1 text-[11px] font-semibold text-white" data-office-media><Rotate3d className="h-3 w-3" />{l.media === "spin" ? "⁦360°⁩" : "متحركة"}</span>}
      </div>
      <div className="flex flex-1 flex-col p-4">
        <h2 className="font-bold">{l.category} في {l.district}</h2>
        <p className="mt-0.5 flex items-center gap-1 text-sm text-[#6E685F] dark:text-slate-400"><MapPin className="h-3.5 w-3.5 shrink-0" />{place}{l.mapUrl && <MapIcon url={l.mapUrl} label="الموقع" inLink className="ms-1.5" />}</p>
        <div className="mt-2 font-display text-xl font-bold text-[#0B0D0C] dark:text-white" data-office-card-price>{price}</div>
        {was > 0 && <div className="text-xs text-[#6E685F] dark:text-slate-400" data-office-was>بدلاً من <span className="line-through"><Money h={was} /></span></div>}
        {(l.areaSqm || l.rooms) ? (
          <div className="mt-auto flex gap-3 border-t border-[#CBB07E] pt-3 text-xs text-[#6E685F] dark:border-white/10 dark:text-slate-400">
            {l.areaSqm ? <span className="flex items-center gap-1"><Ruler className="h-3.5 w-3.5 text-[#7D6536]" strokeWidth={1.5} /><span className="num">{l.areaSqm}</span> م²</span> : null}
            {l.rooms ? <span className="flex items-center gap-1"><BedDouble className="h-3.5 w-3.5 text-[#7D6536]" strokeWidth={1.5} /><span className="num">{l.rooms}</span> غرف</span> : null}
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
