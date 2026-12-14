import { collection, doc, getDoc, getDocs, query, where } from "firebase/firestore";
import { BedDouble, Loader2, MapPin, Ruler, Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { dealLabel, publicKey, type ListingDeal, type PublicListing } from "../../../functions/src/core/broker";
import { GRADES, ZONES } from "../../../functions/src/core/zones";
import { Mark } from "../components/Logo";
import { Money } from "../components/ui";
import { db } from "../lib/firebase";

export const officeUrl = (cid: string) => `${location.origin}/o/${cid}`;

/** Public catalogue of an office: every published active listing, with filters for visitors. */
export function OfficePage() {
  const { cid = "" } = useParams();
  const [rows, setRows] = useState<PublicListing[] | null | undefined>(undefined);
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const [deal, setDeal] = useState<"" | ListingDeal>("");
  const [city, setCity] = useState("");
  const [zone, setZone] = useState("");
  const [grade, setGrade] = useState("");
  const [category, setCategory] = useState("");
  const [q, setQ] = useState("");

  useEffect(() => {
    getDocs(query(collection(db, "publicListings"), where("cid", "==", cid), where("status", "==", "active")))
      .then(async (s) => {
        const list = s.docs.map((d) => d.data() as PublicListing).sort((a, b) => b.updatedAt - a.updatedAt);
        setRows(list);
        if (list[0]) document.title = `عروض ${list[0].companyName || "المكتب"} | homeN`;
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
  const logo = all.find((l) => l.companyLogo)?.companyLogo;
  const zonesHere = ZONES.filter((z) => all.some((l) => l.zone === z && (!city || l.city === city)));
  const gradesHere = GRADES.filter((g) => all.some((l) => l.grade === g));
  const pill = (on: boolean) => `rounded-full px-3.5 py-1.5 text-sm font-semibold ring-1 transition ${on ? "tab-active ring-transparent" : "bg-white text-slate-600 ring-slate-200 hover:ring-slate-300"}`;

  if (rows === undefined) return <div className="flex min-h-screen items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-brand-500" /></div>;
  if (rows === null || rows.length === 0) return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center" data-office-empty>
      <Mark className="h-12 w-12" />
      <h1 className="text-xl font-bold">لا عروض منشورة الآن</h1>
      <p className="text-sm text-slate-500">عُد لاحقاً، أو تواصل مع المكتب مباشرة.</p>
    </div>
  );

  return (
    <div className="min-h-screen overflow-x-clip bg-sand-50" data-office>
      <header className="hero-dusk relative overflow-hidden text-white" data-hero>
        <div className="najdi-light pointer-events-none absolute inset-0 opacity-70" />
        <div className="relative mx-auto max-w-6xl px-4 pb-16 pt-10 sm:px-8 sm:pt-14">
          <div className="flex items-center gap-4">
            {logo ? <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-white p-2 shadow-lg"><img src={logo} alt="" className="max-h-full max-w-full object-contain" /></span> : <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-white/10 ring-1 ring-white/20"><Mark className="h-10 w-10" tone="light" /></span>}
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#F1D78C]">عروض عقارية</p>
              <h1 className="truncate text-2xl font-bold !text-white sm:text-4xl" data-office-name>{company || "المكتب العقاري"}</h1>
              <p className="mt-1 text-sm text-white/70"><span className="num">{all.length}</span> عرض متاح · {cities.join("، ")}</p>
            </div>
          </div>
          <span className="sadu-gold absolute inset-x-4 bottom-6 h-[6px] opacity-60 sm:inset-x-8" aria-hidden="true" />
        </div>
      </header>

      <main className="relative mx-auto -mt-8 max-w-6xl px-4 pb-16 sm:px-8">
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
            {(["", "sale", "rent"] as const).map((d) => <button key={d || "all"} className={pill(deal === d)} onClick={() => setDeal(d)} data-office-deal={d || "all"}>{d ? dealLabel(d) : "الكل"}</button>)}
            {zonesHere.length > 0 && <span className="mx-1 h-5 w-px bg-slate-200" aria-hidden="true" />}
            {zonesHere.map((z) => <button key={z} className={pill(zone === z)} onClick={() => setZone(zone === z ? "" : z)} data-office-zone={z}>{z}{city ? ` ${city}` : ""}</button>)}
            {gradesHere.length > 0 && <span className="mx-1 h-5 w-px bg-slate-200" aria-hidden="true" />}
            {gradesHere.map((g) => <button key={g} className={pill(grade === g)} onClick={() => setGrade(grade === g ? "" : g)} data-office-grade={g}>فئة {g}</button>)}
          </div>
        </div>

        {shown.length === 0 ? <p className="py-16 text-center text-slate-500">لا عروض بهذا الفرز.</p> : (
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3" data-office-list>
            {shown.map((l) => {
              const key = publicKey(l.cid, l.listingId);
              return (
                <li key={key} className="reveal in">
                  <Link to={`/l/${key}`} className="card card-hover group block overflow-hidden p-0" data-office-card>
                    <div className="relative aspect-[4/3] overflow-hidden bg-gradient-to-br from-brand-500 to-[#0B5654]">
                      {thumbs[key] ? <img src={thumbs[key]} alt="" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" /> : <div className="flex h-full items-center justify-center"><Mark className="h-12 w-12 opacity-60" tone="light" /></div>}
                      <span className={`absolute start-3 top-3 rounded-full px-2.5 py-1 text-xs font-bold shadow ${l.deal === "sale" ? "bg-ink-900 text-white" : "bg-saudi-500 text-white"}`}>{dealLabel(l.deal)}</span>
                      {l.grade && <span className="absolute end-3 top-3 rounded-full bg-[#F1D78C] px-2.5 py-1 text-xs font-bold text-ink-900 shadow">فئة {l.grade}</span>}
                    </div>
                    <div className="p-4">
                      <h2 className="font-bold">{l.category} في {l.district}</h2>
                      <p className="mt-0.5 flex items-center gap-1 text-sm text-slate-500"><MapPin className="h-3.5 w-3.5" />{l.zone ? `${l.zone} ${l.city}` : l.city}</p>
                      <div className="mt-3 text-xl font-bold text-brand-700"><Money h={l.price} />{l.deal === "rent" && <span className="text-xs font-normal text-slate-400"> / سنوياً</span>}</div>
                      {(l.areaSqm || l.rooms) && <div className="mt-2 flex gap-3 text-xs text-slate-500">{l.areaSqm ? <span className="flex items-center gap-1"><Ruler className="h-3.5 w-3.5" /><span className="num">{l.areaSqm}</span> م²</span> : null}{l.rooms ? <span className="flex items-center gap-1"><BedDouble className="h-3.5 w-3.5" /><span className="num">{l.rooms}</span> غرف</span> : null}</div>}
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
        <p className="mt-10 text-center text-xs text-slate-400">يعمل بواسطة <a href="/" className="font-semibold text-brand-700">homeN</a></p>
      </main>
    </div>
  );
}
