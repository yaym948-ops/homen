import { addDoc, collection, deleteDoc, doc, setDoc } from "firebase/firestore";
import { AlertTriangle, Pencil, Plus, Search, Settings2, Trash2, Users } from "lucide-react";
import { useMemo, useState } from "react";
import { ExportButton, QuickExtend, extendedEnd } from "../components/CompanyTools";
import { Badge, Empty, ErrorNote, Field, Modal, PageHeader, Ring } from "../components/ui";
import { riyal } from "../hosting/data";
import { call, db, errorText } from "../lib/firebase";
import {
  GRACE_DAYS,
  SUB_STATE_LABEL,
  addDays,
  daysLeft,
  periodPrice,
  subState,
  toHalalas,
  todayRiyadh,
  type CompanyPlan,
  type SubPricing,
  type SubState,
} from "../lib/format";
import type { WithId } from "../lib/hooks";
import { useCompanies, type CompanyRow } from "./Admin";
import { DaysAr, STATE_TONE, unitsLabel, useCompanyPlans, useSubPricing } from "./Subscription";

/** System admin: subscription tiers, the yearly discount, and every company's subscription. */

type Row = CompanyRow;
type Filter = SubState | "all" | "ending" | "over";

const monthlyValue = (r: Row, plans: Map<string, CompanyPlan>, pricing: SubPricing) => {
  const s = r.subscription;
  const p = s?.planId ? plans.get(s.planId) : undefined;
  if (!s || !p || s.period === "trial") return 0;
  return s.period === "yearly" ? Math.round(periodPrice(p, "yearly", pricing) / 12) : p.monthlyPrice;
};

export function AdminSubscriptions() {
  const rows = useCompanies();
  const plans = useCompanyPlans(true);
  const pricing = useSubPricing();
  const today = todayRiyadh();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [edit, setEdit] = useState<Row | null>(null);
  const all = rows || [];
  const st = (r: Row) => subState(r.subscription, today);
  const left = (r: Row) => (r.subscription ? daysLeft(r.subscription, today) : null);
  const ending = (r: Row) => (st(r) === "trial" || st(r) === "active") && (left(r) ?? 99) <= 7;
  const over = (r: Row) => r.subscription?.maxUnits != null && (r.unitCount ?? 0) > r.subscription.maxUnits;
  const match = (r: Row, f: Filter) => f === "all" || (f === "ending" ? ending(r) : f === "over" ? over(r) : st(r) === f);
  const count = (f: Filter) => all.filter((r) => match(r, f)).length;
  const planMap = useMemo(() => new Map((plans || []).map((p) => [p.id, p as CompanyPlan])), [plans]);
  const mrr = all.filter((r) => st(r) === "active").reduce((t, r) => t + monthlyValue(r, planMap, pricing), 0);
  const withSub = all.filter((r) => st(r) !== "none").length;
  const paidPct = withSub ? Math.round((count("active") / withSub) * 100) : 0;
  const term = q.trim();
  const list = all
    .filter((r) => match(r, filter) && (!term || `${r.name} ${r.displayName} ${r.phone || ""}`.includes(term)))
    .sort((a, b) => (filter === "all" ? 0 : (a.subscription?.end || "9").localeCompare(b.subscription?.end || "9")));
  const follow = all
    .filter((r) => ending(r) || st(r) === "grace" || st(r) === "readonly" || over(r))
    .sort((a, b) => (a.subscription?.end || "").localeCompare(b.subscription?.end || ""));
  const FILTERS: [Filter, string][] = [["all", "الكل"], ["active", "مشتركون"], ["trial", "في التجربة"], ["ending", "تنتهي خلال أسبوع"], ["grace", "في المهلة"], ["readonly", "قراءة فقط"], ["over", "تجاوزت الحد"], ["none", "بدون اشتراك"]];
  const tiles: [Filter, string, number, string][] = [
    ["active", "مشتركون", count("active"), mrr ? `${riyal(mrr)} شهرياً` : "لا مدفوعات بعد"],
    ["trial", "في التجربة", count("trial"), `${all.filter((r) => st(r) === "trial" && ending(r)).length} تنتهي خلال أسبوع`],
    ["grace", "في المهلة", count("grace"), `${GRACE_DAYS} أيام قبل القفل`],
    ["readonly", "قراءة فقط", count("readonly"), "بانتظار التجديد"],
  ];
  return (
    <div className="space-y-8">
      <PageHeader
        title="اشتراكات الشركات"
        subtitle="باقات homeN حسب عدد الوحدات. تجربة 14 يوماً للشركات الجديدة، ومهلة 7 أيام بعد الانتهاء ثم قراءة فقط."
        actions={<ExportButton rows={rows ? list : null} name="homen-subscriptions" />}
      />

      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-500 via-brand-600 to-brand-800 p-5 text-white shadow-[0_20px_40px_-24px_rgba(15,154,150,0.8)] sm:p-7" data-hero data-subs-hero>
        <div className="najdi-light pointer-events-none absolute inset-0 opacity-40" aria-hidden="true" />
        <div className="relative flex flex-wrap items-center justify-between gap-6">
          <div className="min-w-0">
            <div className="text-sm text-white/75">الإيراد الشهري المتكرر (تقديري)</div>
            <div className="num mt-1 text-4xl font-bold tracking-tight sm:text-5xl" data-mrr>{rows && plans ? riyal(mrr) : "…"}</div>
            <div className="mt-2 text-sm text-white/75">السنوي يُحسب بقسمة سعره على 12 · بالأسعار الحالية للباقات</div>
          </div>
          <div className="flex items-center gap-3">
            <div className="relative">
              <Ring pct={paidPct} className="h-20 w-20" track="rgba(255,255,255,.2)" color="#fff" width={9} label={`${paidPct}% مدفوعة`} />
              <span className="num absolute inset-0 flex items-center justify-center text-lg font-bold">{paidPct}%</span>
            </div>
            <div className="text-sm text-white/80">من الشركات المشتركة<br />دفعت اشتراكها</div>
          </div>
        </div>
        <div className="relative mt-6 grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4" data-subs-tiles>
          {tiles.map(([k, label, n, hint]) => (
            <button key={k} type="button" onClick={() => setFilter(k)} data-tile={k} className={`rounded-2xl bg-white/10 p-3 text-start ring-1 ring-white/15 backdrop-blur transition hover:bg-white/20 sm:p-4 ${filter === k ? "bg-white/25 ring-white/50" : ""}`}>
              <div className="text-xs text-white/75">{label}</div>
              <div className="num mt-1 text-2xl font-bold">{rows ? n : "…"}</div>
              <div className="mt-0.5 truncate text-[11px] text-white/70">{hint}</div>
            </button>
          ))}
        </div>
      </section>

      {follow.length > 0 && (
        <section className="card" data-subs-followup>
          <div className="mb-3 flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600 ring-1 ring-amber-100"><AlertTriangle className="h-[18px] w-[18px]" /></span>
            <div>
              <h2 className="font-bold">تحتاج متابعة</h2>
              <p className="text-xs text-slate-500">تنتهي خلال أسبوع، أو انتهت، أو تجاوزت حد وحدات باقتها</p>
            </div>
          </div>
          <ul className="divide-y divide-slate-100">
            {follow.slice(0, 8).map((r) => {
              const l = left(r);
              return (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5" data-follow-row>
                  <div className="min-w-0">
                    <div className="truncate font-semibold">{r.displayName || r.name}</div>
                    <div className="text-xs text-slate-500">
                      <Badge tone={STATE_TONE[st(r)]}>{SUB_STATE_LABEL[st(r)]}</Badge>{" "}
                      {r.subscription?.planName} · {l === null ? "" : l < 0 ? <>انتهى منذ <DaysAr n={-l} /></> : l === 0 ? "ينتهي اليوم" : <>باقٍ <DaysAr n={l} /></>}
                      {over(r) && <span className="ms-1 font-semibold text-red-600">· <span className="num">{r.unitCount}</span> وحدة من <span className="num">{r.subscription?.maxUnits}</span></span>}
                    </div>
                  </div>
                  <div className="flex items-center gap-1"><QuickExtend row={r} /><button className="btn-ghost px-2.5 py-1.5 text-xs" onClick={() => setEdit(r)}><Settings2 className="h-3.5 w-3.5" /> إدارة</button></div>
                </li>
              );
            })}
          </ul>
          {follow.length > 8 && <button className="mt-2 text-sm font-semibold text-brand-700" onClick={() => setFilter("ending")}>عرض الكل في الجدول</button>}
        </section>
      )}

      <Plans plans={plans} rows={all} today={today} />

      <section className="space-y-3">
        <h2 className="text-lg font-bold">الشركات</h2>
        <div className="flex flex-wrap items-center gap-3">
          <div className="chips flex rounded-xl bg-white p-1 text-sm font-semibold ring-1 ring-slate-200" data-sub-filters>
            {FILTERS.filter(([k]) => k === "all" || k === filter || count(k) > 0).map(([k, label]) => (
              <button key={k} data-sub-filter={k} onClick={() => setFilter(k)} className={`whitespace-nowrap rounded-lg px-3 py-1.5 transition ${filter === k ? "bg-ink-900 text-white" : "text-slate-500 hover:text-ink-900"}`}>
                {label} <span className="num">({rows ? count(k) : "…"})</span>
              </button>
            ))}
          </div>
          <div className="relative min-w-[14rem] flex-1 sm:max-w-sm">
            <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input className="input ps-9" type="search" placeholder="بحث بالاسم أو الرقم" value={q} onChange={(e) => setQ(e.target.value)} data-sub-search />
          </div>
        </div>
        {rows && list.length === 0 ? <Empty>لا نتائج</Empty> : (
          <div className="card overflow-hidden p-0">
            <table className="stack w-full" data-sub-table>
              <thead><tr><th className="th">الشركة</th><th className="th">الباقة</th><th className="th">الحالة</th><th className="th">حتى</th><th className="th">الوحدات</th><th className="th" /></tr></thead>
              <tbody>
                {list.map((r) => {
                  const s = r.subscription;
                  const l = left(r);
                  const max = s?.maxUnits;
                  const pct = max ? Math.min(100, Math.round(((r.unitCount ?? 0) / max) * 100)) : 0;
                  return (
                    <tr key={r.id} className="border-t border-slate-100 transition hover:bg-slate-50/70" data-sub-row>
                      <td className="td font-semibold">{r.displayName || r.name}{r.suspended && <span className="ms-1.5"><Badge tone="bg-slate-100 text-slate-500">موقوفة</Badge></span>}</td>
                      <td className="td text-slate-600" data-label="الباقة">{s ? <>{s.planName}{s.period !== "trial" && <span className="text-xs text-slate-400"> · {s.period === "yearly" ? "سنوي" : "شهري"}</span>}{s.manual && <span className="text-xs text-slate-400"> · يدوي</span>}</> : "—"}</td>
                      <td className="td" data-label="الحالة"><span className="whitespace-nowrap"><Badge tone={STATE_TONE[st(r)]}>{SUB_STATE_LABEL[st(r)]}</Badge></span></td>
                      <td className="td" data-label="حتى">
                        {s ? <div className="flex flex-col items-start"><span className="num text-slate-600">{s.end}</span><span className={`whitespace-nowrap text-[11px] ${l! < 0 ? "text-red-600" : l! <= 7 ? "text-amber-700" : "text-slate-400"}`}>{l! < 0 ? <>منذ <DaysAr n={-l!} /></> : l === 0 ? "اليوم" : <>باقٍ <DaysAr n={l!} /></>}</span></div> : "—"}
                      </td>
                      <td className="td" data-label="الوحدات">
                        <div className={`num ${over(r) ? "font-bold text-red-600" : "text-slate-600"}`}>{r.unitCount ?? 0}{max != null && <span className="text-xs text-slate-400"> / {max}</span>}</div>
                        {max != null && <div className="mt-1 h-1.5 w-20 overflow-hidden rounded-full bg-slate-100"><div className={`h-full rounded-full ${over(r) ? "bg-red-500" : pct >= 85 ? "bg-amber-500" : "bg-brand-500"}`} style={{ width: `${pct}%` }} /></div>}
                      </td>
                      <td className="td text-end"><div className="flex items-center justify-end gap-1"><QuickExtend row={r} /><button className="btn-ghost px-2.5 py-1.5 text-xs" onClick={() => setEdit(r)} data-sub-manage><Settings2 className="h-3.5 w-3.5" /> إدارة</button></div></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {edit && <ManageModal row={edit} plans={plans || []} onClose={() => setEdit(null)} />}
    </div>
  );
}

function Plans({ plans, rows, today }: { plans: WithId<CompanyPlan>[] | null; rows: Row[]; today: string }) {
  const subs = (id: string) => rows.filter((r) => r.subscription?.planId === id && subState(r.subscription, today) !== "none" && subState(r.subscription, today) !== "trial");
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
            <div className="mt-3 flex items-center gap-1.5 border-t border-slate-100 pt-3 text-sm text-slate-600" data-plan-count><Users className="h-4 w-4 text-brand-600" /> <span className="num font-semibold">{subs(p.id).length}</span> {subs(p.id).length === 1 ? "شركة مشتركة" : "شركات مشتركة"}</div>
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
          <div className="flex flex-wrap gap-2" data-end-presets>
            {[[30, "+30 يوماً"], [90, "+3 أشهر"], [365, "+سنة"]].map(([d, label]) => (
              <button key={d} type="button" className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600 hover:bg-brand-50 hover:text-brand-700" onClick={() => setF({ ...f, end: extendedEnd(s?.end || today, d as number, today) })}>{label}</button>
            ))}
          </div>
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
