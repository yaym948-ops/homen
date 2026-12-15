import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronDown, Download, Hourglass } from "lucide-react";
import { Empty, Money } from "../components/ui";
import { INSTALLMENT_STATUS, type Installment, type OwnerAccount, type Property, type Unit } from "../lib/format";
import { useCompanyCollection, type WithId } from "../lib/hooks";
import { useSession } from "../lib/session";
import { AGING_BUCKETS, ageInstallments, agingTotals, groupAging, type AgedItem, type AgingBucketKey, type AgingGroup } from "../../../functions/src/core/aging";

/** Amber for fresh arrears, deepening to red as the debt ages. */
const TONE: Record<AgingBucketKey, { bar: string; dot: string; text: string; soft: string }> = {
  b30: { bar: "bg-amber-300", dot: "bg-amber-300", text: "text-amber-700", soft: "bg-amber-50 ring-amber-100" },
  b60: { bar: "bg-orange-400", dot: "bg-orange-400", text: "text-orange-700", soft: "bg-orange-50 ring-orange-100" },
  b90: { bar: "bg-red-500", dot: "bg-red-500", text: "text-red-600", soft: "bg-red-50 ring-red-100" },
  b90p: { bar: "bg-red-800", dot: "bg-red-800", text: "text-red-800", soft: "bg-red-100/70 ring-red-200" },
};

type By = "property" | "owner" | "tenant";
const BY: { key: By; label: string }[] = [
  { key: "property", label: "العقار" },
  { key: "owner", label: "المالك" },
  { key: "tenant", label: "المستأجر" },
];

const daysText = (d: number) => (d === 1 ? "يوم" : d === 2 ? "يومان" : d <= 10 ? "أيام" : "يوماً");

/** Overdue rent split by how long it has been late, grouped by property, owner or tenant. */
export function AgingReport({ unpaid, today }: { unpaid: WithId<Installment>[]; today: string }) {
  const { company } = useSession();
  const { rows: units } = useCompanyCollection<Unit>("units");
  const { rows: properties } = useCompanyCollection<Property>("properties");
  const { rows: owners } = useCompanyCollection<OwnerAccount>("owners");
  const [by, setBy] = useState<By>("property");
  const [bucket, setBucket] = useState<AgingBucketKey | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  const aged = useMemo(() => ageInstallments(unpaid, today), [unpaid, today]);
  const totals = useMemo(() => agingTotals(aged), [aged]);
  const shown = bucket ? aged.filter((a) => a.bucket === bucket) : aged;

  const keyOf = useMemo(() => {
    const unit = new Map(units.map((u) => [u.id, u]));
    const prop = new Map(properties.map((p) => [p.id, p]));
    const owner = new Map(owners.map((o) => [o.id, o]));
    const propOf = (i: Installment) => prop.get(unit.get(i.unitId)?.propertyId || "");
    return (i: WithId<Installment>) => {
      if (by === "tenant") return { key: i.tenantPhone || i.tenantName, label: i.tenantName };
      const p = propOf(i);
      if (by === "property") return p ? { key: p.id, label: p.name } : { key: "-", label: "عقار غير محدد" };
      const o = p?.ownerId ? owner.get(p.ownerId) : undefined;
      return o ? { key: o.id, label: o.name } : { key: "-", label: "بدون مالك مسجّل" };
    };
  }, [by, units, properties, owners]);
  const groups = useMemo(() => groupAging(shown, keyOf), [shown, keyOf]);

  function exportCsv() {
    const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const sar = (h: number) => (h / 100).toFixed(2);
    const head = BY.find((b) => b.key === by)!.label;
    const lines: (string | number)[][] = [
      ["homeN — أعمار المتأخرات", company?.displayName || "", today],
      [],
      [head, ...AGING_BUCKETS.map((b) => `${b.label} (ر.س)`), "الإجمالي (ر.س)", "عدد الدفعات", "أقدم تأخير (يوم)"],
      ...groups.map((g) => [g.label, ...AGING_BUCKETS.map((b) => sar(g.amount[b.key])), sar(g.total), g.items, g.oldestDays]),
      ["الإجمالي", ...AGING_BUCKETS.map((b) => sar(agingTotals(shown).amount[b.key])), sar(agingTotals(shown).total), shown.length, agingTotals(shown).oldestDays],
      [],
      ["المستأجر", "الجوال", "الوحدة", "الدفعة", "تاريخ الاستحقاق", "أيام التأخير", "الفئة", "المتبقي (ر.س)"],
      ...shown.map((a) => [a.item.tenantName, a.item.tenantPhone, a.item.unitName, `${a.item.seq}/${a.item.count}`, a.item.extendedUntil || a.item.dueDate, a.days, AGING_BUCKETS.find((b) => b.key === a.bucket)!.label, sar(a.owed)]),
    ];
    const csv = "﻿" + lines.map((l) => l.map(esc).join(",")).join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    a.download = `homeN-aging-${today}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  if (!aged.length) return <Empty>لا متأخرات — كل الدفعات المستحقة مُحصّلة في وقتها.</Empty>;

  return (
    <div className="space-y-5" data-aging>
      <section className="overflow-hidden rounded-[26px] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_18px_40px_-28px_rgba(15,23,42,0.35)] ring-1 ring-slate-200/70">
        <div className="flex flex-wrap items-start justify-between gap-4 p-5 sm:p-6">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[13px] font-semibold text-slate-500"><Hourglass className="h-4 w-4 text-red-500" aria-hidden="true" /> إجمالي المتأخرات</div>
            <div className="mt-1.5 text-[clamp(26px,7vw,34px)] font-bold leading-none tracking-tight text-ink-900" data-aging-total><Money h={totals.total} /></div>
            <div className="mt-2 text-sm text-slate-500">
              <span className="num">{totals.items}</span> دفعة · أقدمها متأخرة <span className="num font-semibold text-red-700">{totals.oldestDays}</span> {daysText(totals.oldestDays)}
            </div>
          </div>
          <button type="button" className="btn-ghost text-sm" onClick={exportCsv} data-aging-csv><Download className="h-4 w-4" /> تصدير CSV</button>
        </div>
        <div className="px-5 sm:px-6">
          <div className="flex h-3 gap-0.5 overflow-hidden rounded-full bg-slate-100" role="img" aria-label="توزيع المتأخرات حسب مدة التأخير">
            {AGING_BUCKETS.filter((b) => totals.amount[b.key] > 0).map((b) => (
              <span key={b.key} className={`h-full ${TONE[b.key].bar} ${bucket && bucket !== b.key ? "opacity-30" : ""} transition-opacity`} style={{ width: `${(totals.amount[b.key] / totals.total) * 100}%` }} />
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 p-5 pt-4 sm:grid-cols-4 sm:p-6 sm:pt-4">
          {AGING_BUCKETS.map((b) => {
            const on = bucket === b.key;
            const h = totals.amount[b.key];
            const pct = totals.total ? Math.round((h / totals.total) * 100) : 0;
            return (
              <button
                key={b.key}
                type="button"
                aria-pressed={on}
                onClick={() => setBucket(on ? null : b.key)}
                className={`min-w-0 rounded-2xl px-3.5 py-3 text-start ring-1 transition ${on ? `${TONE[b.key].soft} ring-2` : "ring-slate-200/70 hover:bg-slate-50 hover:ring-slate-300"}`}
                data-aging-bucket={b.key}
              >
                <span className="flex items-center gap-1.5 text-xs font-medium text-slate-500"><span className={`h-2 w-2 shrink-0 rounded-full ${TONE[b.key].dot}`} aria-hidden="true" /><span className="truncate">{b.label}</span></span>
                <span className={`mt-1 block truncate text-base font-bold ${h ? TONE[b.key].text : "text-slate-400"}`}><Money h={h} /></span>
                <span className="text-[11px] text-slate-400"><span className="num">{totals.count[b.key]}</span> دفعة · <span className="num">{pct}%</span></span>
              </button>
            );
          })}
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm">
          <span className="font-semibold text-slate-500">حسب</span>
          <div className="flex gap-1 rounded-2xl bg-white p-1 font-semibold shadow-sm ring-1 ring-slate-200/80" role="tablist" data-aging-by>
            {BY.map((x) => (
              <button key={x.key} role="tab" aria-selected={by === x.key} onClick={() => { setBy(x.key); setOpen(null); }} className={`rounded-xl px-3 py-1.5 transition ${by === x.key ? "bg-ink-900 text-white shadow-sm" : "text-slate-500 hover:bg-slate-50 hover:text-ink-900"}`} data-aging-by-opt={x.key}>
                {x.label}
              </button>
            ))}
          </div>
        </div>
        {bucket && (
          <button type="button" className="text-sm font-semibold text-brand-700" onClick={() => setBucket(null)} data-aging-clear>
            عرض كل الفئات
          </button>
        )}
      </div>

      <div className="card overflow-hidden p-0">
        <div className="hidden grid-cols-[minmax(0,1.6fr)_repeat(4,minmax(0,1fr))_minmax(0,1.1fr)_1.5rem] items-center gap-3 border-b border-slate-100 bg-slate-50/70 px-5 py-2.5 text-xs font-semibold text-slate-500 lg:grid">
          <span>{BY.find((b) => b.key === by)!.label}</span>
          {AGING_BUCKETS.map((b) => <span key={b.key} className="flex items-center gap-1.5"><span className={`h-1.5 w-1.5 rounded-full ${TONE[b.key].dot}`} aria-hidden="true" />{b.label}</span>)}
          <span className="text-end">الإجمالي</span>
          <span />
        </div>
        <ul className="divide-y divide-slate-100">
          {groups.map((g) => <GroupRow key={g.key} g={g} open={open === g.key} onToggle={() => setOpen(open === g.key ? null : g.key)} />)}
        </ul>
      </div>
    </div>
  );
}

function GroupRow({ g, open, onToggle }: { g: AgingGroup<WithId<Installment>>; open: boolean; onToggle: () => void }) {
  return (
    <li data-aging-group={g.key}>
      <button type="button" onClick={onToggle} aria-expanded={open} className="grid w-full grid-cols-[minmax(0,1fr)_auto_1.25rem] items-center gap-x-3 gap-y-2 px-4 py-3.5 text-start transition hover:bg-slate-50/70 sm:px-5 lg:grid-cols-[minmax(0,1.6fr)_repeat(4,minmax(0,1fr))_minmax(0,1.1fr)_1.5rem]">
        <span className="min-w-0">
          <span className="block truncate font-bold text-ink-900">{g.label}</span>
          <span className="block text-xs text-slate-500"><span className="num">{g.items}</span> دفعة · أقدمها <span className="num">{g.oldestDays}</span> {daysText(g.oldestDays)}</span>
        </span>
        {AGING_BUCKETS.map((b) => (
          <span key={b.key} className={`hidden text-sm font-semibold lg:block ${g.amount[b.key] ? TONE[b.key].text : "text-slate-300"}`}>
            {g.amount[b.key] ? <Money h={g.amount[b.key]} /> : "—"}
          </span>
        ))}
        <span className="text-end text-base font-bold text-ink-900" data-aging-group-total><Money h={g.total} /></span>
        <ChevronDown className={`h-4 w-4 text-slate-400 transition ${open ? "rotate-180" : ""}`} aria-hidden="true" />
        <span className="col-span-3 flex h-1.5 gap-0.5 overflow-hidden rounded-full bg-slate-100 lg:hidden" aria-hidden="true">
          {AGING_BUCKETS.filter((b) => g.amount[b.key] > 0).map((b) => <span key={b.key} className={`h-full ${TONE[b.key].bar}`} style={{ width: `${(g.amount[b.key] / g.total) * 100}%` }} />)}
        </span>
      </button>
      {open && (
        <ul className="space-y-1.5 bg-slate-50/60 px-3 py-3 sm:px-5 fade-in" data-aging-items>
          {g.rows.map((a) => <ItemRow key={a.item.id} a={a} />)}
        </ul>
      )}
    </li>
  );
}

function ItemRow({ a }: { a: AgedItem<WithId<Installment>> }) {
  const i = a.item;
  const st = INSTALLMENT_STATUS[i.status];
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-white px-3.5 py-2.5 text-sm ring-1 ring-slate-200/70" data-aging-item>
      <span className={`h-8 w-1 shrink-0 rounded-full ${TONE[a.bucket].bar}`} aria-hidden="true" />
      <span className="min-w-0 flex-1 basis-48">
        <Link to={`/contracts/${i.contractId}`} className="block truncate font-semibold text-ink-900 hover:text-brand-700">{i.tenantName}</Link>
        <span className="block truncate text-xs text-slate-500">{i.unitName} · الدفعة <span className="num">{i.seq}</span>/<span className="num">{i.count}</span> · استحقت <span className="num">{i.extendedUntil || i.dueDate}</span> · {st.label}</span>
      </span>
      <span className={`num shrink-0 rounded-lg px-2 py-0.5 text-xs font-bold ring-1 ${TONE[a.bucket].soft} ${TONE[a.bucket].text}`}>{a.days} {daysText(a.days)}</span>
      <span className="shrink-0 font-bold text-ink-900"><Money h={a.owed} /></span>
    </li>
  );
}
