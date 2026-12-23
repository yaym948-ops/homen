import { DocsPanel } from "../components/DocsPanel";
import { RemindButton } from "../components/RemindButton";
import { addDoc, collection, doc, orderBy, setDoc, updateDoc, where } from "firebase/firestore";
import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { useEffect, useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { Badge, Empty, ErrorNote, Field, Modal, Money, PageHeader, Ring } from "../components/ui";
import { AlertTriangle, X, ClipboardCopy, Copy, DoorOpen, ExternalLink, Link2, Loader2, MessageCircleQuestion, CalendarDays, Check, FilePlus2, FileText, Hash, Landmark, Phone, Repeat, Search, User } from "lucide-react";
import { ListingSign } from "../components/AppIcons";
import { WaIcon } from "../components/BrandIcons";
import { db, errorText } from "../lib/firebase";
import { storage } from "../lib/storage";
import {
  AR_MONTHS,
  monthLabel,
  diffDays,
  FREQUENCY_LABEL,
  INSTALLMENT_STATUS,
  generateSchedule,
  normalizePhone,
  toHalalas,
  type Contract,
  type Frequency,
  type Installment,
  type OwnerAccount,
  type Property,
  type Unit,
  phoneText,
  addDays,
  todayRiyadh,
} from "../lib/format";
import { useCompanyCollection, type WithId } from "../lib/hooks";
import { useSession } from "../lib/session";
import { PayModal } from "./Payments";
import { renewalDates } from "../../../functions/src/core/dates";
import { safeHref } from "../../../functions/src/core/safeurl";
import { InvoiceButton } from "../components/Invoice";
import { EjarSheet } from "../components/EjarSheet";
import { ReadDocButton } from "../components/ReadDoc";
import { closePortal, openPortal, portalUrl, syncPortal } from "../lib/portal";
import { PORTAL_REQUEST_LABEL, portalInvite, type PortalRequest } from "../../../functions/src/core/portal";
import type { ContractDraft } from "../../../functions/src/core/docread";

const CONTRACT_STATUS = { active: "ساري", ended: "منتهٍ", terminated: "مفسوخ" } as const;

type RenewalFilter = "" | "yes" | "no" | "pending";
/** Where the tenant stands on the WhatsApp renewal question ("" = not asked). */
const renewalState = (c: Contract): RenewalFilter => (c.renewalAnswer ? c.renewalAnswer : c.renewalAskedAt ? "pending" : "");

export function Contracts() {
  const { rows, loading } = useCompanyCollection<Contract>("contracts", [orderBy("createdAt", "desc")]);
  // ?new=1 (the dashboard shortcut) opens the form straight away.
  const [params, setParams] = useSearchParams();
  const [open, setOpenState] = useState(params.get("new") === "1");
  const setOpen = (v: boolean) => { setOpenState(v); if (!v && (params.has("new") || params.has("renew"))) setParams({}, { replace: true }); };
  useEffect(() => { if (params.get("new") === "1") setOpenState(true); }, [params]);
  const [q, setQ] = useState("");
  const [show, setShow] = useState<"active" | "soon" | "done" | "all">("active");
  // Renewal answers (the WhatsApp question): ?renewal=yes|no|pending from the dashboard alert.
  const [ren, setRen] = useState<RenewalFilter>(() => { const r = params.get("renewal"); return r === "yes" || r === "no" || r === "pending" ? r : ""; });
  const today = todayRiyadh();
  const soonEnd = addDays(today, 60);
  const isSoon = (c: Contract) => c.status === "active" && c.endDate <= soonEnd;
  const inTab = (c: Contract) => (ren ? c.status === "active" && renewalState(c) === ren : show === "all" ? true : show === "active" ? c.status === "active" : show === "soon" ? isSoon(c) : c.status !== "active");
  const asked = rows.filter((c) => c.status === "active" && renewalState(c));
  const renCount = (k: RenewalFilter) => asked.filter((c) => renewalState(c) === k).length;
  const pickRen = (k: RenewalFilter) => { setRen(k); setQ(""); if (params.has("renewal")) setParams({}, { replace: true }); };
  const term = q.trim();
  const list = rows.filter((c) => (term ? `${c.tenantName} ${c.unitName} ${c.tenantPhone} ${phoneText(c.tenantPhone)} ${c.ejarNumber ?? ""} ${c.ownerName ?? ""}`.includes(term) : inTab(c)));
  const active = rows.filter((c) => c.status === "active");
  const yearly = active.reduce((a, c) => a + Math.round(c.totalAmount * 365 / Math.max(1, diffDays(c.startDate, c.endDate) + 1)), 0);
  const tabs = [
    { key: "active", label: "سارية", n: active.length },
    { key: "soon", label: "تنتهي خلال 60 يوماً", n: rows.filter(isSoon).length },
    { key: "done", label: "منتهية ومفسوخة", n: rows.length - active.length },
    { key: "all", label: "الكل", n: rows.length },
  ] as const;
  // Overdue money per contract, for a flag on each card.
  const { rows: overdue } = useCompanyCollection<Installment>("installments", [where("status", "in", ["late", "warned", "execution"])]);
  const lateBy = useMemo(() => {
    const m = new Map<string, number>();
    for (const i of overdue) m.set(i.contractId, (m.get(i.contractId) ?? 0) + i.amount);
    return m;
  }, [overdue]);
  const [endMonth, setEndMonth] = useState("");
  const shown = endMonth && !term ? rows.filter((c) => c.status === "active" && c.endDate.slice(0, 7) === endMonth) : list;
  return (
    <div>
      <PageHeader
        title="العقود"
        subtitle="ارفع العقد، ويُنشئ النظام جدول الدفعات ويذكّر المستأجر تلقائياً"
        actions={<button className="btn-primary" onClick={() => setOpen(true)}><FilePlus2 className="h-4 w-4" /> رفع عقد</button>}
      />
      {rows.length > 0 && <Portfolio active={active} yearly={yearly} ended={rows.length - active.length} lateCount={lateBy.size} today={today} month={endMonth} onMonth={(m) => { setEndMonth(m === endMonth ? "" : m); setQ(""); }} />}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="chips flex max-w-full gap-1 rounded-2xl bg-white p-1 text-sm font-semibold shadow-sm ring-1 ring-slate-200/80" data-contract-tabs>
          {tabs.map((t) => {
            const on = show === t.key && !term && !ren && !endMonth;
            return (
              <button key={t.key} onClick={() => { setShow(t.key); pickRen(""); setEndMonth(""); }} className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 py-2 transition ${on ? "bg-ink-900 text-white shadow-sm" : t.key === "soon" && t.n ? "text-amber-700 hover:bg-slate-50" : "text-slate-500 hover:bg-slate-50 hover:text-ink-900"}`}>
                {t.label} <span className={`num rounded-full px-1.5 text-[11px] leading-5 ${on ? "bg-white/15" : t.key === "soon" && t.n ? "bg-amber-50" : "bg-slate-100"}`}>{t.n}</span>
              </button>
            );
          })}
        </div>
        {asked.length > 0 && (
          <div className="chips flex max-w-full items-center gap-1 rounded-2xl bg-white p-1 text-sm font-semibold shadow-sm ring-1 ring-slate-200/80" data-renewal-filter>
            <span className="flex items-center gap-1 whitespace-nowrap px-2 text-xs text-slate-500"><MessageCircleQuestion className="h-3.5 w-3.5" aria-hidden="true" /> التجديد:</span>
            {([["yes", "يرغب", "text-saudi-700"], ["no", "لا يرغب", "text-rose-700"], ["pending", "لم يرد", "text-slate-500"]] as const).map(([k, label, tone]) => (
              <button key={k} data-renewal-chip={k} onClick={() => { pickRen(ren === k ? "" : k); setEndMonth(""); }} className={`whitespace-nowrap rounded-xl px-3 py-2 transition ${ren === k && !term ? "bg-ink-900 text-white" : `${tone} hover:bg-slate-50`}`}>
                {label} <span className="num">({renCount(k)})</span>
              </button>
            ))}
          </div>
        )}
        <div className="relative min-w-[14rem] flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input className="input ps-9" type="search" placeholder="بحث بالاسم أو الوحدة أو الجوال أو رقم إيجار" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      </div>
      {endMonth && !term && (
        <div className="mb-4 flex items-center gap-2 text-sm fade-in" data-end-month>
          <span className="text-slate-500">تنتهي في</span>
          <button className="inline-flex items-center gap-1.5 rounded bg-amber-50 px-3 py-1 font-semibold text-amber-800 ring-1 ring-amber-200" onClick={() => setEndMonth("")}>{monthLabel(endMonth)} <X className="h-3.5 w-3.5" aria-label="إلغاء" /></button>
        </div>
      )}
      {!loading && rows.length === 0 ? (
        <Empty>لا توجد عقود بعد. أضف الوحدات أولاً ثم ارفع العقود.</Empty>
      ) : !loading && shown.length === 0 ? (
        <Empty>{term ? `لا عقد يطابق «${term}».` : ren ? "لا عقود سارية بهذا الرد." : show === "soon" ? "لا عقود تنتهي خلال 60 يوماً." : "لا عقود هنا."}</Empty>
      ) : (
        <ul className="grid grid-cols-1 gap-3 xl:grid-cols-2" data-contracts>
          {shown.map((c) => {
            const days = Math.max(1, diffDays(c.startDate, c.endDate) + 1);
            const gone = Math.min(days, Math.max(0, diffDays(c.startDate, today) + 1));
            const pct = Math.round((gone / days) * 100);
            const left = diffDays(today, c.endDate);
            const soon = isSoon(c);
            const owed = lateBy.get(c.id);
            const ended = c.status !== "active";
            return (
              <li key={c.id}>
                <Link to={`/contracts/${c.id}`} className={`card card-hover group flex h-full flex-col gap-4 p-4 sm:p-5 ${ended ? "opacity-75" : ""}`} data-contract>
                  <div className="flex items-start gap-3">
                    <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-base font-bold text-white shadow-sm ${ended ? "bg-slate-400" : soon ? "bg-amber-500" : "bg-ink-950"}`} aria-hidden="true">{c.tenantName.trim().charAt(0) || "؟"}</span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-bold text-ink-900 group-hover:text-brand-700">{c.tenantName}</div>
                      <div className="truncate text-xs text-slate-500">{c.unitName} · <span className="num">{phoneText(c.tenantPhone)}</span>{c.ownerName && <> · المالك: {c.ownerName}</>}</div>
                    </div>
                    <div className="shrink-0 text-end">
                      <div className="font-bold"><Money h={c.totalAmount} /></div>
                      <div className="text-[11px] text-slate-500">{FREQUENCY_LABEL[c.frequency]}</div>
                    </div>
                  </div>
                  <div>
                    <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                      <span>من <span className="num">{c.startDate}</span></span>
                      <span className={`font-semibold ${soon ? "text-amber-700" : ended ? "text-slate-400" : "text-slate-600"}`}>{ended ? CONTRACT_STATUS[c.status] : left < 0 ? "انتهت مدته" : left === 0 ? "ينتهي اليوم" : <>باقٍ <span className="num">{left}</span> يوماً</>}</span>
                      <span>إلى <span className="num">{c.endDate}</span></span>
                    </div>
                    <div className="relative mt-1.5 h-1.5 rounded-full bg-slate-100">
                      <div className={`h-full rounded-full ${ended ? "bg-slate-300" : soon ? "bg-amber-400" : "bg-brand-500"}`} style={{ width: `${pct}%` }} />
                      {!ended && pct > 0 && pct < 100 && <span className={`absolute top-1/2 h-3 w-3 -translate-y-1/2 translate-x-1/2 rounded-full border-2 border-white shadow ${soon ? "bg-amber-500" : "bg-brand-600"}`} style={{ insetInlineStart: `${pct}%` }} aria-hidden="true" />}
                    </div>
                  </div>
                  {(owed || c.renewalAnswer || soon || ended) && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {owed ? <span className="inline-flex items-center gap-1 rounded bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800 ring-1 ring-amber-100" data-contract-late><AlertTriangle className="h-3 w-3" aria-hidden="true" /> متأخر <Money h={owed} /></span> : null}
                      {c.renewalAnswer && <span data-renewal-badge><Badge tone={c.renewalAnswer === "yes" ? "bg-saudi-50 text-saudi-700" : "bg-rose-50 text-rose-700"}>{c.renewalAnswer === "yes" ? "يرغب بالتجديد" : "لا يرغب بالتجديد"}</Badge></span>}
                      {(soon || ended) && <Badge tone={ended ? "bg-slate-100 text-slate-500" : "bg-amber-50 text-amber-800"}>{ended ? CONTRACT_STATUS[c.status] : "ينتهي قريباً"}</Badge>}
                    </div>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      <ContractForm open={open} unitId={params.get("unit") || ""} renewFrom={rows.find((c) => c.id === params.get("renew"))} onClose={() => setOpen(false)} />
    </div>
  );
}

/** Portfolio at a glance: active leases, their yearly value, and when they run out over the next 12 months. */
function Portfolio({ active, yearly, ended, lateCount, today, month, onMonth }: { active: Contract[]; yearly: number; ended: number; lateCount: number; today: string; month: string; onMonth: (m: string) => void }) {
  const months = Array.from({ length: 12 }, (_, k) => {
    const d = new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1 + k, 1));
    return d.toISOString().slice(0, 7);
  });
  const per = months.map((m) => active.filter((c) => c.endDate.slice(0, 7) === m).length);
  const max = Math.max(1, ...per);
  const soonLimit = addDays(today, 60).slice(0, 7);
  return (
    <section className="mb-6 grid grid-cols-1 overflow-hidden rounded-xl bg-white ring-1 ring-slate-200/70 lg:grid-cols-[minmax(0,17rem)_minmax(0,1fr)]" data-contract-stats>
      <div className="grid grid-cols-2 gap-x-4 gap-y-5 border-slate-100 p-5 max-lg:border-b sm:p-6 lg:grid-cols-1 lg:border-e">
        <div>
          <div className="text-[13px] font-semibold text-slate-500">عقود سارية</div>
          <div className="num mt-1 text-[34px] font-bold leading-none tracking-tight text-ink-900">{active.length}</div>
          <div className="mt-1.5 text-xs text-slate-500">{lateCount ? <span className="font-semibold text-amber-700"><span className="num">{lateCount}</span> عليها متأخرات</span> : "لا متأخرات"} · <span className="num">{ended}</span> منتهية</div>
        </div>
        <div>
          <div className="text-[13px] font-semibold text-slate-500">قيمتها السنوية</div>
          <div className="mt-1 text-2xl font-bold tracking-tight text-saudi-700"><Money h={yearly} /></div>
          <div className="mt-1.5 text-xs text-slate-500">≈ <Money h={Math.round(yearly / 12)} /> شهرياً</div>
        </div>
      </div>
      <div className="min-w-0 p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-bold">متى تنتهي العقود</h2>
          <span className="text-xs text-slate-500">اضغط شهراً لعرض عقوده</span>
        </div>
        <div className="mt-4">
          <div className="flex items-end gap-1 sm:gap-1.5" data-expiry-chart>
            {months.map((m, k) => {
              const n = per[k];
              const near = m <= soonLimit;
              const on = month === m;
              return (
                <button key={m} type="button" disabled={!n} onClick={() => onMonth(m)} aria-pressed={on} aria-label={`${monthLabel(m)}: ${n} عقد`} className="group flex min-w-0 flex-1 flex-col items-center gap-1.5 disabled:cursor-default" data-expiry-month={m}>
                  <span className={`num text-xs font-bold ${n ? near ? "text-amber-700" : "text-ink-900" : "text-transparent"}`}>{n}</span>
                  <span className="flex h-24 w-full items-end justify-center rounded-lg bg-slate-50 px-1 sm:rounded-xl sm:px-1.5 dark:bg-white/5">
                    <span className={`w-full max-w-[1.75rem] rounded-t-lg rounded-b-sm transition ${n ? near ? "bg-amber-400" : "bg-brand-500 group-hover:bg-brand-600" : "bg-slate-200"} ${on ? "ring-2 ring-ink-900 ring-offset-2" : ""}`} style={{ height: n ? `${Math.max(14, (n / max) * 100)}%` : "4px" }} />
                  </span>
                  <span className={`whitespace-nowrap text-[10px] ${k % 2 ? "max-sm:invisible" : ""} ${on ? "font-bold text-ink-900" : "text-slate-500"}`}>{AR_MONTHS[Number(m.slice(5, 7)) - 1]}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

/** 2026-08-01 → 2027-07-31 */
function oneYearEnd(start: string): string {
  const [y, m, d] = start.split("-").map(Number);
  return new Date(Date.UTC(y + 1, m - 1, d - 1)).toISOString().slice(0, 10);
}

function ContractForm({ open, unitId = "", renewFrom, onClose }: { open: boolean; unitId?: string; renewFrom?: Contract; onClose: () => void }) {
  const { cid, user, company } = useSession();
  const { rows: units } = useCompanyCollection<Unit>("units", [where("mode", "==", "long")]);
  const { rows: properties } = useCompanyCollection<Property>("properties");
  const { rows: owners } = useCompanyCollection<OwnerAccount>("owners");
  const [vat, setVat] = useState(false);
  // "" = keep the property's current owner, "new" = add one here, else an owner id.
  const [ownerPick, setOwnerPick] = useState("");
  const [newOwner, setNewOwner] = useState({ name: "", phone: "" });
  const empty = { unitId: "", tenantName: "", tenantNameEn: "", tenantPhone: "", nationalId: "", ejarNumber: "", startDate: "", endDate: "", total: "", frequency: "3" };
  // ?unit=<id> (the «تأجير» button on a vacant unit) picks the unit up front.
  const [f, setF] = useState({ ...empty, unitId });
  // ?renew=<contract id>: the same tenant, unit, rent and payment plan, starting after the current contract.
  const [renewed, setRenewed] = useState<string | null>(null);
  useEffect(() => {
    if (!renewFrom || renewed === renewFrom.tenantPhone + renewFrom.endDate) return;
    setRenewed(renewFrom.tenantPhone + renewFrom.endDate);
    setF({
      ...empty,
      unitId: renewFrom.unitId,
      tenantName: renewFrom.tenantName,
      tenantNameEn: renewFrom.tenantNameEn || "",
      tenantPhone: phoneText(renewFrom.tenantPhone),
      ...renewalDates(renewFrom),
      total: String(renewFrom.totalAmount / 100),
      frequency: String(renewFrom.frequency),
    });
    setVat(!!renewFrom.vat);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [renewFrom]);
  const [file, setFile] = useState<File | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof empty) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  const preview = useMemo(() => {
    try {
      if (!f.startDate || !f.endDate || !(Number(f.total) > 0)) return null;
      return generateSchedule({ startDate: f.startDate, endDate: f.endDate, totalAmount: toHalalas(f.total), frequency: Number(f.frequency) as Frequency });
    } catch {
      return null;
    }
  }, [f.startDate, f.endDate, f.total, f.frequency]);

  const unitSel = units.find((u) => u.id === f.unitId);
  const propSel = unitSel ? properties.find((p) => p.id === unitSel.propertyId) : undefined;
  const currentOwner = propSel?.ownerId ? owners.find((o) => o.id === propSel.ownerId) : undefined;
  // Renewing: the old contract's owner, when the property has none set.
  const ownerId = ownerPick || currentOwner?.id || (renewFrom?.ownerId && owners.some((o) => o.id === renewFrom.ownerId) ? renewFrom.ownerId : "");
  const moving = !!(currentOwner && ownerPick && ownerPick !== "new" && ownerPick !== currentOwner.id) || !!(currentOwner && ownerPick === "new");

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    if (!ownerId) return setErr("اختر مالك الوحدة");
    let ownerPhone = "";
    if (ownerId === "new") {
      if (!newOwner.name.trim()) return setErr("أدخل اسم المالك");
      ownerPhone = normalizePhone(newOwner.phone) || "";
      if (!ownerPhone) return setErr("رقم جوال المالك غير صحيح");
    }
    const phone = normalizePhone(f.tenantPhone);
    if (!phone) return setErr("رقم جوال المستأجر غير صحيح");
    if (!preview) return setErr("تحقق من التواريخ وقيمة العقد");
    const unit = units.find((u) => u.id === f.unitId);
    if (!unit) return setErr("اختر الوحدة");
    setBusy(true);
    try {
      // The owner is linked to the unit's property, so all its units (and their rent) go to their statement.
      let oid = ownerId;
      let oname = owners.find((o) => o.id === ownerId)?.name || "";
      if (ownerId === "new") {
        const data: OwnerAccount = { name: newOwner.name.trim(), phone: ownerPhone, iban: "", managementFeePct: 5, createdAt: Date.now() };
        oid = (await addDoc(collection(db, "companies", cid, "owners"), data)).id;
        oname = data.name;
      }
      if (propSel && propSel.ownerId !== oid) await updateDoc(doc(db, "companies", cid, "properties", propSel.id), { ownerId: oid });
      const tenantRef = await addDoc(collection(db, "companies", cid, "tenants"), { name: f.tenantName, phone, ...(f.nationalId ? { nationalId: f.nationalId } : {}) });
      const contractRef = doc(collection(db, "companies", cid, "contracts"));
      let fileFields = {};
      if (file) {
        const path = `companies/${cid}/contracts/${contractRef.id}-${file.name.replace(/[^\w.\-]/g, "_")}`;
        await uploadBytes(ref(storage, path), file, { contentType: file.type });
        fileFields = { filePath: path, fileUrl: await getDownloadURL(ref(storage, path)) };
      }
      const contract: Contract = {
        unitId: unit.id,
        unitName: unit.name,
        tenantId: tenantRef.id,
        ownerId: oid,
        ownerName: oname,
        tenantName: f.tenantName,
        ...(f.tenantNameEn.trim() ? { tenantNameEn: f.tenantNameEn.trim().replace(/\s+/g, " ") } : {}),
        tenantPhone: phone,
        ...(f.ejarNumber ? { ejarNumber: f.ejarNumber } : {}),
        startDate: f.startDate,
        endDate: f.endDate,
        totalAmount: toHalalas(f.total),
        frequency: Number(f.frequency) as Frequency,
        ...(vat && company?.vatNumber ? { vat: true } : {}),
        status: "active",
        createdAt: Date.now(),
        createdBy: user!.uid,
        ...fileFields,
      };
      await setDoc(contractRef, contract);
      setF(empty);
      setFile(null);
      setVat(false);
      setOwnerPick("");
      setNewOwner({ name: "", phone: "" });
      onClose();
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} title={renewFrom ? `تجديد عقد ${renewFrom.tenantName}` : "رفع عقد إيجار"} onClose={onClose} wide>
      {renewFrom && <p className="mb-4 rounded-xl bg-brand-50 px-3 py-2 text-sm text-brand-800" data-renew-note>عبّأنا البيانات من العقد الحالي، والمدة تبدأ بعد انتهائه في <span className="num">{renewFrom.endDate}</span>. عدّل ما تحتاج ثم احفظ.</p>}
      <form onSubmit={save} className="grid gap-4 md:grid-cols-2">
        <div className="md:col-span-2">
          <ReadDocButton<ContractDraft>
            kind="contract"
            label="قراءة العقد من صورة أو PDF"
            onDraft={(d, picked) => {
              // Match the unit by the name written on the contract ("شقة 12" / "12").
              const n = (t: string) => t.replace(/\s+/g, " ").trim();
              const unit = d.unitName ? units.find((u) => n(u.name) === n(d.unitName)) || units.find((u) => n(u.name).endsWith(` ${n(d.unitName).split(" ").pop()}`)) : undefined;
              setF((cur) => ({
                ...cur,
                unitId: unit?.id || cur.unitId,
                tenantName: d.tenantName || cur.tenantName,
                tenantPhone: d.tenantPhone || cur.tenantPhone,
                nationalId: d.nationalId || cur.nationalId,
                ejarNumber: d.ejarNumber || cur.ejarNumber,
                startDate: d.startDate || cur.startDate,
                endDate: d.endDate || cur.endDate,
                total: d.total || cur.total,
                frequency: d.frequency || cur.frequency,
              }));
              setFile(picked);
            }}
          />
        </div>
        <Field label="الوحدة">
          <select className="input" value={f.unitId} onChange={(e) => { set("unitId")(e); setOwnerPick(""); }} required>
            <option value="">{units.length ? "اختر وحدة (إيجار طويل)" : "لا وحدات إيجار طويل بعد"}</option>
            {/* Grouped by property: «شقة 1» alone is ambiguous across buildings. Vacant units first. */}
            {[...properties.filter((p) => units.some((u) => u.propertyId === p.id)).sort((a, b) => a.name.localeCompare(b.name, "ar")), ...(units.some((u) => !properties.some((p) => p.id === u.propertyId)) ? [{ id: "", name: "بدون عقار" } as WithId<Property>] : [])].map((p) => (
              <optgroup key={p.id || "none"} label={p.name}>
                {units.filter((u) => (p.id ? u.propertyId === p.id : !properties.some((x) => x.id === u.propertyId)))
                  .sort((a, b) => Number(a.status === "rented") - Number(b.status === "rented") || a.name.localeCompare(b.name, "ar", { numeric: true }))
                  .map((u) => <option key={u.id} value={u.id}>{u.name}{u.status === "rented" ? " — مؤجرة" : ""}</option>)}
              </optgroup>
            ))}
          </select>
        </Field>
        <Field label="المالك" hint={propSel ? `يُربط بعقار «${propSel.name}» وكل وحداته، وتدخل إيجاراتها في كشفه` : "اختر الوحدة أولاً"}>
          <select className="input" value={ownerId} onChange={(e) => setOwnerPick(e.target.value)} required disabled={!propSel}>
            <option value="">اختر المالك</option>
            {owners.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
            <option value="new">+ مالك جديد</option>
          </select>
          {moving && <span className="mt-1 block text-xs text-amber-700">العقار مرتبط حالياً بـ {currentOwner!.name}، وسينتقل مع كل وحداته للمالك الجديد.</span>}
        </Field>
        {ownerId === "new" && (
          <>
            <Field label="اسم المالك"><input className="input" value={newOwner.name} onChange={(e) => setNewOwner({ ...newOwner, name: e.target.value })} required maxLength={100} /></Field>
            <Field label="جوال المالك (واتساب)" hint="العمولة 5% افتراضياً، تعدّلها من صفحة الملاك"><input className="input num text-start" value={newOwner.phone} onChange={(e) => setNewOwner({ ...newOwner, phone: e.target.value })} placeholder="05XXXXXXXX" required /></Field>
          </>
        )}
        <Field label="اسم المستأجر"><input className="input" value={f.tenantName} onChange={set("tenantName")} required /></Field>
        <Field label="جوال المستأجر (واتساب)"><input className="input num text-start" value={f.tenantPhone} onChange={set("tenantPhone")} placeholder="05XXXXXXXX" required /></Field>
        <Field label="دورية الدفع">
          <select className="input" value={f.frequency} onChange={set("frequency")}>
            {[1, 3, 6, 12].map((n) => <option key={n} value={n}>{FREQUENCY_LABEL[n]}</option>)}
          </select>
        </Field>
        <Field label="بداية العقد"><input className="input num" type="date" value={f.startDate} onChange={(e) => {
          // A new start date suggests a one-year term when the end is still empty.
          const v = e.target.value;
          setF((cur) => ({ ...cur, startDate: v, endDate: cur.endDate || (v ? oneYearEnd(v) : "") }));
        }} required /></Field>
        <Field label="نهاية العقد"><input className="input num" type="date" value={f.endDate} onChange={set("endDate")} required /></Field>
        <Field label="قيمة العقد كاملة (ريال)"><input className="input num" type="number" min={1} step="0.01" value={f.total} onChange={set("total")} required /></Field>
        <details className="md:col-span-2 rounded-xl border border-slate-200 px-4 py-3" open={!!(f.ejarNumber || f.tenantNameEn || f.nationalId || file)} data-optional>
          <summary className="cursor-pointer text-sm font-semibold text-slate-600">تفاصيل اختيارية: رقم إيجار، الهوية، الاسم بالإنجليزية، ملف العقد</summary>
          <div className="mt-3 grid gap-4 md:grid-cols-2">
        <Field label="رقم عقد إيجار" hint="رقم توثيق العقد في منصة إيجار"><input className="input num" value={f.ejarNumber} onChange={set("ejarNumber")} /></Field>
        <Field label="رقم الهوية / الإقامة"><input className="input num" value={f.nationalId} onChange={set("nationalId")} /></Field>
        <Field label="الاسم بالإنجليزية (اختياري)" hint="كما يظهر في الحوالات البنكية، لمطابقة كشف البنك"><input className="input" dir="ltr" value={f.tenantNameEn} onChange={set("tenantNameEn")} placeholder="SALEM AHMED ALGHAMDI" /></Field>
        <Field label="ملف العقد (PDF أو صورة)">
          <input className="input" type="file" accept="application/pdf,image/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          {file && <span className="mt-1 block truncate text-xs text-slate-500">مرفق: {file.name}</span>}
        </Field>
          </div>
        </details>
        {company?.vatNumber && (
          <label className="md:col-span-2 flex items-center gap-2 text-sm">
            <input type="checkbox" checked={vat} onChange={(e) => setVat(e.target.checked)} />
            عقد تجاري خاضع لضريبة القيمة المضافة <span className="text-slate-500">(القيمة شاملة الضريبة، وتصدر فواتيره ضريبية)</span>
          </label>
        )}
        {preview && (
          <div className="md:col-span-2 rounded-xl bg-brand-50 p-4">
            <div className="mb-2 text-sm font-semibold text-brand-800">جدول الدفعات: {preview.length} دفعات</div>
            <div className="flex flex-wrap gap-2 text-xs">
              {preview.map((p) => (
                <span key={p.seq} className="rounded-lg bg-white px-2 py-1"><span className="num">{p.dueDate}</span> · <Money h={p.amount} /></span>
              ))}
            </div>
          </div>
        )}
        <div className="md:col-span-2 space-y-3">
          <ErrorNote text={err} />
          <button className="btn-primary w-full" disabled={busy}>{busy ? "جارٍ الحفظ…" : "حفظ العقد وإنشاء الدفعات"}</button>
        </div>
      </form>
    </Modal>
  );
}

const dayOf = (ms: number) => new Date(ms + 3 * 3600_000).toISOString().slice(0, 10);

/** The tenant's answer to the automatic WhatsApp renewal question. */
function RenewalCard({ contract }: { contract: Contract }) {
  const a = contract.renewalAnswer;
  return (
    <section className={`card space-y-2 ${a === "yes" ? "ring-saudi-200" : a === "no" ? "ring-rose-200" : ""}`} data-renewal-card>
      <h2 className="flex items-center gap-2 font-bold"><MessageCircleQuestion className="h-4 w-4 text-brand-600" aria-hidden="true" /> رغبة التجديد</h2>
      {a ? (
        <p className="text-sm" data-renewal-answer={a}>
          <Badge tone={a === "yes" ? "bg-saudi-50 text-saudi-700" : "bg-rose-50 text-rose-700"}>{a === "yes" ? "يرغب بالتجديد" : "لا يرغب بالتجديد"}</Badge>
          {contract.renewalAnsweredAt && <span className="ms-2 text-xs text-slate-500">ردّ في <span className="num">{dayOf(contract.renewalAnsweredAt)}</span></span>}
        </p>
      ) : (
        <p className="text-sm text-slate-600" data-renewal-answer="pending">بانتظار رد المستأجر</p>
      )}
      {contract.renewalAskedAt && <p className="text-xs text-slate-500">سُئل عبر واتساب في <span className="num">{dayOf(contract.renewalAskedAt)}</span></p>}
    </section>
  );
}

export function ContractDetail() {
  const { id = "" } = useParams();
  const { cid, company } = useSession();
  const { rows: contracts } = useCompanyCollection<Contract>("contracts");
  const contract = contracts.find((c) => c.id === id);
  const { rows: insts } = useCompanyCollection<Installment>("installments", [where("contractId", "==", id), orderBy("seq")], [id]);
  const [pay, setPay] = useState<(Installment & { id: string }) | null>(null);
  const [ejar, setEjar] = useState(false);
  // Keep the tenant's portal copy in step with what the office sees.
  const portalKey = contract?.portalToken ? JSON.stringify([contract, insts.map((i) => [i.id, i.status, i.paidAt, i.paidAmount, i.extendedUntil, i.invoiceToken])]) : "";
  useEffect(() => {
    if (!portalKey || !contract || !insts.length) return;
    syncPortal(cid, id, company, { contract, insts }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [portalKey]);
  if (!contract) return <p className="text-slate-500">جارٍ التحميل…</p>;
  const today = todayRiyadh();
  const paidInsts = insts.filter((i) => i.status === "paid");
  const paid = paidInsts.reduce((a, i) => a + (i.paidAmount ?? i.amount), 0);
  const active = contract.status === "active";
  const span = Math.max(1, diffDays(contract.startDate, contract.endDate));
  const gone = Math.min(span, Math.max(0, diffDays(contract.startDate, today)));
  const left = diffDays(today, contract.endDate);
  const soon = active && left <= 60;
  const late = insts.filter((i) => i.status !== "paid" && (i.extendedUntil ?? i.dueDate) < today);
  const pct = contract.totalAmount ? Math.round((paid / contract.totalAmount) * 100) : 0;
  return (
    <div>
      <PageHeader
        title={`عقد ${contract.tenantName}`}
        subtitle={<>{contract.unitName} · من <span className="num">{contract.startDate}</span> إلى <span className="num">{contract.endDate}</span></>}
        actions={
          <>
            <button type="button" className="btn-ghost" onClick={() => setEjar(true)} data-ejar-open><ClipboardCopy className="h-4 w-4" /> نسخ إلى إيجار</button>
            {safeHref(contract.fileUrl) && <a className="btn-ghost" href={safeHref(contract.fileUrl)} target="_blank" rel="noreferrer"><FileText className="h-4 w-4" /> ملف العقد</a>}
            {(active || contract.status === "ended") && diffDays(todayRiyadh(), contract.endDate) <= 60 && !contracts.some((c) => c.id !== id && c.unitId === contract.unitId && c.startDate > contract.endDate && c.status === "active") && (
              <Link className="btn-primary" to={`/contracts?new=1&renew=${id}`} data-renew><Repeat className="h-4 w-4" /> تجديد العقد</Link>
            )}
            {(active || contract.status === "ended") && diffDays(todayRiyadh(), contract.endDate) <= 60 && contract.renewalAnswer !== "yes" && !contracts.some((c) => c.id !== id && c.unitId === contract.unitId && c.startDate > contract.endDate && c.status === "active") && (
              <Link className="btn-ghost" to={`/broker?unit=${contract.unitId}`} data-list-unit-contract><ListingSign className="h-4 w-4" /> اعرض الوحدة للإيجار</Link>
            )}
            {active && (
              <button className="btn-danger" onClick={() => confirm("إنهاء العقد؟ لن تُرسل تذكيرات للدفعات غير المسددة.") && updateDoc(doc(db, "companies", cid, "contracts", id), { status: "ended" })}>
                إنهاء العقد
              </button>
            )}
          </>
        }
      />

      <section className="relative mb-6 overflow-hidden rounded-2xl bg-ink-900 p-5 text-white sm:p-7" data-hero data-contract-hero>
        <div className="relative grid items-center gap-6 lg:grid-cols-[minmax(0,1fr)_auto]">
          <div className="min-w-0">
            <div className="flex items-center gap-3.5">
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#E9C873] text-xl font-bold text-ink-900 shadow-sm" aria-hidden="true">{contract.tenantName.trim().charAt(0) || "؟"}</span>
              <div className="min-w-0">
                <div className="truncate text-xl font-bold text-white sm:text-2xl">{contract.tenantName}</div>
                <div className="text-sm text-white/70">{contract.unitName} · <a className="num hover:text-white" href={`https://wa.me/${contract.tenantPhone}`} target="_blank" rel="noreferrer">{phoneText(contract.tenantPhone)}</a></div>
              </div>
              <span className={`ms-auto shrink-0 rounded px-3 py-1 text-xs font-semibold ${!active ? "bg-white/10 text-white/80 ring-1 ring-white/15" : soon ? "bg-amber-300 text-amber-950" : "bg-saudi-400/20 text-[#7FE0B0] ring-1 ring-saudi-300/30"}`}>{!active ? CONTRACT_STATUS[contract.status] : soon ? "ينتهي قريباً" : "ساري"}</span>
            </div>
            <div className="mt-6 max-w-2xl" data-contract-period>
              <div className="flex justify-between text-xs text-white/60"><span>من <span className="num">{contract.startDate}</span></span><span>إلى <span className="num">{contract.endDate}</span></span></div>
              <div className="relative mt-2 h-2 rounded-full bg-white/10">
                <div className={`h-full rounded-full ${soon ? "bg-amber-400" : "bg-brand-500"}`} style={{ width: `${(gone / span) * 100}%` }} />
                {active && gone > 0 && gone < span && <span className="absolute top-1/2 h-3.5 w-3.5 -translate-y-1/2 translate-x-1/2 rounded-full border-2 border-ink-900 bg-white shadow" style={{ insetInlineStart: `${(gone / span) * 100}%` }} aria-hidden="true" />}
              </div>
              <div className="mt-2 text-sm font-semibold text-white">{!active ? CONTRACT_STATUS[contract.status] : left < 0 ? "انتهت مدته" : left === 0 ? "ينتهي اليوم" : <>باقٍ <span className="num">{left}</span> يوماً</>}</div>
            </div>
          </div>
          <div className="flex items-center gap-4 rounded-3xl bg-white/[0.07] p-4 ring-1 ring-white/12 backdrop-blur-md max-lg:w-full sm:p-5">
            <div className="relative h-20 w-20 shrink-0">
              <Ring pct={pct} className="h-20 w-20" track="rgba(255,255,255,0.12)" color="#E9C873" width={9} label={`محصّل ${pct}%`} />
              <span className="num absolute inset-0 flex items-center justify-center text-lg font-bold text-[#F1D78C]">{pct}%</span>
            </div>
            <div>
              <div className="text-xs font-semibold text-white/60">المحصّل من قيمة العقد</div>
              <div className="mt-0.5 text-xl font-bold text-white"><Money h={paid} /></div>
              <div className="text-xs text-white/60">من <Money h={contract.totalAmount} /></div>
            </div>
          </div>
        </div>
        <div className="relative mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-2xl bg-white/10 ring-1 ring-white/10 sm:grid-cols-4" data-contract-kpis>
          {[
            { label: "قيمة العقد", v: <Money h={contract.totalAmount} /> },
            { label: "المتبقي", v: <Money h={Math.max(0, contract.totalAmount - paid)} /> },
            { label: "الدفعات المسددة", v: <><span className="num">{paidInsts.length}</span> <span className="text-sm font-semibold text-white/50">من <span className="num">{insts.length}</span></span></> },
            { label: "متأخرة", v: late.length ? <span className="text-amber-300"><Money h={late.reduce((a, i) => a + i.amount, 0)} /></span> : <span className="text-white/50">لا شيء</span> },
          ].map((k) => (
            <div key={k.label} className="bg-ink-900/60 px-4 py-3">
              <div className="text-[11px] font-medium text-white/55">{k.label}</div>
              <div className="mt-0.5 truncate text-base font-bold text-white sm:text-lg">{k.v}</div>
            </div>
          ))}
        </div>
      </section>

      {active && !contract.ejarNumber && (
        <div className="mb-6 flex flex-wrap items-center gap-3 rounded-2xl bg-lavender-50 px-4 py-3 ring-1 ring-lavender-200 dark:bg-white/[0.04] dark:ring-white/10" data-ejar-pending>
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-brand-700 ring-1 ring-lavender-200 dark:bg-white/10 dark:text-[#8FD1AE] dark:ring-white/10"><ClipboardCopy className="h-4 w-4" /></span>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-bold">لم يُسجَّل في إيجار بعد</div>
            <div className="text-xs text-slate-500">انسخ بيانات العقد إلى منصة إيجار، ثم احفظ رقم العقد هنا.</div>
          </div>
          <button type="button" className="btn-primary" onClick={() => setEjar(true)} data-ejar-pending-open>نسخ إلى إيجار</button>
        </div>
      )}
      {ejar && <EjarSheet cid={cid} id={id} contract={contract} insts={insts} onClose={() => setEjar(false)} />}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <section className="card p-0" data-installments>
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <h2 className="font-bold">جدول الدفعات</h2>
            <span className="text-xs text-slate-500">{FREQUENCY_LABEL[contract.frequency] ?? ""}</span>
          </div>
          <ol className="relative px-5 py-4">
            {insts.map((i, k) => {
              const due = i.extendedUntil ?? i.dueDate;
              const isPaid = i.status === "paid";
              const isLate = !isPaid && due < today;
              const d = diffDays(today, due);
              return (
                <li key={i.id} className="relative flex gap-4 pb-5 last:pb-0" data-inst>
                  {k < insts.length - 1 && <span className={`absolute start-[15px] top-8 bottom-0 w-0.5 ${isPaid ? "bg-saudi-200" : "bg-slate-200"}`} aria-hidden="true" />}
                  <span className={`relative z-[1] flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold ring-4 ring-white ${isPaid ? "bg-saudi-500 text-white" : isLate ? "bg-amber-400 text-amber-950" : "bg-slate-100 text-slate-500"}`} aria-hidden="true">{isPaid ? <Check className="h-4 w-4" /> : <span className="num">{i.seq}</span>}</span>
                  <div className={`flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl p-3.5 ring-1 ${isLate ? "bg-amber-50/60 ring-amber-200/70" : "bg-slate-50/70 ring-slate-200/70"}`}>
                    <div className="min-w-0 flex-1 basis-40">
                      <div className="font-semibold">الدفعة <span className="num">{i.seq}</span> من <span className="num">{i.count}</span></div>
                      <div className={`text-xs ${isLate ? "font-semibold text-amber-700" : "text-slate-500"}`}>
                        <span className="num">{i.dueDate}</span>
                        {i.extendedUntil && <span className="text-brand-700"> · مهلة حتى <span className="num">{i.extendedUntil}</span></span>}
                        {isPaid ? (i.paidAt ? <> · سُددت <span className="num">{new Date(i.paidAt).toLocaleDateString("en-CA", { timeZone: "Asia/Riyadh" })}</span></> : null) : isLate ? <> · متأخرة <span className="num">{-d}</span> يوماً</> : d === 0 ? " · تستحق اليوم" : d <= 30 ? <> · بعد <span className="num">{d}</span> يوماً</> : null}
                      </div>
                      {i.sent.length > 0 && <div className="mt-0.5 text-[11px] text-slate-400">أُرسلت <span className="num">{i.sent.length}</span> {i.sent.length === 1 ? "رسالة" : "رسائل"}</div>}
                    </div>
                    <div className="text-end">
                      <div className="font-bold"><Money h={isPaid ? i.paidAmount ?? i.amount : i.amount} /></div>
                      <Badge tone={INSTALLMENT_STATUS[i.status].tone}>{INSTALLMENT_STATUS[i.status].label}</Badge>
                    </div>
                    <div className="flex w-full flex-wrap items-center justify-end gap-3 border-t border-slate-200/70 pt-2.5 sm:w-auto sm:border-0 sm:pt-0">
                      {!isPaid && i.dueDate <= addDays(today, 7) && <RemindButton inst={i} />}
                      <InvoiceButton inst={i} contract={contract} />
                      {!isPaid && <button className="btn-saudi px-3 py-1.5 text-sm" onClick={() => setPay(i)}>تسجيل سداد</button>}
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        </section>

        <aside className="space-y-4">
          <section className="card space-y-3" data-contract-info>
            <h2 className="font-bold">بيانات العقد</h2>
            <dl className="space-y-2.5 text-sm">
              <div className="flex items-start gap-2"><User className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" /><dt className="text-slate-500">المستأجر:</dt><dd className="min-w-0 font-semibold">{contract.tenantName}</dd></div>
              <div className="flex items-start gap-2"><Phone className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" /><dt className="text-slate-500">الجوال:</dt><dd><a className="num font-semibold text-brand-700" href={`https://wa.me/${contract.tenantPhone}`} target="_blank" rel="noreferrer">{phoneText(contract.tenantPhone)}</a></dd></div>
              <div className="flex items-start gap-2"><Landmark className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" /><dt className="text-slate-500">المالك:</dt><dd className="min-w-0 font-semibold">{contract.ownerId ? <Link className="text-brand-700" to={`/owners/${contract.ownerId}`}>{contract.ownerName}</Link> : <ContractOwnerPicker cid={cid} contract={contract} id={id} />}</dd></div>
              <div className="flex items-start gap-2"><CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" /><dt className="text-slate-500">المدة:</dt><dd className="font-semibold"><span className="num">{contract.startDate}</span> ← <span className="num">{contract.endDate}</span></dd></div>
              <div className="flex items-start gap-2"><Repeat className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" /><dt className="text-slate-500">الدفع:</dt><dd className="font-semibold">{FREQUENCY_LABEL[contract.frequency] ?? "—"}</dd></div>
              {contract.ejarNumber && <div className="flex items-start gap-2"><Hash className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" /><dt className="text-slate-500">رقم إيجار:</dt><dd className="num font-semibold">{contract.ejarNumber}</dd></div>}
            </dl>
          </section>
          <PortalCard cid={cid} id={id} contract={contract} insts={insts} />
          <DocsPanel link={{ type: "contract", id, label: `${contract.tenantName} · ${contract.unitName}` }} />
          {(contract.renewalAskedAt || contract.renewalAnswer) && <RenewalCard contract={contract} />}
          <section className="card space-y-3">
            <h2 className="font-bold">التحصيل والفواتير</h2>
            <PayerNames cid={cid} id={id} contract={contract} />
            {company?.vatNumber && (
              <label className="flex items-start gap-2 rounded-xl bg-slate-50 p-3 text-sm ring-1 ring-slate-200/70">
                <input type="checkbox" className="mt-1" checked={!!contract.vat} onChange={(e) => updateDoc(doc(db, "companies", cid, "contracts", id), { vat: e.target.checked }).catch((er) => alert(errorText(er)))} />
                <span>عقد تجاري خاضع لضريبة القيمة المضافة — فواتيره ضريبية مبسطة (المبالغ شاملة الضريبة)</span>
              </label>
            )}
          </section>
        </aside>
      </div>
      <PayModal inst={pay} onClose={() => setPay(null)} />
    </div>
  );
}

/** The tenant's own page: create the link, send it on WhatsApp, stop it; and the requests sent from it. */
function PortalCard({ cid, id, contract, insts }: { cid: string; id: string; contract: Contract; insts: (Installment & { id: string })[] }) {
  const { company } = useSession();
  const { rows: requests } = useCompanyCollection<PortalRequest>("portalRequests", [where("contractId", "==", id), orderBy("at", "desc")], [id]);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const token = contract.portalToken;
  const url = token ? portalUrl(token) : "";
  async function run(f: () => Promise<unknown>) { setBusy(true); try { await f(); } catch (e) { alert(errorText(e)); } finally { setBusy(false); } }
  const invite = (t: string) => `https://wa.me/${contract.tenantPhone}?text=${encodeURIComponent(portalInvite({ tenantName: contract.tenantName, unitName: contract.unitName, office: { name: company?.displayName || company?.name || "المكتب" } }, portalUrl(t)))}`;
  return (
    <section className="card space-y-3" data-portal-card>
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-bold"><DoorOpen className="h-5 w-5 text-brand-600" /> صفحة المستأجر</h2>
        {token && <span className="rounded bg-saudi-50 px-2 py-0.5 text-[11px] font-semibold text-saudi-700">مفعّلة</span>}
      </div>
      {!token ? (
        <>
          <p className="text-sm text-slate-500">رابط خاص يرى فيه المستأجر عقده ودفعاته وفواتيره، ويرسل منه طلبات الصيانة والاستفسارات، بلا تسجيل دخول.</p>
          <button className="btn-primary w-full" disabled={busy || !insts.length} onClick={() => { const w = window.open("about:blank", "_blank"); if (w) w.opener = null; run(async () => { try { const t = await openPortal(cid, id, contract, insts, company); if (w) w.location.href = invite(t); } catch (e) { w?.close(); throw e; } }); }} data-portal-open>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Link2 className="h-4 w-4" />} إنشاء الرابط وإرساله للمستأجر
          </button>
        </>
      ) : (
        <>
          <div className="flex items-center gap-2 rounded-xl bg-slate-50 p-2 ring-1 ring-slate-200/70">
            <span className="num min-w-0 flex-1 truncate text-xs text-slate-600" dir="ltr" data-portal-url>{url}</span>
            <button className="rounded-lg p-1.5 text-slate-500 hover:bg-white" title="نسخ" aria-label="نسخ الرابط" onClick={() => { navigator.clipboard?.writeText(url).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }).catch(() => {}); }}>{copied ? <Check className="h-4 w-4 text-saudi-600" /> : <Copy className="h-4 w-4" />}</button>
          </div>
          <div className="flex flex-wrap gap-2">
            <a className="btn-saudi flex-1 justify-center text-sm" href={invite(token)} target="_blank" rel="noreferrer" data-portal-send-wa><WaIcon className="h-4 w-4" /> إرسال واتساب</a>
            <a className="btn-ghost text-sm" href={url} target="_blank" rel="noreferrer"><ExternalLink className="h-4 w-4" /> معاينة</a>
          </div>
          <button className="text-xs font-semibold text-red-600 hover:underline disabled:opacity-50" disabled={busy} onClick={() => confirm("إيقاف الرابط؟ لن يعمل الرابط القديم، ويمكنك إنشاء رابط جديد لاحقاً.") && run(() => closePortal(cid, id, token))} data-portal-close>إيقاف الرابط</button>
        </>
      )}
      {requests.length > 0 && (
        <div className="space-y-2 border-t border-slate-100 pt-3" data-portal-requests>
          <h3 className="text-sm font-bold">طلبات المستأجر</h3>
          {requests.slice(0, 8).map((r) => (
            <div key={r.id} className={`rounded-xl p-2.5 text-sm ring-1 ${r.status === "new" ? "bg-amber-50 ring-amber-200" : "bg-slate-50 ring-slate-200/70"}`} data-portal-request-item={r.status}>
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold">{PORTAL_REQUEST_LABEL[r.kind] ?? r.kind}</span>
                <span className="num text-slate-400">{new Date(r.at).toLocaleDateString("en-CA", { timeZone: "Asia/Riyadh" })}</span>
              </div>
              <p className="mt-1 whitespace-pre-line text-slate-700">{r.text}</p>
              <div className="mt-1.5 flex justify-end">
                <button className="text-xs font-semibold text-brand-700 hover:underline" onClick={() => updateDoc(doc(db, "companies", cid, "portalRequests", r.id), { status: r.status === "new" ? "done" : "new" }).catch((e) => alert(errorText(e)))} data-portal-request-toggle>{r.status === "new" ? "تمت المعالجة ✓" : "إعادة فتح"}</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

/** The names the tenant pays under, used to match bank statement transfers. */
function PayerNames({ cid, id, contract }: { cid: string; id: string; contract: Contract }) {
  const learned = contract.payerNames || [];
  function edit() {
    const v = prompt("اسم المستأجر بالإنجليزية كما يظهر في الحوالات البنكية:", contract.tenantNameEn || "");
    if (v === null) return;
    updateDoc(doc(db, "companies", cid, "contracts", id), { tenantNameEn: v.trim().replace(/\s+/g, " ") }).catch((er) => alert(errorText(er)));
  }
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-600" data-payer-names>
      <span>الاسم في الحوالات:</span>
      <span dir="ltr" className="font-semibold">{contract.tenantNameEn || "—"}</span>
      <button className="text-xs font-semibold text-brand-700" onClick={edit}>تعديل</button>
      {learned.length > 0 && <span className="text-xs text-slate-400">أسماء تعلّمها النظام من الحوالات والإيصالات: {learned.map((n) => <span key={n} dir="auto" className="me-2 inline-block rounded bg-slate-100 px-1.5">{n}</span>)}</span>}
    </div>
  );
}

/** Link an owner from the contract page: the contract's property moves to them (with all its units), so the rent enters their statement. */
function ContractOwnerPicker({ cid, contract, id }: { cid: string; contract: Contract; id: string }) {
  const { rows: owners } = useCompanyCollection<OwnerAccount>("owners");
  const { rows: units } = useCompanyCollection<Unit>("units");
  async function pick(oid: string) {
    if (!oid) return;
    const o = owners.find((x) => x.id === oid);
    const unit = units.find((u) => u.id === contract.unitId);
    try {
      if (unit?.propertyId) await updateDoc(doc(db, "companies", cid, "properties", unit.propertyId), { ownerId: oid });
      await updateDoc(doc(db, "companies", cid, "contracts", id), { ownerId: oid, ownerName: o?.name || "" });
    } catch (e) {
      alert(errorText(e));
    }
  }
  if (owners.length === 0) return <Link className="text-amber-700 underline" to="/owners?new=1">أضف المالك</Link>;
  return (
    <select className="input w-auto py-1 text-sm" defaultValue="" onChange={(e) => pick(e.target.value)} aria-label="اختيار المالك" data-pick-owner>
      <option value="">اختر المالك…</option>
      {owners.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
    </select>
  );
}
