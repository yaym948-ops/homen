import { Users } from "lucide-react";
import { useMemo, useState } from "react";
import { isOpenLead, LISTING_CATEGORIES, type Lead, type Listing, type ListingDeal } from "../../../functions/src/core/broker";
import { demandStep, districtDemand, gapStep, medianBudget, type DistrictDemand } from "../../../functions/src/core/pricemap";
import type { WithId } from "../lib/hooks";
import { DISTRICT_POINTS } from "./districtPoints";
import { MapChrome, useCityGeo, usePanZoom } from "./BrokerZoneMap";

const fold = (s: string) => s.replace(/[ً-ْـ]/g, "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/^حي\s+/, "").replace(/^ال/, "").replace(/\s+/g, " ").trim();
const MAPPED = Object.keys(DISTRICT_POINTS);
/** Demand: one warm hue, light → deep, by the number of clients asking. */
const HEAT = ["#FDE7C2", "#F9C784", "#F2A23C", "#D9771A", "#9A4A0B"];
const HEAT_LABEL = ["1", "2", "3–4", "5–9", "10+"];
/** Gap: warm = clients without listings (go find stock), cool = listings without clients, grey = balanced. */
const GAP: Record<number, string> = { 2: "#C2410C", 1: "#F59E0B", 0: "#CBD5E1", [-1]: "#38BDF8", [-2]: "#0369A1" };
const GAP_INK: Record<number, string> = { 2: "#fff", 1: "#0A1F1F", 0: "#0A1F1F", [-1]: "#0A1F1F", [-2]: "#fff" };
const GAP_LEGEND: [number, string][] = [[2, "عملاء بلا عروض"], [1, "طلب أكثر"], [0, "متوازن"], [-1, "عروض أكثر"], [-2, "عروض بلا عملاء"]];
const riyals = (h: number) => Math.round(h / 100).toLocaleString("en-US");

/**
 * Where clients want to live, against where the office has listings: tiles by the number of open
 * clients naming each district, or by the gap between clients and active listings.
 */
export function DemandMap({ listings, leads }: { listings: WithId<Listing>[]; leads: WithId<Lead>[] }) {
  const cities = useMemo(() => {
    const n = new Map<string, number>();
    for (const l of leads) { const c = MAPPED.find((m) => fold(m) === fold(l.city || "")); if (c && isOpenLead(l.status)) n.set(c, (n.get(c) ?? 0) + 1); }
    return [...MAPPED].sort((a, b) => (n.get(b) ?? 0) - (n.get(a) ?? 0));
  }, [leads]);
  const [city, setCity] = useState<string | null>(null);
  const c = city ?? cities[0];
  // Until the user picks, follow what most open clients want (leads may still be loading on first render).
  const [dealPick, setDeal] = useState<ListingDeal | null>(null);
  const open = leads.filter((l) => isOpenLead(l.status));
  const deal: ListingDeal = dealPick ?? (open.filter((l) => l.deal === "rent").length > open.length / 2 ? "rent" : "sale");
  const [category, setCategory] = useState("");
  const [mode, setMode] = useState<"demand" | "gap">("demand");
  const { map, wide } = useMemo(() => districtDemand(
    leads.map((l) => ({ ...l, open: isOpenLead(l.status) })),
    listings.map((l) => ({ ...l, active: l.status === "active" })), c, deal, category || undefined), [leads, listings, c, deal, category]);
  const geo = useCityGeo(c);
  const pz = usePanZoom(c, geo, (n) => map.has(fold(n)));
  const [hover, setHover] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);

  const rows = [...map.values()];
  const asked = rows.filter((r) => r.leads > 0).sort((a, b) => b.leads - a.leads);
  const short = rows.filter((r) => r.leads > r.listings).sort((a, b) => b.leads - b.listings - (a.leads - a.listings));
  const clients = new Set(leads.filter((l) => isOpenLead(l.status) && l.deal === deal && fold(l.city || "") === fold(c)).map((l) => l.id)).size;
  const get = (name: string | null) => (name ? map.get(fold(name)) : undefined);

  const style = (d?: DistrictDemand) => {
    if (!d) return { fill: "url(#dm-hatch)", ink: "#0A1F1F", on: false };
    if (mode === "demand") { const s = demandStep(d.leads); return s < 0 ? { fill: "url(#dm-hatch)", ink: "#0A1F1F", on: false } : { fill: HEAT[s], ink: s >= 3 ? "#fff" : "#0A1F1F", on: true }; }
    const g = gapStep(d); return { fill: GAP[g], ink: GAP_INK[g], on: true };
  };
  const info = (name: string, d: DistrictDemand | undefined, big = false) => {
    const b = d && medianBudget(d);
    return (
      <div className={big ? "" : "pointer-events-none absolute bottom-3 start-3 max-w-[calc(100%-4.5rem)] rounded-2xl bg-ink-900/90 px-3 py-2 text-sm text-white shadow-lg"} data-demand-hover={big ? undefined : name}>
        <div className="font-bold">{name}</div>
        <div className={big ? "text-sm text-slate-600" : "text-xs text-white/80"}>
          <span className="num font-bold">{d?.leads ?? 0}</span> عميل يبحث · <span className="num font-bold">{d?.listings ?? 0}</span> عرض نشط لديك
          {b ? <> · ميزانيتهم نحو <span className="num">{riyals(b)}</span> ريال</> : null}
        </div>
        {big && d && d.leads > d.listings && <div className="mt-1 text-xs font-semibold text-amber-700">فرصة: ابحث عن عروض في هذا الحي أو احفظ عروض سوق مطابقة.</div>}
        {big && d && d.listings > 0 && d.leads === 0 && <div className="mt-1 text-xs font-semibold text-sky-700">لا عملاء يطلبون هذا الحي: انشر عروضه في الإعلانات.</div>}
        {big && d && d.names.length > 0 && <div className="mt-2 flex flex-wrap gap-1.5">{d.names.slice(0, 12).map((n, i) => <span key={i} className="rounded-full bg-amber-50 px-2 py-0.5 text-xs text-amber-900 ring-1 ring-amber-200">{n}</span>)}{d.names.length > 12 && <span className="text-xs text-slate-400">+{d.names.length - 12}</span>}</div>}
      </div>
    );
  };

  return (
    <section className="space-y-3" data-demand-map>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-lg font-bold"><Users className="h-5 w-5 text-amber-600" /> خريطة الطلب</h3>
          <p className="text-xs text-slate-500">الأحياء التي يطلبها عملاؤك المفتوحون، مقابل عروضك النشطة فيها. اضغط حياً لترى من يطلبه.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select className="input w-auto" value={c} onChange={(e) => { setCity(e.target.value); setPicked(null); }} aria-label="المدينة" data-demand-city>
            {cities.map((x) => <option key={x}>{x}</option>)}
          </select>
          <div className="flex rounded-xl bg-white p-1 text-sm font-semibold ring-1 ring-slate-200 dark:bg-ink-800 dark:ring-white/10">
            {(["sale", "rent"] as const).map((d) => <button key={d} type="button" onClick={() => setDeal(d)} data-demand-deal={d} className={`rounded-lg px-3 py-1.5 ${deal === d ? "bg-ink-900 text-white" : "text-slate-500"}`}>{d === "sale" ? "شراء" : "إيجار"}</button>)}
          </div>
          <select className="input w-auto" value={category} onChange={(e) => setCategory(e.target.value)} aria-label="نوع العقار" data-demand-category>
            <option value="">كل الأنواع</option>
            {LISTING_CATEGORIES.map((x) => <option key={x}>{x}</option>)}
          </select>
          <div className="flex rounded-xl bg-white p-1 text-sm font-semibold ring-1 ring-slate-200 dark:bg-ink-800 dark:ring-white/10" role="tablist">
            {([["demand", "الطلب"], ["gap", "الطلب مقابل عروضك"]] as const).map(([m, label]) => <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => setMode(m)} data-demand-mode={m} className={`rounded-lg px-3 py-1.5 ${mode === m ? "bg-amber-500 text-white" : "text-slate-500"}`}>{label}</button>)}
          </div>
        </div>
      </div>

      {geo && pz && (
        <div className="card relative overflow-hidden p-0">
          <svg {...pz.svgProps} role="img" aria-label={`خريطة طلب العملاء في ${c}`}>
            <defs>
              <pattern id="dm-hatch" width={pz.scale * 1.2} height={pz.scale * 1.2} patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2={pz.scale * 1.2} stroke="#CBD5E1" strokeWidth={pz.scale * 0.2} /></pattern>
            </defs>
            {geo.cells.map((cell) => {
              const d = get(cell.name); const st = style(d); const on = picked === cell.name;
              return (
                <path key={cell.name} d={cell.d} data-demand-district={cell.name} data-demand-leads={d?.leads ?? 0} data-demand-gap={d ? gapStep(d) : ""}
                  fill={st.fill} fillOpacity={st.on ? (hover === cell.name || on ? 1 : 0.92) : 0.7} stroke={on ? "#0A1F1F" : "#fff"} strokeWidth={on ? 3 : 1}
                  vectorEffect="non-scaling-stroke" strokeLinejoin="round" className="cursor-pointer"
                  onPointerEnter={() => setHover(cell.name)} onPointerLeave={() => setHover((h) => (h === cell.name ? null : h))}
                  onClick={() => { if (pz.drag.current?.moved) return; setPicked(on ? null : cell.name); }} />
              );
            })}
            {geo.cells.map((cell) => {
              const d = get(cell.name); const st = style(d); const fs = pz.fs;
              if (!st.on) return null;
              const fits = cell.a > cell.name.length * 0.6 * fs * fs * 3.2;
              if (!fits && hover !== cell.name && picked !== cell.name) return null;
              return (
                <g key={`t-${cell.name}`} pointerEvents="none">
                  <text x={cell.x} y={cell.y - fs * 0.55} fontSize={fs} textAnchor="middle" dominantBaseline="central" direction="rtl" fill={st.ink} fontWeight={700}>{cell.name}</text>
                  <text x={cell.x} y={cell.y + fs * 0.7} fontSize={fs * 0.95} textAnchor="middle" dominantBaseline="central" fill={st.ink} opacity={0.9} className="num">{mode === "demand" ? `${d!.leads} عميل` : `${d!.leads} ↔ ${d!.listings}`}</text>
                </g>
              );
            })}
          </svg>
          <MapChrome zoom={pz.zoom} onFull={() => pz.setView(geo.full)} />
          {hover && info(hover, get(hover))}
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-black/5 px-4 py-2.5 text-[11px] dark:border-white/10" data-demand-legend>
            {mode === "demand" ? (
              <div className="flex items-center gap-2">
                <span className="font-semibold text-ink-900 dark:text-white">عملاء يطلبون الحي</span>
                <div className="flex gap-0.5" dir="ltr">{HEAT.map((h, i) => <div key={h} className="flex w-9 flex-col items-center gap-1"><span className={`h-2.5 w-full ${i === 0 ? "rounded-l-full" : ""} ${i === 4 ? "rounded-r-full" : ""}`} style={{ background: h }} /><span className="num text-[10px] text-slate-500">{HEAT_LABEL[i]}</span></div>)}</div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                {GAP_LEGEND.map(([g, label]) => <span key={g} className="inline-flex items-center gap-1 text-slate-600 dark:text-white/70"><span className="h-2.5 w-2.5 rounded-full" style={{ background: GAP[g] }} />{label}</span>)}
              </div>
            )}
            <p className="text-slate-500 dark:text-white/60">{wide > 0 ? <><span className="num">{wide}</span> عميل لم يحدد حياً (جهة أو المدينة كلها) غير محسوب على الخريطة</> : "المخطط: لا طلب ولا عروض فيه"}</p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-3 gap-2 sm:gap-3" data-demand-stats>
        <div className="card p-3 sm:p-4"><div className="text-[11px] text-slate-500 sm:text-xs">عملاء مفتوحون في {c}</div><div className="num mt-1 text-xl font-bold sm:text-2xl">{clients}</div></div>
        <div className="card p-3 sm:p-4"><div className="text-[11px] text-slate-500 sm:text-xs">الأكثر طلباً</div><div className="mt-1 text-sm font-bold sm:text-base">{asked[0] ? <>{asked[0].district} <span className="num block text-xs font-semibold text-slate-500 sm:inline">{asked[0].leads} عميل</span></> : "—"}</div></div>
        <div className="card p-3 sm:p-4"><div className="text-[11px] text-slate-500 sm:text-xs">أكبر نقص في العروض</div><div className="mt-1 text-sm font-bold sm:text-base">{short[0] ? <>{short[0].district} <span className="num block text-xs font-semibold text-slate-500 sm:inline">{short[0].leads} عميل · {short[0].listings} عرض</span></> : "—"}</div></div>
      </div>

      {picked && <div className="card p-4" data-demand-picked>{info(picked, get(picked), true)}</div>}
    </section>
  );
}
