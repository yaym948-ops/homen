// A property drawn as a Najdi building at dusk: every unit is a window, lit when rented and dark
// when vacant, so occupancy reads at a glance. Also a small skyline of all properties.
import type { CSSProperties } from "react";
import type { Unit, UnitStatus } from "../lib/format";

type U = Unit & { id: string };

const WINDOW: Record<UnitStatus, { cls: string; label: string }> = {
  rented: { cls: "win-lit", label: "مؤجرة" },
  vacant: { cls: "win-dark", label: "شاغرة" },
  maintenance: { cls: "win-maint", label: "صيانة" },
  cleaning: { cls: "win-clean", label: "تنظيف" },
};

/** Columns per floor: a squat building for few units, a tower for many. */
export function floorPlan(n: number): { cols: number; floors: number } {
  const cols = n <= 3 ? Math.max(1, n) : n <= 8 ? Math.min(4, Math.ceil(n / 2)) : Math.min(6, Math.ceil(Math.sqrt(n * 0.9)));
  return { cols, floors: Math.max(1, Math.ceil(n / cols)) };
}

/** Units in order from the ground floor up, `cols` per floor; returns the floors top first. */
function floorsOf(units: U[], cols: number): U[][] {
  const sorted = [...units].sort((a, b) => a.name.localeCompare(b.name, "ar", { numeric: true }));
  const out: U[][] = [];
  for (let i = 0; i < sorted.length; i += cols) out.push(sorted.slice(i, i + cols));
  return out.reverse();
}

/** Stable pseudo-random from a string, for star positions and light-up delays. */
const seed = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0) % 1000) / 1000; };

function Sky({ id, small }: { id: string; small?: boolean }) {
  const r = seed(id);
  return (
    <>
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        {Array.from({ length: small ? 10 : 22 }, (_, i) => (
          <span key={i} className="sky-star" style={{ insetInlineStart: `${r() * 100}%`, top: `${r() * 45}%`, animationDelay: `${r() * 4}s`, opacity: 0.3 + r() * 0.6 }} />
        ))}
      </div>
      {!small && (
        <svg className="pointer-events-none absolute end-[8%] top-[10%] hidden h-9 w-9 text-amber-100 sm:block" viewBox="0 0 24 24" aria-hidden="true">
          <path fill="currentColor" d="M15.5 2.5a9.5 9.5 0 1 0 6 16.9A8 8 0 0 1 15.5 2.5Z" opacity=".95" />
        </svg>
      )}
    </>
  );
}

function Palm({ className, flip }: { className: string; flip?: boolean }) {
  return (
    <svg className={`pointer-events-none absolute bottom-[14px] text-[#06201f] ${className}`} viewBox="0 0 60 110" aria-hidden="true" style={flip ? { transform: "scaleX(-1)" } : undefined}>
      <path fill="currentColor" d="M29 110c1-30 2-55 6-78l3 1c-4 22-5 48-5 77z" />
      <path fill="currentColor" d="M36 32C26 20 12 18 2 24c10-1 20 1 31 10zM36 32c4-13 14-22 24-22-9 4-15 12-20 23zM36 32C30 18 30 7 35 0c-1 9 0 20 4 31zM36 32c12-6 22-3 24 4-7-4-15-3-23 1zM36 32c-11 3-20 12-22 22 5-9 13-15 24-19z" />
    </svg>
  );
}

export interface BuildingProps {
  id: string;
  name: string;
  units: U[];
  /** Tenant name per unit id, for the hover card. */
  tenantOf?: (unitId: string) => string | undefined;
  onPick?: (u: U) => void;
}

export function Building({ id, name, units, tenantOf, onPick }: BuildingProps) {
  const { cols } = floorPlan(units.length);
  const floors = floorsOf(units, cols);
  const rnd = seed(id + "w");
  const lit = units.filter((u) => u.status === "rented").length;
  return (
    <div className="building-scene relative overflow-hidden rounded-3xl px-4 pb-0 pt-14 sm:px-8" data-building>
      <Sky id={id} />
      <Palm className="start-[3%] h-24 sm:h-32" />
      <Palm className="end-[4%] h-20 sm:h-28" flip />
      <div className="relative mx-auto w-fit max-w-full">
        <div className="najdi-parapet h-4" aria-hidden="true" />
        <div className="facade relative rounded-t-sm px-4 pb-0 pt-3 sm:px-8">
          <div className="mx-auto mb-3 w-fit max-w-full truncate rounded-md border border-[#8a5a2b]/40 bg-[#f3e2c3]/90 px-3 py-0.5 text-center text-xs font-bold text-[#5b3a1a] shadow-sm" data-plate>{name}</div>
          <div role="list" aria-label={`وحدات ${name}`}>
            {floors.map((row, fi) => (
              <div key={fi} className="floor grid justify-center gap-x-4 pb-3 sm:gap-x-7" style={{ gridTemplateColumns: `repeat(${cols}, clamp(26px, 9vw, 46px))` }}>
                {row.map((u) => {
                  const w = WINDOW[u.status];
                  const tenant = tenantOf?.(u.id);
                  const style = { animationDelay: `${0.15 + rnd() * 1.1}s` } as CSSProperties;
                  return (
                    <button key={u.id} type="button" role="listitem" onClick={() => onPick?.(u)} className={`win group relative ${w.cls}`} style={style} data-window={u.status} aria-label={`${u.name}: ${w.label}${tenant ? ` · ${tenant}` : ""}`}>
                      <span className="win-vent" aria-hidden="true" />
                      <span className="win-pane" aria-hidden="true" />
                      <span className="win-tip" aria-hidden="true">
                        <span className="block font-bold">{u.name}</span>
                        <span className="block opacity-80">{w.label}{tenant ? ` · ${tenant}` : ""}</span>
                      </span>
                    </button>
                  );
                })}
                {Array.from({ length: cols - row.length }, (_, i) => <span key={`f${i}`} className="win win-wall" aria-hidden="true"><span className="win-vent" /><span className="win-pane" /></span>)}
              </div>
            ))}
          </div>
          <div className="mt-3 flex items-end justify-center gap-3" aria-hidden="true">
            <span className="najdi-door" />
          </div>
        </div>
      </div>
      <div className="sand-ground relative h-4" aria-hidden="true" />
      <div className="absolute start-4 top-4 flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-semibold text-white/85" data-building-legend>
        <span className="flex items-center gap-1"><span className="legend-dot win-lit" /> مؤجرة <span className="num">{lit}</span></span>
        <span className="flex items-center gap-1"><span className="legend-dot win-dark" /> شاغرة <span className="num">{units.filter((u) => u.status === "vacant").length}</span></span>
        {units.some((u) => u.status === "maintenance") && <span className="flex items-center gap-1"><span className="legend-dot win-maint" /> صيانة</span>}
        {units.some((u) => u.status === "cleaning") && <span className="flex items-center gap-1"><span className="legend-dot win-clean" /> تنظيف</span>}
      </div>
    </div>
  );
}

/** All properties as a night skyline: small buildings with their windows, tallest in the middle. */
export function Skyline({ properties, units, onPick }: { properties: { id: string; name: string }[]; units: U[]; onPick?: (propertyId: string) => void }) {
  const items = properties
    .map((p) => ({ p, list: units.filter((u) => u.propertyId === p.id) }))
    .filter((x) => x.list.length > 0)
    .slice(0, 8);
  if (!items.length) return null;
  const total = units.length;
  const lit = units.filter((u) => u.status === "rented").length;
  // Tallest in the middle reads like a skyline.
  const ordered = [...items].sort((a, b) => b.list.length - a.list.length);
  const mid: typeof items = [];
  ordered.forEach((x, i) => (i % 2 ? mid.push(x) : mid.unshift(x)));
  return (
    <section className="building-scene relative mb-6 overflow-hidden rounded-3xl px-4 pt-12 sm:px-8" data-skyline>
      <Sky id="skyline" small />
      <div className="absolute start-5 top-4 text-white">
        <div className="text-sm font-bold">أملاكك الليلة</div>
        <div className="text-xs text-white/70"><span className="num">{lit}</span> نافذة مضاءة من <span className="num">{total}</span> · إشغال <span className="num">{total ? Math.round((lit / total) * 100) : 0}%</span></div>
      </div>
      <div className="relative flex items-end justify-center gap-2 overflow-x-auto sm:gap-4">
        {mid.map(({ p, list }) => {
          const { cols } = floorPlan(list.length);
          const floors = floorsOf(list as U[], cols);
          const occ = Math.round((list.filter((u) => u.status === "rented").length / list.length) * 100);
          return (
            <button key={p.id} type="button" onClick={() => onPick?.(p.id)} className="group flex shrink-0 flex-col items-center" data-skyline-building aria-label={`${p.name}: إشغال ${occ}%`}>
              <div className="najdi-parapet h-2 w-full" aria-hidden="true" />
              <div className="facade rounded-t-[2px] px-2.5 pb-0 pt-2 transition group-hover:brightness-110">
                <div className="space-y-1.5">
                  {floors.map((row, i) => (
                    <div key={i} className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${cols}, 12px)` }}>
                      {row.map((u) => <span key={u.id} className={`block h-4 w-3 rounded-[2px] ${WINDOW[u.status].cls} win-mini`} />)}
                      {Array.from({ length: cols - row.length }, (_, k) => <span key={k} className="block h-4 w-3 rounded-[2px] win-wall" />)}
                    </div>
                  ))}
                </div>
                <div className="mx-auto mt-1.5 h-4 w-3.5 rounded-t-sm bg-[#6b3f1d]" />
              </div>
              <div className="mt-1.5 max-w-[7rem] truncate text-[11px] font-semibold text-white/85">{p.name}</div>
              <div className="num mb-2 text-[10px] text-white/60">{occ}%</div>
            </button>
          );
        })}
      </div>
      <div className="sand-ground h-3" aria-hidden="true" />
    </section>
  );
}
