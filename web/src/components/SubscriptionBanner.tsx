import { AlertTriangle, Clock, Lock } from "lucide-react";
import { Link } from "react-router-dom";
import { GRACE_DAYS, addDays, daysLeft, subState, todayRiyadh } from "../lib/format";
import { useSession } from "../lib/session";

// The subscription notice at the top of every page. Kept apart from the subscription page so the app shell
// doesn't load that page (and its payment screens) on every open.

export function DaysAr({ n }: { n: number }) {
  if (n === 1) return <>يوم واحد</>;
  if (n === 2) return <>يومان</>;
  return <><span className="num">{n}</span> {n >= 3 && n <= 10 ? "أيام" : "يوماً"}</>;
}

export function SubscriptionBanner() {
  const { company, profile } = useSession();
  const s = company?.subscription;
  const today = todayRiyadh();
  const state = subState(s, today);
  if (!s || state === "none") return null;
  const left = daysLeft(s, today);
  const isAdmin = profile?.role === "admin";
  const link = isAdmin ? <Link to="/subscription" className="font-bold underline underline-offset-4">{state === "trial" ? "اختر باقتك" : "جدّد الآن"}</Link> : <span>تواصل مع مدير الحساب للتجديد.</span>;
  if (state === "readonly")
    return (
      <div className="mb-6 flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
        <Lock className="mt-0.5 h-5 w-5 shrink-0" />
        <div>انتهى الاشتراك والحساب الآن <b>للقراءة فقط</b>: بياناتك محفوظة، لكن التذكيرات متوقفة ولا يمكن إضافة سجلات أو تعديلها حتى التجديد. {link}</div>
      </div>
    );
  if (state === "grace")
    return (
      <div className="mb-6 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
        <div>انتهى {s.period === "trial" ? "تجربتك المجانية" : "اشتراكك"} في <span className="num">{s.end}</span>. يتحول الحساب إلى القراءة فقط في <span className="num">{addDays(s.end, GRACE_DAYS + 1)}</span>. {link}</div>
      </div>
    );
  if (state === "trial" || left <= 5)
    return (
      <div className="mb-6 flex items-start gap-3 rounded-2xl border border-brand-200 bg-brand-50 p-4 text-sm text-ink-800">
        {state === "trial" ? <Clock className="mt-0.5 h-5 w-5 shrink-0 text-brand-600" /> : <Clock className="mt-0.5 h-5 w-5 shrink-0 text-brand-600" />}
        <div>
          {state === "trial" ? <>أنت في التجربة المجانية بكل المزايا</> : <>ينتهي اشتراكك</>}
          {" — "}
          {left === 0 ? "اليوم هو اليوم الأخير" : <>باقٍ <DaysAr n={left} /></>}. {link}
        </div>
      </div>
    );
  return null;
}

