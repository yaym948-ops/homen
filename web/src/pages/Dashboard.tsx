import { limit, orderBy, where } from "firebase/firestore";
import { Link } from "react-router-dom";
import { Badge, Money, PageHeader, Stat } from "../components/ui";
import { INSTALLMENT_STATUS, TASK_STATUS, addDays, todayRiyadh, type CleaningTask, type ExtensionRequest, type Installment, type PaymentClaim } from "../lib/format";
import { useCompanyCollection } from "../lib/hooks";
import { useSession } from "../lib/session";

export function Dashboard() {
  const { profile } = useSession();
  const staff = profile?.role === "admin" || profile?.role === "agent" || profile?.role === "owner";
  return (
    <div>
      <PageHeader title={`أهلاً ${profile?.name ?? ""}`} subtitle={`اليوم ${todayRiyadh()}`} />
      {staff && <RentOverview canSeeExtensions={profile?.role !== "owner"} />}
      <TodayTasks />
    </div>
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
      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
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
        <table className="w-full">
          <tbody>
            {[...execution, ...late, ...dueSoon].slice(0, 10).map((i) => (
              <tr key={i.id}>
                <td className="td"><Link to={`/contracts/${i.contractId}`} className="font-semibold">{i.tenantName}</Link></td>
                <td className="td">{i.unitName}</td>
                <td className="td num">{i.extendedUntil || i.dueDate}</td>
                <td className="td"><Money h={i.amount} /></td>
                <td className="td"><Badge tone={INSTALLMENT_STATUS[i.status].tone}>{INSTALLMENT_STATUS[i.status].label}</Badge></td>
              </tr>
            ))}
            {open.length === 0 && <tr><td className="td text-center text-slate-400" colSpan={5}>لا شيء مستحق هذا الأسبوع</td></tr>}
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
    <Link to="/extensions" className="mb-6 flex items-center justify-between rounded-2xl bg-amber-50 p-4 text-amber-900 ring-1 ring-amber-200">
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

function TodayTasks() {
  const today = todayRiyadh();
  const { rows } = useCompanyCollection<CleaningTask>("tasks", [where("status", "in", ["pending", "in_progress"]), where("date", "<=", addDays(today, 1)), orderBy("date")]);
  return (
    <section className="card overflow-x-auto p-0">
      <div className="flex items-center justify-between p-4">
        <h2 className="font-bold">التنظيف اليوم وغداً</h2>
        <Link to="/tasks" className="text-sm font-semibold text-brand-700">كل المهام ←</Link>
      </div>
      <table className="w-full">
        <tbody>
          {rows.map((t) => (
            <tr key={t.id}>
              <td className="td font-semibold">{t.unitName}</td>
              <td className="td text-sm text-slate-500">{t.title}</td>
              <td className="td num">{t.date}{t.date < today && <span className="ms-2 text-xs text-amber-700">متأخرة</span>}</td>
              <td className="td"><Badge tone={TASK_STATUS[t.status].tone}>{TASK_STATUS[t.status].label}</Badge></td>
            </tr>
          ))}
          {rows.length === 0 && <tr><td className="td text-center text-slate-400" colSpan={4}>لا توجد مهام</td></tr>}
        </tbody>
      </table>
    </section>
  );
}
