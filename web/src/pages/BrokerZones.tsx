import { doc, updateDoc } from "firebase/firestore";
import { ClipboardList, Compass, LayoutGrid, Map as MapIcon, Plus, RotateCcw, Search, X as XIcon } from "lucide-react";
import { lazy, Suspense, useMemo, useState } from "react";
import { SAUDI_CITIES, type Lead, type Listing } from "../../../functions/src/core/broker";
import { GRADES, MAPPED_CITIES, ZONES, districtsFor, encodeOwn, parseDistrictList, type Grade, type Zone, type ZoneOverrides } from "../../../functions/src/core/zones";
import { ErrorNote } from "../components/ui";
import { db } from "../lib/firebase";
import { useSession } from "../lib/session";

const ZoneMap = lazy(() => import("./BrokerZoneMap").then((m) => ({ default: m.ZoneMap })));

/** The company's own district → zone choices (undefined until set). */
export function useZoneOverrides(): ZoneOverrides | undefined {
  return useSession().company?.districtZones;
}

const fold = (s: string) => s.replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/^حي\s+/, "").replace(/^ال/, "").trim();

const ZONE_STYLE: Record<Zone, { arrow: string; ring: string; chip: string; dot: string }> = {
  شمال: { arrow: "↑", ring: "from-sky-500/15", chip: "bg-sky-50 text-sky-800 ring-sky-200", dot: "bg-sky-500" },
  شرق: { arrow: "→", ring: "from-amber-500/15", chip: "bg-amber-50 text-amber-800 ring-amber-200", dot: "bg-amber-500" },
  وسط: { arrow: "◆", ring: "from-brand-500/15", chip: "bg-brand-50 text-brand-800 ring-brand-200", dot: "bg-brand-500" },
  غرب: { arrow: "←", ring: "from-violet-500/15", chip: "bg-violet-50 text-violet-800 ring-violet-200", dot: "bg-violet-500" },
  جنوب: { arrow: "↓", ring: "from-saudi-500/15", chip: "bg-saudi-50 text-saudi-700 ring-saudi-200", dot: "bg-saudi-500" },
};
/** Compass placement on wide screens (RTL grid: the first column is on the right, so east sits right). */
const PLACE: Record<Zone, string> = { شمال: "md:col-start-2 md:row-start-1", شرق: "md:col-start-1 md:row-start-2", وسط: "md:col-start-2 md:row-start-2", غرب: "md:col-start-3 md:row-start-2", جنوب: "md:col-start-2 md:row-start-3" };

/** Pick a city, see its districts on a compass, and move any district to another part of the city. */
export function Zones({ listings, leads }: { listings: Listing[]; leads: Lead[] }) {
  const { cid, company, profile } = useSession();
  const canEdit = profile?.role === "admin";
  const own = useMemo(() => company?.districtZones ?? {}, [company?.districtZones]);
  const cities = useMemo(() => [...new Set([...MAPPED_CITIES, ...listings.map((l) => l.city), ...leads.map((l) => l.city), ...Object.keys(own), ...SAUDI_CITIES].filter(Boolean))], [listings, leads, own]);
  const [importing, setImporting] = useState(false);
  const [list, setList] = useState("");
  const parsedList = useMemo(() => parseDistrictList(list), [list]);
  const [city, setCity] = useState(cities[0] ?? "الرياض");
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<string | null>(null);
  const [adding, setAdding] = useState({ name: "", zone: "شمال" as Zone | "" });
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<"map" | "list">("map");
  const [err, setErr] = useState<string | null>(null);

  const seen = useMemo(() => [...listings.filter((l) => l.city === city).map((l) => l.district), ...leads.filter((l) => l.city === city).flatMap((l) => l.districts)], [listings, leads, city]);
  const rows = useMemo(() => districtsFor(city, own, seen), [city, own, seen]);
  const term = fold(q);
  const hit = (d: string) => !term || fold(d).includes(term);
  const pickedRow = rows.find((r) => r.district === picked) ?? (picked ? { district: picked, own: false } as (typeof rows)[number] : undefined);
  const hasMap = MAPPED_CITIES.includes(city);
  const showMap = hasMap && mode === "map";
  const counts = useMemo(() => { const m = new Map<string, number>(); for (const l of listings) if (l.city === city && l.status === "active") m.set(fold(l.district), (m.get(fold(l.district)) ?? 0) + 1); return m; }, [listings, city]);

  /** Change a district's zone and/or class; null = back to the built-in map. */
  async function save(district: string, change: { zone?: Zone | ""; grade?: Grade | "" } | null) {
    if (!cid || !canEdit) return;
    const row = rows.find((r) => fold(r.district) === fold(district));
    const cityMap = { ...(Object.entries(own).find(([c]) => c === city)?.[1] ?? {}) };
    for (const k of Object.keys(cityMap)) if (fold(k) === fold(district)) delete cityMap[k];
    if (change) {
      const zone = change.zone !== undefined ? change.zone : row?.zone ?? "";
      const grade = change.grade !== undefined ? change.grade : row?.grade ?? "";
      // Same zone as the built-in map: store only the class ("|أ"), or nothing.
      if (row?.builtIn && zone === row.builtIn) { if (grade) cityMap[district] = `|${grade}`; }
      else cityMap[district] = encodeOwn(zone, grade);
    }
    const next: ZoneOverrides = { ...own };
    if (Object.keys(cityMap).length) next[city] = cityMap; else delete next[city];
    setBusy(true); setErr(null);
    try { await updateDoc(doc(db, "companies", cid), { districtZones: next }); setPicked(null); }
    catch (e) { setErr((e as Error).message); }
    finally { setBusy(false); }
  }

  /** Many districts at once from a pasted list (e.g. the municipality's); merges into the city's own map. */
  async function saveMany() {
    if (!cid || !canEdit || !parsedList.rows.length) return;
    const cityMap = { ...(own[city] ?? {}) };
    for (const r of parsedList.rows) {
      for (const k of Object.keys(cityMap)) if (fold(k) === fold(r.district)) delete cityMap[k];
      const row = rows.find((x) => fold(x.district) === fold(r.district));
      const zone = r.zone ?? row?.zone ?? "";
      const grade = r.grade ?? row?.grade ?? "";
      if (row?.builtIn && zone === row.builtIn) { if (grade) cityMap[r.district] = `|${grade}`; }
      else cityMap[r.district] = encodeOwn(zone, grade);
    }
    setBusy(true); setErr(null);
    try { await updateDoc(doc(db, "companies", cid), { districtZones: { ...own, [city]: cityMap } }); setList(""); setImporting(false); }
    catch (e) { setErr((e as Error).message); }
    finally { setBusy(false); }
  }

  const chip = (r: (typeof rows)[number]) => {
    const n = counts.get(fold(r.district)) ?? 0;
    const sel = picked === r.district;
    return (
      <button key={r.district} type="button" disabled={!canEdit} onClick={() => setPicked(sel ? null : r.district)} data-district={r.district} aria-pressed={sel}
        className={`chip-in inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 transition disabled:cursor-default ${sel ? "bg-ink-900 text-white ring-ink-900 shadow-lg" : r.zone ? ZONE_STYLE[r.zone].chip : "bg-white text-slate-600 ring-slate-200"} ${!hit(r.district) ? "opacity-25" : ""} ${canEdit && !sel ? "hover:-translate-y-px hover:shadow-sm" : ""}`}>
        {r.own && <span className="h-1.5 w-1.5 rounded-full bg-[#C9A227]" title="تصنيفك" aria-label="تصنيفك" />}
        {r.district}
        {r.grade && <span className={`rounded-full px-1.5 text-[10px] font-bold ${sel ? "bg-[#E9C873] text-ink-900" : "bg-[#F1D78C] text-ink-900"}`} data-district-grade>{r.grade}</span>}
        {n > 0 && <span className="num rounded-full bg-black/10 px-1.5 text-[10px]">{n}</span>}
      </button>
    );
  };

  return (
    <div data-zones>
      <div className="relative mb-5 overflow-hidden rounded-[24px] p-5 text-white sm:p-6" data-hero>
        <div className="najdi-light pointer-events-none absolute inset-0" />
        <div className="relative flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold text-[#F1D78C]"><Compass className="h-4 w-4" /> الأحياء والجهات</div>
            <h2 className="mt-1 text-xl font-bold !text-white sm:text-2xl">كل حي في جهته من المدينة</h2>
            <p className="mt-1 max-w-xl text-sm text-white/70">يُستخدم هذا التصنيف لفرز العروض ومطابقة العملاء. {canEdit ? MAPPED_CITIES.includes(city) ? `اضغط أي حي لتنقله إلى جهة أخرى أو تحدد فئته (أ، ب، ج). ${city === "الرياض" || city === "جدة" ? "خريطة هذه المدينة مدققة حياً حياً حسب جهات البلدية" : "خريطة هذه المدينة محسوبة من حدود الأحياء في العنوان الوطني حسب موقع كل حي من مركز المدينة"}، وتصنيفك يغلبها دائماً.` : "لا خريطة جاهزة لهذه المدينة حتى لا نضع تصنيفاً غير دقيق: الأحياء تظهر من عروضك وعملائك فصنّفها بضغطة، أو الصق قائمة الأحياء الرسمية." : "يعدّله مدير الحساب."}</p>
          </div>
          <label className="block">
            <span className="mb-1 block text-xs text-white/70">المدينة</span>
            <select className="input w-48 border-white/20 bg-white/10 text-white [&>option]:text-ink-900" value={city} onChange={(e) => { setCity(e.target.value); setPicked(null); }} data-zones-city>
              {cities.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
        </div>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <label className="relative min-w-[12rem] flex-1">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input className="input ps-9" placeholder="ابحث عن حي" value={q} onChange={(e) => setQ(e.target.value)} data-zones-search />
        </label>
        {canEdit && (
          <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); const name = adding.name.trim().replace(/^حي\s+/, ""); if (name.length >= 2) { save(name, { zone: adding.zone }); setAdding({ ...adding, name: "" }); } }} data-zones-add>
            <input className="input w-40" placeholder="حي جديد" value={adding.name} onChange={(e) => setAdding({ ...adding, name: e.target.value })} data-zones-add-name />
            <select className="input w-auto" value={adding.zone} onChange={(e) => setAdding({ ...adding, zone: e.target.value as Zone })} aria-label="الجهة" data-zones-add-zone>
              {ZONES.map((z) => <option key={z}>{z}</option>)}
            </select>
            <button className="btn-primary" disabled={busy || adding.name.trim().length < 2}><Plus className="h-4 w-4" /> إضافة</button>
          </form>
        )}
        {hasMap && (
          <div className="inline-flex rounded-full bg-white p-1 shadow-sm ring-1 ring-slate-200 dark:bg-ink-800 dark:ring-white/10" role="tablist" data-zones-view>
            {([["map", "خريطة", MapIcon], ["list", "قائمة", LayoutGrid]] as const).map(([m, label, Icon]) => (
              <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => setMode(m)} data-zones-mode={m}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold transition ${mode === m ? "bg-ink-900 text-white shadow" : "text-slate-500 hover:text-ink-900"}`}><Icon className="h-4 w-4" /> {label}</button>
            ))}
          </div>
        )}
        {canEdit && <button className="btn-ghost" onClick={() => setImporting(!importing)} data-zones-import><ClipboardList className="h-4 w-4" /> الصق قائمة أحياء</button>}
      </div>
      {importing && canEdit && (
        <div className="card mb-4 space-y-3 p-4" data-zones-import-panel>
          <div className="text-sm text-slate-600">الصق قائمة أحياء {city} من مصدر رسمي (الأمانة أو البلدية) بأي شكل من هذين:</div>
          <div className="grid gap-2 text-xs sm:grid-cols-2">
            <pre className="rounded-xl bg-sand-50 p-2.5 text-slate-600">{"شمال: الشاطئ الغربي، الشاطئ الشرقي\nجنوب: الشعلة، بدر"}</pre>
            <pre className="rounded-xl bg-sand-50 p-2.5 text-slate-600">{"الفيصلية - جنوب\nالعدامة: وسط ب"}</pre>
          </div>
          <textarea className="input min-h-[8rem]" value={list} onChange={(e) => setList(e.target.value)} placeholder="الحي - الجهة [الفئة]" data-zones-import-input />
          {list.trim() && (
            <p className="text-sm" data-zones-import-summary>
              سيُصنَّف <span className="num font-bold">{parsedList.rows.length}</span> حياً في {city}
              {parsedList.skipped.length > 0 && <span className="text-amber-700"> · لم نفهم <span className="num">{parsedList.skipped.length}</span> سطر: {parsedList.skipped.slice(0, 3).join("، ")}</span>}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button className="btn-ghost" onClick={() => setImporting(false)}>إلغاء</button>
            <button className="btn-gold" disabled={busy || !parsedList.rows.length} onClick={saveMany} data-zones-import-save>حفظ التصنيف</button>
          </div>
        </div>
      )}
      <ErrorNote text={err} />

      {pickedRow && canEdit && (
        <div className="sticky top-16 z-20 mb-4 flex flex-wrap items-center gap-2 rounded-2xl bg-ink-900 p-3 text-sm text-white shadow-xl lg:top-3" data-zones-move>
          <span className="font-bold">«{pickedRow.district}»</span><span className="text-white/60">انقله إلى:</span>
          {ZONES.map((z) => (
            <button key={z} disabled={busy || pickedRow.zone === z} onClick={() => save(pickedRow.district, { zone: z })} data-move-to={z} className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold ring-1 ring-white/15 transition hover:bg-white/20 disabled:bg-[#E9C873] disabled:text-ink-900">{ZONE_STYLE[z].arrow} {z}</button>
          ))}
          <button disabled={busy || !pickedRow.zone} onClick={() => save(pickedRow.district, { zone: "" })} data-move-to="none" className="rounded-full px-3 py-1 text-xs font-semibold text-white/70 ring-1 ring-white/15 hover:bg-white/10 disabled:opacity-40">بلا جهة</button>
          <span className="mx-1 h-5 w-px bg-white/20" aria-hidden="true" /><span className="text-white/60">الفئة:</span>
          {GRADES.map((g) => (
            <button key={g} disabled={busy} onClick={() => save(pickedRow.district, { grade: pickedRow.grade === g ? "" : g })} data-grade-to={g} aria-pressed={pickedRow.grade === g} className={`rounded-full px-3 py-1 text-xs font-semibold ring-1 transition ${pickedRow.grade === g ? "bg-[#E9C873] text-ink-900 ring-[#E9C873]" : "bg-white/10 ring-white/15 hover:bg-white/20"}`}>{g}</button>
          ))}
          {pickedRow.own && <button disabled={busy} onClick={() => save(pickedRow.district, null)} data-move-reset className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold text-[#F1D78C] hover:bg-white/10"><RotateCcw className="h-3.5 w-3.5" /> {pickedRow.builtIn ? `الأصل (${pickedRow.builtIn}، بلا فئة)` : "حذف"}</button>}
          <button onClick={() => setPicked(null)} className="ms-auto rounded-full p-1 text-white/60 hover:bg-white/10" aria-label="إلغاء"><XIcon className="h-4 w-4" /></button>
        </div>
      )}

      {showMap && (
        <Suspense fallback={<div className="card h-[min(70vh,620px)] animate-pulse" />}>
          <ZoneMap city={city} rows={rows} counts={counts} picked={picked} onPick={setPicked} match={hit} canEdit={canEdit} />
        </Suspense>
      )}
      {!showMap && <>
      <div className="relative grid gap-4 md:grid-cols-3 md:grid-rows-[auto_auto_auto]" data-compass>
        <div className="pointer-events-none absolute inset-0 hidden items-center justify-center md:flex" aria-hidden="true">
          <div className="h-[70%] w-px bg-gradient-to-b from-transparent via-[#C9A227]/40 to-transparent" />
          <div className="absolute h-px w-[80%] bg-gradient-to-l from-transparent via-[#C9A227]/40 to-transparent" />
        </div>
        {ZONES.map((z) => {
          const list = rows.filter((r) => r.zone === z).sort((a, b) => Number(b.own) - Number(a.own) || a.district.localeCompare(b.district, "ar"));
          return (
            <section key={z} className={`card relative overflow-hidden bg-gradient-to-br ${ZONE_STYLE[z].ring} to-transparent p-4 ${PLACE[z]}`} data-zone-card={z}>
              <div className="mb-3 flex items-center justify-between">
                <h3 className="flex items-center gap-2 font-bold"><span className={`flex h-7 w-7 items-center justify-center rounded-full text-sm text-white ${ZONE_STYLE[z].dot}`} aria-hidden="true">{ZONE_STYLE[z].arrow}</span>{z} {city}</h3>
                <span className="num text-xs text-slate-400">{list.length}</span>
              </div>
              <div className="flex flex-wrap gap-1.5">{list.length ? list.map(chip) : <span className="text-xs text-slate-400">لا أحياء بعد</span>}</div>
            </section>
          );
        })}
      </div>
      {(() => {
        const none = rows.filter((r) => !r.zone);
        return none.length > 0 && (
          <section className="card mt-4 border-dashed p-4" data-zone-card="none">
            <h3 className="mb-1 font-bold">أحياء بلا جهة <span className="num text-xs font-normal text-slate-400">{none.length}</span></h3>
            <p className="mb-3 text-xs text-slate-500">أحياء من عروضك وعملائك لم تُصنّف بعد{canEdit ? "، اضغط أحدها لتحدد جهته" : ""}.</p>
            <div className="flex flex-wrap gap-1.5">{none.map(chip)}</div>
          </section>
        );
      })()}
      </>}
      <p className="mt-4 flex items-center gap-1.5 text-xs text-slate-400"><span className="h-1.5 w-1.5 rounded-full bg-[#C9A227]" /> {showMap ? "إطار ذهبي = تصنيف عدّلته أنت. الرقم على الحي = عروضك المعروضة فيه. الأحياء المخططة بلا لون لم تُحدد جهتها بعد." : "نقطة ذهبية = تصنيف عدّلته أنت. الرقم بجانب الحي = عروضك المعروضة فيه."}</p>
    </div>
  );
}
