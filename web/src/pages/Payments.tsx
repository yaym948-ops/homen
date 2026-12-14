import { RemindButton } from "../components/RemindButton";
import { doc, orderBy, updateDoc, where } from "firebase/firestore";
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { InvoiceButton } from "../components/Invoice";
import { PaymentClaims } from "../components/PaymentClaims";
import { BankReconcileButton } from "../components/BankReconcile";
import { Badge, Empty, ErrorNote, Field, Modal, Money, PageHeader, Stat } from "../components/ui";
import { AlertTriangle, CheckCircle2, Clock, Gavel, Wallet } from "lucide-react";
import { call, db, errorText } from "../lib/firebase";
import { INSTALLMENT_STATUS, addDays, diffDays, toHalalas, todayRiyadh, type ExtensionRequest, type Installment, type InstallmentStatus, phoneText } from "../lib/format";
import { useCompanyCollection, type WithId } from "../lib/hooks";
import { syncPortal } from "../lib/portal";
import { ownerOfUnit, syncOwnerPortal } from "../lib/ownerPortal";
import { useSession } from "../lib/session";

const FILTERS: { key: string; label: string; statuses: InstallmentStatus[] }[] = [
  { key: "open", label: "غير مسددة", statuses: ["due", "late", "warned", "execution"] },
  { key: "late", label: "متأخرة", statuses: ["late", "warned"] },
  { key: "execution", label: "طلب تنفيذ", statuses: ["execution"] },
  { key: "upcoming", label: "قادمة", statuses: ["upcoming"] },
  { key: "paid", label: "مسددة", statuses: ["paid"] },
];

export function Payments() {
  const [params, setParams] = useSearchParams();
  const filter = params.get("tab") || "open";
  const setFilter = (k: string) => setParams(k === "open" ? {} : { tab: k }, { replace: true });
  const f = FILTERS.find((x) => x.key === filter) || FILTERS[0];
  const horizon = addDays(todayRiyadh(), 45);
  const constraints = filter === "upcoming"
    ? [where("status", "==", "upcoming"), where("dueDate", "<=", horizon), orderBy("dueDate")]
    : [where("status", "in", f.statuses), orderBy("dueDate")];
  const { rows, loading } = useCompanyCollection<Installment>("installments", constraints, [filter]);
  // Counts on the tabs that need action, from one query of everything unpaid and due.
  const { rows: unpaid } = useCompanyCollection<Installment>("installments", [where("status", "in", FILTERS[0].statuses)]);
  const counts: Record<string, number> = Object.fromEntries(FILTERS.slice(0, 3).map((x) => [x.key, unpaid.filter((i) => x.statuses.includes(i.status)).length]));
  const today = todayRiyadh();
  const monthStart = today.slice(0, 8) + "01";
  const { rows: paidMonth } = useCompanyCollection<Installment>("installments", [where("status", "==", "paid"), where("dueDate", ">=", monthStart), orderBy("dueDate")]);
  const collected = paidMonth.filter((i) => i.paidAt && new Date(i.paidAt) >= new Date(monthStart)).reduce((a, i) => a + (i.paidAmount ?? i.amount), 0);
  const sum = (l: Installment[]) => l.reduce((a, i) => a + i.amount, 0);
  const lateRows = unpaid.filter((i) => i.status === "late" || i.status === "warned");
  const execRows = unpaid.filter((i) => i.status === "execution");
  const [pay, setPay] = useState<WithId<Installment> | null>(null);
  const [running, setRunning] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const { profile } = useSession();
  const staff = profile?.role === "admin" || profile?.role === "agent";

  async function runNow() {
    setRunning("…");
    setErr(null);
    try {
      const r = (await call<unknown, Record<string, number>>("runRemindersNow")({})) || {};
      const total = Object.entries(r).filter(([k]) => k !== "failed").reduce((a, [, v]) => a + v, 0);
      setRunning(total ? `تمت معالجة ${total} دفعة` : "لا توجد رسائل مستحقة اليوم");
    } catch (e) {
      setErr(errorText(e));
      setRunning(null);
    }
  }

  return (
    <div>
      <PageHeader
        title="الدفعات والتحصيل"
        subtitle="التذكير يُرسل تلقائياً كل يوم الساعة 9 صباحاً"
        actions={<div className="flex flex-wrap gap-2">{staff && <BankReconcileButton />}<button className="btn-ghost" onClick={runNow}>تشغيل التذكير الآن</button></div>}
      />
      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4" data-payment-stats>
        <Stat label="غير مسددة" icon={Clock} value={<Money h={sum(unpaid)} />} hint={`${unpaid.length} دفعة`} />
        <Stat label="متأخرة" icon={AlertTriangle} accent={lateRows.length ? "amber" : "slate"} value={<Money h={sum(lateRows)} />} tone={lateRows.length ? "text-amber-700" : "text-slate-900"} hint={`${lateRows.length} دفعة`} />
        <Stat label="جاهزة لطلب التنفيذ" icon={Gavel} accent={execRows.length ? "red" : "slate"} value={<span className="num">{execRows.length}</span>} tone={execRows.length ? "text-red-700" : "text-slate-900"} hint="انتهت مهلة الإنذار" />
        <Stat label="محصّل هذا الشهر" icon={Wallet} accent="saudi" value={<Money h={collected} />} tone="text-saudi-600" />
      </div>
      {running && <p className="mb-3 text-sm text-brand-700">{running}</p>}
      {staff && <PaymentClaims />}
      <ErrorNote text={err} />
      <div className="chips mb-4">
        {FILTERS.map((x) => (
          <button key={x.key} onClick={() => setFilter(x.key)} className={`rounded-full px-4 py-1.5 text-sm font-semibold ${filter === x.key ? "bg-brand-600 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200"}`}>
            {x.label}{counts[x.key] ? <span className={`num ms-1.5 ${filter === x.key ? "text-white/80" : x.key === "open" ? "text-slate-400" : "text-amber-700"}`}>({counts[x.key]})</span> : null}
          </button>
        ))}
        {staff && (
          <button onClick={() => setFilter("extensions")} className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-semibold ${filter === "extensions" ? "bg-brand-600 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200"}`}>
            طلبات المهلة <PendingExtCount active={filter === "extensions"} />
          </button>
        )}
      </div>
      {filter === "extensions" && staff ? <ExtensionsPanel /> : <>
      {filter === "execution" && rows.length > 0 && (
        <p className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-800">
          هذه الدفعات انتهت مهلة الإنذار النهائي دون سداد. يمكن رفع طلب التنفيذ عبر منصة ناجز بعقد إيجار الموثّق.
        </p>
      )}
      {!loading && rows.length === 0 ? (
        <Empty>لا توجد دفعات هنا.</Empty>
      ) : (
        <ul className="space-y-3" data-payments>
          {rows.map((i) => <Row key={i.id} i={i} today={today} onPay={() => setPay(i)} />)}
        </ul>
      )}
      </>}
      <PayModal inst={pay} onClose={() => setPay(null)} />
    </div>
  );
}

function PendingExtCount({ active }: { active: boolean }) {
  const { rows } = useCompanyCollection<ExtensionRequest>("extensions", [where("status", "==", "pending")]);
  if (!rows.length) return null;
  return <span className={`num rounded-full px-1.5 text-xs ${active ? "bg-white/25" : "bg-amber-100 text-amber-800"}`}>{rows.length}</span>;
}

const TONE: Record<InstallmentStatus, string> = {
  upcoming: "from-slate-300 to-slate-400",
  due: "from-brand-400 to-brand-600",
  late: "from-amber-400 to-amber-500",
  warned: "from-orange-400 to-orange-500",
  execution: "from-red-400 to-red-600",
  paid: "from-saudi-300 to-saudi-500",
};

function Row({ i, today, onPay }: { i: WithId<Installment>; today: string; onPay: () => void }) {
  const [busy, setBusy] = useState(false);
  async function approve() {
    if (!confirm("إرسال الإنذار النهائي للمستأجر عبر الواتساب؟")) return;
    setBusy(true);
    try {
      await call("approveWarning")({ installmentId: i.id });
    } catch (e) {
      alert(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  const wa = `https://wa.me/${i.tenantPhone}`;
  const due = i.extendedUntil || i.dueDate;
  const d = diffDays(today, due);
  const when = i.status === "paid" ? (i.paidAt ? <>سُدّدت <span className="num">{new Date(i.paidAt).toLocaleDateString("en-CA")}</span></> : "مسددة")
    : d < 0 ? <>متأخرة <span className="num">{-d}</span> {-d === 1 ? "يوم" : -d === 2 ? "يومين" : "يوماً"}</> : d === 0 ? "تستحق اليوم" : <>بعد <span className="num">{d}</span> {d === 1 ? "يوم" : "يوماً"}</>;
  return (
    <li className="card flex flex-wrap items-center gap-x-5 gap-y-3 p-4 sm:p-5" data-payment>
      <div className="flex min-w-0 flex-1 basis-60 items-center gap-3">
        <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-base font-bold text-white shadow-sm bg-gradient-to-br ${TONE[i.status]}`} aria-hidden="true">{i.status === "paid" ? <CheckCircle2 className="h-5 w-5" /> : i.tenantName.trim().charAt(0) || "؟"}</span>
        <div className="min-w-0">
          <Link className="block truncate font-bold text-ink-900 hover:text-brand-700" to={`/contracts/${i.contractId}`}>{i.tenantName}</Link>
          <div className="truncate text-xs text-slate-500"><a href={wa} target="_blank" rel="noreferrer" className="num hover:text-brand-700">{phoneText(i.tenantPhone)}</a> · {i.unitName} · الدفعة <span className="num">{i.seq}</span> من <span className="num">{i.count}</span></div>
        </div>
      </div>
      <div className="min-w-[8rem]">
        <div className="text-xs text-slate-500">الاستحقاق <span className="num">{i.dueDate}</span></div>
        <div className={`mt-0.5 text-sm font-semibold ${i.status === "paid" ? "text-saudi-600" : d < 0 ? "text-amber-700" : "text-slate-700"}`}>{when}</div>
        {i.extendedUntil && <div className="text-xs text-brand-700">مهلة حتى <span className="num">{i.extendedUntil}</span></div>}
      </div>
      <div className="min-w-[6rem]">
        <div className="text-lg font-bold"><Money h={i.status === "paid" ? i.paidAmount ?? i.amount : i.amount} /></div>
        <Badge tone={INSTALLMENT_STATUS[i.status].tone}>{INSTALLMENT_STATUS[i.status].label}</Badge>
      </div>
      {(i.extensionPending || (i.claimPending && i.status !== "paid")) && (
        <div className="basis-full space-y-1 text-xs">
          {i.extensionPending && <div className="rounded-lg bg-amber-50 px-2.5 py-1.5 text-amber-800">طلب مهلة بانتظار ردك</div>}
          {i.claimPending && i.status !== "paid" && <div className="rounded-lg bg-brand-50 px-2.5 py-1.5 text-brand-800">إيصال تحويل بانتظار التأكيد</div>}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3 max-sm:basis-full max-sm:border-t max-sm:border-slate-100 max-sm:pt-3 sm:ms-auto">
        {i.warningPending && <button className="text-sm font-semibold text-red-700" disabled={busy} onClick={approve}>اعتماد الإنذار</button>}
        {i.status !== "paid" && <RemindButton inst={i} />}
        <InvoiceButton inst={i} />
        {i.status !== "paid" && <button className="btn-saudi px-3 py-1.5 text-sm max-sm:ms-auto" onClick={onPay}>تسجيل سداد</button>}
      </div>
    </li>
  );
}

export function PayModal({ inst, onClose }: { inst: WithId<Installment> | null; onClose: () => void }) {
  const { cid, company } = useSession();
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [err, setErr] = useState<string | null>(null);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!inst) return;
    try {
      await updateDoc(doc(db, "companies", cid, "installments", inst.id), {
        status: "paid",
        paidAt: Date.now(),
        paidAmount: amount ? toHalalas(amount) : inst.amount,
        paymentNote: note,
      });
      syncPortal(cid, inst.contractId, company).catch(() => {});
      ownerOfUnit(cid, inst.unitId).then((o) => syncOwnerPortal(cid, o, company)).catch(() => {});
      setAmount("");
      setNote("");
      onClose();
    } catch (e) {
      setErr(errorText(e));
    }
  }
  return (
    <Modal open={!!inst} title="تسجيل سداد" onClose={onClose}>
      {inst && (
        <form onSubmit={save} className="space-y-3">
          <p className="text-sm text-slate-600">{inst.tenantName} · {inst.unitName} · <span className="num">{inst.dueDate}</span></p>
          <Field label="المبلغ المستلم (ريال)" hint={`المستحق ${(inst.amount / 100).toLocaleString("en-US")} ريال`}>
            <input className="input num" type="number" step="0.01" min={0} value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={String(inst.amount / 100)} />
          </Field>
          <Field label="ملاحظة (طريقة الدفع، رقم الحوالة)"><input className="input" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
          <ErrorNote text={err} />
          <button className="btn-saudi w-full">تأكيد السداد</button>
        </form>
      )}
    </Modal>
  );
}

/** Extension requests from tenants, shown as a tab of the payments page. */
function ExtensionsPanel() {
  const { rows, loading } = useCompanyCollection<ExtensionRequest>("extensions", [orderBy("createdAt", "desc")]);
  const pending = rows.filter((r) => r.status === "pending");
  const done = rows.filter((r) => r.status !== "pending").slice(0, 30);
  const [busy, setBusy] = useState<string | null>(null);
  async function decide(id: string, approve: boolean) {
    setBusy(id);
    try {
      await call("decideExtension")({ requestId: id, approve });
    } catch (e) {
      alert(errorText(e));
    } finally {
      setBusy(null);
    }
  }
  return (
    <div>
      <p className="mb-4 text-sm text-slate-500">يطلبها المستأجر بزر في رسالة التذكير على الواتساب، ويصله ردك تلقائياً.</p>
      {!loading && pending.length === 0 && <Empty>لا توجد طلبات مهلة بانتظار الرد.</Empty>}
      <div className="grid gap-4 md:grid-cols-2">
        {pending.map((r) => (
          <div key={r.id} className="card">
            <div className="flex items-start justify-between">
              <div>
                <div className="font-bold">{r.tenantName}</div>
                <div className="text-sm text-slate-500">{r.unitName}</div>
              </div>
              <Badge tone="bg-amber-100 text-amber-800">مهلة {r.days} يوم</Badge>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
              <div><div className="text-xs text-slate-400">المبلغ</div><div className="font-semibold"><Money h={r.amount} /></div></div>
              <div><div className="text-xs text-slate-400">الاستحقاق</div><div className="num font-semibold">{r.dueDate}</div></div>
              <div className="col-span-2 rounded-xl bg-amber-50 px-3 py-2 text-amber-900">الموعد المطلوب: <span className="num font-semibold">{r.requestedUntil}</span></div>
            </div>
            <div className="mt-4 flex gap-2">
              <button className="btn-saudi flex-1" disabled={busy === r.id} onClick={() => decide(r.id, true)}>موافقة</button>
              <button className="btn-danger flex-1" disabled={busy === r.id} onClick={() => decide(r.id, false)}>رفض</button>
            </div>
          </div>
        ))}
      </div>
      {done.length > 0 && (
        <>
          <h2 className="mb-3 mt-8 font-bold text-slate-700">طلبات سابقة</h2>
          <div className="card overflow-x-auto p-0">
            <table className="w-full">
              <tbody>
                {done.map((r) => (
                  <tr key={r.id}>
                    <td className="td">{r.tenantName}</td>
                    <td className="td">{r.unitName}</td>
                    <td className="td num">{r.requestedUntil}</td>
                    <td className="td">{r.status === "approved" ? <Badge tone="bg-saudi-100 text-saudi-700">موافق</Badge> : <Badge tone="bg-red-100 text-red-700">مرفوض</Badge>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
