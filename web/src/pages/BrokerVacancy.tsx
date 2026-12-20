// Managed units about to be vacated: suggest listing them for rent in the broker section.
import { doc, updateDoc } from "firebase/firestore";
import { CalendarClock, DoorOpen, EyeOff } from "lucide-react";
import { ListingSign } from "../components/AppIcons";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Listing } from "../../../functions/src/core/broker";
import { categoryOf, vacancies, yearlyRentOf, type Vacancy } from "../../../functions/src/core/vacancy";
import { Money } from "../components/ui";
import { db } from "../lib/firebase";
import { todayRiyadh, type Contract, type Property, type Unit } from "../lib/format";
import { useCompanyCollection } from "../lib/hooks";
import { useSession } from "../lib/session";

type UnitDoc = Unit & { listDismissed?: string };

/** What the listing form is filled with for a unit. */
export interface UnitPrefill {
  deal: "rent";
  category: string;
  city: string;
  district: string;
  price: string;
  areaSqm: string;
  rooms: string;
  unitId: string;
  unitLabel: string;
}

const REASON: Record<Vacancy["reason"], { label: (v: Vacancy) => string; tone: string }> = {
  vacant: { label: () => "فارغة الآن", tone: "bg-red-50 text-red-700" },
  notRenewing: { label: (v) => `المستأجر لن يجدد · ${v.daysLeft} يوماً`, tone: "bg-amber-50 text-amber-800" },
  ending: { label: (v) => `ينتهي عقدها خلال ${v.daysLeft} يوماً`, tone: "bg-sky-50 text-sky-700" },
};

const DATE = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("ar-SA-u-ca-gregory-nu-latn", { day: "numeric", month: "long" });

function toPrefill(v: Pick<Vacancy, "unitId" | "unitName" | "propertyName" | "city" | "district" | "yearlyRent">, u?: Unit): UnitPrefill {
  return {
    deal: "rent", category: categoryOf(v.unitName, v.propertyName), city: v.city || "الرياض", district: v.district, price: v.yearlyRent ? String(v.yearlyRent / 100) : "",
    areaSqm: u?.areaSqm ? String(u.areaSqm) : "", rooms: u?.bedrooms ? String(u.bedrooms) : "", unitId: v.unitId,
    unitLabel: [v.unitName, v.propertyName].filter(Boolean).join(" · "),
  };
}

/** Suggestions card above the listings; `autoUnit` opens the form for that unit once data is in. */
export function VacancySuggestions({ listings, onList, autoUnit }: { listings: Listing[]; onList: (p: UnitPrefill) => void; autoUnit?: string }) {
  const { cid } = useSession();
  const units = useCompanyCollection<UnitDoc>("units");
  const contracts = useCompanyCollection<Contract>("contracts");
  const properties = useCompanyCollection<Property>("properties");
  const [more, setMore] = useState(false);
  const today = todayRiyadh();
  const ready = !units.loading && !contracts.loading && !properties.loading;
  const rows = useMemo(
    () => (ready ? vacancies(units.rows, contracts.rows, properties.rows, listings, today, units.rows.map((u) => u.listDismissed).filter((x): x is string => !!x)) : []),
    [ready, units.rows, contracts.rows, properties.rows, listings, today],
  );
  const unitOf = (id: string) => units.rows.find((u) => u.id === id);

  // Opened from a contract page: fill the form for that unit even if it is not suggested.
  const done = useRef(false);
  useEffect(() => {
    if (!autoUnit || !ready || done.current) return;
    done.current = true;
    const u = unitOf(autoUnit);
    if (!u) return;
    const p = properties.rows.find((x) => x.id === u.propertyId);
    const last = contracts.rows.filter((c) => c.unitId === u.id).sort((a, b) => (a.endDate < b.endDate ? 1 : -1))[0];
    onList(toPrefill({ unitId: u.id, unitName: u.name, propertyName: p?.name ?? "", city: p?.city ?? "", district: p?.district ?? "", yearlyRent: last ? yearlyRentOf(last) : 0 }, u));
  }, [autoUnit, ready]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!rows.length) return null;
  const shown = more ? rows : rows.slice(0, 3);
  return (
    <section className="card mb-6 border-s-4 border-s-amber-400" data-vacancies>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 font-bold"><DoorOpen className="h-4 w-4 text-amber-600" aria-hidden="true" /> وحدات تُخلى قريباً <span className="num text-sm font-normal text-slate-400">({rows.length})</span></h2>
          <p className="mt-0.5 text-xs text-slate-500">من الأملاك التي تديرها. اعرضها للإيجار الآن ليجد مستأجراً قبل أن تبقى فارغة.</p>
        </div>
      </div>
      <ul className="mt-3 divide-y divide-slate-100">
        {shown.map((v) => (
          <li key={v.key} className="flex flex-wrap items-center gap-3 py-3" data-vacancy={v.reason}>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold">{v.unitName}</span>
                {v.propertyName && <span className="text-sm text-slate-400">{v.propertyName}</span>}
                <span className={`rounded px-2 py-0.5 text-[11px] font-semibold ${REASON[v.reason].tone}`}>{REASON[v.reason].label(v)}</span>
              </div>
              <div className="mt-1 flex flex-wrap gap-x-3 text-xs text-slate-500">
                {v.district && <span>{v.district}{v.city ? ` · ${v.city}` : ""}</span>}
                <span className="inline-flex items-center gap-1"><CalendarClock className="h-3 w-3" /> متاحة {v.reason === "vacant" ? "الآن" : `من ${DATE(v.availableFrom)}`}</span>
                {v.yearlyRent > 0 && <span>الإيجار السابق <Money h={v.yearlyRent} /> سنوياً</span>}
              </div>
            </div>
            <div className="flex items-center gap-1.5 max-sm:w-full max-sm:justify-end">
              <button className="btn-primary px-3 py-1.5 text-xs" onClick={() => onList(toPrefill(v, unitOf(v.unitId)))} data-list-unit><ListingSign className="h-3.5 w-3.5" /> اعرضها للإيجار</button>
              <button className="btn-ghost px-2.5 py-1.5 text-xs" title="إخفاء حتى نهاية العقد القادم" onClick={() => updateDoc(doc(db, "companies", cid!, "units", v.unitId), { listDismissed: v.key })} data-dismiss-unit><EyeOff className="h-3.5 w-3.5" /> إخفاء</button>
            </div>
          </li>
        ))}
      </ul>
      {rows.length > 3 && <button className="mt-1 text-sm font-semibold text-brand-700" onClick={() => setMore(!more)}>{more ? "عرض أقل" : `عرض الكل (${rows.length})`}</button>}
    </section>
  );
}

/** One line in the listing form when it is linked to a managed unit. */
export function UnitNote({ label }: { label: string }) {
  return (
    <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900" data-form-unit>
      <DoorOpen className="inline h-4 w-4" /> مرتبط بالوحدة <span className="font-semibold">{label}</span>. عند تأجيرها يُنشأ العقد على الوحدة نفسها.
    </p>
  );
}

