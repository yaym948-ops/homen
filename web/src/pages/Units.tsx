import { doc, updateDoc, where } from "firebase/firestore";
import { useEffect, useState } from "react";
import { Badge, Empty, Modal, Money, PageHeader, Ring, Stat } from "../components/ui";
import { BedDouble, Building2, CalendarDays, DoorOpen, ExternalLink, Home, KeyRound, MapPin, Pencil, Percent, Phone, Ruler, Search, User } from "lucide-react";
import { RemindButton } from "../components/RemindButton";
import { db } from "../lib/firebase";
import { FREQUENCY_LABEL, INSTALLMENT_STATUS, dateLong, diffDays, phoneText, todayRiyadh, type Contract, type Installment, type Property, type Unit, type UnitStatus } from "../lib/format";
import { Link, useSearchParams } from "react-router-dom";
import { useCompanyCollection, type WithId } from "../lib/hooks";
import { AddUnitsModal, EditPropertyModal, NewPropertyModal } from "./PropertyBulk";
import type { OwnerAccount } from "../../../functions/src/core/statement";
import { useSession } from "../lib/session";
import { safeHref } from "../../../functions/src/core/safeurl";

const STATUS: Record<UnitStatus, { label: string; tone: string; bar: string }> = {
  vacant: { label: "شاغرة", tone: "bg-slate-100 text-slate-600", bar: "bg-slate-300" },
  rented: { label: "مؤجرة", tone: "bg-saudi-100 text-saudi-700", bar: "bg-saudi-500" },
  maintenance: { label: "صيانة", tone: "bg-amber-100 text-amber-800", bar: "bg-amber-400" },
  cleaning: { label: "تنظيف", tone: "bg-brand-100 text-brand-800", bar: "bg-brand-400" },
};

/** This month's collection for one property: paid / due so far; opens who paid and who has not. */
function PropertyCollection({ name, due }: { name: string; due: Installment[] }) {
  const [open, setOpen] = useState(false);
  if (due.length === 0) return null;
  const paid = due.filter((i) => i.status === "paid");
  const pct = Math.round((paid.length / due.length) * 100);
  const tone = pct === 100 ? "text-saudi-600" : pct >= 50 ? "text-brand-600" : "text-amber-600";
  const unpaid = due.filter((i) => i.status !== "paid").sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const rows = [...unpaid, ...paid.sort((a, b) => a.unitName.localeCompare(b.unitName, "ar", { numeric: true }))];
  const sum = (l: Installment[]) => l.reduce((a, i) => a + (i.status === "paid" ? i.paidAmount ?? i.amount : i.amount), 0);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="flex items-center gap-2 rounded-xl bg-slate-50 py-1.5 pe-3 ps-1.5 text-start ring-1 ring-slate-200/70 transition hover:bg-white hover:ring-brand-200" data-property-collection title="من دفع ومن لم يدفع هذا الشهر">
        <Ring pct={pct} className={`h-9 w-9 ${tone}`} width={10} label={`تحصيل الشهر ${pct}%`} />
        <div className="leading-tight">
          <div className={`text-sm font-bold ${tone}`}><span className="num">{pct}%</span></div>
          <div className="text-[11px] text-slate-500">تحصيل الشهر</div>
        </div>
      </button>
      {open && (
        <Modal open title={`تحصيل ${name} هذا الشهر`} onClose={() => setOpen(false)} wide>
          <div className="mb-4 grid grid-cols-2 gap-3" data-collection-summary>
            <div className="rounded-xl bg-saudi-50 p-3 ring-1 ring-saudi-100">
              <div className="text-xs text-saudi-700">مسدد · <span className="num">{paid.length}</span> {paid.length === 1 ? "دفعة" : "دفعات"}</div>
              <div className="mt-1 text-lg font-bold text-saudi-700"><Money h={sum(paid)} /></div>
            </div>
            <div className={`rounded-xl p-3 ring-1 ${unpaid.length ? "bg-amber-50 ring-amber-100" : "bg-slate-50 ring-slate-200"}`}>
              <div className={`text-xs ${unpaid.length ? "text-amber-700" : "text-slate-500"}`}>لم يُسدَّد · <span className="num">{unpaid.length}</span> {unpaid.length === 1 ? "دفعة" : "دفعات"}</div>
              <div className={`mt-1 text-lg font-bold ${unpaid.length ? "text-amber-700" : "text-slate-500"}`}><Money h={sum(unpaid)} /></div>
            </div>
          </div>
          <ul className="divide-y divide-slate-100" data-collection-list>
            {rows.map((i) => (
              <li key={`${i.contractId}-${i.seq}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3">
                <div className="min-w-0 flex-1 max-sm:basis-full">
                  <div className="font-semibold">{i.tenantName}</div>
                  <div className="text-xs text-slate-500">{i.unitName} · استحقاق <span className="num whitespace-nowrap">{i.dueDate}</span></div>
                </div>
                <div className="font-semibold"><Money h={i.status === "paid" ? i.paidAmount ?? i.amount : i.amount} /></div>
                <Badge tone={INSTALLMENT_STATUS[i.status].tone}>{INSTALLMENT_STATUS[i.status].label}</Badge>
                <RemindButton inst={i} />
              </li>
            ))}
          </ul>
          {unpaid.length > 0 && <Link to="/payments" className="mt-4 inline-block text-sm font-semibold text-brand-700 hover:underline">تسجيل دفعة من صفحة الدفعات ←</Link>}
        </Modal>
      )}
    </>
  );
}

export function landingUrl(cid: string, code: string) {
  return `${window.location.origin}/s/${cid}/${code}`;
}

export function Units() {
  const { cid } = useSession();
  const { rows: properties } = useCompanyCollection<Property>("properties");
  const { rows: units, loading } = useCompanyCollection<Unit>("units");
  const { rows: owners } = useCompanyCollection<OwnerAccount>("owners");
  const [editProp, setEditProp] = useState<WithId<Property> | null>(null);
  // ?new=1 (from «ابدأ هنا») opens the new-property form straight away.
  const [params] = useSearchParams();
  const [propOpen, setPropOpen] = useState(params.get("new") === "1");
  useEffect(() => { if (params.get("new") === "1") setPropOpen(true); }, [params]);
  const [unitFor, setUnitFor] = useState<string | null>(null);
  // This month's installments due so far, for each property's collection ring.
  const today = todayRiyadh();
  const { rows: monthDue } = useCompanyCollection<Installment>("installments", [where("dueDate", ">=", today.slice(0, 8) + "01"), where("dueDate", "<=", today)], [today]);

  const [q, setQ] = useState(params.get("q") || "");
  const qParam = params.get("q");
  useEffect(() => { if (qParam !== null) setQ(qParam); }, [qParam]);
  const { rows: activeContracts } = useCompanyCollection<Contract>("contracts", [where("status", "==", "active")]);
  const contractOf = (unitId: string) => activeContracts.filter((c) => c.unitId === unitId).sort((a, b) => b.startDate.localeCompare(a.startDate))[0];
  const [detail, setDetail] = useState<WithId<Unit> | null>(null);
  const rented = units.filter((u) => u.status === "rented").length;
  const vacant = units.filter((u) => u.status === "vacant").length;
  const occ = units.length ? Math.round((rented / units.length) * 100) : 0;
  const term = q.trim();
  const shown = properties.filter((p) => !term || [p.name, p.city, p.district].some((v) => v?.includes(term)) || units.some((u) => u.propertyId === p.id && u.name.includes(term)));

  return (
    <div>
      <PageHeader
        title="العقارات والوحدات"
        subtitle="العقارات ووحداتها، وحالة كل وحدة"
        actions={<button className="btn-primary" onClick={() => setPropOpen(true)} data-new-property>+ عقار أو أكثر</button>}
      />
      {!loading && properties.length === 0 && <Empty>ابدأ بإضافة أول عقار، ثم أضف وحداته.</Empty>}
      {properties.length > 0 && (
        <>
          <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4" data-unit-stats>
            <Stat label="العقارات" value={<span className="num">{properties.length}</span>} icon={Building2} />
            <Stat label="الوحدات" value={<span className="num">{units.length}</span>} icon={DoorOpen} accent="slate" />
            <Stat label="نسبة الإشغال" value={<span className="num">{occ}%</span>} tone="text-saudi-700" hint={`${rented} مؤجرة`} icon={Percent} accent="saudi" />
            <Stat label="شاغرة" value={<span className="num">{vacant}</span>} tone={vacant ? "text-amber-700" : "text-slate-900"} hint={vacant ? "جاهزة للتأجير" : "لا توجد وحدات شاغرة"} icon={KeyRound} accent="amber" />
          </div>
          <div className="mb-5 flex flex-wrap items-center gap-3">
          {properties.length > 1 && (
            <label className="relative block min-w-[14rem] max-w-sm flex-1">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              <input className="input ps-9" placeholder="ابحث باسم العقار أو الحي أو الوحدة" value={q} onChange={(e) => setQ(e.target.value)} data-unit-search />
            </label>
          )}
          </div>
        </>
      )}
      <div className="space-y-5">
        {properties.length > 0 && shown.length === 0 && <p className="text-sm text-slate-500">لا نتائج مطابقة.</p>}
        {shown.map((p) => {
          const list = units.filter((u) => u.propertyId === p.id).sort((a, b) => a.name.localeCompare(b.name, "ar", { numeric: true }));
          const counts = (Object.keys(STATUS) as UnitStatus[]).map((k) => [k, list.filter((u) => u.status === k).length] as const).filter(([, n]) => n > 0);
          return (
            <section key={p.id} className="card" data-property>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-ink-950 text-white shadow-sm" aria-hidden="true"><Building2 className="h-6 w-6" strokeWidth={1.8} /></span>
                  <div className="min-w-0">
                    <h2 className="truncate text-lg font-bold">{p.name}</h2>
                    {(p.city || p.district || p.mapUrl) && (
                      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-500">
                        {(p.city || p.district) && <span className="flex items-center gap-1"><MapPin className="h-3.5 w-3.5" aria-hidden="true" />{[p.city, p.district].filter(Boolean).join(" — ")}</span>}
                        {safeHref(p.mapUrl) && <a href={safeHref(p.mapUrl)} target="_blank" rel="noreferrer" className="flex items-center gap-1 font-semibold text-brand-700 underline-offset-4 hover:underline dark:text-brand-300" data-prop-map-link><ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />الموقع على الخريطة</a>}
                      </p>
                    )}
                    {(() => { const o = owners.find((x) => x.id === p.ownerId); return o ? <p className="mt-0.5 flex items-center gap-1 text-sm text-slate-500" data-prop-owner-name><User className="h-3.5 w-3.5" aria-hidden="true" />المالك: <Link to={`/owners/${o.id}`} className="font-semibold text-ink-900 underline-offset-4 hover:underline dark:text-white">{o.name}</Link></p> : null; })()}
                    {list.length > 0 && (
                      <p className="mt-1 text-xs text-slate-500" data-summary>
                        <span className="num">{list.length}</span> {list.length === 1 ? "وحدة" : list.length <= 10 ? "وحدات" : "وحدة"} · <span className="num">{list.filter((u) => u.status === "rented").length}</span> مؤجرة · <span className={list.some((u) => u.status === "vacant") ? "font-semibold text-amber-700" : ""}><span className="num">{list.filter((u) => u.status === "vacant").length}</span> شاغرة</span>
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <PropertyCollection name={p.name} due={monthDue.filter((i) => list.some((u) => u.id === i.unitId))} />
                  <button className="btn-ghost px-3" onClick={() => setEditProp(p)} aria-label={`تعديل ${p.name}`} data-edit-prop><Pencil className="h-4 w-4" /></button>
                  <button className="btn-ghost" onClick={() => setUnitFor(p.id)} data-add-unit>+ وحدات</button>
                </div>
              </div>
              {list.length > 0 && (
                <div className="mb-4" data-occupancy>
                  <div className="flex h-2 gap-0.5 overflow-hidden rounded-full bg-slate-100">
                    {counts.map(([k, n]) => <span key={k} className={STATUS[k].bar} style={{ width: `${(n / list.length) * 100}%` }} title={`${STATUS[k].label}: ${n}`} />)}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                    {counts.map(([k, n]) => <span key={k} className="flex items-center gap-1.5"><span className={`h-2 w-2 rounded-full ${STATUS[k].bar}`} aria-hidden="true" />{STATUS[k].label} <span className="num">{n}</span></span>)}
                  </div>
                </div>
              )}
              {list.length === 0 ? (
                <button type="button" onClick={() => setUnitFor(p.id)} className="w-full rounded-2xl border-2 border-dashed border-slate-200 py-6 text-sm text-slate-400 transition hover:border-brand-300 hover:text-brand-700">لا توجد وحدات بعد — أضف وحدة أو عمارة كاملة دفعة واحدة</button>
              ) : (
                <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3" data-units>
                  {list.map((u) => (
                    <li key={u.id} className="relative overflow-hidden rounded-2xl bg-slate-50/70 p-4 ring-1 ring-slate-200/70 transition hover:bg-white hover:ring-brand-200" data-unit>
                      <span className={`absolute inset-y-0 start-0 w-1 ${STATUS[u.status].bar}`} aria-hidden="true" />
                      <div className="flex items-start justify-between gap-2">
                        <button type="button" onClick={() => setDetail(u)} className="flex min-w-0 items-center gap-2 text-start after:absolute after:inset-0" data-unit-open title="تفاصيل الوحدة">
                          <Home className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                          <span className="truncate font-semibold">{u.name}</span>
                        </button>
                        <select
                          className={`relative z-10 shrink-0 rounded border-0 px-3 py-1 text-xs font-semibold ${STATUS[u.status].tone}`}
                          value={u.status}
                          onChange={(e) => updateDoc(doc(db, "companies", cid, "units", u.id), { status: e.target.value })}
                          aria-label={`حالة ${u.name}`}
                        >
                          {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                        </select>
                      </div>
                      {(u.areaSqm || u.bedrooms || u.mode === "short") && (
                        <div className="mt-2 flex flex-wrap gap-1.5 text-xs text-slate-600" data-unit-specs>
                          {u.mode === "short" && <span className="rounded bg-white px-2 py-0.5 ring-1 ring-slate-200">إيجار قصير</span>}
                          {u.areaSqm ? <span className="flex items-center gap-1 rounded bg-white px-2 py-0.5 ring-1 ring-slate-200"><Ruler className="h-3 w-3" aria-hidden="true" /><span className="num">{u.areaSqm}</span> م²</span> : null}
                          {u.bedrooms ? <span className="flex items-center gap-1 rounded bg-white px-2 py-0.5 ring-1 ring-slate-200"><BedDouble className="h-3 w-3" aria-hidden="true" /><span className="num">{u.bedrooms}</span> غرف</span> : null}
                        </div>
                      )}
                      {(() => {
                        const c = contractOf(u.id);
                        if (!c) return null;
                        const left = diffDays(today, c.endDate);
                        return (
                          <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-200/70 pt-2.5 text-xs" data-unit-tenant>
                            <span className="flex min-w-0 items-center gap-1.5 font-semibold text-slate-700"><User className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" /><span className="truncate">{c.tenantName}</span></span>
                            <span className={`shrink-0 ${left <= 60 ? "font-semibold text-amber-700" : "text-slate-400"}`}>حتى <span className="num">{c.endDate}</span></span>
                          </div>
                        );
                      })()}
                      {u.status === "vacant" && u.mode !== "short" && (
                        <Link to={`/contracts?new=1&unit=${u.id}`} className="tap relative z-10 mt-3 inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:underline" data-rent-unit>تأجير ←</Link>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          );
        })}
      </div>
      <UnitDetail unit={detail} contract={detail ? contractOf(detail.id) : undefined} onClose={() => setDetail(null)} />
      <EditPropertyModal property={editProp} onClose={() => setEditProp(null)} />
      <NewPropertyModal key={params.get("owner") ?? ""} open={propOpen} onClose={() => setPropOpen(false)} unitTotal={units.length} ownerId={params.get("owner") ?? ""} />
      <AddUnitsModal key={unitFor ?? "none"} propertyId={unitFor} propertyName={properties.find((p) => p.id === unitFor)?.name} taken={units.filter((u) => u.propertyId === unitFor).map((u) => u.name)} unitTotal={units.length} onClose={() => setUnitFor(null)} />
    </div>
  );
}

/** A unit at a glance: its current tenant, contract and recent installments. */
function UnitDetail({ unit, contract, onClose }: { unit: WithId<Unit> | null; contract?: WithId<Contract>; onClose: () => void }) {
  const today = todayRiyadh();
  const { rows: insts } = useCompanyCollection<Installment>("installments", [where("contractId", "==", contract?.id ?? "-")], [contract?.id]);
  const sorted = [...insts].sort((a, b) => a.seq - b.seq);
  const paid = sorted.filter((i) => i.status === "paid");
  const next = sorted.find((i) => i.status !== "paid");
  const recent = [...paid.slice(-2), ...sorted.filter((i) => i.status !== "paid").slice(0, 3)];
  return (
    <Modal open={!!unit} title={unit ? `تفاصيل ${unit.name}` : ""} onClose={onClose}>
      {unit && (
        <div className="space-y-4" data-unit-detail>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Badge tone={STATUS[unit.status].tone}>{STATUS[unit.status].label}</Badge>
            {unit.mode === "short" && <Badge tone="bg-slate-100 text-slate-600">إيجار قصير</Badge>}
            {unit.areaSqm ? <span className="text-slate-500"><span className="num">{unit.areaSqm}</span> م²</span> : null}
            {unit.bedrooms ? <span className="text-slate-500">· <span className="num">{unit.bedrooms}</span> غرف</span> : null}
          </div>
          {!contract ? (
            <div className="rounded-2xl bg-slate-50 p-5 text-center text-sm text-slate-500">
              لا يوجد عقد ساري على هذه الوحدة.
              {unit.mode !== "short" && <div className="mt-3"><Link to={`/contracts?new=1&unit=${unit.id}`} className="btn-primary">+ عقد جديد لهذه الوحدة</Link></div>}
            </div>
          ) : (
            <>
              <div className="rounded-2xl bg-slate-50 p-4 ring-1 ring-slate-200/70">
                <div className="flex items-center gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-ink-950 text-base font-bold text-white" aria-hidden="true">{contract.tenantName.trim().charAt(0) || "؟"}</span>
                  <div className="min-w-0">
                    <div className="truncate font-bold" data-detail-tenant>{contract.tenantName}</div>
                    <a href={`tel:${phoneText(contract.tenantPhone)}`} className="tap flex items-center gap-1 text-xs text-slate-500 hover:text-brand-700"><Phone className="h-3 w-3" aria-hidden="true" /><span className="num">{phoneText(contract.tenantPhone)}</span></a>
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
                  <div className="max-sm:col-span-2"><div className="text-xs text-slate-400">مدة العقد</div><div className="flex items-center gap-1 whitespace-nowrap font-medium"><CalendarDays className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" /><span className="num">{contract.startDate}</span> ← <span className="num">{contract.endDate}</span></div></div>
                  <div className="max-sm:col-span-2"><div className="text-xs text-slate-400">قيمة العقد</div><div className="font-medium"><Money h={contract.totalAmount} /> · {FREQUENCY_LABEL[contract.frequency] ?? ""}</div></div>
                  <div><div className="text-xs text-slate-400">المسدد</div><div className="font-medium"><span className="num">{paid.length}</span> من <span className="num">{sorted.length}</span> دفعات</div></div>
                  <div><div className="text-xs text-slate-400">{next && (next.extendedUntil ?? next.dueDate) < today ? "أقدم دفعة متأخرة" : "الدفعة القادمة"}</div><div className="font-medium">{next ? <><Money h={next.amount} /><span className="block text-xs text-slate-500">{dateLong(next.extendedUntil ?? next.dueDate)}</span></> : "لا شيء"}</div></div>
                </div>
              </div>
              {recent.length > 0 && (
                <div>
                  <div className="mb-2 text-sm font-semibold">الدفعات</div>
                  <ul className="divide-y divide-slate-100" data-detail-installments>
                    {recent.map((i) => {
                      const late = i.status !== "paid" && (i.extendedUntil ?? i.dueDate) < today;
                      return (
                        <li key={i.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                          <div><div className="font-medium">الدفعة <span className="num">{i.seq}</span> من <span className="num">{i.count}</span></div><div className={`text-xs ${late ? "font-semibold text-amber-700" : "text-slate-400"}`}><span className="num">{i.dueDate}</span>{late ? ` · متأخرة ${diffDays(i.extendedUntil ?? i.dueDate, today)} يوماً` : ""}</div></div>
                          <div className="flex items-center gap-2"><Money h={i.paidAmount ?? i.amount} /><Badge tone={INSTALLMENT_STATUS[i.status].tone}>{INSTALLMENT_STATUS[i.status].label}</Badge></div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                <Link to={`/contracts/${contract.id}`} className="btn-primary" data-detail-contract>فتح العقد</Link>
                {next && <RemindButton inst={next} />}
              </div>
            </>
          )}
        </div>
      )}
    </Modal>
  );
}
