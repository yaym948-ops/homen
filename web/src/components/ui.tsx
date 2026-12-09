import { Moon, Sun } from "lucide-react";
import { useEffect, type ReactNode } from "react";
import { useTheme } from "../lib/theme";

export function Badge({ tone, children }: { tone: string; children: ReactNode }) {
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${tone}`}>{children}</span>;
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-slate-200/70 pb-5 sm:mb-8 sm:pb-6">
      <div>
        <h1 className="text-[22px] font-bold leading-tight sm:text-[26px] tracking-tight text-ink-900">{title}</h1>
        {subtitle && <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-slate-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex w-full flex-wrap gap-2 sm:w-auto [&>*]:whitespace-nowrap [&>*]:max-sm:flex-1 [&>*]:max-sm:px-3">{actions}</div>}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-2xl border border-dashed border-slate-300/80 bg-white/60 px-6 py-14 text-center text-sm leading-relaxed text-slate-500">{children}</div>;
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
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-ink-900/40 p-4 backdrop-blur-[2px] sm:items-center" onMouseDown={onClose}>
      <div className={`w-full ${wide ? "max-w-3xl" : "max-w-lg"} rounded-2xl bg-white p-6 shadow-2xl ring-1 ring-slate-900/5`} onMouseDown={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="-mx-6 -mt-6 mb-5 flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <h2 className="text-lg font-bold">{title}</h2>
          <button className="rounded-lg px-2 py-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700" onClick={onClose} aria-label="إغلاق">✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Stat({ label, value, tone = "text-slate-900", hint }: { label: string; value: ReactNode; tone?: string; hint?: string }) {
  return (
    <div className="card relative min-w-0 overflow-hidden max-sm:p-4">
      <span className="absolute inset-y-5 start-0 w-1 rounded-e-full bg-brand-400/70" aria-hidden="true" />
      <div className="text-xs font-medium text-slate-500 sm:text-[13px]">{label}</div>
      <div className={`mt-2 truncate text-[22px] font-bold leading-none tracking-tight sm:text-[28px] ${tone}`}>{value}</div>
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
