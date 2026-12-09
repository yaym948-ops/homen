import { useState, type ReactNode } from "react";

/**
 * Small, dependency-free charts in the homen palette.
 * Series colors (validated for colour-blind separation): turquoise, Saudi green, gold — always in
 * that order. They are CSS variables (index.css) so dark mode gets its own validated steps. Text stays in text colours; values are labelled or in the
 * table view, since the lighter series are below 3:1 contrast on white.
 */
export const SERIES = ["var(--series-1)", "var(--series-2)", "var(--series-3)"] as const;

export interface Series {
  name: string;
  values: number[];
}

function Legend({ items }: { items: { name: string; color: string }[] }) {
  return (
    <div className="flex flex-wrap gap-4 text-xs text-slate-600">
      {items.map((i) => (
        <span key={i.name} className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ background: i.color }} />
          {i.name}
        </span>
      ))}
    </div>
  );
}

function niceMax(v: number) {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
}

const compact = (v: number) => (v >= 1_000_000 ? `${+(v / 1_000_000).toFixed(1)}M` : v >= 10_000 ? `${Math.round(v / 1000)}K` : v.toLocaleString("en-US"));

/**
 * Grouped columns over time (e.g. due vs collected per month). Hover a month for its values;
 * "جدول" switches to a table with every number.
 */
export function ColumnChart({ labels, series, format = compact, height = 200 }: { labels: string[]; series: Series[]; format?: (v: number) => string; height?: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const max = niceMax(Math.max(0, ...series.flatMap((s) => s.values)));
  // Small counts (e.g. deals per month) get whole-number ticks only.
  const ticks = [0, 0.5, 1].map((f) => f * max).filter((t) => max >= 10 || Number.isInteger(t));
  const legend = series.map((s, i) => ({ name: s.name, color: SERIES[i] }));
  return (
    <div>
      <div className="mb-4 flex items-center justify-between gap-3">
        {series.length > 1 ? <Legend items={legend} /> : <span />}
        <button className="text-xs font-semibold text-slate-500 hover:text-ink-900" onClick={() => setTable(!table)}>{table ? "رسم بياني" : "جدول"}</button>
      </div>
      {table ? (
        <table className="w-full text-sm">
          <thead><tr><th className="th" />{series.map((s) => <th key={s.name} className="th">{s.name}</th>)}</tr></thead>
          <tbody>
            {labels.map((l, i) => (
              <tr key={l}><td className="td num">{l}</td>{series.map((s) => <td key={s.name} className="td num">{format(s.values[i])}</td>)}</tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="flex gap-2" dir="ltr">
          <div className="relative w-10 shrink-0 text-[11px] text-slate-400" style={{ height }}>
            {ticks.map((t) => (
              <span key={t} className="num absolute right-0 -translate-y-1/2" style={{ bottom: `${(t / max) * 100}%`, transform: "translateY(50%)" }}>{compact(t)}</span>
            ))}
          </div>
          <div className="min-w-0 flex-1">
            <div className="relative" style={{ height }}>
              {ticks.map((t) => <div key={t} className="absolute inset-x-0 h-px bg-slate-100" style={{ bottom: `${(t / max) * 100}%` }} />)}
              <div className="absolute inset-0 flex items-end">
                {labels.map((l, i) => (
                  <div
                    key={l}
                    className={`relative flex h-full flex-1 items-end justify-center gap-[2px] rounded-md px-1 ${hover === i ? "bg-slate-50" : ""}`}
                    onMouseEnter={() => setHover(i)}
                    onMouseLeave={() => setHover(null)}
                  >
                    {series.map((s, si) => (
                      <div key={s.name} className="w-full max-w-[22px] rounded-t" style={{ height: `${(s.values[i] / max) * 100}%`, background: SERIES[si], minHeight: s.values[i] > 0 ? 2 : 0 }} />
                    ))}
                    {hover === i && (
                      <div className="pointer-events-none absolute bottom-full z-10 mb-2 whitespace-nowrap rounded-xl bg-ink-900 px-3 py-2 text-xs text-white shadow-lg" dir="rtl">
                        <div className="num mb-1 font-semibold">{l}</div>
                        {series.map((s, si) => (
                          <div key={s.name} className="flex items-center gap-2">
                            <span className="h-2 w-2 rounded-sm" style={{ background: SERIES[si] }} />
                            {s.name}: <span className="num font-semibold">{format(s.values[i])}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
            <div className="mt-2 flex">
              {labels.map((l) => <div key={l} className="num flex-1 text-center text-[11px] text-slate-400">{l}</div>)}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** Horizontal bars for one measure across categories, with the value at each bar's end. */
export function BarList({ rows, format = compact, color = SERIES[0] }: { rows: { label: ReactNode; value: number; key: string }[]; format?: (v: number) => string; color?: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <li key={r.key} className="grid grid-cols-[minmax(0,9rem)_1fr] items-center gap-3 text-sm">
          <span className="truncate text-slate-600">{r.label}</span>
          <span className="flex items-center gap-2">
            <span className="h-3 rounded-e" style={{ width: `${(r.value / max) * 100}%`, minWidth: r.value > 0 ? 3 : 0, background: color }} />
            <span className="num shrink-0 text-xs font-semibold text-ink-900">{format(r.value)}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

/** One bar split into parts of a whole (e.g. rented / vacant / maintenance), with a legend carrying counts. */
export function SplitBar({ parts }: { parts: { name: string; value: number; color: string }[] }) {
  const total = parts.reduce((a, p) => a + p.value, 0);
  return (
    <div>
      <div className="flex h-3 gap-[2px] overflow-hidden rounded-full bg-slate-100">
        {total > 0 && parts.filter((p) => p.value > 0).map((p) => (
          <div key={p.name} title={`${p.name}: ${p.value}`} style={{ width: `${(p.value / total) * 100}%`, background: p.color }} />
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-600">
        {parts.map((p) => (
          <span key={p.name} className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: p.color }} />
            {p.name} <span className="num font-semibold text-ink-900">{p.value}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

/** Whole riyals for headline figures (halalas in, "12,345 ر.س" out). */
export const riyals = (h: number) => `${Math.round(h / 100).toLocaleString("en-US")} ر.س`;

/** A headline number with a short label, for the top of a section. */
export function Hero({ label, value, sub, tone = "text-ink-900" }: { label: string; value: ReactNode; sub?: ReactNode; tone?: string }) {
  return (
    <div>
      <div className="text-sm text-slate-500">{label}</div>
      <div className={`mt-1 whitespace-nowrap text-2xl font-bold sm:text-3xl tracking-tight ${tone}`}><span className="num">{value}</span></div>
      {sub && <div className="mt-1 text-xs text-slate-400">{sub}</div>}
    </div>
  );
}
