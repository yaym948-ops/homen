import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { PATHS } from "../components/BrandIcons";

export type HeroArt = "listings" | "leads" | "viewings" | "ads" | "prices" | "areas";

/** A tab's opening band: dark dusk gradient, one line of gold, live numbers and a small moving drawing. */
export function TabHero({ icon: Icon, eyebrow, title, gold, text, stats, actions, art }: {
  icon: LucideIcon; eyebrow: string; title: string; gold: string; text: string;
  stats: { n: number | string; label: string; tone?: "warn" }[]; actions?: ReactNode; art: HeroArt;
}) {
  return (
    <div className="hero-dusk relative mb-5 overflow-hidden rounded-2xl p-6 text-white shadow-lg sm:p-7" data-hero data-tab-hero={art}>
      <div className="najdi-light pointer-events-none absolute inset-0 opacity-50" />
      <div className="pointer-events-none absolute -end-6 top-1/2 hidden h-56 w-64 -translate-y-1/2 sm:block" aria-hidden="true"><Art kind={art} /></div>
      <div className="relative max-w-2xl">
        <p className="flex items-center gap-1.5 text-sm font-semibold text-[#F1D78C]"><Icon className="h-4 w-4" /> {eyebrow}</p>
        <h2 className="mt-1 text-2xl font-bold leading-snug !text-white sm:text-[1.7rem]">{title} <span className="gold-text">{gold}</span></h2>
        <p className="mt-1.5 max-w-xl text-sm text-white/70">{text}</p>
        {(stats.length > 0 || actions) && (
          <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3">
            {stats.map((s) => (
              <span key={s.label} className="text-xs text-white/65" data-hero-stat>
                <span className={`num block text-2xl font-bold leading-none ${s.tone === "warn" ? "text-[#F7C873]" : "text-white"}`}>{s.n}</span>{s.label}
              </span>
            ))}
            {actions && <span className="flex flex-wrap gap-2 sm:ms-auto">{actions}</span>}
          </div>
        )}
      </div>
    </div>
  );
}

const G = "#F1D78C";

function Art({ kind }: { kind: HeroArt }) {
  switch (kind) {
    case "listings": // three cards fanning out, each with a gold price tag
      return (
        <svg viewBox="0 0 260 220" className="h-full w-full">
          {[-14, 0, 14].map((r, i) => (
            <g key={r} className="fan-card" style={{ transformOrigin: "130px 190px", transform: `rotate(${r}deg)`, animationDelay: `${i * 0.25}s` }}>
              <rect x="88" y="40" width="84" height="120" rx="12" fill="#fff" fillOpacity={0.06 + i * 0.04} stroke={G} strokeOpacity=".35" />
              <rect x="98" y="52" width="64" height="44" rx="7" fill={G} fillOpacity=".12" />
              <rect x="98" y="106" width="40" height="5" rx="2.5" fill="#fff" fillOpacity=".35" />
              <rect x="98" y="117" width="26" height="5" rx="2.5" fill="#fff" fillOpacity=".2" />
              <rect x="128" y="136" width="36" height="14" rx="7" fill={G} fillOpacity=".8" />
            </g>
          ))}
        </svg>
      );
    case "leads": // a constellation of clients joined to the office star
      return (
        <svg viewBox="0 0 260 220" className="h-full w-full">
          {[[60, 50], [200, 40], [225, 140], [150, 190], [40, 150], [110, 30]].map(([x, y], i) => (
            <g key={i}>
              <line x1="130" y1="110" x2={x} y2={y} stroke={G} strokeOpacity=".22" strokeDasharray="3 4" className="dash-flow" />
              <circle cx={x} cy={y} r="7" fill="#fff" fillOpacity=".12" stroke={G} strokeOpacity=".5" className="radar-blip" style={{ animationDelay: `${i * 0.4}s` }} />
            </g>
          ))}
          <path d="M130 86l7 17 17 7-17 7-7 17-7-17-17-7 17-7z" fill={G} className="star-spin" style={{ transformOrigin: "130px 110px" }} />
        </svg>
      );
    case "viewings": // a clock whose hand sweeps over booked slots
      return (
        <svg viewBox="0 0 260 220" className="h-full w-full">
          <circle cx="140" cy="110" r="84" fill="none" stroke={G} strokeOpacity=".25" />
          {Array.from({ length: 12 }, (_, i) => { const a = (i * 30 * Math.PI) / 180; return <line key={i} x1={140 + 74 * Math.sin(a)} y1={110 - 74 * Math.cos(a)} x2={140 + 82 * Math.sin(a)} y2={110 - 82 * Math.cos(a)} stroke={G} strokeOpacity=".45" strokeWidth={i % 3 ? 1 : 2.5} />; })}
          {[40, 130, 220].map((d, i) => { const a = (d * Math.PI) / 180; return <circle key={d} cx={140 + 60 * Math.sin(a)} cy={110 - 60 * Math.cos(a)} r="6" fill={G} fillOpacity=".75" className="radar-blip" style={{ animationDelay: `${i * 0.6}s` }} />; })}
          <line x1="140" y1="110" x2="140" y2="44" stroke="#fff" strokeOpacity=".8" strokeWidth="2.5" strokeLinecap="round" className="clock-hand" style={{ transformOrigin: "140px 110px" }} />
          <circle cx="140" cy="110" r="5" fill={G} />
        </svg>
      );
    case "ads": // one ad, many apps: a phone holding the ad card sends it along flowing lines to WhatsApp, Instagram and X
      return (
        <svg viewBox="0 0 260 220" className="h-full w-full" data-ads-art>
          {([[206, 46, "WhatsApp", "#25D366"], [228, 112, "Instagram", "#E4405F"], [204, 178, "X", "#FFFFFF"]] as const).map(([x, y, b, c], i) => (
            <g key={b}>
              <path d={`M118 ${92 + i * 22} C 160 ${92 + i * 22}, ${x - 40} ${y}, ${x - 18} ${y}`} fill="none" stroke={G} strokeOpacity=".55" strokeWidth="1.6" strokeDasharray="3 4" className="dash-flow" />
              <g className="radar-blip" style={{ animationDelay: `${0.4 + i * 0.6}s` }}>
                <circle cx={x} cy={y} r="17" fill="#fff" fillOpacity=".08" stroke={G} strokeOpacity=".45" />
                <svg x={x - 9} y={y - 9} width="18" height="18" viewBox="0 0 24 24"><path d={PATHS[b]} fill={c} /></svg>
              </g>
            </g>
          ))}
          <g className="fan-card">
            <rect x="52" y="34" width="70" height="138" rx="14" fill="#0B1A12" stroke="#fff" strokeOpacity=".35" strokeWidth="2" />
            <rect x="77" y="40" width="20" height="4" rx="2" fill="#fff" fillOpacity=".3" />
            <rect x="60" y="54" width="54" height="40" rx="6" fill={G} fillOpacity=".18" />
            <path d="M74 82l13-11 13 11" fill="none" stroke={G} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M79 82v8h16v-8" fill="none" stroke={G} strokeWidth="2.4" strokeLinejoin="round" />
            <rect x="60" y="102" width="40" height="7" rx="3.5" fill="#fff" fillOpacity=".75" />
            <rect x="60" y="114" width="28" height="5" rx="2.5" fill="#fff" fillOpacity=".3" />
            <rect x="60" y="128" width="54" height="16" rx="8" fill={G} />
            <rect x="72" y="134" width="30" height="4" rx="2" fill="#0B1A12" fillOpacity=".6" />
          </g>
        </svg>
      );
    case "prices": // a price line drawing itself over a soft area
      return (
        <svg viewBox="0 0 260 220" className="h-full w-full">
          <defs><linearGradient id="hero-area" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={G} stopOpacity=".35" /><stop offset="1" stopColor={G} stopOpacity="0" /></linearGradient></defs>
          {[60, 100, 140, 180].map((y) => <line key={y} x1="20" x2="245" y1={y} y2={y} stroke="#fff" strokeOpacity=".07" />)}
          <path d="M20 170L60 150L95 158L130 118L165 126L200 84L240 60V190H20Z" fill="url(#hero-area)" />
          <path d="M20 170L60 150L95 158L130 118L165 126L200 84L240 60" fill="none" stroke={G} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" className="draw-line" />
          <circle cx="240" cy="60" r="6" fill={G} className="radar-blip" />
        </svg>
      );
    case "areas": // map pins dropping onto a city grid
      return (
        <svg viewBox="0 0 260 220" className="h-full w-full">
          {[40, 80, 120, 160, 200].map((v) => <g key={v}><line x1={v + 10} x2={v + 10} y1="20" y2="200" stroke="#fff" strokeOpacity=".06" /><line x1="20" x2="250" y1={v} y2={v} stroke="#fff" strokeOpacity=".06" /></g>)}
          <path d="M30 150C80 120 110 170 160 130S230 90 250 70" fill="none" stroke={G} strokeOpacity=".3" strokeWidth="6" strokeLinecap="round" />
          {[[90, 90, 1], [170, 70, 0.8], [140, 150, 0.6], [215, 135, 0.5]].map(([x, y, s], i) => (
            <g key={i} className="pin-drop" style={{ animationDelay: `${i * 0.35}s` }}>
              <ellipse cx={x} cy={y + 2} rx={10 * s} ry={3 * s} fill="#000" fillOpacity=".25" />
              <path d={`M${x} ${y}c-${12 * s} -${14 * s} -${12 * s} -${32 * s} 0 -${32 * s}s${12 * s} ${18 * s} 0 ${32 * s}z`} fill={G} fillOpacity={0.5 + s / 2} />
              <circle cx={x} cy={y - 21 * s} r={4 * s} fill="#0A1F1F" />
            </g>
          ))}
        </svg>
      );
  }
}
