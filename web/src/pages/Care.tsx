import { collection, onSnapshot, orderBy, query, where } from "firebase/firestore";
import { ArrowRight, CalendarClock, KeyRound, Plus, ShieldCheck, SprayCan, Wrench } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Badge, Empty, ErrorNote, Field, Modal, PageHeader } from "../components/ui";
import { PaidResult, PayModal } from "../hosting/Billing";
import { riyal } from "../hosting/data";
import { BeforeAfter, CleaningBadge, weekday } from "../hosting/ui";
import { call, db, errorText } from "../lib/firebase";
import {
  canRenew,
  careCycleFor,
  careMonthly,
  careState,
  normalizePhone,
  todayRiyadh,
  type CareState,
  type Cleaning,
  type Property,
  type ServiceContract,
  type ServicePlan,
  type Unit,
} from "../lib/format";
import { useCompanyCollection, type WithId } from "../lib/hooks";
import { useSession } from "../lib/session";

/**
 * Cleaning & maintenance contracts with homeN: the agent books a monthly contract per unit
 * (with or without maintenance) and pays online; homeN's teams schedule and carry out the visits.
 */

type Checkout = { orderId: string; amount: number; description: string; publishableKey: string };

const STATE: Record<CareState, { label: string; tone: string }> = {
  pending: { label: "بانتظار الدفع", tone: "bg-amber-50 text-amber-700" },
  active: { label: "ساري", tone: "bg-saudi-50 text-saudi-600" },
  lapsed: { label: "منتهٍ — جدّد", tone: "bg-red-50 text-red-600" },
  stopped: { label: "موقوف", tone: "bg-slate-100 text-slate-500" },
};

export function usePlansList() {
  const [rows, setRows] = useState<WithId<ServicePlan>[]>([]);
  useEffect(() => onSnapshot(query(collection(db, "servicePlans"), orderBy("sort")), (s) => setRows(s.docs.map((d) => ({ ...(d.data() as ServicePlan), id: d.id })))), []);
  return rows;
}

const contractTitle = (c: ServiceContract) => (c.propertyName ? `${c.propertyName} · ${c.unitName}` : c.unitName);

function usePay() {
  const [checkout, setCheckout] = useState<Checkout | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function pay(items: Record<string, string>[]) {
    setErr(null);
    setBusy(true);
    try {
      setCheckout(await call<unknown, Checkout>("companyCareCheckout")({ items }));
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  const modal = checkout && <PayModal o={checkout} back="/care/paid" onClose={() => setCheckout(null)} />;
  return { pay, err, busy, modal, setCheckout };
}

export function Care() {
  const today = todayRiyadh();
  const { rows, loading } = useCompanyCollection<ServiceContract>("serviceContracts", [orderBy("createdAt", "desc")]);
  const { rows: dated } = useCompanyCollection<Cleaning>("cleanings", [where("date", ">=", today.slice(0, 8) + "01")], []);
  const { rows: waiting } = useCompanyCollection<Cleaning>("cleanings", [where("status", "==", "requested")], []);
  const jobs = [...dated, ...waiting];
  const plans = usePlansList();
  const [open, setOpen] = useState(false);
  const { pay, err, busy, modal, setCheckout } = usePay();
  const planOf = (id: string) => plans.find((p) => p.id === id);

  return (
    <div className="space-y-6">
      <PageHeader
        title="عقود النظافة والصيانة"
        subtitle="فرق homeN تنظّف وحداتك وتصونها بعقد شهري، مع صور قبل وبعد كل زيارة"
        actions={<button className="btn-primary" onClick={() => setOpen(true)}><Plus className="h-4 w-4" /> عقد جديد</button>}
      />
      <ErrorNote text={err} />
      {!loading && rows.length === 0 && (
        <div className="card text-center">
          <SprayCan className="mx-auto h-10 w-10 text-brand-500" strokeWidth={1.5} />
          <h2 className="mt-3 text-lg font-bold">احجز عقد نظافة شهري لوحداتك</h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-7 text-slate-500">اختر الوحدة والباقة، وأضف الصيانة إن أردت (بلاغات غير محدودة، والقطع تُعتمد منك قبل تركيبها). homeN تجدول الزيارات وتنفّذها وتصلك الصور.</p>
          <button className="btn-primary mt-5" onClick={() => setOpen(true)}><Plus className="h-4 w-4" /> عقد جديد</button>
        </div>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        {rows.map((c) => {
          const state = careState(c, today);
          const cycle = careCycleFor(c, today);
          const plan = planOf(c.planId);
          const done = jobs.filter((j) => j.contractId === c.id && j.kind === "cleaning" && cycle && j.date >= cycle.start && j.date <= cycle.end && j.status !== "cancelled");
          const openReq = jobs.filter((j) => j.contractId === c.id && j.kind === "maintenance" && j.status !== "done" && j.status !== "cancelled").length;
          const renewable = !c.stopped && canRenew(c, today);
          return (
            <div key={c.id} className="card flex flex-col gap-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <Link to={`/care/${c.id}`} className="text-lg font-bold hover:text-brand-700">{contractTitle(c)}</Link>
                  <div className="mt-0.5 text-sm text-slate-500">{c.planName} · <span className="num">{c.visitsPerMonth}</span> زيارات شهرياً · {c.city}</div>
                </div>
                <Badge tone={STATE[state].tone}>{STATE[state].label}</Badge>
              </div>
              <div className="flex flex-wrap gap-2 text-xs">
                <Badge tone={cycle?.maintenance || (!cycle && c.includesMaintenance) ? "bg-brand-50 text-brand-800" : "bg-slate-100 text-slate-500"}>
                  <Wrench className="me-1 inline h-3 w-3" />{cycle ? (cycle.maintenance ? "يشمل الصيانة" : "بدون صيانة") : c.includesMaintenance ? "يشمل الصيانة" : "بدون صيانة"}
                </Badge>
                {cycle && <Badge tone="bg-sand-100 text-slate-600">حتى{" "}<span className="num">{cycle.end}</span></Badge>}
                {cycle && <Badge tone="bg-sand-100 text-slate-600">زيارات هذا الشهر{" "}<span className="num">{done.length}/{cycle.visits}</span></Badge>}
                {c.stopped && state === "active" && <Badge tone="bg-slate-100 text-slate-500">لن يُجدَّد</Badge>}
                {openReq > 0 && <Badge tone="bg-violet-50 text-violet-700">بلاغات مفتوحة{" "}<span className="num">{openReq}</span></Badge>}
              </div>
              <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                <span className="text-sm text-slate-500">{plan ? <><span className="num font-bold text-ink-900">{riyal(careMonthly(plan, c.includesMaintenance))}</span> شهرياً</> : "—"}</span>
                <div className="flex gap-2">
                  {renewable && (
                    <button className="btn-brand px-3 py-1.5 text-xs" disabled={busy} onClick={() => pay([{ kind: "contract", contractId: c.id }])}>
                      {state === "active" ? "ادفع الشهر القادم" : "ادفع"}
                    </button>
                  )}
                  <Link to={`/care/${c.id}`} className="btn-ghost px-3 py-1.5 text-xs">التفاصيل</Link>
                </div>
              </div>
            </div>
          );
        })}
      </div>
      <ContractForm open={open} onClose={() => setOpen(false)} plans={plans.filter((p) => p.active)} taken={rows.filter((c) => careState(c, today) !== "stopped").map((c) => c.unitId)} onPay={setCheckout} />
      {modal}
    </div>
  );
}

function ContractForm({ open, onClose, plans, taken, onPay }: { open: boolean; onClose: () => void; plans: WithId<ServicePlan>[]; taken: string[]; onPay: (c: Checkout) => void }) {
  const { company, profile } = useSession();
  const { rows: properties } = useCompanyCollection<Property>("properties");
  const { rows: units } = useCompanyCollection<Unit>("units");
  const [f, setF] = useState({ unitId: "", planId: "", includesMaintenance: true, contactName: "", contactPhone: "", address: "", mapUrl: "", accessNotes: "" });
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) setF((x) => ({ ...x, contactName: x.contactName || profile?.name || "", contactPhone: x.contactPhone || company?.phone || "", planId: x.planId || plans[0]?.id || "" }));
  }, [open, plans, company, profile]);
  const plan = plans.find((p) => p.id === f.planId);
  const free = units.filter((u) => !taken.includes(u.id));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    if (!f.unitId || !f.planId) return setErr("اختر الوحدة والباقة");
    const phone = normalizePhone(f.contactPhone);
    if (!phone) return setErr("رقم جوال التواصل غير صحيح");
    setBusy(true);
    try {
      const { contractId } = await call<unknown, { contractId: string }>("companySaveContract")({ ...f, contactPhone: phone });
      onClose();
      try {
        onPay(await call<unknown, Checkout>("companyCareCheckout")({ items: [{ kind: "contract", contractId }] }));
      } catch (e2) {
        alert(`حُفظ العقد، وتعذّر فتح الدفع: ${errorText(e2)}. ادفع لاحقاً من بطاقة العقد.`);
      }
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} title="عقد نظافة جديد" onClose={onClose} wide>
      <form onSubmit={save} className="space-y-5">
        <Field label="الوحدة">
          <select className="input" value={f.unitId} onChange={(e) => setF({ ...f, unitId: e.target.value })} required>
            <option value="">اختر الوحدة</option>
            {properties.map((p) => {
              const list = free.filter((u) => u.propertyId === p.id);
              return list.length ? <optgroup key={p.id} label={`${p.name}${p.city ? ` — ${p.city}` : ""}`}>{list.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</optgroup> : null;
            })}
          </select>
        </Field>
        {plans.length === 0 ? (
          <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-800">لا توجد باقات متاحة حالياً. تواصل مع homeN.</p>
        ) : (
          <div>
            <span className="mb-2 block text-sm font-semibold text-slate-700">الباقة</span>
            <div className="grid gap-3 sm:grid-cols-2">
              {plans.map((p) => (
                <label key={p.id} className={`cursor-pointer rounded-2xl border-2 p-4 transition ${f.planId === p.id ? "border-brand-500 bg-brand-50/50" : "border-slate-200 hover:border-slate-300"}`}>
                  <input type="radio" className="sr-only" name="plan" checked={f.planId === p.id} onChange={() => setF({ ...f, planId: p.id })} />
                  <div className="font-bold">{p.name}</div>
                  <div className="text-sm text-slate-500"><span className="num">{p.visitsPerMonth}</span> زيارات تنظيف شهرياً</div>
                  <div className="num mt-2 text-lg font-bold">{riyal(p.price)}<span className="text-xs font-normal text-slate-400"> / شهر</span></div>
                  {p.description && <p className="mt-1 text-xs leading-5 text-slate-500">{p.description}</p>}
                </label>
              ))}
            </div>
          </div>
        )}
        <label className={`flex cursor-pointer items-start gap-3 rounded-2xl border-2 p-4 ${f.includesMaintenance ? "border-brand-500 bg-brand-50/40" : "border-slate-200"}`}>
          <input type="checkbox" className="mt-1 h-4 w-4 accent-brand-600" checked={f.includesMaintenance} onChange={(e) => setF({ ...f, includesMaintenance: e.target.checked })} />
          <span className="flex-1">
            <span className="flex flex-wrap items-center justify-between gap-2 font-bold"><span><Wrench className="me-1 inline h-4 w-4 text-brand-700" /> العقد يشمل الصيانة</span>{plan && <span className="num text-sm">+{riyal(plan.maintenancePrice)} / شهر</span>}</span>
            <span className="mt-1 block text-sm leading-6 text-slate-500">بلاغات صيانة غير محدودة (سباكة، كهرباء، تكييف…) يرفعها فريقك ويجدولها homeN. قطع الغيار تُسعَّر على حدة ولا تُركَّب إلا بعد موافقتك ودفعها.</span>
          </span>
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="المسؤول في الموقع"><input className="input" value={f.contactName} onChange={(e) => setF({ ...f, contactName: e.target.value })} /></Field>
          <Field label="جواله"><input className="input num text-start" value={f.contactPhone} onChange={(e) => setF({ ...f, contactPhone: e.target.value })} placeholder="05xxxxxxxx" required /></Field>
          <Field label="العنوان"><input className="input" value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} placeholder="الحي، الشارع، رقم المبنى" /></Field>
          <Field label="رابط الخريطة"><input className="input num text-start" value={f.mapUrl} onChange={(e) => setF({ ...f, mapUrl: e.target.value })} placeholder="https://maps.google.com/…" /></Field>
        </div>
        <Field label="طريقة الدخول" hint="تظهر للفريق المكلّف فقط"><textarea className="input min-h-[70px]" value={f.accessNotes} onChange={(e) => setF({ ...f, accessNotes: e.target.value })} placeholder="رمز الباب، مكان المفتاح، حارس العمارة…" /></Field>
        {plan && (
          <div className="flex items-center justify-between rounded-2xl bg-ink-900 px-5 py-4 text-white">
            <span className="text-sm text-slate-300">الإجمالي الشهري</span>
            <span className="num text-2xl font-bold">{riyal(careMonthly(plan, f.includesMaintenance))}</span>
          </div>
        )}
        <ErrorNote text={err} />
        <button className="btn-primary w-full" disabled={busy || !plans.length}>احجز وادفع الشهر الأول</button>
      </form>
    </Modal>
  );
}

export function CareDetail() {
  const { id = "" } = useParams();
  const { profile } = useSession();
  const today = todayRiyadh();
  const { rows } = useCompanyCollection<ServiceContract>("serviceContracts");
  const c = rows.find((x) => x.id === id);
  const { rows: jobs } = useCompanyCollection<Cleaning>("cleanings", [where("contractId", "==", id)], [id]);
  const plans = usePlansList();
  const { pay, err, busy, modal } = usePay();
  const [reqOpen, setReqOpen] = useState(false);
  const [edit, setEdit] = useState(false);
  const sorted = useMemo(() => [...jobs].sort((a, b) => (b.date || "9999").localeCompare(a.date || "9999")), [jobs]);
  if (!c) return <Empty>…</Empty>;
  const state = careState(c, today);
  const cycle = careCycleFor(c, today);
  const plan = plans.find((p) => p.id === c.planId);
  const staffRole = profile?.role === "admin" || profile?.role === "agent";
  const visits = sorted.filter((j) => j.kind === "cleaning");
  const requests = sorted.filter((j) => j.kind === "maintenance");

  return (
    <div className="space-y-6">
      <Link to="/care" className="inline-flex items-center gap-1 text-sm text-slate-500"><ArrowRight className="h-4 w-4" /> العقود</Link>
      <PageHeader
        title={contractTitle(c)}
        subtitle={`${c.planName} · ${c.visitsPerMonth} زيارات شهرياً · ${c.city}`}
        actions={
          staffRole && (
            <div className="flex flex-wrap gap-2">
              <button className="btn-ghost" onClick={() => setEdit(true)}>الإعدادات</button>
              {!c.stopped && canRenew(c, today) && <button className="btn-primary" disabled={busy} onClick={() => pay([{ kind: "contract", contractId: c.id }])}>{state === "active" ? "ادفع الشهر القادم" : "ادفع"}</button>}
            </div>
          )
        }
      />
      <ErrorNote text={err} />
      <div className="grid gap-4 sm:grid-cols-4">
        <Box label="الحالة"><Badge tone={STATE[state].tone}>{STATE[state].label}</Badge>{c.stopped && state === "active" && <span className="block text-xs text-slate-400">لن يُجدَّد بعد نهاية الشهر</span>}</Box>
        <Box label="الشهر الحالي">{cycle ? <>من <span className="num">{cycle.start}</span> إلى <span className="num">{cycle.end}</span></> : "—"}</Box>
        <Box label="زيارات هذا الشهر">{cycle ? <span className="num">{visits.filter((v) => v.status !== "cancelled" && v.date >= cycle.start && v.date <= cycle.end).length} / {cycle.visits}</span> : "—"}</Box>
        <Box label="الصيانة">{cycle ? (cycle.maintenance ? "مشمولة" : "غير مشمولة") : c.includesMaintenance ? "مشمولة" : "غير مشمولة"}{c.includesMaintenance !== !!cycle?.maintenance && cycle && <span className="block text-xs text-slate-400">من الشهر القادم: {c.includesMaintenance ? "مشمولة" : "غير مشمولة"}</span>}</Box>
      </div>
      {plan && <p className="text-sm text-slate-500">الاشتراك الشهري: <b className="num text-ink-900">{riyal(careMonthly(plan, c.includesMaintenance))}</b>{c.includesMaintenance && <> (منها صيانة <span className="num">{riyal(plan.maintenancePrice)}</span>)</>}. الزيارات يجدولها فريق homeN خلال الشهر ويصلك موعدها هنا.</p>}

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold"><Wrench className="me-1 inline h-5 w-5 text-brand-700" /> الصيانة</h2>
          {cycle?.maintenance ? <button className="btn-primary" onClick={() => setReqOpen(true)}><Plus className="h-4 w-4" /> بلاغ صيانة</button> : <span className="text-sm text-slate-400">الشهر الحالي لا يشمل الصيانة — فعّلها من الإعدادات للشهر القادم</span>}
        </div>
        {requests.length === 0 && <Empty>لا بلاغات صيانة</Empty>}
        {requests.map((j) => <JobCard key={j.id} j={j} onPay={staffRole ? () => pay([{ kind: "parts", jobId: j.id }]) : undefined} />)}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold"><CalendarClock className="me-1 inline h-5 w-5 text-brand-700" /> زيارات النظافة</h2>
        {visits.length === 0 && <Empty>{cycle ? "يجدول فريق homeN الزيارات قريباً" : "تبدأ الزيارات بعد دفع الشهر الأول"}</Empty>}
        {visits.map((j) => <JobCard key={j.id} j={j} />)}
      </section>

      <RequestForm open={reqOpen} onClose={() => setReqOpen(false)} contractId={c.id} />
      {edit && <SettingsForm c={c} plan={plan} onClose={() => setEdit(false)} />}
      {modal}
    </div>
  );
}

function Box({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="card py-4">
      <div className="text-xs text-slate-400">{label}</div>
      <div className="mt-1 font-semibold">{children}</div>
    </div>
  );
}

function JobCard({ j, onPay }: { j: WithId<Cleaning>; onPay?: () => void }) {
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const photos = j.before.length + j.after.length;
  async function reject() {
    if (!confirm("رفض قطع الغيار؟ يُكمل الفني المهمة دونها أو يقترح بديلاً.")) return;
    try { await call("companyRejectParts")({ jobId: j.id }); } catch (e) { setErr(errorText(e)); }
  }
  return (
    <div className="card">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="w-14 shrink-0 rounded-xl bg-sand-100 py-1.5 text-center">
            {j.date ? <><span className="block text-[10px] text-slate-500">{weekday(j.date)}</span><span className="num block text-sm font-bold">{j.date.slice(5).replace("-", "/")}</span></> : <span className="block py-1.5 text-[11px] text-slate-500">لم يُحدد</span>}
          </span>
          <div>
            <div className="font-semibold">{j.kind === "maintenance" ? j.title : "زيارة تنظيف"}</div>
            <div className="text-xs text-slate-400">{j.kind === "maintenance" ? `بلّغ عنه ${j.requestedBy || ""}` : "ضمن العقد"}{j.assigneeName ? ` · ${j.assigneeName}` : ""}</div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <CleaningBadge status={j.status} />
          {photos > 0 && <button className="btn-ghost px-3 py-1.5 text-xs" onClick={() => setOpen(!open)}>{open ? "إخفاء الصور" : `الصور (${photos})`}</button>}
        </div>
      </div>
      {j.description && <p className="mt-3 text-sm leading-6 text-slate-600">{j.description}</p>}
      {j.parts && (
        <div className={`mt-3 rounded-xl px-4 py-3 text-sm ${j.parts.status === "proposed" ? "bg-amber-50 text-amber-900" : "bg-slate-50 text-slate-600"}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>قطع غيار: {j.parts.note} — <b className="num">{riyal(j.parts.amount)}</b></span>
            <span className="text-xs font-semibold">{{ proposed: "بانتظار موافقتك", paid: "مدفوعة ✓", rejected: "مرفوضة" }[j.parts.status]}</span>
          </div>
          {j.parts.status === "proposed" && onPay && (
            <div className="mt-3 flex gap-2">
              <button className="btn-primary px-3 py-1.5 text-xs" onClick={onPay}>موافقة ودفع</button>
              <button className="btn-ghost px-3 py-1.5 text-xs" onClick={reject}>رفض</button>
            </div>
          )}
        </div>
      )}
      <ErrorNote text={err} />
      {open && photos > 0 && <div className="mt-4 border-t border-slate-100 pt-4"><BeforeAfter before={j.before} after={j.after} /></div>}
      {j.staffNotes && <p className="mt-3 rounded-xl bg-sand-50 px-3 py-2 text-sm text-slate-600">ملاحظة الفريق: {j.staffNotes}</p>}
    </div>
  );
}

function RequestForm({ open, onClose, contractId }: { open: boolean; onClose: () => void; contractId: string }) {
  const [f, setF] = useState({ title: "", description: "" });
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      await call("companyRequestMaintenance")({ contractId, ...f });
      setF({ title: "", description: "" });
      onClose();
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal open={open} title="بلاغ صيانة" onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        <Field label="المشكلة"><input className="input" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="مثلاً: تسريب تحت مغسلة المطبخ" maxLength={120} required /></Field>
        <Field label="التفاصيل"><textarea className="input min-h-[90px]" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} placeholder="متى بدأت، مكانها بالضبط، أي ملاحظات للفني" maxLength={1000} /></Field>
        <p className="flex items-start gap-2 rounded-xl bg-brand-50 p-3 text-xs leading-5 text-brand-900"><ShieldCheck className="h-4 w-4 shrink-0" /> الزيارة مشمولة في عقدك. إن احتاج الفني قطع غيار يرسل لك سعرها لتوافق قبل التركيب.</p>
        <ErrorNote text={err} />
        <button className="btn-primary w-full" disabled={busy}>إرسال البلاغ</button>
      </form>
    </Modal>
  );
}

function SettingsForm({ c, plan, onClose }: { c: WithId<ServiceContract>; plan?: ServicePlan; onClose: () => void }) {
  const [f, setF] = useState({ includesMaintenance: c.includesMaintenance, stopped: !!c.stopped, contactName: c.contactName, contactPhone: c.contactPhone, address: c.address || "", mapUrl: c.mapUrl || "", accessNotes: c.accessNotes || "" });
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    const phone = normalizePhone(f.contactPhone);
    if (!phone) return setErr("رقم الجوال غير صحيح");
    setBusy(true);
    setErr(null);
    try {
      await call("companySaveContract")({ contractId: c.id, ...f, contactPhone: phone });
      onClose();
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal open title="إعدادات العقد" onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        <label className="flex items-start gap-3 rounded-xl border border-slate-200 p-4">
          <input type="checkbox" className="mt-1 h-4 w-4 accent-brand-600" checked={f.includesMaintenance} onChange={(e) => setF({ ...f, includesMaintenance: e.target.checked })} />
          <span className="text-sm"><b>يشمل الصيانة</b>{plan && <> (+<span className="num">{riyal(plan.maintenancePrice)}</span> شهرياً)</>}<span className="block text-xs text-slate-500">يسري من الشهر القادم؛ الشهر المدفوع يبقى كما هو.</span></span>
        </label>
        <label className="flex items-start gap-3 rounded-xl border border-slate-200 p-4">
          <input type="checkbox" className="mt-1 h-4 w-4 accent-red-600" checked={f.stopped} onChange={(e) => setF({ ...f, stopped: e.target.checked })} />
          <span className="text-sm"><b>إيقاف التجديد</b><span className="block text-xs text-slate-500">يستمر الشهر المدفوع حتى نهايته، ثم يتوقف العقد.</span></span>
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="المسؤول في الموقع"><input className="input" value={f.contactName} onChange={(e) => setF({ ...f, contactName: e.target.value })} /></Field>
          <Field label="جواله"><input className="input num text-start" value={f.contactPhone} onChange={(e) => setF({ ...f, contactPhone: e.target.value })} /></Field>
        </div>
        <Field label="العنوان"><input className="input" value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} /></Field>
        <Field label="رابط الخريطة"><input className="input num text-start" value={f.mapUrl} onChange={(e) => setF({ ...f, mapUrl: e.target.value })} /></Field>
        <Field label="طريقة الدخول"><textarea className="input min-h-[70px]" value={f.accessNotes} onChange={(e) => setF({ ...f, accessNotes: e.target.value })} /></Field>
        <p className="flex items-center gap-2 text-xs text-slate-400"><KeyRound className="h-3.5 w-3.5" /> التغييرات تظهر في الزيارات التي تُجدول بعد الحفظ.</p>
        <ErrorNote text={err} />
        <button className="btn-primary w-full" disabled={busy}>حفظ</button>
      </form>
    </Modal>
  );
}

export function CarePaid() {
  return <PaidResult confirm="companyCareConfirm" home="/care" />;
}
