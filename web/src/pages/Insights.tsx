import { orderBy, where } from "firebase/firestore";
import { AlertTriangle, ArrowDownRight, ArrowUpRight, Building2, CalendarRange, MessageCircleQuestion, Minus, CalendarClock, Clock, Download, Handshake, MapPin, Megaphone, Printer, TrendingUp, Users, Wallet, type LucideIcon } from "lucide-react";
import { PageHeader, Ring } from "../components/ui";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { BarList, ColumnChart, Hero, SERIES, SplitBar, riyals } from "../components/charts";
import { addDays, diffDays, todayRiyadh, type Contract, type Installment, type Property, type Unit } from "../lib/format";
import { useCompanyCollection } from "../lib/hooks";
import { useSession } from "../lib/session";
import { brokerStats, commissionSummary, daysText, staleDaysOf, type Lead, type Listing } from "../../../functions/src/core/broker";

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
const effective = (i: Installment) => i.extendedUntil || i.dueDate;

function Section({ title, subtitle, children, action, icon: Icon }: { title: string; subtitle?: string; children: React.ReactNode; action?: React.ReactNode; icon?: LucideIcon }) {
  return (
    <section className="card break-inside-avoid">
      <div className="mb-5 flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          {Icon && <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600 ring-1 ring-brand-100" aria-hidden="true"><Icon className="h-[18px] w-[18px]" strokeWidth={1.9} /></span>}
          <div className="min-w-0">
            <h2 className="text-[15px] font-bold">{title}</h2>
            {subtitle && <p className="mt-0.5 text-xs text-slate-400">{subtitle}</p>}
          </div>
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
  // The window also loads the previous period of the same length, for the change in collection rate.
  const prevFrom = lastMonths(today, period * 2)[0] + "-01";

  const { rows: properties } = useCompanyCollection<Property>("properties");
  const { rows: allUnits } = useCompanyCollection<Unit>("units");
  const { rows: allWindow } = useCompanyCollection<Installment>("installments", [where("dueDate", ">=", prevFrom), orderBy("dueDate")], [prevFrom]);
  const { rows: allOverdue } = useCompanyCollection<Installment>("installments", [where("status", "in", ["late", "warned", "execution"])]);
  const { rows: allContracts } = useCompanyCollection<Contract>("contracts", [where("status", "==", "active")]);

  // Property filter: everything is narrowed to the chosen property's units.
  const d = useMemo(() => {
    const units = propertyId === "all" ? allUnits : allUnits.filter((u) => u.propertyId === propertyId);
    const ids = new Set(units.map((u) => u.id));
    const keep = <T extends { unitId: string }>(rows: T[]) => (propertyId === "all" ? rows : rows.filter((r) => ids.has(r.unitId)));
    const w = keep(allWindow);
    return { units, window: w.filter((i) => i.dueDate >= from), prev: w.filter((i) => i.dueDate < from), overdue: keep(allOverdue), contracts: keep(allContracts) };
  }, [propertyId, allUnits, allWindow, allOverdue, allContracts, from]);

  // Collection figures
  const due = months.map((m) => d.window.filter((i) => i.dueDate.startsWith(m)).reduce((a, i) => a + i.amount, 0));
  const collected = months.map((m) => d.window.filter((i) => i.dueDate.startsWith(m) && i.status === "paid").reduce((a, i) => a + (i.paidAmount ?? i.amount), 0));
  const dueToDate = d.window.filter((i) => effective(i) <= today);
  const dueSum = dueToDate.reduce((a, i) => a + i.amount, 0);
  const paidSum = dueToDate.filter((i) => i.status === "paid").reduce((a, i) => a + (i.paidAmount ?? i.amount), 0);
  const rate = dueSum ? Math.round((paidSum / dueSum) * 100) : null;
  const prevDue = d.prev.reduce((a, i) => a + i.amount, 0);
  const prevRate = prevDue ? Math.round((d.prev.filter((i) => i.status === "paid").reduce((a, i) => a + (i.paidAmount ?? i.amount), 0) / prevDue) * 100) : null;
  const delta = rate !== null && prevRate !== null ? rate - prevRate : null;
  const overdueSum = d.overdue.reduce((a, i) => a + i.amount, 0);
  const long = d.units.filter((u) => u.mode !== "short");
  const occupancy = long.length ? Math.round((long.filter((u) => u.status === "rented").length / long.length) * 100) : null;
  const broker = useBrokerStats(months);
  const brokerRole = profile?.role === "admin" || profile?.role === "agent";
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
      ["الشهر", "المستحق (ر.س)", "المحصّل (ر.س)", "نسبة التحصيل %"],
      ...months.map((m, i) => [monthLabel(m), sarValue(due[i]), sarValue(collected[i]), due[i] ? Math.round((collected[i] / due[i]) * 100) : ""]),
      [],
      ["الدفعات المتأخرة"],
      ["المستأجر", "الوحدة", "تاريخ الاستحقاق", "أيام التأخير", "المبلغ (ر.س)"],
      ...d.overdue.map((i) => [i.tenantName || "", i.unitName || "", effective(i), diffDays(effective(i), today), sarValue(i.amount)]),
    ];
    if (brokerRole && broker.has) {
      const { s, c } = broker;
      lines.push(
        [],
        ["الوسيط العقاري", broker.admin ? "كل الوسطاء" : profile?.name || ""],
        ["عروض معروضة", s.active],
        ["منها بيع", s.activeByDeal.sale],
        ["منها إيجار", s.activeByDeal.rent],
        ["قيمة العروض المعروضة (ر.س)", sarValue(s.activeValue)],
        ["صفقات الفترة", s.deals],
        ["قيمة صفقات الفترة (ر.س)", sarValue(s.dealsValue)],
        ["متوسط أيام الإغلاق", s.avgDaysToClose ?? ""],
        ["سعي هذا الشهر (ر.س)", sarValue(c.month)],
        ["سعي هذه السنة (ر.س)", sarValue(c.year)],
        ["السعي المتوقع (ر.س)", sarValue(c.pipeline)],
        ["طلبات العملاء", Object.values(s.leads).reduce((a, b) => a + b, 0)],
        ["في مرحلة المعاينة", s.leads.viewing],
        ["في مرحلة التفاوض", s.leads.negotiating],
        ["تمت الصفقة", s.leads.closed],
        ["لم يكمل", s.leads.lost],
        ["بحاجة متابعة", s.followUp],
        [],
        ["الشهر", "صفقات مغلقة", "قيمتها (ر.س)"],
        ...months.map((m, i) => [monthLabel(m), s.dealsByMonth[i], sarValue(s.valueByMonth[i])]),
        [],
        ["الحي", "صفقات الفترة", "عروض معروضة"],
        ...s.topDistricts.map((t) => [t.district, t.deals, t.active]),
      );
    }
    const csv = "﻿" + lines.map((l) => l.map(esc).join(",")).join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    a.download = `homeN-insights-${today}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="لوحة المؤشرات"
        subtitle={<>{company?.displayName} · {propertyName} · آخر <span className="num">{period}</span> أشهر</>}
        actions={
        <div className="no-print flex flex-wrap items-center gap-2 !whitespace-normal">
          <div className="flex rounded-xl bg-white p-1 shadow-[0_1px_2px_rgba(10,31,31,0.04)] text-sm font-semibold ring-1 ring-slate-200">
            {PERIODS.map((p) => (
              <button key={p} onClick={() => setPeriod(p)} className={`rounded-lg px-3 py-1.5 transition ${period === p ? "bg-ink-900 text-white shadow-sm" : "text-slate-500 hover:text-ink-900"}`}>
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
        }
      />

      {finance && (
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-500 via-brand-600 to-brand-800 p-5 text-white shadow-[0_20px_40px_-24px_rgba(15,154,150,0.8)] sm:p-8" data-hero data-kpi-panel>
          <div className="najdi-light pointer-events-none absolute inset-0" aria-hidden="true" />
          <div className="relative grid gap-5 lg:grid-cols-[auto_1fr] lg:items-center lg:gap-8">
            <div className="flex items-center gap-4">
              <div className="relative">
                <Ring pct={rate ?? 0} className="h-24 w-24 sm:h-28 sm:w-28" track="rgba(255,255,255,0.2)" color="#fff" width={9} label={`نسبة التحصيل ${rate ?? 0}%`} />
                <span className="absolute inset-0 flex items-center justify-center text-2xl font-bold sm:text-[26px]"><span className="num">{rate === null ? "—" : `${rate}%`}</span></span>
              </div>
              <div>
                <div className="text-sm font-semibold">نسبة التحصيل</div>
                <div className="mt-1 max-w-[12rem] text-xs leading-relaxed text-white/70">مما استحق حتى اليوم خلال الفترة</div>
                {delta !== null && (
                  <div className="mt-2 inline-flex items-center gap-1 rounded-full bg-white/15 px-2 py-0.5 text-xs font-semibold ring-1 ring-white/20" data-rate-delta title={`الفترة السابقة: ${prevRate}%`}>
                    {delta > 0 ? <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" /> : delta < 0 ? <ArrowDownRight className="h-3.5 w-3.5 text-amber-200" aria-hidden="true" /> : <Minus className="h-3.5 w-3.5" aria-hidden="true" />}
                    {delta === 0 ? "مثل الفترة السابقة" : <><span className="num">{Math.abs(delta)}</span> {delta > 0 ? "نقطة أعلى" : "نقطة أقل"} من الفترة السابقة</>}
                  </div>
                )}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 2xl:grid-cols-4">
              {[
                { label: "المحصّل", value: riyals(paidSum), icon: Wallet },
                { label: "المتبقي", value: riyals(dueSum - paidSum), icon: Clock, warn: dueSum - paidSum > 0 },
                { label: "المتأخرات", value: riyals(overdueSum), icon: AlertTriangle, warn: overdueSum > 0, sub: `${d.overdue.length} دفعة` },
                { label: "الإشغال", value: occupancy === null ? "—" : `${occupancy}%`, icon: Building2, sub: `${d.contracts.length} عقد نشط` },
              ].map((k) => (
                <div key={k.label} className="min-w-0 rounded-2xl bg-white/10 p-3.5 ring-1 ring-white/15 backdrop-blur sm:p-4">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-white/75"><k.icon className="h-3.5 w-3.5" /> {k.label}</div>
                  <div className={`mt-1.5 text-[clamp(15px,5.2vw,20px)] font-bold leading-tight sm:text-2xl ${k.warn ? "text-amber-200" : "text-white"}`}><span className="num">{k.value}</span></div>
                  {k.sub && <div className="mt-0.5 text-xs text-white/65">{k.sub}</div>}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {finance && <Collection months={months} due={due} collected={collected} overdue={d.overdue} today={today} />}
      {finance && <Forecast window={d.window} today={today} />}
      {finance && propertyId === "all" && properties.length > 1 && <ByProperty properties={properties} units={allUnits} window={allWindow.filter((i) => i.dueDate >= from)} overdue={allOverdue} today={today} onPick={setPropertyId} />}
      {finance && <Occupancy units={d.units} contracts={d.contracts} today={today} />}
      {brokerRole && <BrokerInsights months={months} data={broker} />}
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
      <Section icon={TrendingUp} title="التحصيل الشهري" subtitle={`المستحق مقابل المحصّل لدفعات كل شهر، آخر ${months.length} أشهر`} action={<Link to="/payments" className="text-sm font-semibold text-brand-700">الدفعات ←</Link>}>
        <ColumnChart
          labels={months.map(monthName)}
          series={[{ name: "المستحق", values: due.map(sarValue) }, { name: "المحصّل", values: collected.map(sarValue) }]}
          format={sarText}
          height={220}
        />
      </Section>
      <Section icon={AlertTriangle} title="المتأخرات حسب المدة" subtitle="مبالغ الدفعات المتأخرة بحسب أيام التأخير">
        <BarList rows={buckets} format={sarText} color={SERIES[2]} />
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

/* ───────── Forecast ───────── */

/** Unpaid installments falling due from today over this month and the next two. */
function Forecast({ window, today }: { window: (Installment & { id: string })[]; today: string }) {
  const months = [0, 1, 2].map((k) => { const [y, m] = today.split("-").map(Number); return new Date(Date.UTC(y, m - 1 + k, 1)).toISOString().slice(0, 7); });
  const open = window.filter((i) => i.status !== "paid" && effective(i) >= today && months.some((m) => effective(i).startsWith(m)));
  const per = months.map((m) => open.filter((i) => effective(i).startsWith(m)));
  const sums = per.map((r) => r.reduce((a, i) => a + i.amount, 0));
  const total = sums.reduce((a, b) => a + b, 0);
  const next = [...open].sort((a, b) => effective(a).localeCompare(effective(b))).slice(0, 4);
  return (
    <Section icon={CalendarRange} title="التحصيل المتوقع" subtitle="الدفعات غير المسددة التي تستحق من اليوم حتى نهاية الشهرين القادمين" action={<Link to="/payments" className="text-sm font-semibold text-brand-700">الدفعات ←</Link>}>
      <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]" data-forecast>
        <div>
          <div className="mb-4 flex items-baseline gap-2"><span className="num text-3xl font-bold">{riyals(total)}</span><span className="text-sm text-slate-500">من <span className="num">{open.length}</span> دفعة</span></div>
          <div className="grid grid-cols-3 gap-3">
            {months.map((m, k) => {
              const max = Math.max(1, ...sums);
              return (
                <div key={m} className="rounded-2xl border border-slate-200/70 bg-slate-50/70 p-3" data-forecast-month>
                  <div className="text-xs font-semibold text-slate-500">{k === 0 ? "بقية " : ""}{monthName(m)}</div>
                  <div className="num mt-1 font-bold max-sm:text-sm">{riyals(sums[k])}</div>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-200/70"><div className="h-full rounded-full" style={{ width: `${(sums[k] / max) * 100}%`, background: SERIES[0] }} /></div>
                  <div className="mt-1 text-[11px] text-slate-400"><span className="num">{per[k].length}</span> دفعة</div>
                </div>
              );
            })}
          </div>
        </div>
        <div>
          <div className="mb-2 text-sm font-semibold text-slate-600">الأقرب استحقاقاً</div>
          <ul className="divide-y divide-slate-100 text-sm">
            {next.map((i) => (
              <li key={i.id} className="flex items-center justify-between gap-2 py-2">
                <span className="min-w-0 truncate">{i.tenantName} <span className="text-slate-400">· {i.unitName}</span></span>
                <span className="shrink-0 text-xs text-slate-500"><span className="num font-semibold text-slate-700">{riyals(i.amount)}</span> · <span className="num">{effective(i)}</span></span>
              </li>
            ))}
            {next.length === 0 && <li className="py-2 text-slate-400">لا دفعات مستحقة في هذه الفترة</li>}
          </ul>
        </div>
      </div>
    </Section>
  );
}

/* ───────── By property ───────── */

function ByProperty({ properties, units, window, overdue, today, onPick }: { properties: (Property & { id: string })[]; units: (Unit & { id: string })[]; window: Installment[]; overdue: Installment[]; today: string; onPick: (id: string) => void }) {
  const rows = properties.map((p) => {
    const us = units.filter((u) => u.propertyId === p.id);
    const ids = new Set(us.map((u) => u.id));
    const long = us.filter((u) => u.mode !== "short");
    const dueRows = window.filter((i) => ids.has(i.unitId) && effective(i) <= today);
    const due = dueRows.reduce((a, i) => a + i.amount, 0);
    const paid = dueRows.filter((i) => i.status === "paid").reduce((a, i) => a + (i.paidAmount ?? i.amount), 0);
    return {
      id: p.id, name: p.name, units: us.length,
      occ: long.length ? Math.round((long.filter((u) => u.status === "rented").length / long.length) * 100) : null,
      rate: due ? Math.round((paid / due) * 100) : null,
      late: overdue.filter((i) => ids.has(i.unitId)).reduce((a, i) => a + i.amount, 0),
    };
  }).sort((a, b) => b.late - a.late || (a.rate ?? 101) - (b.rate ?? 101));
  const bar = (v: number | null, warn: boolean) => (
    <span className="flex items-center gap-2">
      <span className="num w-10 shrink-0 font-semibold">{v === null ? "—" : `${v}%`}</span>
      <span className="h-1.5 w-full max-w-[7rem] overflow-hidden rounded-full bg-slate-100"><span className={`block h-full rounded-full ${warn ? "bg-amber-400" : "bg-brand-500"}`} style={{ width: `${v ?? 0}%` }} /></span>
    </span>
  );
  return (
    <Section icon={Building2} title="مقارنة العقارات" subtitle="التحصيل والإشغال والمتأخرات لكل عقار خلال الفترة — اضغط عقاراً لتصفية اللوحة عليه">
      <div className="-mx-5 -mb-5 overflow-x-auto sm:-mx-6 sm:-mb-6">
        <table className="stack w-full text-sm" data-by-property>
          <thead><tr><th className="th">العقار</th><th className="th">الوحدات</th><th className="th">نسبة التحصيل</th><th className="th">الإشغال</th><th className="th">المتأخرات</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="cursor-pointer border-t border-slate-100 transition hover:bg-slate-50" onClick={() => onPick(r.id)} data-property-row>
                <td className="td font-semibold"><button type="button" className="text-start hover:text-brand-700" onClick={(e) => { e.stopPropagation(); onPick(r.id); }}>{r.name}</button></td>
                <td className="td num" data-label="الوحدات">{r.units}</td>
                <td className="td" data-label="نسبة التحصيل">{bar(r.rate, r.rate !== null && r.rate < 80)}</td>
                <td className="td" data-label="الإشغال">{bar(r.occ, r.occ !== null && r.occ < 70)}</td>
                <td className={`td num font-semibold ${r.late ? "text-amber-700" : "text-slate-400"}`} data-label="المتأخرات">{riyals(r.late)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Section>
  );
}

/* ───────── Occupancy ───────── */

function Occupancy({ units, contracts, today }: { units: Unit[]; contracts: (Contract & { id: string })[]; today: string }) {
  const count = (s: Unit["status"]) => units.filter((u) => u.status === s).length;
  const ending = [30, 60, 90].map((n) => ({ n, c: contracts.filter((c) => c.endDate >= today && c.endDate <= addDays(today, n)).length }));
  const soonAll = contracts.filter((c) => c.endDate >= today && c.endDate <= addDays(today, 60)).sort((a, b) => a.endDate.localeCompare(b.endDate));
  const soon = soonAll.slice(0, 5);
  const asked = soonAll.filter((c) => c.renewalAskedAt || c.renewalAnswer);
  const ans = { yes: asked.filter((c) => c.renewalAnswer === "yes").length, no: asked.filter((c) => c.renewalAnswer === "no").length, pending: asked.filter((c) => !c.renewalAnswer).length };
  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_1fr]">
      <Section icon={Building2} title="الوحدات حسب الحالة" action={<Link to="/units" className="text-sm font-semibold text-brand-700">الوحدات ←</Link>}>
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
      <Section icon={CalendarClock} title="عقود تنتهي قريباً" subtitle="العقود النشطة التي ينتهي أجلها خلال الفترة" action={<Link to="/contracts" className="text-sm font-semibold text-brand-700">العقود ←</Link>}>
        <div className="mb-5 grid grid-cols-3 gap-3">
          {ending.map((e) => (
            <div key={e.n} className="rounded-xl border border-slate-200/70 bg-slate-50/70 p-3 text-center">
              <div className="num text-2xl font-bold">{e.c}</div>
              <div className="text-xs text-slate-500">خلال <span className="num">{e.n}</span> يوماً</div>
            </div>
          ))}
        </div>
        {asked.length > 0 && (
          <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 p-3 text-xs ring-1 ring-slate-200/70" data-renewal-summary>
            <span className="flex items-center gap-1 font-semibold text-slate-600"><MessageCircleQuestion className="h-3.5 w-3.5" aria-hidden="true" /> سؤال التجديد:</span>
            <Link to="/contracts?renewal=yes" className="rounded-full bg-saudi-50 px-2 py-0.5 font-semibold text-saudi-700">يرغب <span className="num">{ans.yes}</span></Link>
            <Link to="/contracts?renewal=no" className="rounded-full bg-rose-50 px-2 py-0.5 font-semibold text-rose-700">لا يرغب <span className="num">{ans.no}</span></Link>
            <Link to="/contracts?renewal=pending" className="rounded-full bg-white px-2 py-0.5 font-semibold text-slate-500 ring-1 ring-slate-200">لم يرد <span className="num">{ans.pending}</span></Link>
          </div>
        )}
        <ul className="divide-y divide-slate-100 text-sm">
          {soon.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-2 py-2">
              <Link to={`/contracts/${c.id}`} className="min-w-0 truncate font-semibold">{c.tenantName} <span className="font-normal text-slate-400">· {c.unitName}</span></Link>
              <span className="flex shrink-0 items-center gap-2">
                {c.renewalAnswer && <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${c.renewalAnswer === "yes" ? "bg-saudi-50 text-saudi-700" : "bg-rose-50 text-rose-700"}`}>{c.renewalAnswer === "yes" ? "يرغب بالتجديد" : "لا يرغب"}</span>}
                <span className="num text-xs text-slate-500">{c.endDate} · بعد {diffDays(today, c.endDate)} يوماً</span>
              </span>
            </li>
          ))}
          {soon.length === 0 && <li className="py-2 text-slate-400">لا عقود تنتهي خلال 60 يوماً</li>}
        </ul>
      </Section>
    </div>
  );
}


/* ───────── Broker ───────── */

/** Broker figures for the chosen window: everything for admins, own listings and leads for agents. */
function useBrokerStats(months: string[]) {
  const { user, profile, company } = useSession();
  const admin = profile?.role === "admin";
  const staleDays = staleDaysOf(company);
  const { rows: allListings } = useCompanyCollection<Listing>("listings");
  const { rows: allLeads } = useCompanyCollection<Lead>("leads");
  const mine = <T extends { createdBy: string }>(rows: T[]) => (admin ? rows : rows.filter((r) => r.createdBy === user?.uid));
  const listings = useMemo(() => mine(allListings), [allListings, admin, user?.uid]);
  const leads = useMemo(() => mine(allLeads), [allLeads, admin, user?.uid]);
  const key = months.join();
  return useMemo(() => {
    const now = Date.now();
    return { admin, has: listings.length > 0 || leads.length > 0, s: brokerStats(listings, leads, months, now, staleDays), c: commissionSummary(listings, now) };
  }, [listings, leads, key, admin, staleDays.sale, staleDays.rent]);
}
type BrokerData = ReturnType<typeof useBrokerStats>;

function BrokerInsights({ months, data: { admin, has, s, c } }: { months: string[]; data: BrokerData }) {
  if (!has) return null;
  const totalLeads = Object.values(s.leads).reduce((a, b) => a + b, 0);
  const kpis = [
    { label: "عروض معروضة", icon: Megaphone, value: s.active, sub: `${s.activeByDeal.sale} بيع · ${s.activeByDeal.rent} إيجار${s.stale ? ` · ${s.stale} قديمة` : ""}` },
    { label: "صفقات الفترة", icon: Handshake, value: s.deals, sub: riyals(s.dealsValue) },
    { label: "متوسط مدة الإغلاق", icon: Clock, value: s.avgDaysToClose === null ? "—" : daysText(s.avgDaysToClose), text: true, sub: "من الإضافة إلى الإغلاق" },
    { label: "سعي هذا الشهر", icon: Wallet, value: riyals(c.month), sub: `متوقع ${riyals(c.pipeline)}` },
  ];
  return (
    <div className="space-y-6" data-broker-insights>
      <div className="flex items-end justify-between gap-3 pt-2">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-400 to-brand-600 text-white shadow-[0_8px_18px_-8px_rgba(15,154,150,0.7)]" aria-hidden="true"><Megaphone className="h-5 w-5" strokeWidth={1.9} /></span>
          <div>
          <h2 className="text-lg font-bold">الوسيط العقاري</h2>
          <p className="mt-0.5 text-xs text-slate-400">{admin ? "كل وسطاء الشركة" : "عروضك وعملاؤك"} · آخر {months.length} أشهر</p>
          </div>
        </div>
        <Link to="/broker" className="no-print text-sm font-semibold text-brand-700">العروض ←</Link>
      </div>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {kpis.map((k) => (
          <div key={k.label} className="card relative max-sm:p-4" data-kpi={k.label}>
            <span className="absolute end-4 top-4 hidden h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-600 ring-1 ring-brand-100 sm:flex sm:end-5 sm:top-5" aria-hidden="true"><k.icon className="h-[18px] w-[18px]" strokeWidth={1.9} /></span>
            <div className="text-xs font-medium text-slate-500 sm:pe-10">{k.label}</div>
            <div className="mt-1.5 text-[clamp(16px,5.6vw,24px)] font-bold leading-tight sm:text-2xl">{k.text ? k.value : <span className="num">{k.value}</span>}</div>
            <div className="mt-1 truncate text-xs text-slate-400">{k.sub}</div>
          </div>
        ))}
      </div>
      <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <Section icon={Handshake} title="الصفقات المغلقة شهرياً" subtitle="عدد العروض التي بيعت أو أُجّرت في كل شهر">
          <ColumnChart labels={months.map(monthName)} series={[{ name: "الصفقات", values: s.dealsByMonth }]} format={(v) => String(v)} height={200} />
        </Section>
        <Section icon={Users} title="العملاء" subtitle="طلبات العملاء حسب الحالة" action={<Link to="/broker?tab=leads" className="text-sm font-semibold text-brand-700">العملاء ←</Link>}>
          <div className="mb-5 grid grid-cols-3 gap-3">
            <Hero label="كل الطلبات" value={totalLeads} />
            <Hero label="تمت الصفقة" value={s.leads.closed} tone="text-saudi-500" />
            <Hero label="بحاجة متابعة" value={s.followUp} tone={s.followUp ? "text-amber-700" : "text-ink-900"} />
          </div>
          <SplitBar
            parts={[
              { name: "جديد", value: s.leads.new, color: SERIES[0] },
              { name: "تم التواصل", value: s.leads.contacted, color: SERIES[2] },
              { name: "معاينة", value: s.leads.viewing, color: "#8B5CF6" },
              { name: "تفاوض", value: s.leads.negotiating, color: "#F97316" },
              { name: "تمت الصفقة", value: s.leads.closed, color: SERIES[1] },
              { name: "لم يكمل", value: s.leads.lost, color: "#94A3B8" },
            ]}
          />
          {s.followUp > 0 && (
            <Link to="/broker?tab=leads&show=follow" className="no-print mt-4 block text-sm font-semibold text-amber-700" data-follow-link>
              <span className="num">{s.followUp}</span> عميل لم تتواصل معه منذ أسبوع أو أكثر ←
            </Link>
          )}
        </Section>
      </div>
      {s.topDistricts.length > 0 && (
        <Section icon={MapPin} title="أنشط الأحياء" subtitle="الأحياء الأكثر صفقات في الفترة، ثم الأكثر عروضاً معروضة">
          <BarList rows={s.topDistricts.map((d) => ({ key: d.district, label: `${d.district} · ${d.active} معروض`, value: d.deals }))} format={(v) => `${v} صفقة`} color={SERIES[0]} />
        </Section>
      )}
    </div>
  );
}
