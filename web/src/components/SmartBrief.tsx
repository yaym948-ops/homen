import { useMemo } from "react";
import { Link } from "react-router-dom";
import { where } from "firebase/firestore";
import { ArrowUpLeft } from "lucide-react";
import { smartBrief, type BriefArea, type BriefTone } from "../../../functions/src/core/brief";
import { addDays } from "../../../functions/src/core/dates";
import type { Expense } from "../../../functions/src/core/statement";
import type { Contract, Installment, Property, Unit } from "../../../functions/src/core/types";
import { todayRiyadh } from "../lib/format";
import { useCompanyCollection } from "../lib/hooks";

const UNPAID = ["upcoming", "due", "late", "warned", "execution"];
const DOT: Record<BriefTone, string> = {
  watch: "bg-amber-400 ring-amber-100 dark:ring-amber-400/20",
  good: "bg-saudi-500 ring-saudi-100 dark:ring-saudi-500/20",
  info: "bg-lavender-300 ring-lavender-100 dark:bg-lavender-400 dark:ring-white/10",
};
const TONE_LABEL: Record<BriefTone, string> = { watch: "يستحق المتابعة", good: "تحسّن", info: "للاطلاع" };

/**
 * «التقرير الذكي»: what changed over the last 30 days, in a few sentences, for the whole office or one owner. Worked
 * out in the browser from the records already kept (see core/brief), so it needs no server and no AI.
 */
export function SmartBrief({ ownerId }: { ownerId?: string }) {
  const today = todayRiyadh();
  const from = addDays(today, -120);
  const { rows: properties, loading: l1 } = useCompanyCollection<Property>("properties");
  const { rows: units, loading: l2 } = useCompanyCollection<Unit>("units");
  const { rows: contracts, loading: l3 } = useCompanyCollection<Contract>("contracts");
  const { rows: recent, loading: l4 } = useCompanyCollection<Installment>("installments", [where("dueDate", ">=", from)], [from]);
  const { rows: open, loading: l5 } = useCompanyCollection<Installment>("installments", [where("status", "in", UNPAID)]);
  const { rows: expenses, loading: l6 } = useCompanyCollection<Expense>("expenses", [where("date", ">=", from)], [from]);
  const loading = l1 || l2 || l3 || l4 || l5 || l6;
  const notes = useMemo(() => {
    if (loading) return [];
    const props = ownerId ? properties.filter((p) => p.ownerId === ownerId) : properties;
    const pid = new Set(props.map((p) => p.id));
    const us = units.filter((u) => pid.has(u.propertyId));
    const uid = new Set(us.map((u) => u.id));
    const insts = [...new Map([...recent, ...open].map((i) => [i.id, i])).values()].filter((i) => uid.has(i.unitId));
    return smartBrief({
      today,
      properties: props.map((p) => ({ id: p.id, name: p.name })),
      units: us,
      contracts: contracts.filter((c) => uid.has(c.unitId)),
      installments: insts,
      expenses: expenses.filter((e) => (ownerId ? e.ownerId === ownerId : pid.has(e.propertyId))),
    });
  }, [loading, ownerId, today, properties, units, contracts, recent, open, expenses]);
  const href: Record<BriefArea, string> = {
    payments: "/payments", contracts: "/contracts", units: "/units", expenses: ownerId ? `/owners/${ownerId}` : "/owners",
  };
  return (
    <section className="card !rounded-[28px] !p-5 sm:!p-6" data-smart-brief>
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="h-dot text-[17px] font-bold">التقرير الذكي</h2>
          <p className="mt-0.5 text-xs text-slate-500">ما تغيّر خلال آخر 30 يوماً، محسوباً من سجلاتك</p>
        </div>
      </div>
      {loading ? (
        <div className="mt-4 space-y-2.5" aria-hidden="true">{[0, 1, 2].map((k) => <div key={k} className="h-11 animate-pulse rounded-2xl bg-slate-100 dark:bg-white/[0.06]" />)}</div>
      ) : notes.length === 0 ? (
        <p className="mt-4 rounded-2xl bg-slate-50 px-4 py-5 text-center text-sm text-slate-500 dark:bg-white/[0.04]" data-brief-empty>لا ملاحظات الآن. تظهر هنا حين تتغير أرقام التحصيل أو المصروفات أو الإشغال.</p>
      ) : (
        <ul className="mt-4 grid gap-2.5 md:grid-cols-2" data-brief-notes>
          {notes.map((n) => (
            <li key={n.key}>
              <Link to={href[n.area]} className="group flex h-full items-start gap-3 rounded-2xl bg-slate-50/80 px-4 py-3 ring-1 ring-slate-200/60 transition hover:bg-lavender-50 hover:ring-lavender-200 dark:bg-white/[0.04] dark:ring-white/10 dark:hover:bg-white/[0.07]" data-brief-note={n.key} data-brief-tone={n.tone}>
                <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ring-4 ${DOT[n.tone]}`} title={TONE_LABEL[n.tone]} aria-label={TONE_LABEL[n.tone]} />
                <span className="min-w-0 flex-1 text-sm leading-6 text-ink-900">{n.text}</span>
                <ArrowUpLeft className="mt-1 h-4 w-4 shrink-0 text-slate-300 transition group-hover:text-brand-700" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
