import { Camera, X } from "lucide-react";
import { useState } from "react";
import { Badge } from "../components/ui";
import { CLEANING_STATUS_LABEL, type Cleaning, type CleaningStatus } from "../lib/format";
import { usePhoto } from "./data";

export const CLEANING_TONE: Record<CleaningStatus, string> = {
  awaiting_payment: "bg-amber-50 text-amber-700",
  scheduled: "bg-brand-50 text-brand-800",
  requested: "bg-violet-50 text-violet-700",
  in_progress: "bg-sky-50 text-sky-700",
  done: "bg-saudi-50 text-saudi-600",
  cancelled: "bg-slate-100 text-slate-500",
};

export function CleaningBadge({ status }: { status: CleaningStatus }) {
  return <Badge tone={CLEANING_TONE[status]}>{CLEANING_STATUS_LABEL[status]}</Badge>;
}

export const BILLING_LABEL: Record<Cleaning["billing"], string> = { package: "من الباقة", paid: "مدفوع", unpaid: "غير مدفوع" };

const WEEKDAYS = ["الأحد", "الإثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
export const weekday = (iso: string) => WEEKDAYS[new Date(iso + "T12:00:00Z").getUTCDay()];

function Thumb({ path, onOpen }: { path: string; onOpen: (url: string) => void }) {
  const url = usePhoto(path);
  return (
    <button type="button" className="aspect-square overflow-hidden rounded-xl bg-slate-100 ring-1 ring-slate-200" onClick={() => url && onOpen(url)}>
      {url ? <img src={url} alt="" loading="lazy" className="h-full w-full object-cover transition hover:scale-105" /> : <span className="block h-full w-full animate-pulse" />}
    </button>
  );
}

/** Before / after photos side by side, with a full-screen viewer. */
export function BeforeAfter({ before, after, compact }: { before: string[]; after: string[]; compact?: boolean }) {
  const [open, setOpen] = useState<string | null>(null);
  const col = (title: string, list: string[], tone: string) => (
    <div>
      <div className={`mb-2 flex items-center gap-1.5 text-xs font-semibold ${tone}`}><Camera className="h-3.5 w-3.5" /> {title} <span className="num text-slate-400">({list.length})</span></div>
      {list.length ? (
        <div className={`grid gap-2 ${compact ? "grid-cols-3" : "grid-cols-3 sm:grid-cols-4"}`}>{list.map((p) => <Thumb key={p} path={p} onOpen={setOpen} />)}</div>
      ) : (
        <div className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-400">لا صور بعد</div>
      )}
    </div>
  );
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        {col("قبل التنظيف", before, "text-slate-500")}
        {col("بعد التنظيف", after, "text-saudi-600")}
      </div>
      {open && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/85 p-4" onClick={() => setOpen(null)}>
          <button className="absolute left-4 top-4 rounded-full bg-white/10 p-2 text-white" aria-label="إغلاق"><X className="h-5 w-5" /></button>
          <img src={open} alt="" className="max-h-full max-w-full rounded-xl" />
        </div>
      )}
    </>
  );
}

/** Dark executive KPI band. */
export function KpiBand({ items }: { items: { label: string; value: React.ReactNode; sub?: string; accent?: string }[] }) {
  return (
    <div className="najdi relative overflow-hidden rounded-3xl bg-ink-900 p-6 text-white shadow-soft sm:p-8">
      <div className={`relative grid grid-cols-2 gap-6 ${items.length > 4 ? "lg:grid-cols-5" : "lg:grid-cols-4"}`}>
        {items.map((k) => (
          <div key={k.label} className="min-w-0">
            <div className="text-xs font-medium text-slate-400">{k.label}</div>
            <div className={`mt-1.5 text-[clamp(16px,6vw,24px)] font-bold leading-tight sm:text-3xl ${k.accent || "text-white"}`}><span className="num">{k.value}</span></div>
            {k.sub && <div className="mt-1 truncate text-xs text-slate-400">{k.sub}</div>}
          </div>
        ))}
      </div>
    </div>
  );
}
