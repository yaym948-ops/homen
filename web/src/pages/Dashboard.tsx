import { RemindButton } from "../components/RemindButton";
import { limit, orderBy, where } from "firebase/firestore";
import { FilePlus2, Megaphone, UserPlus, Users } from "lucide-react";
import { Link } from "react-router-dom";
import { Badge, Money, PageHeader, Stat } from "../components/ui";
import { INSTALLMENT_STATUS, addDays, dateLong, todayRiyadh, type ExtensionRequest, type Installment, type PaymentClaim } from "../lib/format";
import { useCompanyCollection } from "../lib/hooks";
import { useSession } from "../lib/session";
import { matchesLead, needsFollowUp, isStale, staleDaysOf, type Lead, type Listing } from "../../../functions/src/core/broker";

export function Dashboard() {
  const { profile } = useSession();
  const staff = profile?.role === "admin" || profile?.role === "agent" || profile?.role === "owner";
  const agent = profile?.role === "admin" || profile?.role === "agent";
  return (
    <div>
      <PageHeader
        title={`أهلاً ${profile?.name ?? ""}`}
        subtitle={dateLong(todayRiyadh())}
        actions={agent && (
          <>
            <Link to="/contracts?new=1" className="btn-primary"><FilePlus2 className="h-4 w-4" /> عقد جديد</Link>
            <Link to="/owners?new=1" className="btn-ghost"><UserPlus className="h-4 w-4" /> مالك جديد</Link>
            <Link to="/broker?new=1" className="btn-ghost"><Megaphone className="h-4 w-4" /> عرض جديد</Link>
          </>
        )}
      />
      {agent && <LeadMatches />}
      {staff && <RentOverview canSeeExtensions={profile?.role !== "owner"} />}
    </div>
  );
}

/** Clients with a matching listing they have not been sent yet. */
function LeadMatches() {
  const { rows: listings } = useCompanyCollection<Listing>("listings", [where("status", "==", "active")]);
  const { rows: leads } = useCompanyCollection<Lead & { sentListings?: string[] }>("leads", [where("status", "in", ["new", "contacted"])]);
  const waiting = leads.filter((x) => listings.some((l) => matchesLead(l, x) && !x.sentListings?.includes(l.id)));
  const now = Date.now();
  const follow = leads.filter((x) => needsFollowUp(x, now));
  const { company } = useSession();
  const staleDays = staleDaysOf(company);
  const stale = listings.filter((l) => isStale(l, now, staleDays));
  return (
    <>
    {stale.length > 0 && (
      <Link to="/broker?show=stale" className="mb-6 flex items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-amber-900 transition hover:bg-amber-100" data-stale-banner>
        <span className="flex items-center gap-3 font-semibold"><Megaphone className="h-5 w-5 text-amber-600" /><span><span className="num">{stale.length}</span> {stale.length === 1 ? "عرض معروض منذ مدة طويلة" : "عروض معروضة منذ مدة طويلة"} · راجع السعر أو أغلقها</span></span>
        <span className="text-sm font-semibold">مراجعة ←</span>
      </Link>
    )}
    {follow.length > 0 && (
      <Link to="/broker?tab=leads&show=follow" className="mb-6 flex items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-amber-900 transition hover:bg-amber-100" data-follow-banner>
        <span className="flex items-center gap-3 font-semibold"><Users className="h-5 w-5 text-amber-600" /><span><span className="num">{follow.length}</span> {follow.length === 1 ? "عميل" : "عملاء"} لم تتواصل معهم منذ أسبوع أو أكثر</span></span>
        <span className="text-sm font-semibold">متابعة ←</span>
      </Link>
    )}
    {waiting.length > 0 && (
    <Link to="/broker?tab=leads" className="mb-6 flex items-center justify-between gap-3 rounded-2xl border border-brand-200 bg-brand-50 p-4 text-brand-900 transition hover:bg-brand-100">
      <span className="flex items-center gap-3 font-semibold"><Users className="h-5 w-5 text-brand-600" /><span><span className="num">{waiting.length}</span> {waiting.length === 1 ? "عميل يناسبه عرض" : "عملاء يناسبهم عروض"} لم تُرسل لهم بعد</span></span>
      <span className="text-sm font-semibold">إرسال ←</span>
    </Link>
    )}
    </>
  );
}

function RentOverview({ canSeeExtensions }: { canSeeExtensions: boolean }) {
  const today = todayRiyadh();
  const week = addDays(today, 7);
  const { rows: open } = useCompanyCollection<Installment>("installments", [where("status", "in", ["upcoming", "due", "late", "warned", "execution"]), where("dueDate", "<=", week), orderBy("dueDate")]);
  const monthStart = today.slice(0, 8) + "01";
  const { rows: paid } = useCompanyCollection<Installment>("installments", [where("status", "==", "paid"), where("dueDate", ">=", monthStart), orderBy("dueDate")]);
  const dueSoon = open.filter((i) => i.status === "upcoming" || i.status === "due");
  const late = open.filter((i) => i.status === "late" || i.status === "warned");
  const execution = open.filter((i) => i.status === "execution");
  const sum = (l: Installment[]) => l.reduce((a, i) => a + i.amount, 0);
  const collected = paid.filter((i) => i.paidAt && new Date(i.paidAt) >= new Date(monthStart)).reduce((a, i) => a + (i.paidAmount ?? i.amount), 0);

  return (
    <>
      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <Stat label="مستحق خلال 7 أيام" value={<Money h={sum(dueSoon)} />} hint={`${dueSoon.length} دفعة`} />
        <Stat label="متأخر" value={<Money h={sum(late)} />} tone="text-amber-700" hint={`${late.length} دفعة`} />
        <Stat label="جاهز لطلب التنفيذ" value={execution.length} tone={execution.length ? "text-red-700" : "text-slate-900"} hint="انتهت مهلة الإنذار" />
        <Stat label="محصّل هذا الشهر" value={<Money h={collected} />} tone="text-saudi-600" />
      </div>
      {canSeeExtensions && <PendingExtensions />}
      {canSeeExtensions && <PendingClaims />}
      <section className="card mb-6 overflow-x-auto p-0">
        <div className="flex items-center justify-between p-4">
          <h2 className="font-bold">يحتاج متابعة</h2>
          <Link to="/payments" className="text-sm font-semibold text-brand-700">كل الدفعات ←</Link>
        </div>
        <table className="stack w-full">
          <tbody>
            {[...execution, ...late, ...dueSoon].slice(0, 10).map((i) => (
              <tr key={i.id}>
                <td className="td"><Link to={`/contracts/${i.contractId}`} className="font-semibold">{i.tenantName}</Link></td>
                <td className="td" data-label="الوحدة">{i.unitName}</td>
                <td className="td" data-label="الاستحقاق"><span className="num">{i.extendedUntil || i.dueDate}</span></td>
                <td className="td" data-label="المبلغ"><Money h={i.amount} /></td>
                <td className="td" data-label="الحالة"><Badge tone={INSTALLMENT_STATUS[i.status].tone}>{INSTALLMENT_STATUS[i.status].label}</Badge></td>
                <td className="td text-end"><RemindButton inst={i} /></td>
              </tr>
            ))}
            {open.length === 0 && <tr><td className="td text-center text-slate-400" colSpan={6}>لا شيء مستحق هذا الأسبوع</td></tr>}
          </tbody>
        </table>
      </section>
    </>
  );
}

function PendingExtensions() {
  const { rows } = useCompanyCollection<ExtensionRequest>("extensions", [where("status", "==", "pending"), limit(20)]);
  if (!rows.length) return null;
  return (
    <Link to="/payments?tab=extensions" className="mb-6 flex items-center justify-between rounded-2xl bg-amber-50 p-4 text-amber-900 ring-1 ring-amber-200">
      <span className="font-semibold">{rows.length} طلب مهلة بانتظار ردك</span>
      <span className="text-sm">مراجعة ←</span>
    </Link>
  );
}

function PendingClaims() {
  const { rows } = useCompanyCollection<PaymentClaim>("paymentClaims", [where("status", "==", "pending"), limit(20)]);
  if (!rows.length) return null;
  return (
    <Link to="/payments" className="mb-6 flex items-center justify-between rounded-2xl bg-brand-50 p-4 text-brand-900 ring-1 ring-brand-200">
      <span className="font-semibold">{rows.length} إيصال تحويل من المستأجرين بانتظار التأكيد</span>
      <span className="text-sm">مراجعة ←</span>
    </Link>
  );
}

