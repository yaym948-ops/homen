import { RemindButton } from "../components/RemindButton";
import { doc, orderBy, updateDoc, where } from "firebase/firestore";
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { InvoiceButton } from "../components/Invoice";
import { PaymentClaims } from "../components/PaymentClaims";
import { AgingReport } from "./Aging";
import { BankReconcileButton } from "../components/BankReconcile";
import { Badge, Empty, ErrorNote, Field, Modal, Money, PageHeader, Ring } from "../components/ui";
import { BellRing, Banknote, CheckCircle2, CreditCard, FileCheck2, Landmark, Loader2 } from "lucide-react";
import { call, db, errorText } from "../lib/firebase";
import { AR_MONTHS, INSTALLMENT_STATUS, addDays, diffDays, monthLabel, toHalalas, todayRiyadh, type ExtensionRequest, type Installment, type InstallmentStatus, phoneText } from "../lib/format";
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

const sum = (l: Installment[]) => l.reduce((a, i) => a + i.amount, 0);
const dueOf = (i: Installment) => i.extendedUntil || i.dueDate;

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

  // Keep the chosen tab visible when the strip scrolls sideways on a phone.
  useEffect(() => {
    // Only the strip itself moves: scrollIntoView would also scroll the page and hide its title.
    const tab = document.querySelector<HTMLElement>("[data-payment-tabs] [aria-selected=true]");
    const strip = tab?.parentElement;
    if (!tab || !strip || strip.scrollWidth <= strip.clientWidth) return;
    const t = tab.getBoundingClientRect(), b = strip.getBoundingClientRect();
    if (t.left < b.left) strip.scrollBy({ left: t.left - b.left - 12 });
    else if (t.right > b.right) strip.scrollBy({ left: t.right - b.right + 12 });
  }, [filter]);

  const groups = useMemo(() => groupRows(filter === "paid" ? [...rows].reverse() : rows, today, filter === "paid"), [rows, today, filter]);

  return (
    <div>
      <PageHeader
        title="الدفعات والتحصيل"
        subtitle="التذكير يُرسل تلقائياً كل يوم الساعة 9 صباحاً"
        actions={<div className="flex flex-wrap gap-2">{staff && <BankReconcileButton />}<button className="btn-ghost" onClick={runNow} disabled={running === "…"}>{running === "…" ? <Loader2 className="h-4 w-4 animate-spin" /> : <BellRing className="h-4 w-4" />} تشغيل التذكير الآن</button></div>}
      />
      <Overview unpaid={unpaid} collected={collected} today={today} onPick={setFilter} />
      {running && running !== "…" && <p className="mb-3 rounded-xl bg-brand-50 px-3 py-2 text-sm text-brand-800 fade-in">{running}</p>}
      {staff && <PaymentClaims />}
      <ErrorNote text={err} />
      <div className="chips mb-5 flex w-fit max-w-full gap-1 rounded-2xl bg-white p-1 text-sm font-semibold shadow-sm ring-1 ring-slate-200/80" role="tablist" data-payment-tabs>
        {FILTERS.map((x) => {
          const on = filter === x.key;
          const n = counts[x.key];
          return (
            <button key={x.key} role="tab" aria-selected={on} onClick={() => setFilter(x.key)} className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 py-2 transition ${on ? "bg-ink-900 text-white shadow-sm" : "text-slate-500 hover:bg-slate-50 hover:text-ink-900"}`}>
              {x.label}{n ? <span className={`num rounded-full px-1.5 text-[11px] leading-5 ${on ? "bg-white/15 text-white" : x.key === "open" ? "bg-slate-100 text-slate-500" : x.key === "execution" ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-700"}`} data-tab-count>{n}</span> : null}
            </button>
          );
        })}
        {staff && (
          <button role="tab" aria-selected={filter === "extensions"} onClick={() => setFilter("extensions")} className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 py-2 transition ${filter === "extensions" ? "bg-ink-900 text-white shadow-sm" : "text-slate-500 hover:bg-slate-50 hover:text-ink-900"}`}>
            طلبات المهلة <PendingExtCount active={filter === "extensions"} />
          </button>
        )}
        {staff && (
          <button role="tab" aria-selected={filter === "aging"} onClick={() => setFilter("aging")} className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 py-2 transition ${filter === "aging" ? "bg-ink-900 text-white shadow-sm" : "text-slate-500 hover:bg-slate-50 hover:text-ink-900"}`} data-tab-aging>
            أعمار المتأخرات
          </button>
        )}
      </div>
      {filter === "extensions" && staff ? <ExtensionsPanel /> : filter === "aging" && staff ? <AgingReport unpaid={unpaid} today={today} /> : <>
      {filter === "execution" && rows.length > 0 && (
        <p className="mb-4 flex gap-2 rounded-2xl bg-red-50 p-3.5 text-sm text-red-800 ring-1 ring-red-100">
          <Landmark className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          هذه الدفعات انتهت مهلة الإنذار النهائي دون سداد. يمكن رفع طلب التنفيذ عبر منصة ناجز بعقد إيجار الموثّق.
        </p>
      )}
      {loading && !rows.length ? (
        <div className="card h-40 animate-pulse bg-slate-50" aria-hidden="true" />
      ) : rows.length === 0 ? (
        <Empty>{filter === "paid" ? "لم تُسجَّل دفعات مسددة بعد." : filter === "upcoming" ? "لا دفعات قادمة خلال 45 يوماً." : "لا توجد دفعات هنا — كل شيء مُحصّل."}</Empty>
      ) : (
        <div className="space-y-6" data-payments>
          {groups.map((g) => (
            <section key={g.key} data-pay-group={g.key}>
              <div className="mb-2 flex items-center justify-between gap-3 px-1">
                <h2 className={`flex items-center gap-2 text-sm font-bold ${g.tone}`}><span className={`h-2 w-2 rounded-full ${g.dot}`} aria-hidden="true" />{g.label} <span className="num font-semibold text-slate-400">· {g.rows.length}</span></h2>
                <span className="text-sm font-bold text-slate-600"><Money h={g.total} /></span>
              </div>
              <ul className="card divide-y divide-slate-100 overflow-hidden p-0">
                {g.rows.map((i) => <Row key={i.id} i={i} today={today} onPay={() => setPay(i)} />)}
              </ul>
            </section>
          ))}
        </div>
      )}
      </>}
      <PayModal inst={pay} onClose={() => setPay(null)} />
    </div>
  );
}

type Group = { key: string; label: string; tone: string; dot: string; rows: WithId<Installment>[]; total: number };

/** Splits the list by when money is (or was) due: late, today, this week, this month, later — or by month paid. */
function groupRows(rows: WithId<Installment>[], today: string, paid: boolean): Group[] {
  const out = new Map<string, Group>();
  const add = (key: string, label: string, tone: string, dot: string, i: WithId<Installment>) => {
    const g = out.get(key) ?? { key, label, tone, dot, rows: [], total: 0 };
    g.rows.push(i);
    g.total += paid ? i.paidAmount ?? i.amount : i.amount;
    out.set(key, g);
  };
  for (const i of rows) {
    if (paid) {
      const m = i.paidAt ? new Date(i.paidAt).toLocaleDateString("en-CA", { timeZone: "Asia/Riyadh" }).slice(0, 7) : i.dueDate.slice(0, 7);
      add(m, `سُدّدت في ${monthLabel(m)}`, "text-saudi-700", "bg-saudi-500", i);
      continue;
    }
    const d = diffDays(today, dueOf(i));
    if (i.status === "execution") add("exec", "جاهزة لطلب التنفيذ", "text-red-700", "bg-red-500", i);
    else if (d < 0) add("late", "متأخرة", "text-amber-700", "bg-amber-400", i);
    else if (d === 0) add("today", "تستحق اليوم", "text-brand-700", "bg-brand-500", i);
    else if (d <= 7) add("week", "خلال أسبوع", "text-ink-900", "bg-brand-300", i);
    else if (d <= 31) add("month", "خلال شهر", "text-ink-900", "bg-slate-300", i);
    else add("later", "لاحقاً", "text-slate-600", "bg-slate-200", i);
  }
  return [...out.values()];
}

/** The page's money summary: what is waiting to be collected, how it splits, and this month's progress. */
function Overview({ unpaid, collected, today, onPick }: { unpaid: Installment[]; collected: number; today: string; onPick: (k: string) => void }) {
  const exec = unpaid.filter((i) => i.status === "execution");
  const late = unpaid.filter((i) => i.status === "late" || i.status === "warned");
  const due = unpaid.filter((i) => i.status === "due");
  const total = sum(unpaid);
  const tenants = new Set(unpaid.map((i) => i.contractId)).size;
  const owedMonth = sum(unpaid.filter((i) => i.dueDate.slice(0, 7) === today.slice(0, 7)));
  const pct = collected + owedMonth ? Math.round((collected / (collected + owedMonth)) * 100) : 0;
  const parts = [
    { key: "late", label: "متأخرة", h: sum(late), n: late.length, bar: "bg-amber-400", dot: "bg-amber-400" },
    { key: "execution", label: "طلب تنفيذ", h: sum(exec), n: exec.length, bar: "bg-red-500", dot: "bg-red-500" },
    { key: "open", label: "مستحقة الآن", h: sum(due), n: due.length, bar: "bg-brand-500", dot: "bg-brand-500" },
  ];
  return (
    <section className="mb-6 grid grid-cols-1 overflow-hidden rounded-xl bg-white ring-1 ring-slate-200/70 lg:grid-cols-[minmax(0,1fr)_minmax(0,21rem)]" data-payment-stats>
      <div className="p-5 sm:p-6">
        <div className="text-[13px] font-semibold text-slate-500">بانتظار التحصيل</div>
        <div className="mt-1.5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="text-[clamp(26px,7vw,36px)] font-bold leading-none tracking-tight text-ink-900"><Money h={total} /></span>
          <span className="text-sm text-slate-500"><span className="num">{unpaid.length}</span> دفعة · <span className="num">{tenants}</span> {tenants === 1 ? "عقد" : "عقود"}</span>
        </div>
        <div className="mt-5 flex h-3 gap-1 overflow-hidden rounded-full bg-slate-100" role="img" aria-label="توزيع المبالغ غير المسددة">
          {total > 0 && parts.filter((p) => p.h > 0).map((p) => <span key={p.key} className={`h-full rounded-full ${p.bar}`} style={{ width: `${(p.h / total) * 100}%` }} />)}
        </div>
        <div className="mt-4 grid gap-2 sm:grid-cols-3">
          {parts.map((p) => (
            <button key={p.key} type="button" onClick={() => onPick(p.key)} className="flex min-w-0 items-center gap-3 rounded-2xl px-3.5 py-2.5 text-start ring-1 ring-slate-200/70 transition hover:bg-slate-50 hover:ring-slate-300 sm:block" data-overview={p.key}>
              <span className="flex flex-1 items-center gap-1.5 text-xs font-medium text-slate-500"><span className={`h-2 w-2 shrink-0 rounded-full ${p.dot}`} aria-hidden="true" /><span className="truncate">{p.label}</span></span>
              <span className={`block truncate text-[15px] font-bold sm:mt-1 sm:text-base ${p.h ? p.key === "late" ? "text-amber-700" : p.key === "execution" ? "text-red-700" : "text-ink-900" : "text-slate-400"}`}><Money h={p.h} /></span>
              <span className="shrink-0 text-[11px] text-slate-400"><span className="num">{p.n}</span> دفعة</span>
            </button>
          ))}
        </div>
      </div>
      <div className="relative flex items-center gap-4 overflow-hidden border-slate-100 bg-saudi-50 p-5 max-lg:border-t sm:p-6 lg:border-s dark:from-saudi-500/10 dark:to-transparent">
        <div className="relative h-[88px] w-[88px] shrink-0">
          <Ring pct={pct} className="h-[88px] w-[88px] text-saudi-500" width={9} label={`نسبة تحصيل الشهر ${pct}%`} />
          <span className="num absolute inset-0 flex items-center justify-center text-lg font-bold text-saudi-700">{pct}%</span>
        </div>
        <div className="min-w-0">
          <div className="text-[13px] font-semibold text-slate-500">محصّل {AR_MONTHS[Number(today.slice(5, 7)) - 1]}</div>
          <div className="mt-1 text-2xl font-bold tracking-tight text-saudi-700"><Money h={collected} /></div>
          <div className="mt-1 text-xs text-slate-500">{owedMonth ? <>يبقى <Money h={owedMonth} /> من مستحقات الشهر</> : "لا مستحقات متبقية هذا الشهر"}</div>
        </div>
      </div>
    </section>
  );
}

function PendingExtCount({ active }: { active: boolean }) {
  const { rows } = useCompanyCollection<ExtensionRequest>("extensions", [where("status", "==", "pending")]);
  if (!rows.length) return null;
  return <span className={`num rounded-full px-1.5 text-[11px] leading-5 ${active ? "bg-white/15" : "bg-amber-50 text-amber-700"}`}>{rows.length}</span>;
}

const TILE: Record<InstallmentStatus, string> = {
  upcoming: "bg-slate-400",
  due: "bg-brand-500",
  late: "bg-amber-400 text-amber-950",
  warned: "bg-orange-500",
  execution: "bg-red-600",
  paid: "bg-saudi-500",
};

/** A small calendar leaf: month on a coloured band, the day below. */
export function DateTile({ date, status }: { date: string; status: InstallmentStatus }) {
  return (
    <span className="flex w-12 shrink-0 flex-col overflow-hidden rounded-xl bg-white text-center shadow-sm ring-1 ring-slate-200/80 dark:bg-white/5" aria-hidden="true">
      <span className={`truncate px-0.5 py-0.5 text-[10px] font-semibold leading-4 text-white ${TILE[status]}`}>{AR_MONTHS[Number(date.slice(5, 7)) - 1]}</span>
      <span className="num py-1 text-lg font-bold leading-6 text-ink-900">{Number(date.slice(8, 10))}</span>
    </span>
  );
}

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
  const due = dueOf(i);
  const d = diffDays(today, due);
  const paid = i.status === "paid";
  const when = paid ? (i.paidAt ? <>سُدّدت <span className="num">{new Date(i.paidAt).toLocaleDateString("en-CA", { timeZone: "Asia/Riyadh" })}</span></> : "مسددة")
    : d < 0 ? <>متأخرة <span className="num">{-d}</span> {-d === 1 ? "يوم" : -d === 2 ? "يومين" : "يوماً"}</> : d === 0 ? "تستحق اليوم" : <>بعد <span className="num">{d}</span> {d === 1 ? "يوم" : "يوماً"}</>;
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-4 transition hover:bg-slate-50/60 sm:px-5" data-payment>
      <div className="flex min-w-0 flex-1 basis-64 items-center gap-3.5">
        <DateTile date={paid ? i.dueDate : due} status={i.status} />
        <div className="min-w-0">
          <Link className="block truncate font-bold text-ink-900 hover:text-brand-700" to={`/contracts/${i.contractId}`}>{i.tenantName}</Link>
          <div className="truncate text-xs text-slate-500">{i.unitName} · الدفعة <span className="num">{i.seq}</span> من <span className="num">{i.count}</span> · <a href={wa} target="_blank" rel="noreferrer" className="tap num hover:text-brand-700">{phoneText(i.tenantPhone)}</a></div>
          <div className={`mt-0.5 text-xs font-semibold ${paid ? "text-saudi-600" : d < 0 ? "text-amber-700" : d === 0 ? "text-brand-700" : "text-slate-500"}`}>
            {when}{i.extendedUntil && !paid && <span className="font-medium text-brand-700"> · مهلة حتى <span className="num">{i.extendedUntil}</span></span>}
          </div>
        </div>
      </div>
      <div className="text-end max-sm:hidden">
        <div className="text-lg font-bold tracking-tight"><Money h={paid ? i.paidAmount ?? i.amount : i.amount} /></div>
        <Badge tone={INSTALLMENT_STATUS[i.status].tone}>{INSTALLMENT_STATUS[i.status].label}</Badge>
      </div>
      {(i.extensionPending || (i.claimPending && !paid)) && (
        <div className="flex basis-full flex-wrap gap-2 text-xs">
          {i.extensionPending && <span className="rounded-lg bg-amber-50 px-2.5 py-1 font-medium text-amber-800 ring-1 ring-amber-100">طلب مهلة بانتظار ردك</span>}
          {i.claimPending && !paid && <span className="rounded-lg bg-brand-50 px-2.5 py-1 font-medium text-brand-800 ring-1 ring-brand-100">إيصال تحويل بانتظار التأكيد</span>}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3 max-sm:basis-full max-sm:border-t max-sm:border-slate-100 max-sm:pt-3 sm:ms-auto">
        <span className="me-auto text-base font-bold sm:hidden"><Money h={paid ? i.paidAmount ?? i.amount : i.amount} /></span>
        {i.warningPending && <button className="text-sm font-semibold text-red-700" disabled={busy} onClick={approve}>اعتماد الإنذار</button>}
        {!paid && <RemindButton inst={i} />}
        <InvoiceButton inst={i} />
        {!paid && <button className="btn-saudi px-3 py-1.5 text-sm" onClick={onPay}>تسجيل سداد</button>}
      </div>
    </li>
  );
}

const METHODS = [
  { key: "تحويل بنكي", icon: Landmark },
  { key: "نقداً", icon: Banknote },
  { key: "مدى", icon: CreditCard },
  { key: "شيك", icon: FileCheck2 },
];

export function PayModal({ inst, onClose }: { inst: WithId<Installment> | null; onClose: () => void }) {
  const { cid, company } = useSession();
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!inst) return;
    setBusy(true);
    try {
      await updateDoc(doc(db, "companies", cid, "installments", inst.id), {
        status: "paid",
        paidAt: Date.now(),
        paidAmount: amount ? toHalalas(amount) : inst.amount,
        paymentNote: [method, note.trim()].filter(Boolean).join(" · "),
      });
      syncPortal(cid, inst.contractId, company).catch(() => {});
      ownerOfUnit(cid, inst.unitId).then((o) => syncOwnerPortal(cid, o, company)).catch(() => {});
      setAmount("");
      setMethod("");
      setNote("");
      onClose();
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  const got = amount ? toHalalas(amount) : inst?.amount ?? 0;
  const short = inst ? inst.amount - got : 0;
  return (
    <Modal open={!!inst} title="تسجيل سداد" onClose={onClose}>
      {inst && (
        <form onSubmit={save} className="space-y-4" data-pay-form>
          <div className="flex items-center gap-3 rounded-2xl bg-slate-50 p-3.5 ring-1 ring-slate-200/70">
            <DateTile date={dueOf(inst)} status={inst.status} />
            <div className="min-w-0 flex-1">
              <div className="truncate font-bold">{inst.tenantName}</div>
              <div className="truncate text-xs text-slate-500">{inst.unitName} · الدفعة <span className="num">{inst.seq}</span> من <span className="num">{inst.count}</span> · <span className="num">{inst.dueDate}</span></div>
            </div>
            <div className="text-end">
              <div className="text-[11px] text-slate-500">المستحق</div>
              <div className="text-lg font-bold"><Money h={inst.amount} /></div>
            </div>
          </div>
          <Field label="المبلغ المستلم (ريال)" hint={short > 0 ? `أقل من المستحق بـ ${(short / 100).toLocaleString("en-US")} ريال` : short < 0 ? `أكثر من المستحق بـ ${(-short / 100).toLocaleString("en-US")} ريال` : "اتركه فارغاً إذا استُلم المبلغ كاملاً"}>
            <div className="flex gap-2">
              <input className="input num flex-1" type="number" step="0.01" min={0} value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={String(inst.amount / 100)} />
              <button type="button" className={`whitespace-nowrap rounded-xl px-3 text-sm font-semibold ring-1 transition ${!amount ? "bg-saudi-50 text-saudi-700 ring-saudi-200" : "bg-white text-slate-600 ring-slate-200 hover:bg-slate-50"}`} onClick={() => setAmount("")}>كامل المبلغ</button>
            </div>
          </Field>
          <div>
            <div className="mb-1.5 text-sm font-medium text-slate-700">طريقة الدفع</div>
            <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label="طريقة الدفع">
              {METHODS.map(({ key, icon: Icon }) => (
                <button key={key} type="button" role="radio" aria-checked={method === key} onClick={() => setMethod(method === key ? "" : key)} className={`flex flex-col items-center gap-1 rounded-xl px-1 py-2.5 text-xs font-semibold ring-1 transition ${method === key ? "bg-brand-50 text-brand-800 ring-brand-300" : "bg-white text-slate-600 ring-slate-200 hover:bg-slate-50"}`} data-pay-method={key}>
                  <Icon className="h-[18px] w-[18px]" aria-hidden="true" />{key}
                </button>
              ))}
            </div>
          </div>
          <Field label="ملاحظة (رقم الحوالة أو الإيصال)"><input className="input" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
          <ErrorNote text={err} />
          <button className="btn-saudi w-full justify-center py-2.5" disabled={busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />} تأكيد السداد</button>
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
