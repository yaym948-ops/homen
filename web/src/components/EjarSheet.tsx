import { useEffect, useMemo, useState } from "react";
import { doc, getDoc, updateDoc } from "firebase/firestore";
import { Check, ClipboardCopy, Copy, Loader2 } from "lucide-react";
import { ejarNumber, ejarSchedule, ejarSheet, ejarSheetText, type EjarSheetInput } from "../../../functions/src/core/ejarsheet";
import { sar } from "../../../functions/src/core/schedule";
import type { Contract, Installment } from "../../../functions/src/core/types";
import { db, errorText } from "../lib/firebase";
import { ErrorNote, Modal } from "./ui";

type Extra = Pick<EjarSheetInput, "tenant" | "owner" | "unit" | "property">;

/** Copies text and shows a tick for a moment on whichever key copied last. */
function useCopy() {
  const [done, setDone] = useState<string | null>(null);
  useEffect(() => { if (!done) return; const t = setTimeout(() => setDone(null), 1500); return () => clearTimeout(t); }, [done]);
  return {
    done,
    copy: (key: string, value: string) => navigator.clipboard?.writeText(value).then(() => setDone(key), () => setDone(null)),
  };
}

/**
 * «نسخ إلى إيجار»: the contract's details in the order the Ejar form asks for them, each with a copy button, the
 * payment schedule to check against Ejar's, and a field for the Ejar number once the contract is registered there.
 */
export function EjarSheet({ cid, id, contract, insts, onClose }: { cid: string; id: string; contract: Contract; insts: Installment[]; onClose: () => void }) {
  const [extra, setExtra] = useState<Extra | null>(null);
  const [num, setNum] = useState(contract.ejarNumber ?? "");
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const { done, copy } = useCopy();
  useEffect(() => {
    const read = async (path: string) => (await getDoc(doc(db, "companies", cid, path))).data();
    (async () => {
      const [tenant, unit] = await Promise.all([read(`tenants/${contract.tenantId}`), read(`units/${contract.unitId}`)]);
      const property = unit?.propertyId ? await read(`properties/${unit.propertyId}`) : undefined;
      const ownerId = contract.ownerId || property?.ownerId;
      const owner = ownerId ? await read(`owners/${ownerId}`) : undefined;
      setExtra({ tenant, unit, property, owner } as Extra);
    })().catch(() => setExtra({}));
  }, [cid, contract.tenantId, contract.unitId, contract.ownerId]);
  const schedule = useMemo(() => ejarSchedule(contract, insts), [contract, insts]);
  const sections = useMemo(() => (extra ? ejarSheet({ contract, installments: schedule, ...extra }) : null), [extra, contract, schedule]);
  const missing = sections?.reduce((n, s) => n + s.rows.filter((r) => r.value === null).length, 0) ?? 0;
  async function save() {
    const v = ejarNumber(num);
    if (!v) { setErr("اكتب رقم عقد إيجار."); return; }
    setSaving(true); setErr(null);
    try { await updateDoc(doc(db, "companies", cid, "contracts", id), { ejarNumber: v }); onClose(); }
    catch (e) { setErr(errorText(e)); setSaving(false); }
  }
  return (
    <Modal open wide title="نسخ إلى إيجار" onClose={onClose}>
      <div className="space-y-5" data-ejar-sheet>
        <p className="text-sm text-slate-600">انسخ كل قيمة إلى خانتها في منصة إيجار. homeN لا يرسل شيئاً إلى إيجار؛ التسجيل يتم هناك.</p>
        {!sections ? (
          <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin text-slate-400" /></div>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              {missing > 0 ? <span className="text-xs text-slate-500" data-ejar-missing-count><span className="num font-bold">{missing}</span> بيانات لا يحفظها homeN، أدخلها في إيجار مباشرة.</span> : <span />}
              <button type="button" className="btn-ghost" onClick={() => copy("all", ejarSheetText(sections, schedule))} data-ejar-copy-all>
                {done === "all" ? <Check className="h-4 w-4 text-saudi-600" /> : <ClipboardCopy className="h-4 w-4" />} {done === "all" ? "نُسخ" : "نسخ الكل"}
              </button>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              {sections.map((s) => (
                <section key={s.title} className="rounded-2xl ring-1 ring-slate-200 dark:ring-white/10" data-ejar-section={s.title}>
                  <h3 className="border-b border-slate-100 px-4 py-2.5 text-sm font-bold dark:border-white/10">{s.title}</h3>
                  <dl className="divide-y divide-slate-100 dark:divide-white/10">
                    {s.rows.map((r) => {
                      const key = `${s.title}/${r.label}`;
                      return (
                        <div key={r.label} className="flex items-center gap-3 px-4 py-2" data-ejar-row={r.label}>
                          <dt className="w-28 shrink-0 text-xs text-slate-500">{r.label}</dt>
                          {r.value === null ? (
                            <dd className="flex-1 text-xs text-slate-400" data-ejar-missing>أدخلها في إيجار</dd>
                          ) : (
                            <>
                              <dd className="num min-w-0 flex-1 truncate text-sm font-semibold" data-ejar-value>{r.value}</dd>
                              <button type="button" className="shrink-0 rounded-lg p-1.5 text-slate-400 transition hover:bg-lavender-50 hover:text-brand-700 dark:hover:bg-white/10" onClick={() => copy(key, r.value!)} aria-label={`نسخ ${r.label}`} data-ejar-copy>
                                {done === key ? <Check className="h-4 w-4 text-saudi-600" /> : <Copy className="h-4 w-4" />}
                              </button>
                            </>
                          )}
                        </div>
                      );
                    })}
                  </dl>
                </section>
              ))}
            </div>
            {schedule.length > 0 && (
              <section className="rounded-2xl ring-1 ring-slate-200 dark:ring-white/10" data-ejar-schedule>
                <h3 className="border-b border-slate-100 px-4 py-2.5 text-sm font-bold dark:border-white/10">جدول الدفعات <span className="text-xs font-normal text-slate-500">· قارنه بالجدول الذي ينشئه إيجار</span></h3>
                <ol className="grid gap-x-6 px-4 py-2 text-sm sm:grid-cols-2">
                  {schedule.map((x, k) => (
                    <li key={k} className="flex justify-between gap-3 border-b border-slate-100 py-1.5 last:border-0 dark:border-white/10">
                      <span className="text-slate-500"><span className="num">{k + 1}</span>) <span className="num">{x.dueDate}</span></span>
                      <span className="num font-semibold">{sar(x.amount)} ريال</span>
                    </li>
                  ))}
                </ol>
              </section>
            )}
          </>
        )}
        <section className="rounded-2xl bg-lavender-50 p-4 ring-1 ring-lavender-200 dark:bg-white/[0.04] dark:ring-white/10" data-ejar-number>
          <label className="block text-sm font-bold" htmlFor="ejar-number">رقم عقد إيجار</label>
          <p className="mt-0.5 text-xs text-slate-500">بعد التسجيل في إيجار الصق رقم العقد هنا، فيظهر في الفواتير وصفحة المستأجر.</p>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <input id="ejar-number" className="input num flex-1" inputMode="numeric" value={num} onChange={(e) => setNum(e.target.value)} placeholder="الصق رقم العقد من إيجار" data-ejar-number-input />
            <button type="button" className="btn-primary justify-center" disabled={saving} onClick={save} data-ejar-number-save>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />} حفظ الرقم
            </button>
          </div>
          <ErrorNote text={err} />
        </section>
      </div>
    </Modal>
  );
}
