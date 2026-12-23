import { useState } from "react";
import { collection, getDocs, query, where } from "firebase/firestore";
import { Loader2, TrendingUp, Wand2 } from "lucide-react";
import { investFromRecords, investSummary } from "../../../functions/src/core/invest";
import type { Contract, Property, Unit } from "../../../functions/src/core/types";
import { db, errorText } from "../lib/firebase";
import { useCompanyCollection } from "../lib/hooks";
import { Field } from "./ui";

/** The form's investor figures, as typed: riyals a year, a percent and a count. */
export type InvestDraft = { invIncome: string; invExpenses: string; invOcc: string; invUnits: string };

const riyals = (v: string) => (v.trim() ? Math.round(Number(v.replace(/[,\s]/g, "")) * 100) : 0);
const sarText = (h: number) => Math.round(h / 100).toLocaleString("en-US");

/**
 * «أرقام الاستثمار» in the listing form (sales only): typed by hand, or filled from a building the office
 * manages in homeN (its active contracts and units). Only totals are taken; the office reviews them before saving.
 */
export function InvestFields({ cid, price, value, onChange }: { cid: string; price: number; value: InvestDraft; onChange: (v: Partial<InvestDraft>) => void }) {
  const { rows: properties } = useCompanyCollection<Property>("properties");
  const [pid, setPid] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const income = riyals(value.invIncome);
  const s = investSummary(price, { income, expenses: riyals(value.invExpenses) });

  async function fill() {
    if (!pid) return;
    setBusy(true); setNote(null);
    try {
      const units = (await getDocs(query(collection(db, "companies", cid, "units"), where("propertyId", "==", pid)))).docs.map((d) => ({ id: d.id, ...(d.data() as Unit) }));
      const contracts = (await getDocs(query(collection(db, "companies", cid, "contracts"), where("status", "==", "active")))).docs.map((d) => d.data() as Contract);
      const today = new Date(Date.now() + 3 * 3_600_000).toISOString().slice(0, 10);
      const r = investFromRecords(units, contracts, today);
      if (!r.units) { setNote("لا وحدات مسجلة لهذا العقار."); setBusy(false); return; }
      onChange({ invIncome: r.income ? String(Math.round(r.income / 100)) : "", invOcc: String(r.occupancyPct), invUnits: String(r.units) });
      setNote(r.income ? `من ${r.units} ${r.units >= 3 && r.units <= 10 ? "وحدات" : "وحدة"}، منها ${Math.round((r.units * r.occupancyPct) / 100)} مؤجرة بعقود سارية اليوم. راجع الأرقام وأضف المصاريف.` : "لا عقود سارية اليوم في هذا العقار؛ أدخل الدخل بنفسك.");
    } catch (e) { setNote(errorText(e)); }
    setBusy(false);
  }

  const num = (k: keyof InvestDraft) => (e: React.ChangeEvent<HTMLInputElement>) => onChange({ [k]: e.target.value });
  return (
    <fieldset className="rounded-2xl border border-lavender-200 p-4 sm:col-span-2 dark:border-white/10" data-invest-fields>
      <legend className="flex items-center gap-1.5 px-1 text-sm font-bold"><TrendingUp className="h-4 w-4 text-brand-700" /> أرقام الاستثمار <span className="font-normal text-slate-500">(اختياري)</span></legend>
      <p className="mb-3 text-xs text-slate-500">تظهر في صفحة العرض كملخص استثمار، وبخط كبير في قالب «المستثمر». المجاميع فقط، بلا أسماء مستأجرين.</p>
      {properties.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 p-2.5 dark:bg-white/[0.04]" data-invest-records>
          <select className="input w-full min-w-0 py-2 text-sm sm:w-auto sm:flex-1" value={pid} onChange={(e) => setPid(e.target.value)} aria-label="العقار في سجلاتك" data-invest-property>
            <option value="">اختر عقاراً من سجلاتك…</option>
            {properties.map((p) => <option key={p.id} value={p.id}>{p.name}{p.district ? ` · ${p.district}` : ""}</option>)}
          </select>
          <button type="button" className="btn-ghost w-full justify-center px-3 py-2 text-sm sm:w-auto" disabled={!pid || busy} onClick={fill} data-invest-fill>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wand2 className="h-4 w-4" />} املأ من سجلاتي
          </button>
          {note && <p className="w-full text-xs text-slate-600" data-invest-note>{note}</p>}
        </div>
      )}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Field label="الدخل السنوي (ريال)"><input className="input num" inputMode="decimal" value={value.invIncome} onChange={num("invIncome")} data-invest-income /></Field>
        <Field label="المصاريف السنوية (ريال)"><input className="input num" inputMode="decimal" value={value.invExpenses} onChange={num("invExpenses")} data-invest-expenses /></Field>
        <Field label="نسبة الإشغال %"><input className="input num" inputMode="numeric" value={value.invOcc} onChange={num("invOcc")} data-invest-occ /></Field>
        <Field label="عدد الوحدات"><input className="input num" inputMode="numeric" value={value.invUnits} onChange={num("invUnits")} data-invest-units /></Field>
      </div>
      {s && (
        <p className="mt-3 text-sm" data-invest-yield>
          العائد الإجمالي <b className="num text-brand-700 dark:text-brand-300">{s.gross}%</b>
          <span className="text-slate-400"> · </span>الصافي <b className="num">{s.net}%</b>
          <span className="text-slate-400"> · </span>صافي الدخل <span className="num">{sarText(s.netIncome)}</span> ريال
        </p>
      )}
    </fieldset>
  );
}

/** The figures to save from the draft, or null when there is no income (the section is then cleared). */
export function investFromDraft(d: InvestDraft): { income: number; expenses?: number; occupancyPct?: number; units?: number } | null {
  const income = riyals(d.invIncome);
  if (!(income > 0)) return null;
  const out: { income: number; expenses?: number; occupancyPct?: number; units?: number } = { income };
  const ex = riyals(d.invExpenses);
  if (ex > 0) out.expenses = ex;
  if (d.invOcc.trim()) out.occupancyPct = Math.round(Number(d.invOcc));
  if (d.invUnits.trim()) out.units = Math.round(Number(d.invUnits));
  return out;
}
