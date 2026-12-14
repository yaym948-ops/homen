import { Delaunay } from "d3-delaunay";
import { Maximize2, Minus, Plus } from "lucide-react";
import { useMemo, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { ZONES, type DistrictRow, type Zone } from "../../../functions/src/core/zones";
import { DISTRICT_POINTS } from "./districtPoints";

const fold = (s: string) => s.replace(/[ً-ْـ]/g, "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/^حي\s+/, "").replace(/^ال/, "").replace(/\s+/g, " ").trim();

export const ZONE_FILL: Record<Zone, string> = { شمال: "#0EA5E9", شرق: "#F59E0B", وسط: "#19B3AE", غرب: "#8B5CF6", جنوب: "#2A9A5E" };
const NONE_FILL = "#CBD5E1";

interface Pt { name: string; x: number; y: number }
/** District centre points of a city (km east / north of its centre), or [] when the city has none. */
export function cityPoints(city: string): Pt[] {
  const raw = DISTRICT_POINTS[city] ?? Object.entries(DISTRICT_POINTS).find(([c]) => fold(c) === fold(city))?.[1];
  if (!raw) return [];
  return raw.split(";").map((s) => { const [name, x, y] = s.split(","); return { name, x: +x, y: -+y }; });
}
const area = (poly: [number, number][]) => { let a = 0; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) a += (poly[j][0] + poly[i][0]) * (poly[j][1] - poly[i][1]); return Math.abs(a / 2); };
const quant = (xs: number[], q: number) => { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.max(0, Math.round(q * (s.length - 1))))]; };

export type CityGeo = NonNullable<ReturnType<typeof buildGeo>>;
/** Tiles of a city's districts: a Voronoi tiling of their centre points, closed off at the edges. */
function buildGeo(pts: Pt[]) {
    if (pts.length < 3) return null;
    // Typical spacing between neighbouring districts, to close the outer tiles at a sensible size.
    const nn = pts.map((p) => Math.min(...pts.filter((q) => q !== p).map((q) => Math.hypot(q.x - p.x, q.y - p.y))));
    const g = Math.min(3.5, Math.max(0.8, quant(nn, 0.75) * 1.5));
    const ghosts: [number, number][] = [];
    for (const p of pts) for (let k = 0; k < 10; k++) {
      const a = (k / 10) * 2 * Math.PI, gx = p.x + g * Math.cos(a), gy = p.y + g * Math.sin(a);
      if (pts.every((q) => Math.hypot(q.x - gx, q.y - gy) >= g * 0.98)) ghosts.push([gx, gy]);
    }
    const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
    const all: [number, number][] = [...pts.map((p) => [p.x, p.y] as [number, number]), ...ghosts];
    const minX = Math.min(...xs) - 3, maxX = Math.max(...xs) + 3, minY = Math.min(...ys) - 3, maxY = Math.max(...ys) + 3;
    const vor = Delaunay.from(all).voronoi([minX, minY, maxX, maxY]);
    const cells = pts.map((p, i) => { const poly = (vor.cellPolygon(i) ?? []) as [number, number][]; return { ...p, d: poly.length ? `M${poly.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join("L")}Z` : "", a: poly.length ? area(poly) : 0 }; });
    // Open on the dense part of the city; far-off districts are a zoom-out away.
    const pad = 1.5, x0 = quant(xs, 0.04) - pad, x1 = quant(xs, 0.96) + pad, y0 = quant(ys, 0.04) - pad, y1 = quant(ys, 0.96) + pad;
    return { cells, home: { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }, full: { x: minX, y: minY, w: maxX - minX, h: maxY - minY } };
}
export const useCityGeo = (city: string) => useMemo(() => buildGeo(cityPoints(city)), [city]);

/** Drag to pan, zoom buttons; label sizes that stay constant on screen. */
export function usePanZoom(city: string, geo: CityGeo | null, focus?: (name: string) => boolean) {
  const [view, setView] = useState<{ city: string; x: number; y: number; w: number; h: number } | null>(null);
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  if (!geo) return null;
  let home = geo.home;
  // Make sure the districts that carry data are in the opening view.
  const f = focus ? geo.cells.filter((c) => focus(c.name)) : [];
  if (f.length) {
    const x0 = Math.min(home.x, ...f.map((c) => c.x - 2)), y0 = Math.min(home.y, ...f.map((c) => c.y - 2));
    const x1 = Math.max(home.x + home.w, ...f.map((c) => c.x + 2)), y1 = Math.max(home.y + home.h, ...f.map((c) => c.y + 2));
    home = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }
  const v = view?.city === city ? view : { city, ...home };
  const zoom = (f: number) => setView({ city, x: v.x + (v.w * (1 - f)) / 2, y: v.y + (v.h * (1 - f)) / 2, w: v.w * f, h: v.h * f });
  const scale = v.w / 100; // km per 1% of the width: labels and dots keep their size on screen
  function move(e: RPointerEvent) {
    const d = drag.current; if (!d || !svg.current || !(e.buttons & 1)) return;
    const k = v.w / svg.current.clientWidth, dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < 4) return;
    if (!d.moved) svg.current.setPointerCapture(e.pointerId);
    d.moved = true; d.x = e.clientX; d.y = e.clientY;
    setView({ ...v, x: v.x - dx * k, y: v.y - dy * k });
  }
  const svgProps = {
    ref: svg, viewBox: `${v.x} ${v.y} ${v.w} ${v.h}`,
    className: "block h-[min(70vh,620px)] w-full touch-none select-none bg-[radial-gradient(circle_at_center,#F7F3EA,#EFE8DA)] dark:bg-[radial-gradient(circle_at_center,#163737,#0A1F1F)]",
    onPointerDown: (e: RPointerEvent) => { drag.current = { x: e.clientX, y: e.clientY, moved: false }; },
    onPointerMove: move, onPointerUp: () => setTimeout(() => (drag.current = null)),
  };
  return { v, scale, fs: scale * 1.35, zoom, setView: (r: { x: number; y: number; w: number; h: number }) => setView({ city, ...r }), svgProps, drag };
}

/** North arrow and zoom buttons over a map. */
export function MapChrome({ zoom, onFull }: { zoom: (f: number) => void; onFull: () => void }) {
  return <>
    <div className="pointer-events-none absolute end-3 top-3 flex flex-col items-center gap-0.5 rounded-2xl bg-white/85 px-2.5 py-2 text-[11px] font-bold text-ink-900 shadow-sm backdrop-blur dark:bg-ink-900/80 dark:text-white" aria-hidden="true">
      <span>ش</span><svg width="18" height="22" viewBox="0 0 18 22"><path d="M9 1 L15 20 L9 15 L3 20 Z" fill="#C9A227" /></svg>
    </div>
    <div className="absolute end-3 top-[5.5rem] flex flex-col overflow-hidden rounded-xl bg-white/90 shadow-sm ring-1 ring-black/5 backdrop-blur dark:bg-ink-900/80">
      <button type="button" className="p-2 hover:bg-black/5" onClick={() => zoom(0.7)} aria-label="تكبير" data-map-zoom-in><Plus className="h-4 w-4" /></button>
      <button type="button" className="p-2 hover:bg-black/5" onClick={() => zoom(1 / 0.7)} aria-label="تصغير" data-map-zoom-out><Minus className="h-4 w-4" /></button>
      <button type="button" className="p-2 hover:bg-black/5" onClick={onFull} aria-label="المدينة كاملة" title="المدينة كاملة"><Maximize2 className="h-4 w-4" /></button>
    </div>
  </>;
}

/**
 * The city as a map: one tile per district around its centre point (a Voronoi tiling of the National
 * Address district centres, so tiles approximate the districts, they are not their legal borders),
 * coloured by the side of the city it belongs to. Click a tile to move it.
 */
export function ZoneMap({ city, rows, counts, picked, onPick, match, canEdit }: {
  city: string; rows: DistrictRow[]; counts: Map<string, number>; picked: string | null;
  onPick: (district: string | null) => void; match: (district: string) => boolean; canEdit: boolean;
}) {
  const byKey = useMemo(() => new Map(rows.map((r) => [fold(r.district), r])), [rows]);

  const geo = useCityGeo(city);

  const [hover, setHover] = useState<string | null>(null);
  const pz = usePanZoom(city, geo);
  if (!geo || !pz) return null;
  const { fs, scale, zoom, setView, svgProps, drag } = pz;
  const shown = (c: { a: number; name: string }) => c.a > c.name.length * 0.6 * fs * fs * 2.4 || picked === c.name || hover === c.name;
  const tally = Object.fromEntries(ZONES.map((z) => [z, 0])) as Record<Zone, number>;
  let none = 0;
  for (const c of geo.cells) { const z = byKey.get(fold(c.name))?.zone; if (z) tally[z]++; else none++; }
  const hovered = hover ? byKey.get(fold(hover)) : undefined;

  return (
    <div className="card relative overflow-hidden p-0" data-zone-map>
      <svg {...svgProps} role="img" aria-label={`خريطة أحياء ${city} حسب الجهة`}>
        <defs>
          <pattern id="zm-hatch" width={scale * 1.2} height={scale * 1.2} patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2={scale * 1.2} stroke="#94A3B8" strokeWidth={scale * 0.25} /></pattern>
        </defs>
        {geo.cells.map((c) => {
          const r = byKey.get(fold(c.name)); const sel = picked === r?.district; const dim = !match(c.name);
          return (
            <path key={c.name} d={c.d} data-map-district={c.name} data-map-zone={r?.zone ?? "none"}
              fill={sel ? "#0A1F1F" : r?.zone ? ZONE_FILL[r.zone] : "url(#zm-hatch)"} fillOpacity={sel ? 0.95 : dim ? 0.12 : hover === c.name ? 0.9 : 0.62}
              stroke={r?.own ? "#C9A227" : "#fff"} strokeWidth={r?.own ? 2.2 : 1.1} vectorEffect="non-scaling-stroke" strokeLinejoin="round"
              className={canEdit ? "cursor-pointer transition-[fill-opacity]" : "transition-[fill-opacity]"}
              onPointerEnter={() => setHover(c.name)} onPointerLeave={() => setHover((h) => (h === c.name ? null : h))}
              onClick={() => { if (drag.current?.moved || !canEdit) return; onPick(sel ? null : r?.district ?? c.name); }}>
              <title>{`${c.name} · ${r?.zone ?? "بلا جهة"}${r?.grade ? ` · فئة ${r.grade}` : ""}`}</title>
            </path>
          );
        })}
        {geo.cells.map((c) => {
          const n = counts.get(fold(c.name)) ?? 0;
          return n > 0 && (
            <g key={`n-${c.name}`} pointerEvents="none" data-map-count={c.name}>
              <circle cx={c.x} cy={c.y + fs * 1.6} r={fs * 0.8} fill="#0A1F1F" stroke="#E9C873" strokeWidth={scale * 0.3} />
              <text x={c.x} y={c.y + fs * 1.6} fontSize={fs * 0.9} textAnchor="middle" dominantBaseline="central" fill="#fff" fontWeight={700}>{n}</text>
            </g>
          );
        })}
        {geo.cells.filter(shown).map((c) => (
          <text key={`t-${c.name}`} x={c.x} y={c.y} fontSize={picked === c.name ? fs * 1.3 : fs} textAnchor="middle" dominantBaseline="central" direction="rtl" pointerEvents="none"
            fill={picked === c.name ? "#fff" : "#0A1F1F"} fontWeight={700} paintOrder="stroke" stroke={picked === c.name ? "#0A1F1F" : "rgba(255,255,255,.85)"} strokeWidth={fs * 0.28} strokeLinejoin="round" opacity={match(c.name) ? 1 : 0.25}>{c.name}</text>
        ))}
        <g pointerEvents="none" opacity={0.85}>
          <circle cx={0} cy={0} r={scale * 1.1} fill="#C9A227" stroke="#fff" strokeWidth={scale * 0.4} />
          <circle cx={0} cy={0} r={scale * 2.6} fill="none" stroke="#C9A227" strokeWidth={scale * 0.25} strokeDasharray={`${scale} ${scale * 0.8}`} className="radar-sweep" />
        </g>
      </svg>

      <MapChrome zoom={zoom} onFull={() => setView(geo.full)} />
      <div className="absolute start-3 top-3 flex max-w-[calc(100%-5rem)] flex-wrap gap-1.5" data-map-legend>
        {ZONES.map((z) => (
          <span key={z} className="inline-flex items-center gap-1.5 rounded-full bg-white/90 px-2.5 py-1 text-xs font-semibold text-ink-900 shadow-sm ring-1 ring-black/5 backdrop-blur dark:bg-ink-900/80 dark:text-white">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: ZONE_FILL[z] }} />{z}<span className="num text-slate-400">{tally[z]}</span>
          </span>
        ))}
        {none > 0 && <span className="inline-flex items-center gap-1.5 rounded-full bg-white/90 px-2.5 py-1 text-xs font-semibold text-slate-600 shadow-sm ring-1 ring-black/5 dark:bg-ink-900/80 dark:text-white/70"><span className="h-2.5 w-2.5 rounded-full" style={{ background: NONE_FILL }} />بلا جهة<span className="num text-slate-400">{none}</span></span>}
      </div>
      {(hovered || hover) && (
        <div className="pointer-events-none absolute bottom-3 start-3 max-w-[calc(100%-4.5rem)] rounded-2xl bg-ink-900/90 px-3 py-2 text-sm text-white shadow-lg" data-map-hover>
          <span className="font-bold">{hovered?.district ?? hover}</span>
          <span className="ms-2 text-white/70">{hovered?.zone ? `${hovered.zone} ${city}` : "بلا جهة"}{hovered?.grade ? ` · فئة ${hovered.grade}` : ""}</span>
          {canEdit && <span className="ms-2 text-[#F1D78C]">اضغط لنقله</span>}
        </div>
      )}
      <p className="border-t border-black/5 px-4 py-2 text-[11px] text-slate-500 dark:border-white/10 dark:text-white/60">
        كل مساحة حيّ مرسومة حول مركزه في العنوان الوطني، فهي تقريبية وليست الحدود الرسمية · اسحب للتنقل واستخدم + و − للتكبير
      </p>
    </div>
  );
}
