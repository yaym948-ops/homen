import { addDoc, collection, deleteDoc, doc, onSnapshot, orderBy, query, setDoc } from "firebase/firestore";
import { Pencil, Plus, Search, Settings2, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Badge, Empty, ErrorNote, Field, Modal, PageHeader, Stat } from "../components/ui";
import { riyal } from "../hosting/data";
import { call, db, errorText } from "../lib/firebase";
import {
  GRACE_DAYS,
  SUB_STATE_LABEL,
  addDays,
  periodPrice,
  subState,
  toHalalas,
  todayRiyadh,
  type Company,
  type CompanyPlan,
  type SubState,
} from "../lib/format";
import type { WithId } from "../lib/hooks";
import { STATE_TONE, unitsLabel, useCompanyPlans, useSubPricing } from "./Subscription";

/** System admin: subscription tiers, the yearly discount, and every company's subscription. */

type Row = Company & { id: string };

function useCompanies() {
  const [rows, setRows] = useState<Row[] | null>(null);
  useEffect(() => onSnapshot(query(collection(db, "companies"), orderBy("createdAt", "desc")), (s) => setRows(s.docs.map((d) => ({ ...(d.data() as Company), id: d.id })))), []);
  return rows;
}

export function AdminSubscriptions() {
  const rows = useCompanies();
  const plans = useCompanyPlans(true);
  const today = todayRiyadh();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<SubState | "all">("all");
  const [edit, setEdit] = useState<Row | null>(null);
  const counts = useMemo(() => {
    const c: Record<SubState, number> = { none: 0, trial: 0, active: 0, grace: 0, readonly: 0 };
    (rows || []).forEach((r) => c[subState(r.subscription, today)]++);
    return c;
  }, [rows, today]);
  const list = (rows || []).filter((r) => (filter === "all" || subState(r.subscription, today) === filter) && (!q || `${r.name} ${r.displayName}`.includes(q)));
  return (
    <div className="space-y-8">
      <PageHeader title="اشتراكات الشركات" subtitle="باقات homeN حسب عدد الوحدات. تجربة 14 يوماً للشركات الجديدة، ومهلة 7 أيام بعد الانتهاء ثم قراءة فقط." />
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Stat label="مشتركون" value={<span className="num">{rows ? counts.active : "…"}</span>} tone="text-saudi-500" />
        <Stat label="في التجربة" value={<span className="num">{rows ? counts.trial : "…"}</span>} tone="text-brand-600" />
        <Stat label="في المهلة" value={<span className="num">{rows ? counts.grace : "…"}</span>} tone="text-amber-600" />
        <Stat label="قراءة فقط" value={<span className="num">{rows ? counts.readonly : "…"}</span>} tone="text-red-500" />
      </div>
      <Plans plans={plans} />
      <section className="space-y-3">
        <h2 className="text-lg font-bold">الشركات</h2>
        <div className="card p-0">
          <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 px-4 py-3">
            <Search className="h-4 w-4 text-slate-400" />
            <input className="min-w-0 flex-1 bg-transparent text-sm outline-none" placeholder="بحث بالاسم" value={q} onChange={(e) => setQ(e.target.value)} />
            <select className="input w-auto py-1.5 text-sm" value={filter} onChange={(e) => setFilter(e.target.value as SubState | "all")}>
              <option value="all">كل الحالات</option>
              {(Object.keys(SUB_STATE_LABEL) as SubState[]).map((k) => <option key={k} value={k}>{SUB_STATE_LABEL[k]} ({counts[k]})</option>)}
            </select>
          </div>
          {rows && list.length === 0 ? <div className="p-6"><Empty>لا نتائج</Empty></div> : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead><tr><th className="th">الشركة</th><th className="th">الباقة</th><th className="th">الحالة</th><th className="th">حتى</th><th className="th">الوحدات</th><th className="th" /></tr></thead>
                <tbody>
                  {list.map((r) => {
                    const s = r.subscription;
                    const st = subState(s, today);
                    const over = s?.maxUnits != null && (r.unitCount ?? 0) > s.maxUnits;
                    return (
                      <tr key={r.id} className="border-t border-slate-100">
                        <td className="td font-semibold">{r.displayName || r.name}</td>
                        <td className="td text-slate-600">{s ? <>{s.planName}{s.period !== "trial" && <span className="text-xs text-slate-400"> · {s.period === "yearly" ? "سنوي" : "شهري"}</span>}{s.manual && <span className="text-xs text-slate-400"> · يدوي</span>}</> : "—"}</td>
                        <td className="td"><Badge tone={STATE_TONE[st]}>{SUB_STATE_LABEL[st]}</Badge></td>
                        <td className="td num text-slate-600">{s?.end || "—"}</td>
                        <td className={`td num ${over ? "font-bold text-red-600" : "text-slate-600"}`}>{r.unitCount ?? 0}{s?.maxUnits != null && ` / ${s.maxUnits}`}</td>
                        <td className="td text-left"><button className="btn-ghost px-2.5 text-xs" onClick={() => setEdit(r)}><Settings2 className="h-4 w-4" /> إدارة</button></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
      {edit && <ManageModal row={edit} plans={plans || []} onClose={() => setEdit(null)} />}
    </div>
  );
}

function Plans({ plans }: { plans: WithId<CompanyPlan>[] | null }) {
  const pricing = useSubPricing();
  const [edit, setEdit] = useState<WithId<CompanyPlan> | "new" | null>(null);
  const [free, setFree] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  async function addSuggested() {
    const tiers: CompanyPlan[] = [
      { name: "الأساسية", maxUnits: 50, monthlyPrice: 19900, active: true, sort: 0, description: "للمكاتب الصغيرة — حتى 50 وحدة" },
      { name: "المتقدمة", maxUnits: 200, monthlyPrice: 49900, active: true, sort: 1, description: "للشركات المتنامية — حتى 200 وحدة" },
      { name: "المؤسسات", maxUnits: null, monthlyPrice: 99900, active: true, sort: 2, description: "وحدات بلا حد" },
    ];
    for (const t of tiers) await addDoc(collection(db, "companyPlans"), t);
  }
  async function saveFree() {
    const n = Math.round(Number(free));
    if (!(n >= 0 && n <= 11)) return setErr("من 0 إلى 11 شهراً");
    try {
      await setDoc(doc(db, "platform", "pricing"), { yearlyFreeMonths: n });
      setFree(null);
      setErr(null);
    } catch (e) { setErr(errorText(e)); }
  }
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">الباقات</h2>
          <p className="text-sm text-slate-500">
            السنوي = الشهري × (12 − الأشهر المجانية). حالياً: <span className="num font-semibold">{pricing.yearlyFreeMonths}</span> {pricing.yearlyFreeMonths === 1 ? "شهر" : "أشهر"} مجاناً.{" "}
            {free === null && <button className="font-semibold text-brand-700 underline" onClick={() => setFree(String(pricing.yearlyFreeMonths))}>تعديل</button>}
          </p>
          {free !== null && (
            <div className="mt-2 flex items-center gap-2">
              <input className="input num w-24" type="number" min={0} max={11} value={free} onChange={(e) => setFree(e.target.value)} />
              <span className="text-sm text-slate-500">أشهر مجانية في السنوي</span>
              <button className="btn-primary py-1.5" onClick={saveFree}>حفظ</button>
              <button className="btn-ghost py-1.5" onClick={() => setFree(null)}>إلغاء</button>
            </div>
          )}
          <ErrorNote text={err} />
        </div>
        <button className="btn-primary" onClick={() => setEdit("new")}><Plus className="h-4 w-4" /> باقة</button>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {(plans || []).map((p) => (
          <div key={p.id} className={`card ${p.active ? "" : "opacity-60"}`}>
            <div className="flex items-start justify-between">
              <div className="font-bold">{p.name} {!p.active && <Badge tone="bg-slate-100 text-slate-500">مخفية</Badge>}</div>
              <button className="btn-ghost px-2.5" onClick={() => setEdit(p)} aria-label="تعديل"><Pencil className="h-4 w-4" /></button>
            </div>
            <div className="mt-1 text-sm text-slate-500">{unitsLabel(p.maxUnits)}</div>
            <div className="num mt-3 text-2xl font-bold">{riyal(p.monthlyPrice)}<span className="text-xs font-normal text-slate-400"> / شهر</span></div>
            <div className="mt-1 text-sm text-slate-500">سنوياً: <span className="num">{riyal(periodPrice(p, "yearly", pricing))}</span></div>
          </div>
        ))}
        {plans && plans.length === 0 && (
          <div className="sm:col-span-2 xl:col-span-3">
            <Empty>
              لا باقات بعد. أضف الباقات لتظهر للشركات وفي الصفحة الرئيسية.
              <button className="btn-primary mx-auto mt-4" onClick={() => addSuggested().catch((e) => setErr(errorText(e)))}>إضافة الباقات المقترحة (199 / 499 / 999 ر.س)</button>
            </Empty>
          </div>
        )}
      </div>
      {edit && <PlanForm plan={edit === "new" ? null : edit} nextSort={plans?.length || 0} onClose={() => setEdit(null)} />}
    </section>
  );
}

function PlanForm({ plan, nextSort, onClose }: { plan: WithId<CompanyPlan> | null; nextSort: number; onClose: () => void }) {
  const [f, setF] = useState({
    name: plan?.name || "",
    maxUnits: plan ? (plan.maxUnits == null ? "" : String(plan.maxUnits)) : "",
    monthlyPrice: plan ? String(plan.monthlyPrice / 100) : "",
    description: plan?.description || "",
    sort: String(plan?.sort ?? nextSort),
    active: plan?.active ?? true,
  });
  const [err, setErr] = useState<string | null>(null);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    const data: CompanyPlan = {
      name: f.name.trim(),
      maxUnits: f.maxUnits.trim() ? Math.max(1, Math.round(Number(f.maxUnits))) : null,
      monthlyPrice: toHalalas(f.monthlyPrice),
      description: f.description.trim(),
      active: f.active,
      sort: Math.round(Number(f.sort) || 0),
    };
    if (data.monthlyPrice < 100) return setErr("أدخل السعر الشهري");
    try {
      if (plan) await setDoc(doc(db, "companyPlans", plan.id), data);
      else await addDoc(collection(db, "companyPlans"), data);
      onClose();
    } catch (e2) { setErr(errorText(e2)); }
  }
  async function remove() {
    if (!plan || !confirm(`حذف ${plan.name}؟ الشركات المشتركة فيها تبقى حتى نهاية فترتها، ثم تختار باقة أخرى.`)) return;
    await deleteDoc(doc(db, "companyPlans", plan.id)).catch((e) => setErr(errorText(e)));
    onClose();
  }
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <Modal open title={plan ? "تعديل الباقة" : "باقة جديدة"} onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        <Field label="الاسم"><input className="input" value={f.name} onChange={set("name")} required maxLength={40} placeholder="الأساسية" /></Field>
        <div className="grid grid-cols-3 gap-3">
          <Field label="حد الوحدات" hint="فارغ = غير محدود"><input className="input num" type="number" min={1} value={f.maxUnits} onChange={set("maxUnits")} placeholder="∞" /></Field>
          <Field label="السعر الشهري (ر.س)"><input className="input num" type="number" min={1} step="0.01" value={f.monthlyPrice} onChange={set("monthlyPrice")} required /></Field>
          <Field label="الترتيب"><input className="input num" type="number" value={f.sort} onChange={set("sort")} /></Field>
        </div>
        <Field label="وصف قصير"><input className="input" value={f.description} onChange={set("description")} maxLength={80} placeholder="للمكاتب الصغيرة" /></Field>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-brand-600" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /> ظاهرة للشركات وفي الصفحة الرئيسية</label>
        <ErrorNote text={err} />
        <div className="flex justify-between">
          {plan ? <button type="button" className="btn-ghost text-red-600" onClick={remove}><Trash2 className="h-4 w-4" /> حذف</button> : <span />}
          <button className="btn-primary">حفظ</button>
        </div>
      </form>
    </Modal>
  );
}

function ManageModal({ row, plans, onClose }: { row: Row; plans: WithId<CompanyPlan>[]; onClose: () => void }) {
  const s = row.subscription;
  const today = todayRiyadh();
  const [f, setF] = useState({ planId: s?.planId || "", period: s?.period || "monthly", end: s?.end || addDays(today, 30) });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function run(data: Record<string, unknown>, ask?: string) {
    if (ask && !confirm(ask)) return;
    setBusy(true);
    setErr(null);
    try {
      await call("adminSetSubscription")({ companyId: row.id, ...data });
      onClose();
    } catch (e) { setErr(errorText(e)); } finally { setBusy(false); }
  }
  return (
    <Modal open title={`اشتراك ${row.displayName || row.name}`} onClose={onClose}>
      <div className="space-y-5">
        <div className="rounded-xl bg-sand-100 p-3 text-sm">
          {s ? <>{s.planName} · {SUB_STATE_LABEL[subState(s, today)]} · حتى <span className="num">{s.end}</span> · قراءة فقط من <span className="num">{addDays(s.end, GRACE_DAYS + 1)}</span></> : "بدون اشتراك (حساب قديم، غير مقيّد)"}
        </div>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); run({ action: "set", ...f, period: f.planId ? f.period : "trial" }); }}>
          <div className="text-sm font-semibold">تعيين يدوي (مثلاً بعد تحويل بنكي أو تمديد)</div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="الباقة">
              <select className="input" value={f.planId} onChange={(e) => setF({ ...f, planId: e.target.value })}>
                <option value="">— تجربة —</option>
                {plans.map((p) => <option key={p.id} value={p.id}>{p.name} ({unitsLabel(p.maxUnits)})</option>)}
              </select>
            </Field>
            <Field label="الفترة">
              <select className="input" value={f.planId ? f.period : "trial"} disabled={!f.planId} onChange={(e) => setF({ ...f, period: e.target.value as typeof f.period })}>
                {!f.planId && <option value="trial">تجربة</option>}
                <option value="monthly">شهري</option>
                <option value="yearly">سنوي</option>
              </select>
            </Field>
          </div>
          <Field label="ينتهي في"><input className="input num" type="date" value={f.end} onChange={(e) => setF({ ...f, end: e.target.value })} required /></Field>
          <button className="btn-primary w-full" disabled={busy}>حفظ</button>
        </form>
        <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-4">
          <button className="btn-ghost border border-slate-200" disabled={busy} onClick={() => run({ action: "trial" }, "بدء تجربة مجانية 14 يوماً من اليوم؟")}>تجربة 14 يوماً من اليوم</button>
          {s && <button className="btn-ghost text-red-600" disabled={busy} onClick={() => run({ action: "clear" }, "إزالة الاشتراك؟ تصبح الشركة غير مقيّدة كالحسابات القديمة.")}>إزالة الاشتراك</button>}
        </div>
        <ErrorNote text={err} />
      </div>
    </Modal>
  );
}
