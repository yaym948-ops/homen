import { RemindButton } from "../components/RemindButton";
import { doc, orderBy, updateDoc, where } from "firebase/firestore";
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { InvoiceButton } from "../components/Invoice";
import { PaymentClaims } from "../components/PaymentClaims";
import { BankReconcileButton } from "../components/BankReconcile";
import { Badge, Empty, ErrorNote, Field, Modal, Money, PageHeader } from "../components/ui";
import { call, db, errorText } from "../lib/firebase";
import { INSTALLMENT_STATUS, addDays, toHalalas, todayRiyadh, type ExtensionRequest, type Installment, type InstallmentStatus, phoneText } from "../lib/format";
import { useCompanyCollection, type WithId } from "../lib/hooks";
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
        <div className="card overflow-x-auto p-0">
          <table className="stack w-full">
            <thead><tr><th className="th">المستأجر</th><th className="th">الوحدة</th><th className="th">الاستحقاق</th><th className="th">المبلغ</th><th className="th">الحالة</th><th className="th"></th></tr></thead>
            <tbody>
              {rows.map((i) => <Row key={i.id} i={i} onPay={() => setPay(i)} />)}
            </tbody>
          </table>
        </div>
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

function Row({ i, onPay }: { i: WithId<Installment>; onPay: () => void }) {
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
  return (
    <tr className="hover:bg-slate-50">
      <td className="td"><Link className="font-semibold text-brand-700" to={`/contracts/${i.contractId}`}>{i.tenantName}</Link><a href={wa} target="_blank" rel="noreferrer" className="num block text-xs text-slate-400 hover:text-brand-700">{phoneText(i.tenantPhone)}</a></td>
      <td className="td" data-label="الوحدة">{i.unitName}<div className="text-xs text-slate-400">الدفعة <span className="num">{i.seq}</span> من <span className="num">{i.count}</span></div></td>
      <td className="td" data-label="الاستحقاق"><span className="num">{i.dueDate}</span>{i.extendedUntil && <div className="text-xs text-brand-700">مهلة حتى <span className="num">{i.extendedUntil}</span></div>}</td>
      <td className="td" data-label="المبلغ"><Money h={i.amount} /></td>
      <td className="td" data-label="الحالة">
        <Badge tone={INSTALLMENT_STATUS[i.status].tone}>{INSTALLMENT_STATUS[i.status].label}</Badge>
        {i.extensionPending && <div className="mt-1 text-xs text-amber-700">طلب مهلة بانتظار ردك</div>}
        {i.claimPending && i.status !== "paid" && <div className="mt-1 text-xs text-brand-700">إيصال تحويل بانتظار التأكيد</div>}
      </td>
      <td className="td whitespace-nowrap text-end">
        {i.warningPending && <button className="me-3 text-sm font-semibold text-red-700" disabled={busy} onClick={approve}>اعتماد الإنذار</button>}
        {i.status !== "paid" && <span className="me-3"><RemindButton inst={i} /></span>}
        <span className="me-3"><InvoiceButton inst={i} /></span>
        {i.status !== "paid" ? (
          <button className="text-sm font-semibold text-saudi-600" onClick={onPay}>تسجيل سداد</button>
        ) : (
          <span className="num text-xs text-slate-400">{i.paidAt ? new Date(i.paidAt).toLocaleDateString("en-CA") : ""}</span>
        )}
      </td>
    </tr>
  );
}

export function PayModal({ inst, onClose }: { inst: WithId<Installment> | null; onClose: () => void }) {
  const { cid } = useSession();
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
              <div>المبلغ: <Money h={r.amount} /></div>
              <div>الاستحقاق: <span className="num">{r.dueDate}</span></div>
              <div className="col-span-2">الموعد المطلوب: <span className="num font-semibold">{r.requestedUntil}</span></div>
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
