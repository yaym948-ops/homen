import { orderBy, where } from "firebase/firestore";
import { Link } from "react-router-dom";
import { BarList, ColumnChart, Hero, SERIES, SplitBar, riyals } from "../components/charts";
import { PageHeader } from "../components/ui";
import { addDays, diffDays, todayRiyadh, type CleaningTask, type Contract, type Installment, type ServiceOrder, type Unit } from "../lib/format";
import { useCompanyCollection } from "../lib/hooks";
import { useSession } from "../lib/session";

const MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
const sarValue = (h: number) => Math.round(h / 100);
const sarText = (v: number) => `${v.toLocaleString("en-US")} ر.س`;

/** Last `n` months as YYYY-MM, oldest first. */
function lastMonths(today: string, n: number): string[] {
  const [y, m] = today.split("-").map(Number);
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(Date.UTC(y, m - 1 - (n - 1 - i), 1));
    return d.toISOString().slice(0, 7);
  });
}
const monthName = (ym: string) => MONTHS[Number(ym.slice(5, 7)) - 1];
const riyadhMonth = (ms: number) => new Date(ms + 3 * 3_600_000).toISOString().slice(0, 7);

function Section({ title, subtitle, children, action }: { title: string; subtitle?: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <section className="card">
      <div className="mb-5 flex items-start justify-between gap-3">
        <div>
          <h2 className="font-bold">{title}</h2>
          {subtitle && <p className="mt-0.5 text-xs text-slate-400">{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Insights() {
  const { profile } = useSession();
  const finance = profile?.role !== "operations";
  return (
    <div className="space-y-6">
      <PageHeader title="لوحة المؤشرات" subtitle="صورة شاملة عن التحصيل والإشغال والتشغيل" />
      {finance && <Collection />}
      {finance && <Occupancy />}
      <Operations showRevenue={finance} />
    </div>
  );
}

/* ───────── Collection ───────── */

function Collection() {
  const today = todayRiyadh();
  const months = lastMonths(today, 6);
  const from = months[0] + "-01";
  const { rows: window } = useCompanyCollection<Installment>("installments", [where("dueDate", ">=", from), orderBy("dueDate")]);
  const { rows: overdue } = useCompanyCollection<Installment>("installments", [where("status", "in", ["late", "warned", "execution"])]);

  const effective = (i: Installment) => i.extendedUntil || i.dueDate;
  const due = months.map((m) => window.filter((i) => i.dueDate.startsWith(m)).reduce((a, i) => a + i.amount, 0));
  const collected = months.map((m) => window.filter((i) => i.dueDate.startsWith(m) && i.status === "paid").reduce((a, i) => a + (i.paidAmount ?? i.amount), 0));

  // Collection rate over everything due up to today in the window.
  const dueToDate = window.filter((i) => effective(i) <= today);
  const dueSum = dueToDate.reduce((a, i) => a + i.amount, 0);
  const paidSum = dueToDate.filter((i) => i.status === "paid").reduce((a, i) => a + (i.paidAmount ?? i.amount), 0);
  const rate = dueSum ? Math.round((paidSum / dueSum) * 100) : null;

  const buckets = [
    { key: "a", label: "1 – 7 أيام", min: 1, max: 7 },
    { key: "b", label: "8 – 30 يوماً", min: 8, max: 30 },
    { key: "c", label: "31 – 60 يوماً", min: 31, max: 60 },
    { key: "d", label: "أكثر من 60 يوماً", min: 61, max: Infinity },
  ].map((b) => ({
    key: b.key,
    label: b.label,
    value: overdue.filter((i) => { const d = diffDays(effective(i), today); return d >= b.min && d <= b.max; }).reduce((a, i) => a + i.amount, 0),
  }));
  const overdueSum = overdue.reduce((a, i) => a + i.amount, 0);

  return (
    <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
      <Section title="التحصيل الشهري" subtitle="المستحق مقابل المحصّل لدفعات كل شهر، آخر 6 أشهر" action={<Link to="/payments" className="text-sm font-semibold text-brand-700">الدفعات ←</Link>}>
        <div className="mb-6 grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-3">
          <div className="col-span-2 sm:col-span-1"><Hero label="نسبة التحصيل" value={rate === null ? "—" : `${rate}%`} tone={rate !== null && rate >= 90 ? "text-saudi-500" : "text-ink-900"} sub="مما استحق حتى اليوم" /></div>
          <Hero label="المحصّل" value={riyals(paidSum)} />
          <Hero label="المتبقي" value={riyals(dueSum - paidSum)} tone={dueSum - paidSum > 0 ? "text-amber-700" : "text-ink-900"} />
        </div>
        <ColumnChart
          labels={months.map(monthName)}
          series={[{ name: "المستحق", values: due.map(sarValue) }, { name: "المحصّل", values: collected.map(sarValue) }]}
          format={sarText}
        />
      </Section>
      <Section title="المتأخرات حسب المدة" subtitle="مبالغ الدفعات المتأخرة بحسب أيام التأخير">
        <div className="mb-6"><Hero label="إجمالي المتأخر" value={riyals(overdueSum)} tone={overdueSum ? "text-amber-700" : "text-ink-900"} sub={`${overdue.length} دفعة`} /></div>
        <BarList rows={buckets.map((b) => ({ ...b, value: sarValue(b.value) }))} format={sarText} color="#C9A227" />
      </Section>
    </div>
  );
}

/* ───────── Occupancy ───────── */

function Occupancy() {
  const today = todayRiyadh();
  const { rows: units } = useCompanyCollection<Unit>("units");
  const { rows: contracts } = useCompanyCollection<Contract>("contracts", [where("status", "==", "active")]);
  const count = (s: Unit["status"]) => units.filter((u) => u.status === s).length;
  const long = units.filter((u) => u.mode === "long");
  const rented = long.filter((u) => u.status === "rented").length;
  const rate = long.length ? Math.round((rented / long.length) * 100) : null;
  const ending = [30, 60, 90].map((d) => ({ d, n: contracts.filter((c) => c.endDate >= today && c.endDate <= addDays(today, d)).length }));
  const soon = contracts.filter((c) => c.endDate >= today && c.endDate <= addDays(today, 60)).sort((a, b) => a.endDate.localeCompare(b.endDate)).slice(0, 5);

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_1fr]">
      <Section title="الإشغال والوحدات" action={<Link to="/units" className="text-sm font-semibold text-brand-700">الوحدات ←</Link>}>
        <div className="mb-6 grid grid-cols-3 gap-4">
          <Hero label="نسبة الإشغال" value={rate === null ? "—" : `${rate}%`} tone="text-saudi-500" sub="الإيجار الطويل" />
          <Hero label="كل الوحدات" value={units.length} />
          <Hero label="إيجار قصير" value={units.length - long.length} />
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
            <div key={e.d} className="rounded-xl bg-sand-100 p-3 text-center">
              <div className="num text-2xl font-bold">{e.n}</div>
              <div className="text-xs text-slate-500">خلال <span className="num">{e.d}</span> يوماً</div>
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

function Operations({ showRevenue }: { showRevenue: boolean }) {
  const today = todayRiyadh();
  const months = lastMonths(today, 6);
  const since = addDays(today, -30);
  const { rows: tasks } = useCompanyCollection<CleaningTask>("tasks", [where("date", ">=", since), orderBy("date")]);
  const { rows: orders } = useCompanyCollection<ServiceOrder>("orders", [where("createdAt", ">=", Date.parse(months[0] + "-01T00:00:00+03:00")), orderBy("createdAt")]);
  const past = tasks.filter((t) => t.date <= today && t.status !== "cancelled");
  const done = past.filter((t) => t.status === "done").length;
  const late = past.filter((t) => t.date < today && (t.status === "pending" || t.status === "in_progress")).length;
  const upcoming = tasks.filter((t) => t.date > today && t.status !== "cancelled").length;
  const paidOrders = orders.filter((o) => ["paid", "scheduled", "done"].includes(o.status));
  const revenue = months.map((m) => paidOrders.filter((o) => riyadhMonth(o.paidAt || o.createdAt) === m).reduce((a, o) => a + o.amount, 0));
  const byService = Object.entries(paidOrders.reduce<Record<string, number>>((a, o) => ({ ...a, [o.serviceName]: (a[o.serviceName] || 0) + o.amount }), {}))
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);

  return (
    <div className={`grid gap-6 ${showRevenue ? "xl:grid-cols-[1fr_1.6fr]" : ""}`}>
      <Section title="التشغيل والتنظيف" subtitle="مهام آخر 30 يوماً" action={<Link to="/tasks" className="text-sm font-semibold text-brand-700">المهام ←</Link>}>
        <div className="grid grid-cols-3 gap-4">
          <Hero label="منجزة" value={done} tone="text-saudi-500" sub={past.length ? `${Math.round((done / past.length) * 100)}% من المستحقة` : undefined} />
          <Hero label="متأخرة" value={late} tone={late ? "text-amber-700" : "text-ink-900"} />
          <Hero label="قادمة" value={upcoming} />
        </div>
      </Section>
      {showRevenue && (
        <Section title="إيرادات الخدمات" subtitle="طلبات الخدمات المدفوعة عبر صفحة الخدمات، آخر 6 أشهر" action={<Link to="/services" className="text-sm font-semibold text-brand-700">الخدمات ←</Link>}>
          <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
            <ColumnChart labels={months.map(monthName)} series={[{ name: "الإيراد", values: revenue.map(sarValue) }]} format={sarText} height={160} />
            <div>
              <div className="mb-3 text-sm font-semibold text-slate-600">الأكثر طلباً</div>
              {byService.length ? (
                <BarList rows={byService.map(([name, v]) => ({ key: name, label: name, value: sarValue(v) }))} format={sarText} color={SERIES[1]} />
              ) : (
                <p className="text-sm text-slate-400">لا طلبات مدفوعة بعد</p>
              )}
            </div>
          </div>
        </Section>
      )}
    </div>
  );
}
