import { addDoc, collection, deleteDoc, doc, onSnapshot, setDoc } from "firebase/firestore";
import { CreditCard, Pencil, ScanText, Plus, RefreshCw, Trash2, UserPlus } from "lucide-react";
import { useEffect, useState } from "react";
import { BarList, SERIES } from "../components/charts";
import { Badge, ErrorNote, Field, Modal, PageHeader } from "../components/ui";
import { usePlans, usePricing } from "../hosting/Billing";
import { CITIES } from "../hosting/Auth";
import { KpiBand } from "../hosting/ui";
import { riyal, type WithId } from "../hosting/data";
import { call, db, errorText } from "../lib/firebase";
import { toHalalas, type OpStaff, type Operator, type Plan, phoneText } from "../lib/format";

/* ───────── Hosts & activity ───────── */

interface HostRow { id: string; name: string; email: string; phone: string; city: string; createdAt: number; units: number; covered: number; linked: number; revenueMonth: number; done30: number }
interface Stats {
  rows: HostRow[];
  operators: { id: string; name: string; done30: number; open: number }[];
  refundsFailed: { hostId: string; id: string; hostName: string; unitName: string; date: string; amount: number; error: string }[];
  cleanings: { done30: number; upcoming: number; late: number; awaitingPayment: number };
  generatedAt: number;
}

/** Refunds Moyasar refused after a host cancelled in time: retry, or refund by hand from the Moyasar dashboard. */
function RefundsFailed({ rows, onDone }: { rows: Stats["refundsFailed"]; onDone: () => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  async function retry(r: Stats["refundsFailed"][number]) {
    setBusy(r.id);
    setErr(null);
    try { await call("adminRetryRefund")({ hostId: r.hostId, cleaningId: r.id }); onDone(); } catch (e) { setErr(errorText(e)); } finally { setBusy(null); }
  }
  return (
    <section className="card border-amber-200 bg-amber-50/60">
      <h2 className="font-bold text-amber-900">استرجاعات متعثرة ({rows.length})</h2>
      <p className="mt-0.5 text-xs text-amber-800">ألغى المضيف قبل 24 ساعة ورفض ميسّر الاسترجاع. أعد المحاولة أو استرجع يدوياً من لوحة ميسّر.</p>
      <ErrorNote text={err} />
      <ul className="mt-3 divide-y divide-amber-100">
        {rows.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-sm">
            <span><b>{r.hostName}</b> · {r.unitName} · <span className="num">{r.date}</span> · <span className="num">{riyal(r.amount)}</span><span className="block text-xs text-slate-500">{r.error}</span></span>
            <button className="btn-ghost px-3 py-1.5 text-xs" disabled={busy === r.id} onClick={() => retry(r)}>إعادة المحاولة</button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function AdminHosts() {
  const [s, setS] = useState<Stats | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function load() {
    setBusy(true);
    setErr(null);
    try { setS(await call<unknown, Stats>("adminHostingStats")({})); } catch (e) { setErr(errorText(e)); } finally { setBusy(false); }
  }
  useEffect(() => { load(); }, []);
  const rows = s?.rows || [];
  const units = rows.reduce((a, r) => a + r.units, 0);
  const covered = rows.reduce((a, r) => a + r.covered, 0);
  const revenue = rows.reduce((a, r) => a + r.revenueMonth, 0);
  const dash = (v: React.ReactNode) => (s ? v : "…");
  return (
    <div className="space-y-6">
      <PageHeader
        title="homeN استضافة"
        subtitle="المضيفون ووحداتهم وتنظيفات آخر 30 يوماً"
        actions={<button className="btn-ghost" onClick={load} disabled={busy}><RefreshCw className={`h-4 w-4 ${busy ? "animate-spin" : ""}`} /> تحديث</button>}
      />
      <ErrorNote text={err} />
      {!!s?.refundsFailed?.length && <RefundsFailed rows={s.refundsFailed} onDone={load} />}
      <KpiBand
        items={[
          { label: "المضيفون", value: dash(rows.length) },
          { label: "الوحدات", value: dash(units), sub: s ? `${covered} ضمن باقة` : undefined },
          { label: "تنظيفات منجزة", value: dash(s?.cleanings.done30), accent: "text-brand-300", sub: "آخر 30 يوماً" },
          { label: "متأخرة", value: dash(s?.cleanings.late), accent: s?.cleanings.late ? "text-amber-300" : "text-white", sub: s ? `${s.cleanings.upcoming} قادمة` : undefined },
          { label: "إيراد الشهر", value: dash(riyal(revenue)), accent: "text-saudi-300", sub: s ? `${s.cleanings.awaitingPayment} بانتظار الدفع` : undefined },
        ]}
      />
      <div className="grid gap-6 xl:grid-cols-[1fr_1.7fr]">
        <section className="card">
          <h2 className="font-bold">التنظيفات حسب فريق التشغيل</h2>
          <p className="mb-5 mt-0.5 text-xs text-slate-400">المنجزة خلال 30 يوماً</p>
          {s?.operators.length ? <BarList rows={s.operators.map((o) => ({ key: o.id, label: `${o.name} · ${o.open} مفتوحة`, value: o.done30 }))} color={SERIES[1]} /> : <p className="text-sm text-slate-400">لا بيانات</p>}
        </section>
        <section className="card p-0">
          <h2 className="p-5 pb-3 font-bold">المضيفون</h2>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead><tr><th className="th">المضيف</th><th className="th">المدينة</th><th className="th">الوحدات</th><th className="th">باقة</th><th className="th">تقويم</th><th className="th">منجز 30 يوماً</th><th className="th">إيراد الشهر</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td className="td"><div className="font-semibold">{r.name}</div><div className="num text-xs text-slate-400">{r.email} · {phoneText(r.phone)}</div></td>
                    <td className="td text-sm">{r.city}</td>
                    <td className="td num">{r.units}</td>
                    <td className="td num">{r.covered}</td>
                    <td className="td num">{r.linked}/{r.units}</td>
                    <td className="td num">{r.done30}</td>
                    <td className="td num">{riyal(r.revenueMonth)}</td>
                  </tr>
                ))}
                {s && rows.length === 0 && <tr><td colSpan={7} className="td whitespace-normal break-all text-center text-slate-400">لم يسجّل أي مضيف بعد. رابط التسجيل: <span className="num">{location.origin}/host</span></td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}

/* ───────── Plans, prices & payments ───────── */

export function AdminPlans() {
  const plans = usePlans();
  const [edit, setEdit] = useState<WithId<Plan> | "new" | null>(null);
  return (
    <div className="space-y-6">
      <PageHeader title="الباقات والأسعار" subtitle="باقات المضيفين الشهرية، وسعر التنظيف لمرة واحدة، وحساب الدفع" actions={<button className="btn-primary" onClick={() => setEdit("new")}><Plus className="h-4 w-4" /> باقة جديدة</button>} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {plans.map((p) => (
          <div key={p.id} className={`card ${p.active ? "" : "opacity-60"}`}>
            <div className="flex items-start justify-between">
              <div>
                <div className="font-bold">{p.name}</div>
                {!p.active && <Badge tone="bg-slate-100 text-slate-500">مخفية</Badge>}
              </div>
              <button className="btn-ghost px-2.5" onClick={() => setEdit(p)} aria-label="تعديل"><Pencil className="h-4 w-4" /></button>
            </div>
            <div className="num mt-3 text-2xl font-bold">{riyal(p.price)}<span className="text-xs font-normal text-slate-400"> / شهر للوحدة</span></div>
            <div className="mt-2 text-sm text-slate-600"><span className="num">{p.cleaningsPerMonth}</span> تنظيفات · الإضافي <span className="num">{riyal(p.extraPrice)}</span></div>
          </div>
        ))}
        {plans.length === 0 && <p className="text-sm text-slate-400">لا باقات بعد. أضف باقة ليتمكن المضيفون من الاشتراك.</p>}
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <PricingForm />
        <PaymentsForm />
        <AiKeyForm />
      </div>
      {edit && <PlanForm plan={edit === "new" ? null : edit} nextSort={plans.length} onClose={() => setEdit(null)} />}
    </div>
  );
}

function PlanForm({ plan, nextSort, onClose }: { plan: WithId<Plan> | null; nextSort: number; onClose: () => void }) {
  const [f, setF] = useState({
    name: plan?.name || "",
    cleaningsPerMonth: String(plan?.cleaningsPerMonth ?? 4),
    price: plan ? String(plan.price / 100) : "",
    extraPrice: plan ? String(plan.extraPrice / 100) : "",
    description: plan?.description || "",
    active: plan?.active ?? true,
  });
  const [err, setErr] = useState<string | null>(null);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    const data: Plan = { name: f.name.trim(), cleaningsPerMonth: Math.max(1, Math.round(Number(f.cleaningsPerMonth))), price: toHalalas(f.price), extraPrice: toHalalas(f.extraPrice), description: f.description.trim(), active: f.active, sort: plan?.sort ?? nextSort };
    if (!data.price || !data.extraPrice) return setErr("أدخل الأسعار");
    try {
      if (plan) await setDoc(doc(db, "plans", plan.id), data);
      else await addDoc(collection(db, "plans"), data);
      onClose();
    } catch (e) { setErr(errorText(e)); }
  }
  async function remove() {
    if (!plan || !confirm(`حذف ${plan.name}؟ لن يتأثر من اشترك فيها.`)) return;
    await deleteDoc(doc(db, "plans", plan.id)).catch((e) => setErr(errorText(e)));
    onClose();
  }
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <Modal open title={plan ? "تعديل الباقة" : "باقة جديدة"} onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        <Field label="الاسم"><input className="input" value={f.name} onChange={set("name")} required maxLength={60} placeholder="الأساسية" /></Field>
        <div className="grid grid-cols-3 gap-3">
          <Field label="تنظيفات شهرياً"><input className="input num" type="number" min={1} max={60} value={f.cleaningsPerMonth} onChange={set("cleaningsPerMonth")} required /></Field>
          <Field label="السعر الشهري (ر.س)"><input className="input num" type="number" min={1} step="0.01" value={f.price} onChange={set("price")} required /></Field>
          <Field label="التنظيف الإضافي"><input className="input num" type="number" min={1} step="0.01" value={f.extraPrice} onChange={set("extraPrice")} required /></Field>
        </div>
        <Field label="وصف قصير"><input className="input" value={f.description} onChange={set("description")} maxLength={120} /></Field>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-brand-600" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /> ظاهرة للمضيفين</label>
        <ErrorNote text={err} />
        <div className="flex justify-between">
          {plan ? <button type="button" className="btn-ghost text-red-600" onClick={remove}><Trash2 className="h-4 w-4" /> حذف</button> : <span />}
          <button className="btn-primary">حفظ</button>
        </div>
      </form>
    </Modal>
  );
}

function PricingForm() {
  const p = usePricing();
  const [f, setF] = useState({ oneTimePrice: "", perBedroom: "" });
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => setF({ oneTimePrice: String(p.oneTimePrice / 100), perBedroom: String(p.perBedroom / 100) }), [p]);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    try {
      await setDoc(doc(db, "platform", "hosting"), { oneTimePrice: toHalalas(f.oneTimePrice), perBedroom: toHalalas(f.perBedroom) });
      setMsg("حُفظ");
    } catch (e) { setMsg(errorText(e)); }
  }
  return (
    <form onSubmit={save} className="card space-y-4">
      <h2 className="font-bold">التنظيف لمرة واحدة</h2>
      <p className="text-sm text-slate-500">لمن ليس لديه باقة، أو لخروج ضيف بلا باقة سارية.</p>
      <div className="grid grid-cols-2 gap-3">
        <Field label="السعر لغرفة واحدة (ر.س)"><input className="input num" type="number" min={1} step="0.01" value={f.oneTimePrice} onChange={(e) => setF({ ...f, oneTimePrice: e.target.value })} required /></Field>
        <Field label="لكل غرفة إضافية"><input className="input num" type="number" min={0} step="0.01" value={f.perBedroom} onChange={(e) => setF({ ...f, perBedroom: e.target.value })} required /></Field>
      </div>
      {msg && <p className="text-sm text-saudi-600">{msg}</p>}
      <button className="btn-primary">حفظ الأسعار</button>
    </form>
  );
}

function PaymentsForm() {
  const [st, setSt] = useState<{ enabled?: boolean; mode?: string; updatedAt?: number } | null>(null);
  const [f, setF] = useState({ publishableKey: "", secretKey: "" });
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => onSnapshot(doc(db, "platform", "paymentsStatus"), (s) => setSt(s.data() || {})), []);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    try { await call("adminSaveHostingPayments")(f); setF({ publishableKey: "", secretKey: "" }); } catch (e) { setErr(errorText(e)); } finally { setBusy(false); }
  }
  return (
    <form onSubmit={save} className="card space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 font-bold"><CreditCard className="h-4 w-4" /> حساب ميسّر لـ homeN</h2>
        {st?.enabled ? <Badge tone={st.mode === "live" ? "bg-saudi-50 text-saudi-600" : "bg-amber-50 text-amber-700"}>{st.mode === "live" ? "مفعّل" : "وضع تجريبي"}</Badge> : <Badge tone="bg-slate-100 text-slate-500">غير مفعّل</Badge>}
      </div>
      <p className="text-sm text-slate-500">مدفوعات المضيفين تذهب لحساب homeN. المفتاح السري يُحفظ في الخادم فقط.</p>
      <Field label="Publishable key"><input className="input num text-start" value={f.publishableKey} onChange={(e) => setF({ ...f, publishableKey: e.target.value.trim() })} placeholder="pk_live_…" required /></Field>
      <Field label="Secret key"><input className="input num text-start" type="password" value={f.secretKey} onChange={(e) => setF({ ...f, secretKey: e.target.value.trim() })} placeholder={st?.enabled ? "محفوظ — أدخله مجدداً للتغيير" : "sk_live_…"} required autoComplete="off" /></Field>
      <ErrorNote text={err} />
      <button className="btn-primary" disabled={busy}>حفظ المفاتيح</button>
    </form>
  );
}

/** homeN's Anthropic key for reading contract and invoice photos (server only after saving). */
function AiKeyForm() {
  const [st, setSt] = useState<{ configured?: boolean; last4?: string | null } | null>(null);
  const [key, setKey] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => onSnapshot(doc(db, "platform", "aiStatus"), (s) => setSt(s.data() || {})), []);
  async function save(k: string) {
    setErr(null);
    setBusy(true);
    try { await call("adminSaveAiKey")({ anthropicApiKey: k }); setKey(""); } catch (e) { setErr(errorText(e)); } finally { setBusy(false); }
  }
  return (
    <form onSubmit={(e) => { e.preventDefault(); save(key); }} className="card space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 font-bold"><ScanText className="h-4 w-4" /> قراءة العقود والفواتير</h2>
        {st?.configured ? <Badge tone="bg-saudi-50 text-saudi-600">مفعّل ···{st.last4}</Badge> : <Badge tone="bg-slate-100 text-slate-500">غير مفعّل</Badge>}
      </div>
      <p className="text-sm text-slate-500">مفتاح Anthropic API الخاص بـ homeN لقراءة صور العقود وفواتير المصاريف (تكلفة القراءة أقل من هللة تقريباً، وحدّ 300 قراءة يومياً لكل شركة). يُحفظ في الخادم فقط ولا يظهر بعد الحفظ.</p>
      <Field label="API key"><input className="input num text-start" type="password" value={key} onChange={(e) => setKey(e.target.value.trim())} placeholder={st?.configured ? "محفوظ — أدخله مجدداً للتغيير" : "sk-ant-…"} required autoComplete="off" /></Field>
      <ErrorNote text={err} />
      <div className="flex gap-2">
        <button className="btn-primary" disabled={busy}>حفظ المفتاح</button>
        {st?.configured && <button type="button" className="btn-ghost text-red-600" disabled={busy} onClick={() => confirm("إيقاف قراءة المستندات وحذف المفتاح؟") && save("")}>إيقاف</button>}
      </div>
    </form>
  );
}

/* ───────── Operators & cleaners ───────── */

export function AdminOperators() {
  const [ops, setOps] = useState<WithId<Operator>[]>([]);
  const [staff, setStaff] = useState<(OpStaff & { id: string })[]>([]);
  const [edit, setEdit] = useState<WithId<Operator> | "new" | null>(null);
  const [addTo, setAddTo] = useState<WithId<Operator> | null>(null);
  useEffect(() => onSnapshot(collection(db, "operators"), (s) => setOps(s.docs.map((d) => ({ ...(d.data() as Operator), id: d.id })).sort((a, b) => Number(!!b.platform) - Number(!!a.platform) || a.createdAt - b.createdAt))), []);
  useEffect(() => onSnapshot(collection(db, "opStaff"), (s) => setStaff(s.docs.map((d) => ({ ...(d.data() as OpStaff), id: d.id })))), []);
  async function removeStaff(m: OpStaff & { id: string }) {
    if (!confirm(`إيقاف حساب ${m.name}؟`)) return;
    await call("adminRemoveOpStaff")({ uid: m.id }).catch((e) => alert(errorText(e)));
  }
  return (
    <div className="space-y-6">
      <PageHeader title="فرق التشغيل" subtitle="فريق homeN يخدم كل المدن افتراضياً؛ والشريك يُسند له كل وحدة جديدة في مدنه" actions={<button className="btn-primary" onClick={() => setEdit("new")}><Plus className="h-4 w-4" /> شريك تشغيل</button>} />
      {ops.length === 0 && <p className="text-sm text-slate-400">يُنشأ فريق homeN تلقائياً عند إضافة أول عامل أو أول وحدة. <button className="font-semibold text-brand-700" onClick={() => call("adminSaveOperator")({ operatorId: "homen", name: "فريق homeN" }).catch((e) => alert(errorText(e)))}>أنشئه الآن</button></p>}
      {ops.map((o) => {
        const team = staff.filter((m) => m.operatorId === o.id);
        return (
          <section key={o.id} className="card">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-bold">{o.name}</h2>
                  {o.platform && <Badge tone="bg-ink-900 text-brand-200">الفريق الأساسي</Badge>}
                  {!o.active && <Badge tone="bg-slate-100 text-slate-500">موقوف</Badge>}
                </div>
                <p className="mt-1 text-sm text-slate-500">{o.platform ? "كل المدن التي لا يخدمها شريك" : o.cities.join("، ") || "بلا مدن"}{o.phone ? <> · <span className="num">{o.phone}</span></> : null}</p>
              </div>
              <div className="flex gap-2">
                {!o.platform && <button className="btn-ghost" onClick={() => setEdit(o)}><Pencil className="h-4 w-4" /> تعديل</button>}
                <button className="btn-ghost" onClick={() => setAddTo(o)}><UserPlus className="h-4 w-4" /> عامل</button>
              </div>
            </div>
            <ul className="mt-4 divide-y divide-slate-100">
              {team.map((m) => (
                <li key={m.id} className="flex items-center justify-between py-2.5 text-sm">
                  <span><span className="font-semibold">{m.name}</span> <span className="text-slate-400">· {m.role === "supervisor" ? "مشرف" : "عامل نظافة"} · <span className="num">{m.email}</span></span></span>
                  <button className="text-slate-400 hover:text-red-600" onClick={() => removeStaff(m)} aria-label="إيقاف"><Trash2 className="h-4 w-4" /></button>
                </li>
              ))}
              {team.length === 0 && <li className="py-2.5 text-sm text-slate-400">لا أعضاء بعد</li>}
            </ul>
          </section>
        );
      })}
      {edit && <OperatorForm op={edit === "new" ? null : edit} onClose={() => setEdit(null)} />}
      {addTo && <StaffForm op={addTo} onClose={() => setAddTo(null)} />}
    </div>
  );
}

function OperatorForm({ op, onClose }: { op: WithId<Operator> | null; onClose: () => void }) {
  const [f, setF] = useState({ name: op?.name || "", phone: op?.phone || "", cities: op?.cities || [], active: op?.active ?? true });
  const [err, setErr] = useState<string | null>(null);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    try { await call("adminSaveOperator")({ ...f, operatorId: op?.id }); onClose(); } catch (e) { setErr(errorText(e)); }
  }
  const toggle = (c: string) => setF({ ...f, cities: f.cities.includes(c) ? f.cities.filter((x) => x !== c) : [...f.cities, c] });
  return (
    <Modal open title={op ? "تعديل شريك التشغيل" : "شريك تشغيل جديد"} onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="الاسم"><input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required /></Field>
          <Field label="الجوال"><input className="input num text-start" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
        </div>
        <div>
          <span className="label">المدن التي يخدمها</span>
          <div className="flex flex-wrap gap-2">
            {CITIES.map((c) => (
              <button type="button" key={c} onClick={() => toggle(c)} className={`rounded-full px-3 py-1 text-sm ring-1 ${f.cities.includes(c) ? "bg-ink-900 text-white ring-ink-900" : "bg-white text-slate-600 ring-slate-200"}`}>{c}</button>
            ))}
          </div>
        </div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-brand-600" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /> فعّال (تُسند له الوحدات الجديدة)</label>
        <ErrorNote text={err} />
        <button className="btn-primary w-full">حفظ</button>
      </form>
    </Modal>
  );
}

function StaffForm({ op, onClose }: { op: WithId<Operator>; onClose: () => void }) {
  const [f, setF] = useState({ name: "", email: "", phone: "", role: "cleaner", password: "" });
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    try { await call("adminAddOpStaff")({ ...f, operatorId: op.id }); onClose(); } catch (e) { setErr(errorText(e)); setBusy(false); }
  }
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <Modal open title={`عضو جديد · ${op.name}`} onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="الاسم"><input className="input" value={f.name} onChange={set("name")} required /></Field>
          <Field label="الدور"><select className="input" value={f.role} onChange={set("role")}><option value="cleaner">عامل نظافة</option><option value="supervisor">مشرف</option></select></Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="البريد"><input className="input num text-start" type="email" value={f.email} onChange={set("email")} required /></Field>
          <Field label="الجوال"><input className="input num text-start" value={f.phone} onChange={set("phone")} /></Field>
        </div>
        <Field label="كلمة المرور" hint={`يدخل من ${location.origin}/ops`}><input className="input" type="text" value={f.password} onChange={set("password")} required minLength={8} autoComplete="off" /></Field>
        <ErrorNote text={err} />
        <button className="btn-primary w-full" disabled={busy}>إنشاء الحساب</button>
      </form>
    </Modal>
  );
}

