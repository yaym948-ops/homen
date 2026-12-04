import { orderBy, where } from "firebase/firestore";
import { Download, Printer } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { BarList, ColumnChart, Hero, SERIES, SplitBar, riyals } from "../components/charts";
import { addDays, diffDays, todayRiyadh, type CleaningTask, type Contract, type Installment, type Property, type ServiceOrder, type Unit } from "../lib/format";
import { useCompanyCollection } from "../lib/hooks";
import { useSession } from "../lib/session";

const MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
const sarValue = (h: number) => Math.round(h / 100);
const sarText = (v: number) => `${v.toLocaleString("en-US")} ر.س`;

/** Last `n` months as YYYY-MM, oldest first. */
function lastMonths(today: string, n: number): string[] {
  const [y, m] = today.split("-").map(Number);
  return Array.from({ length: n }, (_, i) => new Date(Date.UTC(y, m - 1 - (n - 1 - i), 1)).toISOString().slice(0, 7));
}
const monthName = (ym: string) => MONTHS[Number(ym.slice(5, 7)) - 1];
const monthLabel = (ym: string) => `${monthName(ym)} ${ym.slice(0, 4)}`;
const riyadhMonth = (ms: number) => new Date(ms + 3 * 3_600_000).toISOString().slice(0, 7);
const effective = (i: Installment) => i.extendedUntil || i.dueDate;

function Section({ title, subtitle, children, action }: { title: string; subtitle?: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <section className="card break-inside-avoid">
      <div className="mb-5 flex items-start justify-between gap-3">
        <div>
          <h2 className="font-bold">{title}</h2>
          {subtitle && <p className="mt-0.5 text-xs text-slate-400">{subtitle}</p>}
        </div>
        <span className="no-print">{action}</span>
      </div>
      {children}
    </section>
  );
}

const PERIODS = [3, 6, 12] as const;

export function Insights() {
  const { profile, company } = useSession();
  const finance = profile?.role !== "operations";
  const today = todayRiyadh();
  const [period, setPeriod] = useState<(typeof PERIODS)[number]>(6);
  const [propertyId, setPropertyId] = useState("all");
  const months = lastMonths(today, period);
  const from = months[0] + "-01";

  const { rows: properties } = useCompanyCollection<Property>("properties");
  const { rows: allUnits } = useCompanyCollection<Unit>("units");
  const { rows: allWindow } = useCompanyCollection<Installment>("installments", [where("dueDate", ">=", from), orderBy("dueDate")], [from]);
  const { rows: allOverdue } = useCompanyCollection<Installment>("installments", [where("status", "in", ["late", "warned", "execution"])]);
  const { rows: allContracts } = useCompanyCollection<Contract>("contracts", [where("status", "==", "active")]);
  const { rows: allTasks } = useCompanyCollection<CleaningTask>("tasks", [where("date", ">=", addDays(today, -30)), orderBy("date")]);
  const { rows: allOrders } = useCompanyCollection<ServiceOrder>("orders", [where("createdAt", ">=", Date.parse(from + "T00:00:00+03:00")), orderBy("createdAt")], [from]);

  // Property filter: everything is narrowed to the chosen property's units.
  const d = useMemo(() => {
    const units = propertyId === "all" ? allUnits : allUnits.filter((u) => u.propertyId === propertyId);
    const ids = new Set(units.map((u) => u.id));
    const keep = <T extends { unitId: string }>(rows: T[]) => (propertyId === "all" ? rows : rows.filter((r) => ids.has(r.unitId)));
    return { units, window: keep(allWindow), overdue: keep(allOverdue), contracts: keep(allContracts), tasks: keep(allTasks), orders: keep(allOrders) };
  }, [propertyId, allUnits, allWindow, allOverdue, allContracts, allTasks, allOrders]);

  // Collection figures
  const due = months.map((m) => d.window.filter((i) => i.dueDate.startsWith(m)).reduce((a, i) => a + i.amount, 0));
  const collected = months.map((m) => d.window.filter((i) => i.dueDate.startsWith(m) && i.status === "paid").reduce((a, i) => a + (i.paidAmount ?? i.amount), 0));
  const dueToDate = d.window.filter((i) => effective(i) <= today);
  const dueSum = dueToDate.reduce((a, i) => a + i.amount, 0);
  const paidSum = dueToDate.filter((i) => i.status === "paid").reduce((a, i) => a + (i.paidAmount ?? i.amount), 0);
  const rate = dueSum ? Math.round((paidSum / dueSum) * 100) : null;
  const overdueSum = d.overdue.reduce((a, i) => a + i.amount, 0);
  const long = d.units.filter((u) => u.mode !== "short");
  const occupancy = long.length ? Math.round((long.filter((u) => u.status === "rented").length / long.length) * 100) : null;
  const paidOrders = d.orders.filter((o) => ["paid", "scheduled", "done"].includes(o.status));
  const revenue = months.map((m) => paidOrders.filter((o) => riyadhMonth(o.paidAt || o.createdAt) === m).reduce((a, o) => a + o.amount, 0));
  const propertyName = propertyId === "all" ? "كل العقارات" : properties.find((p) => p.id === propertyId)?.name || "";

  function exportCsv() {
    const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const lines: (string | number)[][] = [
      ["homeN — لوحة المؤشرات", company?.displayName || ""],
      ["العقار", propertyName],
      ["الفترة", `${monthLabel(months[0])} – ${monthLabel(months.at(-1)!)}`],
      ["تاريخ التصدير", today],
      [],
      ["المؤشر", "القيمة"],
      ["نسبة التحصيل %", rate ?? ""],
      ["المحصّل (ر.س)", sarValue(paidSum)],
      ["المتبقي (ر.س)", sarValue(dueSum - paidSum)],
      ["إجمالي المتأخر (ر.س)", sarValue(overdueSum)],
      ["دفعات متأخرة", d.overdue.length],
      ["نسبة الإشغال %", occupancy ?? ""],
      ["الوحدات", d.units.length],
      ["عقود نشطة", d.contracts.length],
      [],
      ["الشهر", "المستحق (ر.س)", "المحصّل (ر.س)", "نسبة التحصيل %", "إيراد الخدمات (ر.س)"],
      ...months.map((m, i) => [monthLabel(m), sarValue(due[i]), sarValue(collected[i]), due[i] ? Math.round((collected[i] / due[i]) * 100) : "", sarValue(revenue[i])]),
      [],
      ["الدفعات المتأخرة"],
      ["المستأجر", "الوحدة", "تاريخ الاستحقاق", "أيام التأخير", "المبلغ (ر.س)"],
      ...d.overdue.map((i) => [i.tenantName || "", i.unitName || "", effective(i), diffDays(effective(i), today), sarValue(i.amount)]),
    ];
    const csv = "﻿" + lines.map((l) => l.map(esc).join(",")).join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    a.download = `homeN-insights-${today}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">لوحة المؤشرات</h1>
          <p className="mt-1 text-sm text-slate-500">{company?.displayName} · {propertyName} · آخر {period} أشهر</p>
        </div>
        <div className="no-print flex flex-wrap items-center gap-2">
          <div className="flex rounded-xl bg-white p-1 text-sm font-semibold ring-1 ring-slate-200">
            {PERIODS.map((p) => (
              <button key={p} onClick={() => setPeriod(p)} className={`rounded-lg px-3 py-1.5 ${period === p ? "bg-ink-900 text-white" : "text-slate-500 hover:text-ink-900"}`}>
                <span className="num">{p}</span> أشهر
              </button>
            ))}
          </div>
          <select className="input w-auto py-2 text-sm" value={propertyId} onChange={(e) => setPropertyId(e.target.value)} aria-label="العقار">
            <option value="all">كل العقارات</option>
            {properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          {finance && <button className="btn-ghost" onClick={exportCsv}><Download className="h-4 w-4" /> Excel</button>}
          <button className="btn-ghost" onClick={() => window.print()}><Printer className="h-4 w-4" /> PDF</button>
        </div>
      </div>

      {finance && (
        <div className="najdi relative overflow-hidden rounded-3xl bg-ink-900 p-6 text-white shadow-soft sm:p-8 print:bg-ink-900">
          <div className="relative grid grid-cols-2 gap-6 lg:grid-cols-[1.3fr_repeat(4,1fr)]">
            <div className="col-span-2 lg:col-span-1">
              <div className="text-xs font-medium text-slate-400">نسبة التحصيل</div>
              <div className="mt-1 text-5xl font-bold text-brand-300"><span className="num">{rate === null ? "—" : `${rate}%`}</span></div>
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-brand-400" style={{ width: `${rate ?? 0}%` }} /></div>
              <div className="mt-1.5 text-xs text-slate-400">مما استحق حتى اليوم خلال الفترة</div>
            </div>
            {[
              { label: "المحصّل", value: riyals(paidSum), tone: "text-white" },
              { label: "المتبقي", value: riyals(dueSum - paidSum), tone: dueSum - paidSum > 0 ? "text-amber-300" : "text-white" },
              { label: "المتأخرات", value: riyals(overdueSum), tone: overdueSum ? "text-amber-300" : "text-white", sub: `${d.overdue.length} دفعة` },
              { label: "الإشغال", value: occupancy === null ? "—" : `${occupancy}%`, tone: "text-saudi-300", sub: `${d.contracts.length} عقد نشط` },
            ].map((k) => (
              <div key={k.label} className="min-w-0 lg:border-s lg:border-white/10 lg:ps-6">
                <div className="text-xs font-medium text-slate-400">{k.label}</div>
                <div className={`mt-1.5 truncate text-2xl font-bold ${k.tone}`}><span className="num">{k.value}</span></div>
                {k.sub && <div className="mt-1 text-xs text-slate-400">{k.sub}</div>}
              </div>
            ))}
          </div>
        </div>
      )}

      {finance && <Collection months={months} due={due} collected={collected} overdue={d.overdue} today={today} />}
      {finance && <Occupancy units={d.units} contracts={d.contracts} today={today} />}
      <Operations tasks={d.tasks} months={months} revenue={revenue} paidOrders={paidOrders} today={today} showRevenue={finance} />
    </div>
  );
}

/* ───────── Collection ───────── */

function Collection({ months, due, collected, overdue, today }: { months: string[]; due: number[]; collected: number[]; overdue: (Installment & { id: string })[]; today: string }) {
  const buckets = [
    { key: "a", label: "1 – 7 أيام", min: 1, max: 7 },
    { key: "b", label: "8 – 30 يوماً", min: 8, max: 30 },
    { key: "c", label: "31 – 60 يوماً", min: 31, max: 60 },
    { key: "d", label: "أكثر من 60 يوماً", min: 61, max: Infinity },
  ].map((b) => ({
    key: b.key,
    label: b.label,
    value: sarValue(overdue.filter((i) => { const x = diffDays(effective(i), today); return x >= b.min && x <= b.max; }).reduce((a, i) => a + i.amount, 0)),
  }));
  const top = [...overdue].sort((a, b) => b.amount - a.amount).slice(0, 5);
  return (
    <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
      <Section title="التحصيل الشهري" subtitle={`المستحق مقابل المحصّل لدفعات كل شهر، آخر ${months.length} أشهر`} action={<Link to="/payments" className="text-sm font-semibold text-brand-700">الدفعات ←</Link>}>
        <ColumnChart
          labels={months.map(monthName)}
          series={[{ name: "المستحق", values: due.map(sarValue) }, { name: "المحصّل", values: collected.map(sarValue) }]}
          format={sarText}
          height={220}
        />
      </Section>
      <Section title="المتأخرات حسب المدة" subtitle="مبالغ الدفعات المتأخرة بحسب أيام التأخير">
        <BarList rows={buckets} format={sarText} color="#C9A227" />
        {top.length > 0 && (
          <>
            <div className="mb-2 mt-6 text-sm font-semibold text-slate-600">الأعلى مبلغاً</div>
            <ul className="divide-y divide-slate-100 text-sm">
              {top.map((i) => (
                <li key={i.id} className="flex items-center justify-between py-2">
                  <span className="min-w-0 truncate">{i.tenantName} <span className="text-slate-400">· {i.unitName}</span></span>
                  <span className="num shrink-0 text-xs text-amber-700">{riyals(i.amount)} · {diffDays(effective(i), today)} يوماً</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </Section>
    </div>
  );
}

/* ───────── Occupancy ───────── */

function Occupancy({ units, contracts, today }: { units: Unit[]; contracts: (Contract & { id: string })[]; today: string }) {
  const count = (s: Unit["status"]) => units.filter((u) => u.status === s).length;
  const ending = [30, 60, 90].map((n) => ({ n, c: contracts.filter((c) => c.endDate >= today && c.endDate <= addDays(today, n)).length }));
  const soon = contracts.filter((c) => c.endDate >= today && c.endDate <= addDays(today, 60)).sort((a, b) => a.endDate.localeCompare(b.endDate)).slice(0, 5);
  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_1fr]">
      <Section title="الوحدات حسب الحالة" action={<Link to="/units" className="text-sm font-semibold text-brand-700">الوحدات ←</Link>}>
        <div className="mb-6 grid grid-cols-3 gap-4">
          <Hero label="كل الوحدات" value={units.length} />
          <Hero label="مؤجرة" value={count("rented")} tone="text-saudi-500" />
          <Hero label="شاغرة" value={count("vacant")} tone={count("vacant") ? "text-amber-700" : "text-ink-900"} />
        </div>
        <SplitBar
          parts={[
            { name: "مؤجرة", value: count("rented"), color: SERIES[1] },
            { name: "شاغرة", value: count("vacant"), color: SERIES[0] },
            { name: "صيانة أو تنظيف", value: count("maintenance") + count("cleaning"), color: SERIES[2] },
          ]}
        />
      </Section>
      <Section title="عقود تنتهي قريباً" subtitle="العقود النشطة التي ينتهي أجلها خلال الفترة" action={<Link to="/contracts" className="text-sm font-semibold text-brand-700">العقود ←</Link>}>
        <div className="mb-5 grid grid-cols-3 gap-3">
          {ending.map((e) => (
            <div key={e.n} className="rounded-xl bg-sand-100 p-3 text-center">
              <div className="num text-2xl font-bold">{e.c}</div>
              <div className="text-xs text-slate-500">خلال <span className="num">{e.n}</span> يوماً</div>
            </div>
          ))}
        </div>
        <ul className="divide-y divide-slate-100 text-sm">
          {soon.map((c) => (
            <li key={c.id} className="flex items-center justify-between py-2">
              <Link to={`/contracts/${c.id}`} className="font-semibold">{c.tenantName} <span className="font-normal text-slate-400">· {c.unitName}</span></Link>
              <span className="num text-xs text-slate-500">{c.endDate} · بعد {diffDays(today, c.endDate)} يوماً</span>
            </li>
          ))}
          {soon.length === 0 && <li className="py-2 text-slate-400">لا عقود تنتهي خلال 60 يوماً</li>}
        </ul>
      </Section>
    </div>
  );
}

/* ───────── Operations & services ───────── */

function Operations({ tasks, months, revenue, paidOrders, today, showRevenue }: { tasks: CleaningTask[]; months: string[]; revenue: number[]; paidOrders: ServiceOrder[]; today: string; showRevenue: boolean }) {
  const past = tasks.filter((t) => t.date <= today && t.status !== "cancelled");
  const done = past.filter((t) => t.status === "done").length;
  const late = past.filter((t) => t.date < today && (t.status === "pending" || t.status === "in_progress")).length;
  const upcoming = tasks.filter((t) => t.date > today && t.status !== "cancelled").length;
  const byService = Object.entries(paidOrders.reduce<Record<string, number>>((a, o) => ({ ...a, [o.serviceName]: (a[o.serviceName] || 0) + o.amount }), {}))
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);
  return (
    <div className={`grid gap-6 ${showRevenue ? "xl:grid-cols-[1fr_1.6fr]" : ""}`}>
      <Section title="التشغيل والصيانة" subtitle="مهام آخر 30 يوماً" action={<Link to="/tasks" className="text-sm font-semibold text-brand-700">المهام ←</Link>}>
        <div className="grid grid-cols-3 gap-4">
          <Hero label="منجزة" value={done} tone="text-saudi-500" sub={past.length ? `${Math.round((done / past.length) * 100)}% من المستحقة` : undefined} />
          <Hero label="متأخرة" value={late} tone={late ? "text-amber-700" : "text-ink-900"} />
          <Hero label="قادمة" value={upcoming} />
        </div>
      </Section>
      {showRevenue && (
        <Section title="إيرادات الخدمات" subtitle={`طلبات الخدمات المدفوعة، آخر ${months.length} أشهر`} action={<Link to="/services" className="text-sm font-semibold text-brand-700">الخدمات ←</Link>}>
          <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
            <ColumnChart labels={months.map(monthName)} series={[{ name: "الإيراد", values: revenue.map(sarValue) }]} format={sarText} height={160} />
            <div>
              <div className="mb-3 text-sm font-semibold text-slate-600">الأكثر طلباً</div>
              {byService.length ? <BarList rows={byService.map(([name, v]) => ({ key: name, label: name, value: sarValue(v) }))} format={sarText} color={SERIES[1]} /> : <p className="text-sm text-slate-400">لا طلبات مدفوعة بعد</p>}
            </div>
          </div>
        </Section>
      )}
    </div>
  );
}
