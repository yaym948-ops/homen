import { orderBy } from "firebase/firestore";
import { Map as MapIcon, Sparkles } from "lucide-react";
import { useMemo, useState } from "react";
import { LISTING_CATEGORIES, type Listing, type ListingDeal } from "../../../functions/src/core/broker";
import type { MarketAd } from "../../../functions/src/core/marketads";
import { districtPrices, metricFor, priceBreaks, priceStep, type DistrictPrice, type PricePoint } from "../../../functions/src/core/pricemap";
import { useCompanyCollection, type WithId } from "../lib/hooks";
import { DISTRICT_POINTS } from "./districtPoints";
import { MapChrome, useCityGeo, usePanZoom } from "./BrokerZoneMap";

const fold = (s: string) => s.replace(/[ً-ْـ]/g, "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/^حي\s+/, "").replace(/^ال/, "").replace(/\s+/g, " ").trim();
/** One hue, light → dark: cheaper districts pale, dearer ones deep. */
const RAMP = ["#CFF2F0", "#8FDDD9", "#3CC6C1", "#0F9A96", "#084B4A"];
const INK = ["#0A1F1F", "#0A1F1F", "#0A1F1F", "#fff", "#fff"];
const MAPPED = Object.keys(DISTRICT_POINTS);

const riyals = (h: number) => Math.round(h / 100);
const full = (h: number) => riyals(h).toLocaleString("en-US");
/** Short figure for a tile: 6,200 · 85K · 1.4M (Arabic words). */
function short(h: number) {
  const r = riyals(h);
  if (r >= 1_000_000) return `${(r / 1_000_000).toFixed(r >= 10_000_000 ? 0 : 1)} مليون`;
  if (r >= 100_000) return `${Math.round(r / 1000)} ألف`;
  return r.toLocaleString("en-US");
}

/**
 * The city's districts coloured by price: the median of the office's own listings and the market ads it
 * saved, per m² for sales and per year for rent. Districts without prices stay hatched.
 */
export function PriceMap({ listings, onAnalyze }: { listings: WithId<Listing>[]; onAnalyze: (q: { city: string; district: string; category: string; deal: ListingDeal }) => void }) {
  const { rows: ads } = useCompanyCollection<MarketAd>("marketAds", [orderBy("createdAt", "desc")]);
  const points = useMemo<PricePoint[]>(() => [
    ...listings.map((l) => ({ city: l.city, district: l.district, deal: l.deal, category: l.category, price: l.closedPrice ?? l.price, areaSqm: l.areaSqm, from: "own" as const })),
    ...ads.map((a) => ({ city: a.city, district: a.district, deal: a.deal, category: a.category, price: a.price, areaSqm: a.areaSqm, from: "market" as const })),
  ], [listings, ads]);
  // Cities with a map, those with the most prices first.
  const cities = useMemo(() => {
    const n = new Map<string, number>();
    for (const p of points) { const c = p.city && MAPPED.find((m) => fold(m) === fold(p.city!)); if (c) n.set(c, (n.get(c) ?? 0) + 1); }
    return [...MAPPED].sort((a, b) => (n.get(b) ?? 0) - (n.get(a) ?? 0));
  }, [points]);
  const [city, setCity] = useState<string | null>(null);
  const c = city ?? cities[0];
  const [deal, setDeal] = useState<ListingDeal>("sale");
  const [category, setCategory] = useState("");
  const prices = useMemo(() => districtPrices(points, c, deal, category || undefined), [points, c, deal, category]);
  const breaks = useMemo(() => priceBreaks(prices.values()), [prices]);
  const geo = useCityGeo(c);
  const pz = usePanZoom(c, geo, (n) => prices.has(fold(n)));
  const [hover, setHover] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const unit = metricFor(deal) === "sqm" ? "ريال / م²" : "ريال سنوياً";

  const ranked = [...prices.values()].sort((a, b) => a.median - b.median);
  const at = (name: string | null) => (name ? prices.get(fold(name)) : undefined);
  const hov = at(hover), sel = at(picked);
  const steps = [0, ...breaks];

  const card = (name: string, p: DistrictPrice | undefined, big = false) => (
    <div className={big ? "" : "pointer-events-none absolute bottom-3 start-3 max-w-[calc(100%-4.5rem)] rounded-2xl bg-ink-900/90 px-3 py-2 text-sm text-white shadow-lg"} data-price-hover={big ? undefined : name}>
      <div className="font-bold">{name}</div>
      {p ? <>
        <div className="mt-0.5"><span className="num text-lg font-bold">{full(p.median)}</span> <span className={big ? "text-xs text-slate-500" : "text-xs text-white/60"}>{unit} (الوسيط)</span></div>
        <div className={big ? "text-xs text-slate-500" : "text-xs text-white/70"}>
          {p.n > 1 && <>المعتاد <span className="num">{full(p.low)}–{full(p.high)}</span> · </>}
          من <span className="num">{p.n}</span> سعر{p.own ? <> · عروضك <span className="num">{p.own}</span></> : null}{p.market ? <> · السوق <span className="num">{p.market}</span></> : null}
        </div>
      </> : <div className={big ? "text-xs text-slate-500" : "text-xs text-white/70"}>لا أسعار بعد في هذا الحي لهذا الاختيار</div>}
    </div>
  );

  return (
    <section className="space-y-3" data-price-map>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-lg font-bold"><MapIcon className="h-5 w-5 text-brand-600" /> خريطة الأسعار</h3>
          <p className="text-xs text-slate-500">من عروضك وعروض السوق التي حفظتها. {deal === "sale" ? "البيع بسعر المتر (العروض التي فيها مساحة)." : "الإيجار بالمبلغ السنوي."} اضغط حياً لتحليل سوقه.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select className="input w-auto" value={c} onChange={(e) => { setCity(e.target.value); setPicked(null); }} aria-label="المدينة" data-price-city>
            {cities.map((x) => <option key={x}>{x}</option>)}
          </select>
          <div className="flex rounded-xl bg-white p-1 text-sm font-semibold ring-1 ring-slate-200 dark:bg-ink-800 dark:ring-white/10">
            {(["sale", "rent"] as const).map((d) => <button key={d} type="button" onClick={() => setDeal(d)} data-price-deal={d} className={`rounded-lg px-3 py-1.5 ${deal === d ? "bg-ink-900 text-white" : "text-slate-500"}`}>{d === "sale" ? "بيع" : "إيجار"}</button>)}
          </div>
          <select className="input w-auto" value={category} onChange={(e) => setCategory(e.target.value)} aria-label="نوع العقار" data-price-category>
            <option value="">كل الأنواع</option>
            {LISTING_CATEGORIES.map((x) => <option key={x}>{x}</option>)}
          </select>
        </div>
      </div>

      {geo && pz && (
        <div className="card relative overflow-hidden p-0" data-price-mapbox>
          <svg {...pz.svgProps} role="img" aria-label={`خريطة أسعار أحياء ${c}`}>
            <defs>
              <pattern id="pm-hatch" width={pz.scale * 1.2} height={pz.scale * 1.2} patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2={pz.scale * 1.2} stroke="#CBD5E1" strokeWidth={pz.scale * 0.2} /></pattern>
            </defs>
            {geo.cells.map((cell) => {
              const p = prices.get(fold(cell.name)); const s = p ? priceStep(p.median, breaks) : -1; const on = picked === cell.name;
              return (
                <path key={cell.name} d={cell.d} data-price-district={cell.name} data-price-step={s}
                  fill={p ? RAMP[s] : "url(#pm-hatch)"} fillOpacity={p ? (hover === cell.name || on ? 1 : 0.92) : 0.7}
                  stroke={on ? "#C9A227" : "#fff"} strokeWidth={on ? 3 : 1} vectorEffect="non-scaling-stroke" strokeLinejoin="round" className="cursor-pointer"
                  onPointerEnter={() => setHover(cell.name)} onPointerLeave={() => setHover((h) => (h === cell.name ? null : h))}
                  onClick={() => { if (pz.drag.current?.moved) return; setPicked(on ? null : cell.name); }} />
              );
            })}
            {geo.cells.map((cell) => {
              const p = prices.get(fold(cell.name)); const fs = pz.fs;
              const fits = cell.a > cell.name.length * 0.6 * fs * fs * 3.2;
              if (!p && !(fits && hover === cell.name)) return null;
              if (p && !fits && hover !== cell.name && picked !== cell.name) return null;
              const ink = p ? INK[priceStep(p.median, breaks)] : "#0A1F1F";
              return (
                <g key={`t-${cell.name}`} pointerEvents="none">
                  <text x={cell.x} y={cell.y - fs * 0.55} fontSize={fs} textAnchor="middle" dominantBaseline="central" direction="rtl" fill={ink} fontWeight={700}>{cell.name}</text>
                  {p && <text x={cell.x} y={cell.y + fs * 0.7} fontSize={fs * 0.95} textAnchor="middle" dominantBaseline="central" fill={ink} opacity={0.85} className="num">{short(p.median)}</text>}
                </g>
              );
            })}
          </svg>
          <MapChrome zoom={pz.zoom} onFull={() => pz.setView(geo.full)} />
          {hover && card(hover, hov)}
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-black/5 px-4 py-2.5 dark:border-white/10" data-price-legend>
            {prices.size ? (
              <div className="flex items-center gap-2 text-[11px]">
                <span className="font-semibold text-ink-900 dark:text-white">{unit}</span>
                <div className="flex items-stretch gap-0.5" dir="ltr">
                  {steps.map((b, i) => (
                    <div key={i} className="flex w-10 flex-col items-center gap-1 sm:w-12">
                      <span className={`h-2.5 w-full ${i === 0 ? "rounded-l-full" : ""} ${i === steps.length - 1 ? "rounded-r-full" : ""}`} style={{ background: RAMP[i] }} />
                      <span className="num text-[10px] text-slate-500 dark:text-white/60">{i === 0 ? `<${short(breaks[0] ?? ranked[0].median)}` : `${short(b)}+`}</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : <div className="text-xs text-slate-500">لا أسعار في {c} لهذا الاختيار بعد</div>}
            <p className="text-[11px] text-slate-500 dark:text-white/60">اللون = وسيط الأسعار في الحي · المخطط: لا أسعار فيه بعد</p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-3 gap-2 sm:gap-3" data-price-stats>
        <div className="card p-3 sm:p-4"><div className="text-[11px] text-slate-500 sm:text-xs">أحياء لها أسعار</div><div className="num mt-1 text-xl font-bold sm:text-2xl">{prices.size}</div></div>
        <div className="card p-3 sm:p-4"><div className="text-[11px] text-slate-500 sm:text-xs">الأقل سعراً</div><div className="mt-1 text-sm font-bold sm:text-base">{ranked[0] ? <>{ranked[0].district} <span className="num block text-xs font-semibold text-slate-500 sm:inline sm:text-sm">{full(ranked[0].median)}</span></> : "—"}</div></div>
        <div className="card p-3 sm:p-4"><div className="text-[11px] text-slate-500 sm:text-xs">الأعلى سعراً</div><div className="mt-1 text-sm font-bold sm:text-base">{ranked.length > 1 ? <>{ranked[ranked.length - 1].district} <span className="num block text-xs font-semibold text-slate-500 sm:inline sm:text-sm">{full(ranked[ranked.length - 1].median)}</span></> : "—"}</div></div>
      </div>

      {picked && (
        <div className="card flex flex-wrap items-center justify-between gap-3 p-4" data-price-picked>
          {card(picked, sel, true)}
          <button className="btn-primary" onClick={() => onAnalyze({ city: c, district: picked, category: category || (deal === "sale" ? "فيلا" : "شقة"), deal })} data-price-analyze>
            <Sparkles className="h-4 w-4" /> حلّل سوق هذا الحي
          </button>
        </div>
      )}
    </section>
  );
}
