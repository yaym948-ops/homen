import { addDoc, collection, deleteDoc, doc, setDoc } from "firebase/firestore";
import { CalendarPlus, Pencil, Plus, RefreshCw, Trash2, Wrench, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Badge, Empty, ErrorNote, Field, Modal, PageHeader } from "../components/ui";
import { riyal, type WithId } from "../hosting/data";
import { KpiBand } from "../hosting/ui";
import { call, db, errorText } from "../lib/firebase";
import { addDays, todayRiyadh, toHalalas, type CareState, type ServicePlan } from "../lib/format";
import { usePlansList } from "./Care";

/** homeN's side of company contracts: the plans, and scheduling visits and maintenance requests. */

interface Row {
  companyId: string;
  companyName: string;
  id: string;
  unitName: string;
  propertyName: string;
  city: string;
  planName: string;
  state: CareState;
  maintenance: boolean;
  cycleEnd: string;
  visits: number;
  used: number;
  upcoming: { id: string; date: string; kind?: string }[];
}
interface Req { companyId: string; companyName: string; id: string; unitName: string; city: string; title: string; description: string; createdAt: number }

const STATE_TONE: Record<CareState, [string, string]> = {
  active: ["ساري", "bg-saudi-50 text-saudi-600"],
  pending: ["بانتظار الدفع", "bg-amber-50 text-amber-700"],
  lapsed: ["منتهٍ", "bg-red-50 text-red-600"],
  stopped: ["موقوف", "bg-slate-100 text-slate-500"],
};

export function AdminCare() {
  const [s, setS] = useState<{ rows: Row[]; requests: Req[] } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sched, setSched] = useState<{ title: string; run: (date: string) => Promise<unknown> } | null>(null);
  async function load() {
    setBusy(true);
    setErr(null);
    try { setS(await call<unknown, { rows: Row[]; requests: Req[] }>("adminCareOverview")({})); } catch (e) { setErr(errorText(e)); } finally { setBusy(false); }
  }
  useEffect(() => { load(); }, []);
  const rows = s?.rows || [];
  const active = rows.filter((r) => r.state === "active");
  const toSchedule = active.reduce((a, r) => a + Math.max(0, r.visits - r.used), 0);
  async function cancelJob(companyId: string, jobId: string) {
    if (!confirm("إلغاء هذا الموعد؟ تعود الزيارة إلى رصيد الشهر.")) return;
    try { await call("adminUpdateJob")({ companyId, jobId, cancel: true }); load(); } catch (e) { setErr(errorText(e)); }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="عقود الشركات"
        subtitle="نظافة وصيانة وحدات شركات الأملاك: جدولة الزيارات والبلاغات"
        actions={<button className="btn-ghost" onClick={load} disabled={busy}><RefreshCw className={`h-4 w-4 ${busy ? "animate-spin" : ""}`} /> تحديث</button>}
      />
      <ErrorNote text={err} />
      <KpiBand
        items={[
          { label: "عقود سارية", value: s ? active.length : "…", sub: s ? `${rows.length} إجمالاً` : undefined },
          { label: "تشمل الصيانة", value: s ? active.filter((r) => r.maintenance).length : "…", accent: "text-brand-300" },
          { label: "زيارات تنتظر الجدولة", value: s ? toSchedule : "…", accent: toSchedule ? "text-amber-300" : "text-white", sub: "هذا الشهر" },
          { label: "بلاغات صيانة جديدة", value: s ? s.requests.length : "…", accent: s?.requests.length ? "text-amber-300" : "text-white" },
        ]}
      />

      <section className="card">
        <h2 className="font-bold"><Wrench className="me-1 inline h-4 w-4 text-violet-600" /> بلاغات صيانة تنتظر موعداً</h2>
        <ul className="mt-3 divide-y divide-slate-100">
          {s?.requests.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div>
                <div className="font-semibold">{r.title}</div>
                <div className="text-xs text-slate-500">{r.companyName} · {r.unitName} · {r.city}</div>
                {r.description && <div className="mt-1 max-w-xl text-sm text-slate-600">{r.description}</div>}
              </div>
              <button className="btn-primary px-3 py-1.5 text-xs" onClick={() => setSched({ title: `موعد صيانة — ${r.title}`, run: (date) => call("adminUpdateJob")({ companyId: r.companyId, jobId: r.id, date }) })}><CalendarPlus className="h-4 w-4" /> حدد موعداً</button>
            </li>
          ))}
          {s && s.requests.length === 0 && <li className="py-3 text-sm text-slate-400">لا بلاغات جديدة</li>}
        </ul>
      </section>

      <section className="card p-0">
        <h2 className="p-5 pb-3 font-bold">العقود</h2>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead><tr><th className="th">الشركة والوحدة</th><th className="th">الباقة</th><th className="th">الحالة</th><th className="th">زيارات الشهر</th><th className="th">القادمة</th><th className="th"></th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.companyId + r.id}>
                  <td className="td"><div className="font-semibold">{r.companyName}</div><div className="text-xs text-slate-500">{r.propertyName ? `${r.propertyName} · ` : ""}{r.unitName} · {r.city}</div></td>
                  <td className="td text-sm">{r.planName}{r.maintenance && <Badge tone="bg-brand-50 text-brand-800">+ صيانة</Badge>}</td>
                  <td className="td"><Badge tone={STATE_TONE[r.state][1]}>{STATE_TONE[r.state][0]}</Badge>{r.cycleEnd && <div className="num mt-1 text-xs text-slate-400">حتى {r.cycleEnd}</div>}</td>
                  <td className="td num">{r.state === "active" ? `${r.used}/${r.visits}` : "—"}</td>
                  <td className="td text-xs">
                    {r.upcoming.map((u) => (
                      <span key={u.id} className="me-1 mb-1 inline-flex items-center gap-1 rounded-full bg-sand-100 px-2 py-0.5">
                        <span className="num">{u.date}</span>{u.kind === "maintenance" && " 🔧"}
                        <button onClick={() => cancelJob(r.companyId, u.id)} aria-label="إلغاء الموعد"><X className="h-3 w-3 text-slate-400" /></button>
                      </span>
                    ))}
                  </td>
                  <td className="td">
                    {r.state === "active" && r.used < r.visits && (
                      <button className="btn-ghost px-3 py-1.5 text-xs" onClick={() => setSched({ title: `زيارة تنظيف — ${r.unitName}`, run: (date) => call("adminScheduleVisit")({ companyId: r.companyId, contractId: r.id, date }) })}><CalendarPlus className="h-4 w-4" /> جدولة زيارة</button>
                    )}
                  </td>
                </tr>
              ))}
              {s && rows.length === 0 && <tr><td colSpan={6} className="td text-center text-slate-400">لا عقود بعد. تحجزها الشركات من صفحة «عقود النظافة والصيانة».</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      <ServicePlans />
      {sched && <ScheduleModal title={sched.title} onClose={() => setSched(null)} run={async (d) => { await sched.run(d); setSched(null); load(); }} />}
    </div>
  );
}

function ScheduleModal({ title, run, onClose }: { title: string; run: (date: string) => Promise<void>; onClose: () => void }) {
  const [date, setDate] = useState(addDays(todayRiyadh(), 1));
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <Modal open title={title} onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setErr(null);
          try { await run(date); } catch (e2) { setErr(errorText(e2)); setBusy(false); }
        }}
      >
        <Field label="التاريخ"><input className="input num" type="date" min={todayRiyadh()} value={date} onChange={(e) => setDate(e.target.value)} required /></Field>
        <p className="text-xs text-slate-500">تظهر المهمة لفريق التشغيل المسؤول عن مدينة الوحدة، وتراها الشركة في صفحة العقد.</p>
        <ErrorNote text={err} />
        <button className="btn-primary w-full" disabled={busy}>حفظ الموعد</button>
      </form>
    </Modal>
  );
}

function ServicePlans() {
  const plans = usePlansList();
  const [edit, setEdit] = useState<WithId<ServicePlan> | "new" | null>(null);
  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold">باقات الشركات</h2>
          <p className="text-sm text-slate-500">زيارات تنظيف شهرية لكل وحدة، وسعر إضافة الصيانة</p>
        </div>
        <button className="btn-primary" onClick={() => setEdit("new")}><Plus className="h-4 w-4" /> باقة</button>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {plans.map((p) => (
          <div key={p.id} className={`card ${p.active ? "" : "opacity-60"}`}>
            <div className="flex items-start justify-between">
              <div className="font-bold">{p.name}{!p.active && <Badge tone="bg-slate-100 text-slate-500">مخفية</Badge>}</div>
              <button className="btn-ghost px-2.5" onClick={() => setEdit(p)} aria-label="تعديل"><Pencil className="h-4 w-4" /></button>
            </div>
            <div className="num mt-3 text-2xl font-bold">{riyal(p.price)}<span className="text-xs font-normal text-slate-400"> / شهر للوحدة</span></div>
            <div className="mt-2 text-sm text-slate-600"><span className="num">{p.visitsPerMonth}</span> زيارات · الصيانة +<span className="num">{riyal(p.maintenancePrice)}</span></div>
          </div>
        ))}
        {plans.length === 0 && <Empty>لا باقات بعد. أضف باقة لتتمكن الشركات من الحجز.</Empty>}
      </div>
      {edit && <ServicePlanForm plan={edit === "new" ? null : edit} nextSort={plans.length} onClose={() => setEdit(null)} />}
    </section>
  );
}

function ServicePlanForm({ plan, nextSort, onClose }: { plan: WithId<ServicePlan> | null; nextSort: number; onClose: () => void }) {
  const [f, setF] = useState({
    name: plan?.name || "",
    visitsPerMonth: String(plan?.visitsPerMonth ?? 4),
    price: plan ? String(plan.price / 100) : "",
    maintenancePrice: plan ? String(plan.maintenancePrice / 100) : "",
    description: plan?.description || "",
    active: plan?.active ?? true,
  });
  const [err, setErr] = useState<string | null>(null);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    const data: ServicePlan = {
      name: f.name.trim(),
      visitsPerMonth: Math.max(1, Math.round(Number(f.visitsPerMonth))),
      price: toHalalas(f.price),
      maintenancePrice: toHalalas(f.maintenancePrice || 0),
      description: f.description.trim(),
      active: f.active,
      sort: plan?.sort ?? nextSort,
    };
    if (!data.price) return setErr("أدخل السعر الشهري");
    try {
      if (plan) await setDoc(doc(db, "servicePlans", plan.id), data);
      else await addDoc(collection(db, "servicePlans"), data);
      onClose();
    } catch (e2) { setErr(errorText(e2)); }
  }
  async function remove() {
    if (!plan || !confirm(`حذف ${plan.name}؟ العقود القائمة تبقى، لكن لا يمكن تجديدها حتى تنتقل لباقة أخرى.`)) return;
    await deleteDoc(doc(db, "servicePlans", plan.id)).catch((e) => setErr(errorText(e)));
    onClose();
  }
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <Modal open title={plan ? "تعديل باقة الشركات" : "باقة شركات جديدة"} onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        <Field label="الاسم"><input className="input" value={f.name} onChange={set("name")} required maxLength={60} placeholder="أسبوعية" /></Field>
        <div className="grid grid-cols-3 gap-3">
          <Field label="زيارات شهرياً"><input className="input num" type="number" min={1} max={60} value={f.visitsPerMonth} onChange={set("visitsPerMonth")} required /></Field>
          <Field label="السعر الشهري (ر.س)"><input className="input num" type="number" min={1} step="0.01" value={f.price} onChange={set("price")} required /></Field>
          <Field label="إضافة الصيانة"><input className="input num" type="number" min={0} step="0.01" value={f.maintenancePrice} onChange={set("maintenancePrice")} required /></Field>
        </div>
        <Field label="وصف قصير"><input className="input" value={f.description} onChange={set("description")} maxLength={140} placeholder="تنظيف شامل أسبوعياً للشقق حتى 3 غرف" /></Field>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-brand-600" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /> ظاهرة للشركات</label>
        <ErrorNote text={err} />
        <div className="flex justify-between">
          {plan ? <button type="button" className="btn-ghost text-red-600" onClick={remove}><Trash2 className="h-4 w-4" /> حذف</button> : <span />}
          <button className="btn-primary">حفظ</button>
        </div>
      </form>
    </Modal>
  );
}
