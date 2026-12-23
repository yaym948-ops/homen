import { DocsPanel } from "../components/DocsPanel";
import { addDoc, collection, deleteDoc, doc, onSnapshot, query, setDoc, updateDoc, where } from "firebase/firestore";
import { SmartBrief } from "../components/SmartBrief";
import { digitsOnly } from "../../../functions/src/core/ejarsheet";
import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { ReadDocButton, readFile } from "../components/ReadDoc";
import type { InvoiceDraft } from "../../../functions/src/core/docread";
import { ArrowLeft, Check, Copy, ExternalLink, Link2, Banknote, Building2, DoorOpen, HandCoins, Landmark, Loader2, Paperclip, Pencil, Percent, Phone, Plus, Printer, Receipt, ScanText, Search, Trash2, Users, Wallet } from "lucide-react";
import { WaIcon } from "../components/BrandIcons";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { Empty, ErrorNote, Field, Modal, Money, PageHeader, Stat } from "../components/ui";
import { call, db, errorText } from "../lib/firebase";
import { storage } from "../lib/storage";
import {
  EXPENSE_CATEGORIES,
  buildStatement,
  feeVatPct,
  monthRange,
  normalizePhone,
  toHalalas,
  todayRiyadh,
  type Expense,
  type Installment,
  type OwnerAccount,
  type Payout,
  type Property,
  type Unit,
  phoneText,
} from "../lib/format";
import { useCompanyCollection, type WithId } from "../lib/hooks";
import { closeOwnerPortal, openOwnerPortal, ownerPortalUrl, syncOwnerPortal } from "../lib/ownerPortal";
import { ownerPortalInvite } from "../../../functions/src/core/ownerportal";
import { MonthlyStatements } from "./OwnerStatements";
import { useSession } from "../lib/session";

const MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
const monthLabel = (ym: string) => `${MONTHS[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`;

/* ───────── Owners list ───────── */

export function Owners() {
  const { cid, company } = useSession();
  const vatPct = feeVatPct(company);
  const { rows: owners, loading } = useCompanyCollection<OwnerAccount>("owners");
  const { rows: properties } = useCompanyCollection<Property>("properties");
  const [params, setParams] = useSearchParams();
  const [edit, setEditState] = useState<WithId<OwnerAccount> | "new" | null>(params.get("new") === "1" ? "new" : null);
  const setEdit = (v: WithId<OwnerAccount> | "new" | null) => { setEditState(v); if (!v && params.has("new")) setParams({}, { replace: true }); };
  useEffect(() => { if (params.get("new") === "1") setEditState("new"); }, [params]);
  const unassigned = properties.filter((p) => !p.ownerId || !owners.some((o) => o.id === p.ownerId));
  const { rows: units } = useCompanyCollection<Unit>("units");
  const { rows: allExpenses } = useCompanyCollection<Expense>("expenses");
  const { rows: allPayouts } = useCompanyCollection<Payout>("payouts");
  const ownedUnitIds = units.filter((u) => properties.some((p) => p.id === u.propertyId && p.ownerId)).map((u) => u.id);
  const paidInsts = usePaidInstallments(ownedUnitIds);
  const thisMonth = todayRiyadh().slice(0, 7);
  const balanceOf = (o: WithId<OwnerAccount>) => {
    const ids = new Set(units.filter((u) => properties.some((p) => p.id === u.propertyId && p.ownerId === o.id)).map((u) => u.id));
    return buildStatement({ feePct: o.managementFeePct || 0, vatPct, ...monthRange(thisMonth), installments: paidInsts.filter((i) => ids.has(i.unitId)), expenses: allExpenses.filter((e) => e.ownerId === o.id), payouts: allPayouts.filter((x) => x.ownerId === o.id) }).closing;
  };
  const [q, setQ] = useState("");
  const term = q.trim();
  const shown = owners.filter((o) => !term || o.name.includes(term) || phoneText(o.phone).includes(term) || properties.some((p) => p.ownerId === o.id && p.name.includes(term)));
  const managed = properties.filter((p) => owners.some((o) => o.id === p.ownerId));
  const avgFee = owners.length ? owners.reduce((a, o) => a + (o.managementFeePct || 0), 0) / owners.length : 0;
  return (
    <div>
      <PageHeader title="الملاك والكشوف" subtitle="عمولة الإدارة، ومصاريف العقارات، والتحويلات للملاك، وكشف حساب شهري" actions={<button className="btn-primary" onClick={() => setEdit("new")}><Plus className="h-4 w-4" /> مالك جديد</button>} />
      {!loading && owners.length === 0 && <Empty>أضف الملاك واربط كل مالك بعقاراته، ليصدر له كشف حساب شهري.</Empty>}
      {owners.length > 0 && (
        <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4" data-owner-stats>
          <Stat label="الملاك" value={<span className="num">{owners.length}</span>} icon={Users} />
          <Stat label="عقارات مُدارة" value={<span className="num">{managed.length}</span>} icon={Building2} accent="slate" />
          <Stat label="الوحدات" value={<span className="num">{units.filter((u) => managed.some((p) => p.id === u.propertyId)).length}</span>} icon={DoorOpen} accent="saudi" />
          <Stat label="متوسط العمولة" value={<span className="num">{Number(avgFee.toFixed(1))}%</span>} hint="من المحصّل" icon={Percent} accent="amber" />
        </div>
      )}
      <MonthlyStatements owners={owners} properties={properties} units={units} installments={paidInsts} expenses={allExpenses} payouts={allPayouts} vatPct={vatPct} />
      {owners.length > 2 && (
        <label className="relative mb-5 block max-w-sm">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input className="input ps-9" placeholder="ابحث باسم المالك أو جواله أو عقاره" value={q} onChange={(e) => setQ(e.target.value)} data-owner-search />
        </label>
      )}
      {unassigned.length > 0 && owners.length > 0 && (
        <div className="mb-5 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-800 ring-1 ring-amber-200/70" data-unassigned>
          <p>عقارات بلا مالك لن تظهر في أي كشف. اختر مالك كل عقار:</p>
          <ul className="mt-2 space-y-1.5">
            {unassigned.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-2">
                <span className="font-semibold">{p.name}</span>
                <select className="input w-auto py-1 text-sm" defaultValue="" aria-label={`مالك ${p.name}`} onChange={(e) => e.target.value && updateDoc(doc(db, "companies", cid, "properties", p.id), { ownerId: e.target.value })}>
                  <option value="">اختر المالك…</option>
                  {owners.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                </select>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" data-owners>
        {shown.map((o) => {
          const props = properties.filter((p) => p.ownerId === o.id);
          const ids = new Set(props.map((p) => p.id));
          const list = units.filter((u) => ids.has(u.propertyId));
          const rented = list.filter((u) => u.status === "rented").length;
          const pct = list.length ? Math.round((rented / list.length) * 100) : 0;
          return (
            <div key={o.id} className="card card-hover flex flex-col gap-4" data-owner>
              <div className="flex items-start gap-3">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-ink-950 text-lg font-bold text-white shadow-sm" aria-hidden="true">{o.name.trim().charAt(0) || "؟"}</span>
                <div className="min-w-0 flex-1">
                  <Link to={`/owners/${o.id}`} className="block truncate text-lg font-bold hover:text-brand-700">{o.name}</Link>
                  {o.phone && <a href={`tel:${phoneText(o.phone)}`} className="tap flex items-center gap-1 text-xs text-slate-500 hover:text-brand-700"><Phone className="h-3 w-3" aria-hidden="true" /><span className="num">{phoneText(o.phone)}</span></a>}
                </div>
                <button className="btn-ghost px-2.5" onClick={() => setEdit(o)} aria-label="تعديل"><Pencil className="h-4 w-4" /></button>
              </div>
              <div className="flex flex-wrap gap-1.5" data-owner-props>
                {props.map((p) => <span key={p.id} className="inline-flex items-center gap-1 rounded bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-600 ring-1 ring-slate-200/70"><Building2 className="h-3 w-3 text-slate-400" aria-hidden="true" />{p.name}</span>)}
                {props.length === 0 && <span className="text-xs text-slate-400">لا عقارات مرتبطة</span>}
                <Link to={`/units?new=1&owner=${o.id}`} className="inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-semibold text-brand-700 ring-1 ring-inset ring-brand-200 transition hover:bg-brand-50 dark:text-brand-300" data-owner-add-prop><Plus className="h-3 w-3" aria-hidden="true" />عقار</Link>
              </div>
              {list.length > 0 && (
                <div data-owner-occupancy>
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span><span className="num">{list.length}</span> {list.length === 1 ? "وحدة" : list.length <= 10 ? "وحدات" : "وحدة"} · <span className="num">{rented}</span> مؤجرة</span>
                    <span className="num font-semibold text-saudi-700">{pct}%</span>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-saudi-500" style={{ width: `${pct}%` }} /></div>
                </div>
              )}
              {(() => {
                const bal = balanceOf(o);
                return (
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-2xl bg-slate-50 px-3.5 py-2.5 ring-1 ring-slate-200/70" data-owner-balance>
                    <span className="text-xs text-slate-500">{bal < 0 ? "مستحق على المالك" : "الرصيد المستحق للمالك"}</span>
                    <span className={`font-bold ${bal < 0 ? "text-red-700" : bal > 0 ? "text-brand-700" : "text-slate-500"}`}><Money h={Math.abs(bal)} /></span>
                  </div>
                );
              })()}
              <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-sm">
                <span className="inline-flex items-center gap-1 rounded bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-800"><Percent className="h-3 w-3" aria-hidden="true" />عمولة <span className="num">{o.managementFeePct || 0}%</span></span>
                <Link to={`/owners/${o.id}`} className="inline-flex items-center gap-1 font-semibold text-brand-700 hover:underline" data-owner-statement>كشف الحساب <ArrowLeft className="h-4 w-4" aria-hidden="true" /></Link>
              </div>
            </div>
          );
        })}
      </div>
      {owners.length > 0 && shown.length === 0 && <p className="text-sm text-slate-500">لا نتائج مطابقة.</p>}
      {edit && <OwnerForm owner={edit === "new" ? null : edit} properties={properties} onClose={() => setEdit(null)} />}
    </div>
  );
}

function OwnerForm({ owner, properties, onClose }: { owner: WithId<OwnerAccount> | null; properties: WithId<Property>[]; onClose: () => void }) {
  const { cid, company } = useSession();
  const [f, setF] = useState({ name: owner?.name || "", phone: phoneText(owner?.phone), iban: owner?.iban || "", nid: owner?.nationalId || "", fee: String(owner?.managementFeePct ?? 5) });
  const [picked, setPicked] = useState<Set<string>>(new Set(properties.filter((p) => owner && p.ownerId === owner.id).map((p) => p.id)));
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    const phone = normalizePhone(f.phone);
    if (!phone) return setErr("رقم الجوال غير صحيح");
    const pct = Number(f.fee);
    if (!(pct >= 0 && pct <= 100)) return setErr("العمولة بين 0 و100");
    const nationalId = digitsOnly(f.nid);
    if (nationalId && nationalId.length !== 10) return setErr("رقم الهوية أو السجل التجاري 10 أرقام");
    setBusy(true);
    try {
      const data: OwnerAccount = { name: f.name.trim(), phone, iban: f.iban.replace(/\s/g, "").toUpperCase(), nationalId, managementFeePct: pct, createdAt: owner?.createdAt || Date.now() };
      const id = owner ? owner.id : (await addDoc(collection(db, "companies", cid, "owners"), data)).id;
      if (owner) await setDoc(doc(db, "companies", cid, "owners", id), data, { merge: true });
      await Promise.all(
        properties.map((p) => {
          const want = picked.has(p.id);
          if (want && p.ownerId !== id) return updateDoc(doc(db, "companies", cid, "properties", p.id), { ownerId: id });
          if (!want && p.ownerId === id) return updateDoc(doc(db, "companies", cid, "properties", p.id), { ownerId: "" });
          return null;
        }),
      );
      // A moved property changes another owner's statement too.
      const affected = new Set([id, ...properties.filter((p) => p.ownerId && p.ownerId !== id && picked.has(p.id)).map((p) => p.ownerId!)]);
      affected.forEach((o) => syncOwnerPortal(cid, o, company, o === id && owner ? { ...owner, ...data } : undefined).catch(() => {}));
      onClose();
    } catch (e) {
      setErr(errorText(e));
      setBusy(false);
    }
  }
  const toggle = (id: string) => { const s = new Set(picked); if (s.has(id)) s.delete(id); else s.add(id); setPicked(s); };
  return (
    <Modal open title={owner ? `تعديل ${owner.name}` : "مالك جديد"} onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="الاسم"><input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required maxLength={100} /></Field>
          <Field label="الجوال (واتساب)"><input className="input num text-start" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} required placeholder="05xxxxxxxx" /></Field>
          <Field label="رقم الهوية أو السجل التجاري" hint="اختياري، يظهر في «نسخ إلى إيجار» ولا يظهر في رابط المالك"><input className="input num text-start" inputMode="numeric" value={f.nid} onChange={(e) => setF({ ...f, nid: e.target.value })} maxLength={14} placeholder="10 أرقام" data-owner-nid /></Field>
        </div>
        <div className="grid gap-3 sm:grid-cols-[1fr_140px]">
          <Field label="الآيبان" hint="يظهر في الكشف لتحويل المستحقات"><input className="input num text-start" value={f.iban} onChange={(e) => setF({ ...f, iban: e.target.value })} placeholder="SA…" maxLength={34} /></Field>
          <Field label="العمولة %" hint="من المحصّل"><input className="input num" type="number" min={0} max={100} step="0.5" value={f.fee} onChange={(e) => setF({ ...f, fee: e.target.value })} required /></Field>
        </div>
        <div>
          <span className="label">عقاراته</span>
          {properties.length === 0 ? <p className="text-sm text-slate-400" data-owner-props-hint>بعد حفظ المالك أضف عقاراته من «العقارات والوحدات» واختره مالكاً لها.</p> : (
            <div className="flex flex-wrap gap-2">
              {properties.map((p) => (
                <button type="button" key={p.id} onClick={() => toggle(p.id)} className={`rounded px-3 py-1 text-sm ring-1 ${picked.has(p.id) ? "bg-ink-900 text-white ring-ink-900" : "bg-white text-slate-600 ring-slate-200"}`}>{p.name}</button>
              ))}
            </div>
          )}
        </div>
        <ErrorNote text={err} />
        <button className="btn-primary w-full" disabled={busy}>حفظ</button>
      </form>
    </Modal>
  );
}

/* ───────── Statement ───────── */

/** Paid installments of the given units, live (Firestore `in` takes 30 values per query). */
function usePaidInstallments(unitIds: string[]) {
  const { cid } = useSession();
  const [rows, setRows] = useState<WithId<Installment>[]>([]);
  const key = unitIds.slice().sort().join(",");
  useEffect(() => {
    if (!cid || !unitIds.length) { setRows([]); return; }
    const chunks: string[][] = [];
    for (let i = 0; i < unitIds.length; i += 30) chunks.push(unitIds.slice(i, i + 30));
    const parts: WithId<Installment>[][] = chunks.map(() => []);
    const unsub = chunks.map((c, i) =>
      onSnapshot(query(collection(db, "companies", cid, "installments"), where("unitId", "in", c), where("status", "==", "paid")), (s) => {
        parts[i] = s.docs.map((d) => ({ ...(d.data() as Installment), id: d.id }));
        setRows(parts.flat());
      }),
    );
    return () => unsub.forEach((u) => u());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cid, key]);
  return rows;
}

function Attachment({ path }: { path: string }) {
  return (
    <button className="no-print inline-flex items-center gap-1 text-xs font-semibold text-brand-700" onClick={async () => window.open(await getDownloadURL(ref(storage, path)), "_blank")}>
      <Paperclip className="h-3.5 w-3.5" /> المرفق
    </button>
  );
}

export function OwnerDetail() {
  const { id = "" } = useParams();
  const { company, profile, cid } = useSession();
  const isAdmin = profile?.role === "admin";
  const [month, setMonth] = useState(todayRiyadh().slice(0, 7));
  const [modal, setModal] = useState<"expense" | "payout" | "bulk" | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const { rows: owners } = useCompanyCollection<OwnerAccount>("owners");
  const { rows: properties } = useCompanyCollection<Property>("properties", [where("ownerId", "==", id)], [id]);
  const { rows: allUnits } = useCompanyCollection<Unit>("units");
  const { rows: expenses } = useCompanyCollection<Expense>("expenses", [where("ownerId", "==", id)], [id]);
  const { rows: payouts } = useCompanyCollection<Payout>("payouts", [where("ownerId", "==", id)], [id]);
  const owner = owners.find((o) => o.id === id);
  const propIds = new Set(properties.map((p) => p.id));
  const units = allUnits.filter((u) => propIds.has(u.propertyId));
  const installments = usePaidInstallments(units.map((u) => u.id));
  const s = useMemo(
    () => buildStatement({ feePct: owner?.managementFeePct || 0, vatPct: feeVatPct(company), ...monthRange(month), installments, expenses, payouts }),
    [owner?.managementFeePct, company, month, installments, expenses, payouts],
  );
  const { from, to } = monthRange(month);
  const monthExpenses = expenses.filter((e) => e.date >= from && e.date <= to).sort((a, b) => a.date.localeCompare(b.date));
  const monthPayouts = payouts.filter((p) => p.date >= from && p.date <= to).sort((a, b) => a.date.localeCompare(b.date));

  async function send() {
    setMsg(null);
    setSending(true);
    try {
      await call("sendOwnerStatement")({ ownerId: id, month });
      setMsg(`أُرسل ملخص ${monthLabel(month)} إلى المالك على واتساب`);
    } catch (e) {
      setMsg(errorText(e));
    } finally {
      setSending(false);
    }
  }
  async function remove(kind: "expenses" | "payouts", rowId: string) {
    if (!confirm("حذف هذا القيد؟")) return;
    await deleteDoc(doc(db, "companies", cid, kind, rowId)).catch((e) => setMsg(errorText(e)));
  }

  // Keep the owner's link current while the office works on this page.
  const linkKey = owner?.portalToken ? [owner.managementFeePct, feeVatPct(company), company?.displayName, ...installments.map((i) => `${i.id}:${i.paidAmount ?? i.amount}:${i.paidAt}`).sort(), ...expenses.map((e) => `${e.id}:${e.amount}:${e.date}`).sort(), ...payouts.map((p) => `${p.id}:${p.amount}:${p.date}`).sort(), ...units.map((u) => `${u.id}:${u.status}`).sort()].join("|") : "";
  useEffect(() => {
    if (!linkKey || !owner) return;
    const t = setTimeout(() => syncOwnerPortal(cid, id, company, owner).catch(() => {}), 800);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linkKey]);

  if (!owner) return <div className="text-sm text-slate-400">…</div>;
  const neg = (h: number) => (h ? <span className="text-red-700"><Money h={-h} /></span> : <Money h={0} />);
  return (
    <div className="space-y-6">
      <div className="no-print space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link to="/owners" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-ink-900"><ArrowLeft className="h-4 w-4 rotate-180" /> الملاك</Link>
          <MonthStepper month={month} max={todayRiyadh().slice(0, 7)} onChange={setMonth} />
        </div>
        <div className="flex flex-wrap gap-2 [&>*]:max-sm:flex-1 [&>*]:whitespace-nowrap">
          <button className="btn-saudi" onClick={send} disabled={sending}><WaIcon className="h-4 w-4" /> إرسال الكشف للمالك</button>
          <button className="btn-ghost" onClick={() => setModal("expense")}><Receipt className="h-4 w-4" /> تسجيل مصروف</button>
          <button className="btn-ghost" onClick={() => setModal("bulk")}><ScanText className="h-4 w-4" /> مصاريف من صور فواتير</button>
          <button className="btn-ghost" onClick={() => setModal("payout")}><Banknote className="h-4 w-4" /> تحويل للمالك</button>
          <button className="btn-ghost" onClick={() => window.print()}><Printer className="h-4 w-4" /> طباعة PDF</button>
        </div>
      </div>
      {msg && <p className="no-print rounded-xl bg-brand-50 px-3 py-2 text-sm text-brand-800">{msg}</p>}
      <OwnerLinkBar cid={cid} id={id} owner={owner} hasProperties={properties.length > 0} />
      <div className="no-print"><DocsPanel link={{ type: "owner", id, label: owner.name }} /></div>
      <div className="no-print"><SmartBrief ownerId={id} /></div>

      <article className="card space-y-6 print:p-0">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-5">
          <div>
            <div className="eyebrow">كشف حساب مالك</div>
            <h1 className="mt-1 text-2xl font-bold">{owner.name}</h1>
            <div className="mt-1 text-sm text-slate-500">
              {properties.map((p) => p.name).join("، ") || "بلا عقارات"} · العمولة <span className="num">{owner.managementFeePct || 0}%</span> من المحصّل{s.vatPct ? <> + ضريبة <span className="num">{s.vatPct}%</span></> : null}
            </div>
            {owner.iban && <div className="num mt-1 text-xs text-slate-400">IBAN {owner.iban}</div>}
          </div>
          <div className="text-end">
            {company?.logoUrl ? <img src={company.logoUrl} alt="" className="mb-1 ms-auto h-12 max-w-[140px] object-contain" data-statement-logo /> : null}
            <div className="flex items-center justify-end gap-2 font-bold">{!company?.logoUrl && <Landmark className="h-4 w-4 text-brand-600" />} {company?.displayName}</div>
            <div className="mt-1 text-sm text-slate-500">{monthLabel(month)}</div>
            <div className="num text-xs text-slate-400">{from} — {to}</div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" data-statement-kpis>
          {[
            { label: "الرصيد الافتتاحي", h: s.opening, tone: "text-ink-900", Icon: Wallet },
            { label: "صافي الشهر", h: s.net, tone: s.net < 0 ? "text-red-700" : "text-saudi-700", Icon: HandCoins },
            { label: "المحوّل للمالك", h: s.payouts, tone: "text-ink-900", Icon: Banknote },
            { label: "الرصيد المستحق للمالك", h: s.closing, tone: "", Icon: Landmark, strong: true },
          ].map((k) => (
            <div key={k.label} className={`relative overflow-hidden rounded-2xl p-4 ${k.strong ? "bg-ink-950 text-white shadow-sm print:bg-none print:text-ink-900 print:ring-2 print:ring-brand-600" : "bg-slate-50 ring-1 ring-slate-200/70"}`} data-hero={k.strong ? "" : undefined}>
              <k.Icon className={`absolute end-3 top-3 h-4 w-4 ${k.strong ? "text-white/70" : "text-slate-300"}`} aria-hidden="true" />
              <div className={`pe-5 text-xs ${k.strong ? "text-white/80 print:text-slate-500" : "text-slate-500"}`}>{k.label}</div>
              <div className={`mt-1.5 text-[clamp(15px,5.2vw,20px)] font-bold leading-tight sm:text-2xl ${k.strong ? (k.h < 0 ? "text-red-100" : "text-white print:text-brand-700") : k.tone}`}><Money h={k.h} /></div>
            </div>
          ))}
        </div>

        <TrendChart month={month} feePct={owner.managementFeePct || 0} vatPct={s.vatPct} installments={installments} expenses={expenses} payouts={payouts} />

        <table className="w-full text-sm">
          <tbody>
            <tr><td className="py-1.5">المحصّل من الإيجارات</td><td className="py-1.5 text-end font-semibold"><Money h={s.collected} /></td></tr>
            <tr><td className="py-1.5">عمولة الإدارة (<span className="num">{s.feePct}%</span>)</td><td className="py-1.5 text-end">{neg(s.fee)}</td></tr>
            {s.vatPct > 0 && <tr data-statement-vat><td className="py-1.5">ضريبة القيمة المضافة على العمولة (<span className="num">{s.vatPct}%</span>){company?.vatNumber && <span className="num ms-1 text-xs text-slate-400">· {company.vatNumber}</span>}</td><td className="py-1.5 text-end">{neg(s.feeVat)}</td></tr>}
            <tr><td className="py-1.5">مصاريف العقارات</td><td className="py-1.5 text-end">{neg(s.expenses)}</td></tr>
            <tr className="border-t border-slate-200 font-bold"><td className="py-2">صافي الشهر</td><td className="py-2 text-end"><Money h={s.net} /></td></tr>
            <tr><td className="py-1.5">المحوّل للمالك خلال الشهر</td><td className="py-1.5 text-end">{neg(s.payouts)}</td></tr>
            <tr><td className="py-1.5">الرصيد الافتتاحي</td><td className="py-1.5 text-end"><Money h={s.opening} /></td></tr>
            <tr className="border-t border-slate-200 text-base font-bold"><td className="py-2">الرصيد المستحق للمالك</td><td className="py-2 text-end"><Money h={s.closing} /></td></tr>
          </tbody>
        </table>

        <Lines icon={HandCoins} title="التحصيلات" empty="لا تحصيلات في هذا الشهر" rows={s.collections.map((l, i) => ({ key: String(i), date: l.date, label: l.label, amount: l.amount }))} />
        <Lines
          icon={Receipt}
          title="المصاريف"
          empty="لا مصاريف في هذا الشهر"
          rows={monthExpenses.map((e) => ({
            key: e.id,
            date: e.date,
            label: <>{e.category} · {[e.propertyName, e.unitName, e.description].filter(Boolean).join(" — ")} {e.attachmentPath && <Attachment path={e.attachmentPath} />}</>,
            amount: e.amount,
            onDelete: isAdmin ? () => remove("expenses", e.id) : undefined,
          }))}
        />
        <Lines
          icon={Banknote}
          title="التحويلات للمالك"
          empty="لا تحويلات في هذا الشهر"
          rows={monthPayouts.map((p, i) => ({ key: p.id, date: p.date, label: <>{s.payoutLines[i]?.label}{p.note ? ` · ${p.note}` : ""}</>, amount: p.amount, onDelete: isAdmin ? () => remove("payouts", p.id) : undefined }))}
        />
        <footer className="border-t border-slate-100 pt-4 text-center text-[11px] text-slate-400">صدر من homeN بتاريخ <span className="num">{todayRiyadh()}</span> · المبالغ بالريال السعودي</footer>
      </article>

      {modal === "bulk" && <BulkExpenses ownerId={id} properties={properties} units={units} onClose={() => setModal(null)} />}
      {modal === "expense" && <ExpenseForm ownerId={id} properties={properties} units={units} onClose={() => setModal(null)} />}
      {modal === "payout" && <PayoutForm ownerId={id} suggested={Math.max(0, s.closing)} onClose={() => setModal(null)} />}
    </div>
  );
}

/** The owner's private link: create and send on WhatsApp, copy, preview, stop. */
function OwnerLinkBar({ cid, id, owner, hasProperties }: { cid: string; id: string; owner: WithId<OwnerAccount>; hasProperties: boolean }) {
  const { company } = useSession();
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const token = owner.portalToken;
  const url = token ? ownerPortalUrl(token) : "";
  const phone = normalizePhone(owner.phone || "") || "";
  const invite = (t: string) => `https://wa.me/${phone}?text=${encodeURIComponent(ownerPortalInvite({ ownerName: owner.name, office: { name: company?.displayName || company?.name || "المكتب" } }, ownerPortalUrl(t)))}`;
  async function run(f: () => Promise<unknown>) { setBusy(true); try { await f(); } catch (e) { alert(errorText(e)); } finally { setBusy(false); } }
  return (
    <section className="no-print flex flex-wrap items-center gap-3 rounded-2xl bg-brand-50 p-3 ring-1 ring-brand-100 sm:p-4" data-owner-link>
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-600 text-white" aria-hidden="true"><Link2 className="h-5 w-5" /></span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 font-bold">رابط المالك {token && <span className="rounded bg-saudi-50 px-2 py-0.5 text-[11px] font-semibold text-saudi-700 ring-1 ring-saudi-100">مفعّل</span>}</div>
        {token ? (
          <div className="mt-1 flex items-center gap-1.5">
            <span className="num min-w-0 truncate text-xs text-slate-500" dir="ltr" data-owner-link-url>{url}</span>
            <button className="shrink-0 rounded-lg p-1 text-slate-500 hover:bg-white" title="نسخ" aria-label="نسخ الرابط" onClick={() => { navigator.clipboard?.writeText(url).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }).catch(() => {}); }}>{copied ? <Check className="h-4 w-4 text-saudi-600" /> : <Copy className="h-4 w-4" />}</button>
          </div>
        ) : (
          <p className="mt-0.5 text-xs leading-5 text-slate-500">صفحة خاصة يرى فيها المالك كشفه ورصيده والتقرير الذكي لعقاراته، تتحدث تلقائياً مع كل سداد ومصروف وتحويل.</p>
        )}
      </div>
      {token ? (
        <div className="flex flex-wrap items-center gap-2 max-sm:w-full [&>*]:max-sm:flex-1">
          {phone && <a className="btn-saudi justify-center text-sm" href={invite(token)} target="_blank" rel="noreferrer" data-owner-link-wa><WaIcon className="h-4 w-4" /> إرسال</a>}
          <a className="btn-ghost justify-center text-sm" href={url} target="_blank" rel="noreferrer"><ExternalLink className="h-4 w-4" /> معاينة</a>
          <button className="px-2 text-xs font-semibold text-red-600 hover:underline disabled:opacity-50" disabled={busy} onClick={() => confirm("إيقاف رابط المالك؟ لن يعمل الرابط القديم.") && run(() => closeOwnerPortal(cid, id, token))} data-owner-link-close>إيقاف</button>
        </div>
      ) : (
        <button className="btn-primary max-sm:w-full" disabled={busy || !hasProperties} title={hasProperties ? undefined : "اربط المالك بعقاراته أولاً"}
          onClick={() => { const w = phone ? window.open("about:blank", "_blank") : null; if (w) w.opener = null; run(async () => { try { const t = await openOwnerPortal(cid, id, owner, company); if (w) w.location.href = invite(t); } catch (e) { w?.close(); throw e; } }); }} data-owner-link-open>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Link2 className="h-4 w-4" />} {phone ? "إنشاء الرابط وإرساله" : "إنشاء الرابط"}
        </button>
      )}
    </section>
  );
}

/** Collected rent vs expenses for the six months ending at the shown month. */
function TrendChart({ month, feePct, vatPct, installments, expenses, payouts }: { month: string; feePct: number; vatPct: number; installments: WithId<Installment>[]; expenses: WithId<Expense>[]; payouts: WithId<Payout>[] }) {
  const months = Array.from({ length: 6 }, (_, k) => {
    const [y, m] = month.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1 - (5 - k), 1)).toISOString().slice(0, 7);
  });
  const data = months.map((ym) => {
    const st = buildStatement({ feePct, vatPct, ...monthRange(ym), installments, expenses, payouts });
    return { ym, collected: st.collected, expenses: st.expenses };
  });
  const max = Math.max(1, ...data.flatMap((d) => [d.collected, d.expenses]));
  const [hover, setHover] = useState<number | null>(null);
  if (data.every((d) => !d.collected && !d.expenses)) return null;
  const h = (v: number) => `${Math.max(v ? 3 : 0, (v / max) * 100)}%`;
  return (
    <section className="break-inside-avoid" data-trend>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-bold">التحصيل والمصاريف — آخر 6 أشهر</h2>
        <div className="flex items-center gap-4 text-xs text-slate-500">
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-brand-500" aria-hidden="true" />المحصّل</span>
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-amber-400" aria-hidden="true" />المصاريف</span>
        </div>
      </div>
      <div className="relative">
        <div className="flex h-36 items-end gap-2 border-b border-slate-200 sm:gap-4" dir="ltr">
          {data.map((d, k) => (
            <div key={d.ym} className="relative flex h-full flex-1 cursor-default items-end justify-center gap-0.5 rounded-t-lg hover:bg-slate-50" onMouseEnter={() => setHover(k)} onMouseLeave={() => setHover(null)} onClick={() => setHover(hover === k ? null : k)} data-trend-month>
              <span className="w-1/3 max-w-5 rounded-t bg-brand-500" style={{ height: h(d.collected) }} />
              <span className="w-1/3 max-w-5 rounded-t bg-amber-400" style={{ height: h(d.expenses) }} />
              {hover === k && (
                <div className={`pointer-events-none absolute bottom-full z-10 mb-1 w-40 rounded-xl bg-ink-900 p-2.5 text-xs text-white shadow-lg ${k < 2 ? "left-0" : k > 3 ? "right-0" : "left-1/2 -translate-x-1/2"}`} dir="rtl">
                  <div className="mb-1 font-semibold">{monthLabel(d.ym)}</div>
                  <div className="flex justify-between gap-2"><span className="text-white/70">المحصّل</span><Money h={d.collected} /></div>
                  <div className="flex justify-between gap-2"><span className="text-white/70">المصاريف</span><Money h={d.expenses} /></div>
                </div>
              )}
            </div>
          ))}
        </div>
        <div className="mt-1.5 flex gap-2 text-center text-[11px] text-slate-500 sm:gap-4" dir="ltr">
          {data.map((d) => <div key={d.ym} className={`flex-1 truncate ${d.ym === month ? "font-semibold text-ink-900" : ""}`} dir="rtl">{MONTHS[Number(d.ym.slice(5, 7)) - 1]}</div>)}
        </div>
      </div>
    </section>
  );
}

function Lines({ title, rows, empty, icon: Icon }: { title: string; empty: string; icon: typeof Receipt; rows: { key: string; date: string; label: React.ReactNode; amount: number; onDelete?: () => void }[] }) {
  const total = rows.reduce((a, r) => a + r.amount, 0);
  return (
    <section className="break-inside-avoid" data-lines>
      <h2 className="mb-2 flex items-center justify-between gap-2 font-bold">
        <span className="flex items-center gap-2"><span className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-50 text-brand-700 ring-1 ring-brand-100" aria-hidden="true"><Icon className="h-4 w-4" /></span>{title}{rows.length > 0 && <span className="num rounded-full bg-slate-100 px-2 text-xs font-semibold text-slate-500">{rows.length}</span>}</span>
        {rows.length > 0 && <span className="text-sm font-semibold text-slate-600"><Money h={total} /></span>}
      </h2>
      {rows.length === 0 ? <p className="text-sm text-slate-400">{empty}</p> : (
        <table className="w-full text-sm">
          <tbody className="divide-y divide-slate-100">
            {rows.map((r) => (
              <tr key={r.key}>
                <td className="num w-24 py-2 text-slate-500 max-sm:hidden">{r.date}</td>
                <td className="py-2">{r.label}<div className="num text-xs text-slate-400 sm:hidden">{r.date}</div></td>
                <td className="w-32 whitespace-nowrap py-2 text-end font-semibold max-sm:w-auto max-sm:ps-3"><Money h={r.amount} /></td>
                <td className="no-print w-8 py-2 text-end">{r.onDelete && <button onClick={r.onDelete} className="text-slate-300 hover:text-red-600" aria-label="حذف"><Trash2 className="h-4 w-4" /></button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

/** Several invoice photos at once: each is read, reviewed in one table, and saved as an expense with its photo. */
type BulkRow = { file: File; state: "reading" | "ready" | "error" | "saved"; error?: string; include: boolean; propertyId: string; unitId: string; date: string; amount: string; category: string; description: string };

function BulkExpenses({ ownerId, properties, units, onClose }: { ownerId: string; properties: WithId<Property>[]; units: WithId<Unit>[]; onClose: () => void }) {
  const { cid, user } = useSession();
  const input = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<BulkRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const patch = (i: number, p: Partial<BulkRow>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...p } : r)));

  async function pick(files: FileList | null) {
    if (!files?.length) return;
    const list = Array.from(files).slice(0, 20);
    const start = rows.length;
    setRows((rs) => [...rs, ...list.map((file): BulkRow => ({ file, state: "reading", include: true, propertyId: properties[0]?.id || "", unitId: "", date: todayRiyadh(), amount: "", category: "أخرى", description: "" }))]);
    if (input.current) input.current.value = "";
    // Two at a time: quick, without tripping the service's rate limit.
    let next = 0;
    const worker = async () => {
      while (next < list.length) {
        const k = next++;
        try {
          const d = await readFile<InvoiceDraft>("invoice", list[k]);
          patch(start + k, { state: "ready", date: d.date || todayRiyadh(), amount: d.amount, category: d.category, description: d.description, include: !!d.amount });
        } catch (e) {
          patch(start + k, { state: "error", error: errorText(e), include: false });
        }
      }
    };
    await Promise.all([worker(), worker()]);
  }

  async function saveAll() {
    setErr(null);
    const todo = rows.map((r, i) => ({ r, i })).filter(({ r }) => r.include && r.state !== "saved");
    const bad = todo.find(({ r }) => !properties.some((p) => p.id === r.propertyId) || !(toHalalas(r.amount) > 0) || !r.date);
    if (bad) return setErr(`أكمل العقار والمبلغ والتاريخ في الفاتورة ${bad.i + 1}`);
    setBusy(true);
    for (const { r, i } of todo) {
      try {
        const prop = properties.find((p) => p.id === r.propertyId)!;
        const unit = units.find((u) => u.id === r.unitId);
        const d = doc(collection(db, "companies", cid, "expenses"));
        const attachmentPath = `companies/${cid}/expenses/${d.id}-${r.file.name.replace(/[^\w.\-]/g, "_")}`;
        await uploadBytes(ref(storage, attachmentPath), r.file, { contentType: r.file.type });
        const data: Expense = {
          ownerId, propertyId: prop.id, propertyName: prop.name, ...(unit ? { unitId: unit.id, unitName: unit.name } : {}),
          date: r.date, amount: toHalalas(r.amount), category: r.category, description: r.description.trim(), attachmentPath, createdBy: user!.uid, createdAt: Date.now(),
        };
        await setDoc(d, data);
        patch(i, { state: "saved" });
      } catch (e) {
        patch(i, { state: "error", error: errorText(e) });
      }
    }
    setBusy(false);
  }

  const reading = rows.some((r) => r.state === "reading");
  const count = rows.filter((r) => r.include && r.state !== "saved").length;
  const allSaved = rows.length > 0 && rows.every((r) => r.state === "saved" || !r.include);
  return (
    <Modal open title="قراءة عدة فواتير" onClose={onClose} wide>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dashed border-brand-300 bg-brand-50/60 p-4 text-sm">
          <div><div className="font-semibold">اختر صور الفواتير (حتى 20 مرة واحدة)</div><div className="text-xs text-slate-500">تُقرأ كلها، ثم تراجعها هنا وتحفظها مصاريف مع صورها.</div></div>
          <button className="btn-primary" disabled={busy} onClick={() => input.current?.click()}><ScanText className="h-4 w-4" /> اختيار الصور</button>
          <input ref={input} type="file" multiple accept="image/*,application/pdf" className="hidden" onChange={(e) => pick(e.target.files)} />
        </div>
        {rows.length > 0 && (
          <div className="max-h-[55vh] space-y-3 overflow-y-auto">
            {rows.map((r, i) => (
              <div key={i} className={`rounded-xl border p-3 ${r.state === "saved" ? "border-saudi-200 bg-saudi-50" : r.include ? "border-slate-200" : "border-slate-100 opacity-60"}`}>
                <div className="mb-2 flex items-center justify-between gap-2 text-xs">
                  <label className="flex min-w-0 items-center gap-2">
                    <input type="checkbox" checked={r.include} disabled={r.state === "reading" || r.state === "saved"} onChange={(e) => patch(i, { include: e.target.checked })} aria-label="تضمين" />
                    <span className="truncate font-semibold" title={r.file.name}>{r.file.name}</span>
                  </label>
                  {r.state === "reading" && <span className="shrink-0 text-brand-700"><Loader2 className="inline h-3 w-3 animate-spin" /> نقرأ…</span>}
                  {r.state === "saved" && <span className="shrink-0 font-semibold text-saudi-600">حُفظ</span>}
                  {r.state === "error" && <span className="text-red-700">{r.error}</span>}
                </div>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  <select className="input py-1.5 text-xs" aria-label="العقار" value={r.propertyId} onChange={(e) => patch(i, { propertyId: e.target.value, unitId: "" })}>{properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
                  <select className="input py-1.5 text-xs" aria-label="الوحدة" value={r.unitId} onChange={(e) => patch(i, { unitId: e.target.value })}><option value="">العقار كله</option>{units.filter((u) => u.propertyId === r.propertyId).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select>
                  <input className="input num py-1.5 text-xs" aria-label="التاريخ" type="date" value={r.date} max={todayRiyadh()} onChange={(e) => patch(i, { date: e.target.value })} />
                  <input className="input num py-1.5 text-xs" aria-label="المبلغ" placeholder="المبلغ" type="number" min={0} step="0.01" value={r.amount} onChange={(e) => patch(i, { amount: e.target.value })} />
                  <select className="input py-1.5 text-xs" aria-label="البند" value={r.category} onChange={(e) => patch(i, { category: e.target.value })}>{EXPENSE_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
                  <input className="input py-1.5 text-xs lg:col-span-3" aria-label="الوصف" placeholder="الوصف" value={r.description} onChange={(e) => patch(i, { description: e.target.value })} />
                </div>
              </div>
            ))}
          </div>
        )}
        <ErrorNote text={err} />
        {allSaved ? (
          <button className="btn-primary w-full" onClick={onClose}>تم</button>
        ) : (
          <button className="btn-primary w-full" disabled={busy || reading || count === 0 || !properties.length} onClick={saveAll}>
            {busy ? "جارٍ الحفظ…" : reading ? "ننتظر انتهاء القراءة…" : <>حفظ <span className="num">{count}</span> مصروف</>}
          </button>
        )}
      </div>
    </Modal>
  );
}

function ExpenseForm({ ownerId, properties, units, onClose }: { ownerId: string; properties: WithId<Property>[]; units: WithId<Unit>[]; onClose: () => void }) {
  const { cid, user } = useSession();
  const [f, setF] = useState({ propertyId: properties[0]?.id || "", unitId: "", date: todayRiyadh(), category: EXPENSE_CATEGORIES[0] as string, amount: "", description: "" });
  const [file, setFile] = useState<File | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    const prop = properties.find((p) => p.id === f.propertyId);
    if (!prop) return setErr("اختر العقار");
    const amount = toHalalas(f.amount);
    if (!(amount > 0)) return setErr("أدخل المبلغ");
    if (file && file.size > 15 * 1024 * 1024) return setErr("المرفق أكبر من 15 ميجابايت");
    setBusy(true);
    try {
      const r = doc(collection(db, "companies", cid, "expenses"));
      let attachmentPath: string | undefined;
      if (file) {
        attachmentPath = `companies/${cid}/expenses/${r.id}-${file.name.replace(/[^\w.\-]/g, "_")}`;
        await uploadBytes(ref(storage, attachmentPath), file, { contentType: file.type });
      }
      const unit = units.find((u) => u.id === f.unitId);
      const data: Expense = {
        ownerId,
        propertyId: prop.id,
        propertyName: prop.name,
        ...(unit ? { unitId: unit.id, unitName: unit.name } : {}),
        date: f.date,
        amount,
        category: f.category,
        description: f.description.trim(),
        ...(attachmentPath ? { attachmentPath } : {}),
        createdBy: user!.uid,
        createdAt: Date.now(),
      };
      await setDoc(r, data);
      onClose();
    } catch (e) {
      setErr(errorText(e));
      setBusy(false);
    }
  }
  return (
    <Modal open title="مصروف على العقار" onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        <ReadDocButton<InvoiceDraft>
          kind="invoice"
          label="قراءة الفاتورة من صورة"
          onDraft={(d, picked) => {
            setF((cur) => ({ ...cur, date: d.date || cur.date, amount: d.amount || cur.amount, category: d.category || cur.category, description: d.description || cur.description }));
            setFile(picked);
          }}
        />
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="العقار"><select className="input" value={f.propertyId} onChange={(e) => setF({ ...f, propertyId: e.target.value, unitId: "" })}>{properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
          <Field label="الوحدة (اختياري)">
            <select className="input" value={f.unitId} onChange={set("unitId")}>
              <option value="">العقار كاملاً</option>
              {units.filter((u) => u.propertyId === f.propertyId).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
          </Field>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="التاريخ"><input className="input num" type="date" value={f.date} max={todayRiyadh()} onChange={set("date")} required /></Field>
          <Field label="البند"><select className="input" value={f.category} onChange={set("category")}>{EXPENSE_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></Field>
          <Field label="المبلغ (ر.س)"><input className="input num" type="number" min={0.01} step="0.01" value={f.amount} onChange={set("amount")} required /></Field>
        </div>
        <Field label="الوصف"><input className="input" value={f.description} onChange={set("description")} maxLength={200} placeholder="تغيير مضخة المياه" /></Field>
        <Field label="الفاتورة أو الإيصال" hint="صورة أو PDF">
          <input className="input" type="file" accept="image/*,application/pdf" onChange={(e) => setFile(e.target.files?.[0] || null)} />
          {file && <span className="mt-1 block truncate text-xs text-slate-500">مرفق: {file.name}</span>}
        </Field>
        <p className="text-xs text-slate-400">لا يمكن تعديل القيد بعد حفظه؛ مدير الشركة يستطيع حذفه.</p>
        <ErrorNote text={err} />
        <button className="btn-primary w-full" disabled={busy || !properties.length}>{busy ? "جارٍ الحفظ…" : "حفظ المصروف"}</button>
      </form>
    </Modal>
  );
}

function PayoutForm({ ownerId, suggested, onClose }: { ownerId: string; suggested: number; onClose: () => void }) {
  const { cid, user } = useSession();
  const [f, setF] = useState({ date: todayRiyadh(), amount: suggested ? String(suggested / 100) : "", method: "transfer" as Payout["method"], reference: "", note: "" });
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    const amount = toHalalas(f.amount);
    if (!(amount > 0)) return setErr("أدخل المبلغ");
    setBusy(true);
    try {
      const data: Payout = { ownerId, date: f.date, amount, method: f.method, reference: f.reference.trim(), note: f.note.trim(), createdBy: user!.uid, createdAt: Date.now() };
      await addDoc(collection(db, "companies", cid, "payouts"), data);
      onClose();
    } catch (e) {
      setErr(errorText(e));
      setBusy(false);
    }
  }
  return (
    <Modal open title="تحويل مستحقات للمالك" onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="التاريخ"><input className="input num" type="date" value={f.date} max={todayRiyadh()} onChange={(e) => setF({ ...f, date: e.target.value })} required /></Field>
          <Field label="المبلغ (ر.س)" hint={suggested ? "الرصيد المستحق حتى نهاية الشهر المعروض" : undefined}><input className="input num" type="number" min={0.01} step="0.01" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} required /></Field>
          <Field label="الطريقة">
            <select className="input" value={f.method} onChange={(e) => setF({ ...f, method: e.target.value as Payout["method"] })}>
              <option value="transfer">تحويل بنكي</option><option value="cash">نقداً</option><option value="cheque">شيك</option>
            </select>
          </Field>
        </div>
        <Field label="رقم العملية أو الشيك"><input className="input num text-start" value={f.reference} onChange={(e) => setF({ ...f, reference: e.target.value })} maxLength={60} /></Field>
        <Field label="ملاحظة"><input className="input" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} maxLength={200} /></Field>
        <ErrorNote text={err} />
        <button className="btn-primary w-full" disabled={busy}>حفظ التحويل</button>
      </form>
    </Modal>
  );
}

const AR_MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
const shiftMonth = (ym: string, n: number) => { const [y, m] = ym.split("-").map(Number); return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7); };

/** ‹ ديسمبر 2026 › — previous/next month, never past `max`. */
function MonthStepper({ month, max, onChange }: { month: string; max: string; onChange: (m: string) => void }) {
  const next = shiftMonth(month, 1);
  return (
    <div className="flex items-center gap-1 rounded-xl bg-white p-1 ring-1 ring-slate-200" data-month>
      <button className="rounded-lg px-2.5 py-1.5 text-slate-500 hover:bg-slate-100" onClick={() => onChange(shiftMonth(month, -1))} aria-label="الشهر السابق">›</button>
      <span className="min-w-28 text-center text-sm font-semibold">{AR_MONTHS[Number(month.slice(5, 7)) - 1]} <span className="num">{month.slice(0, 4)}</span></span>
      <button className="rounded-lg px-2.5 py-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-30" disabled={next > max} onClick={() => onChange(next)} aria-label="الشهر التالي">‹</button>
    </div>
  );
}
