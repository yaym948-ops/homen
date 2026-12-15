import { createPortal } from "react-dom";
import { Moon, Sun, type LucideIcon } from "lucide-react";
import { useEffect, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { Mark } from "./Logo";
import { ADMIN_NAV, COMPANY_NAV } from "./nav";
import { useTheme } from "../lib/theme";

export function Badge({ tone, children }: { tone: string; children: ReactNode }) {
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${tone}`}>{children}</span>;
}

/** The section icon for the current page, from the sidebar (longest matching path). */
function usePageIcon(): LucideIcon | null {
  const { pathname } = useLocation();
  const hit = [...COMPANY_NAV, ...ADMIN_NAV]
    .filter((n) => n.to !== "/" && n.to !== "/admin" && (pathname === n.to || pathname.startsWith(n.to + "/")))
    .sort((a, b) => b.to.length - a.to.length)[0];
  return hit?.icon ?? null;
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  const Icon = usePageIcon();
  return (
    <div className="relative mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-slate-200/70 pb-5 sm:mb-8 sm:pb-6">
      <span className="sadu pointer-events-none absolute -bottom-[4.5px] start-0 w-20 sm:w-28" aria-hidden="true" />
      <div className="flex min-w-0 items-center gap-3.5">
        {Icon && (
          <span className="page-icon flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-500 to-[#0B5654] text-white shadow-[0_10px_22px_-10px_rgba(11,86,84,0.8),inset_0_1px_0_rgba(255,255,255,0.25)] ring-1 ring-[#E9C873]/40 sm:h-12 sm:w-12" aria-hidden="true">
            <Icon className="h-5 w-5 sm:h-[22px] sm:w-[22px]" strokeWidth={1.9} />
          </span>
        )}
        <div className="min-w-0">
          <h1 className="text-[22px] font-bold leading-tight tracking-tight text-ink-900 sm:text-[26px]">{title}</h1>
          {subtitle && <p className="mt-1 max-w-2xl text-sm leading-relaxed text-slate-500">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="flex w-full flex-wrap gap-2 sm:w-auto [&>*]:whitespace-nowrap [&>*]:max-sm:flex-1 [&>*]:max-sm:px-3">{actions}</div>}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="empty-star relative overflow-hidden rounded-[20px] border border-dashed border-slate-300/80 bg-white/60 px-6 py-12 text-center text-sm leading-relaxed text-slate-500">
      <span className="relative mx-auto mb-4 flex h-14 w-14 rotate-45 items-center justify-center rounded-2xl bg-brand-50 ring-1 ring-[#E9C873]/50" aria-hidden="true"><span className="-rotate-45">
        <Mark variant="line" tone="color" className="h-8 w-8" />
      </span></span>
      <div className="mx-auto max-w-md">{children}</div>
    </div>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-slate-400">{hint}</span>}
    </label>
  );
}

export function ErrorNote({ text }: { text: string | null }) {
  if (!text) return null;
  return <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{text}</p>;
}

export function Modal({ open, title, onClose, children, wide }: { open: boolean; title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  // Portalled to <body> so no transformed or clipped ancestor can trap it inside the page.
  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto overscroll-contain bg-ink-900/40 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] backdrop-blur-[2px] sm:items-center" onMouseDown={onClose}>
      <div className={`modal-in w-full ${wide ? "max-w-3xl" : "max-w-lg"} rounded-[22px] bg-white p-6 shadow-2xl ring-1 ring-slate-900/5`} onMouseDown={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="relative -mx-6 -mt-6 mb-5 flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <h2 className="flex items-center gap-2.5 text-lg font-bold"><span className="h-2 w-2 rotate-45 bg-[#C9A227]" aria-hidden="true" />{title}</h2>
          <button className="rounded-lg px-2 py-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700" onClick={onClose} aria-label="إغلاق">✕</button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

const ACCENT = {
  brand: "bg-brand-50 text-brand-600 ring-brand-100",
  saudi: "bg-saudi-50 text-saudi-600 ring-saudi-100",
  amber: "bg-amber-50 text-amber-600 ring-amber-100",
  red: "bg-red-50 text-red-600 ring-red-100",
  slate: "bg-slate-100 text-slate-500 ring-slate-200",
} as const;

export function Stat({ label, value, tone = "text-slate-900", hint, icon: Icon, accent = "brand" }: { label: string; value: ReactNode; tone?: string; hint?: string; icon?: LucideIcon; accent?: keyof typeof ACCENT }) {
  return (
    <div className="stat-tile card card-hover relative min-w-0 overflow-hidden max-sm:p-4">
      {Icon ? (
        <span className={`absolute end-4 top-4 hidden h-9 w-9 sm:flex items-center justify-center rounded-xl ring-1 sm:end-5 sm:top-5 ${ACCENT[accent]}`} aria-hidden="true"><Icon className="h-[18px] w-[18px]" strokeWidth={1.9} /></span>
      ) : (
        <span className="absolute inset-y-5 start-0 w-1 rounded-e-full bg-brand-400/70" aria-hidden="true" />
      )}
      <div className={`text-xs font-medium text-slate-500 sm:text-[13px] ${Icon ? "sm:pe-10" : ""}`}>{label}</div>
      <div className={`mt-2.5 text-[clamp(15px,5.6vw,22px)] font-bold leading-tight tracking-tight sm:text-[28px] sm:leading-none ${tone}`}>{value}</div>
      {hint && <div className="mt-2 text-xs text-slate-400">{hint}</div>}
    </div>
  );
}

export function Money({ h }: { h: number }) {
  const v = h / 100;
  return <span className="num">{v.toLocaleString("en-US", { maximumFractionDigits: 2 })} ر.س</span>;
}

/** Light / dark switch. Kept in this browser; the first visit follows the device. */
export function ThemeToggle({ className = "btn-ghost px-2.5" }: { className?: string }) {
  const { theme, toggle } = useTheme();
  const label = theme === "dark" ? "الوضع الفاتح" : "الوضع الليلي";
  return (
    <button type="button" className={className} onClick={toggle} aria-label={label} title={label}>
      {theme === "dark" ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
    </button>
  );
}

/** A progress ring (0–100). Colors are SVG strokes, so pass CSS colors or currentColor. */
export function Ring({ pct, className = "h-12 w-12", track = "rgb(var(--slate-200))", color = "currentColor", width = 8, label }: { pct: number; className?: string; track?: string; color?: string; width?: number; label: string }) {
  const r = 40 - width / 2 - 2, c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 80 80" className={`${className} -rotate-90`} role="img" aria-label={label}>
      <circle cx="40" cy="40" r={r} fill="none" stroke={track} strokeWidth={width} />
      {pct > 0 && <circle cx="40" cy="40" r={r} fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(pct, 100) / 100)} style={{ transition: "stroke-dashoffset .8s ease" }} />}
    </svg>
  );
}
