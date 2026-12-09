import { addDoc, collection, doc, updateDoc, where } from "firebase/firestore";
import { useState } from "react";
import { Empty, ErrorNote, Field, Modal, PageHeader, Ring } from "../components/ui";
import { db, errorText } from "../lib/firebase";
import { canAddUnits, todayRiyadh, type Installment, type Property, type Unit, type UnitStatus } from "../lib/format";
import { Link, useSearchParams } from "react-router-dom";
import { useCompanyCollection } from "../lib/hooks";
import { useSession } from "../lib/session";

const STATUS: Record<UnitStatus, { label: string; tone: string }> = {
  vacant: { label: "شاغرة", tone: "bg-slate-100 text-slate-600" },
  rented: { label: "مؤجرة", tone: "bg-saudi-100 text-saudi-700" },
  maintenance: { label: "صيانة", tone: "bg-amber-100 text-amber-800" },
  cleaning: { label: "تنظيف", tone: "bg-brand-100 text-brand-800" },
};

/** This month's collection for one property: paid / due so far. Hidden when nothing is due yet. */
function PropertyCollection({ due }: { due: Installment[] }) {
  if (due.length === 0) return null;
  const paid = due.filter((i) => i.status === "paid").length;
  const pct = Math.round((paid / due.length) * 100);
  const tone = pct === 100 ? "text-saudi-600" : pct >= 50 ? "text-brand-600" : "text-amber-600";
  return (
    <div className="flex items-center gap-2 rounded-xl bg-slate-50 py-1.5 pe-3 ps-1.5 ring-1 ring-slate-200/70" data-property-collection title={`${paid} من ${due.length} دفعة مسددة هذا الشهر`}>
      <Ring pct={pct} className={`h-9 w-9 ${tone}`} width={10} label={`تحصيل الشهر ${pct}%`} />
      <div className="leading-tight">
        <div className={`text-sm font-bold ${tone}`}><span className="num">{pct}%</span></div>
        <div className="text-[11px] text-slate-500">تحصيل الشهر</div>
      </div>
    </div>
  );
}

/** Short code for the landing page URL: easy to type, no look-alike letters. */
function newCode(): string {
  const a = "abcdefghjkmnpqrstuvwxyz23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return Array.from(bytes, (b) => a[b % a.length]).join("");
}

export function landingUrl(cid: string, code: string) {
  return `${window.location.origin}/s/${cid}/${code}`;
}

export function Units() {
  const { cid } = useSession();
  const { rows: properties } = useCompanyCollection<Property>("properties");
  const { rows: units, loading } = useCompanyCollection<Unit>("units");
  // ?new=1 (from «ابدأ هنا») opens the new-property form straight away.
  const [params] = useSearchParams();
  const [propOpen, setPropOpen] = useState(params.get("new") === "1");
  const [unitFor, setUnitFor] = useState<string | null>(null);
  // This month's installments due so far, for each property's collection ring.
  const today = todayRiyadh();
  const { rows: monthDue } = useCompanyCollection<Installment>("installments", [where("dueDate", ">=", today.slice(0, 8) + "01"), where("dueDate", "<=", today)], [today]);

  return (
    <div>
      <PageHeader
        title="العقارات والوحدات"
        subtitle="العقارات ووحداتها، وحالة كل وحدة"
        actions={<button className="btn-primary" onClick={() => setPropOpen(true)}>+ عقار جديد</button>}
      />
      {!loading && properties.length === 0 && <Empty>ابدأ بإضافة أول عقار، ثم أضف وحداته.</Empty>}
      <div className="space-y-5">
        {properties.map((p) => {
          const list = units.filter((u) => u.propertyId === p.id).sort((a, b) => a.name.localeCompare(b.name, "ar", { numeric: true }));
          return (
            <section key={p.id} className="card">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-bold">{p.name}</h2>
                  <p className="text-sm text-slate-500">{[p.city, p.district].filter(Boolean).join(" — ")}</p>
                  {list.length > 0 && (
                    <p className="mt-1 text-xs text-slate-500" data-summary>
                      <span className="num">{list.length}</span> {list.length === 1 ? "وحدة" : list.length <= 10 ? "وحدات" : "وحدة"} · <span className="num">{list.filter((u) => u.status === "rented").length}</span> مؤجرة · <span className={list.some((u) => u.status === "vacant") ? "font-semibold text-amber-700" : ""}><span className="num">{list.filter((u) => u.status === "vacant").length}</span> شاغرة</span>
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  <PropertyCollection due={monthDue.filter((i) => list.some((u) => u.id === i.unitId))} />
                  <button className="btn-ghost" onClick={() => setUnitFor(p.id)}>+ وحدة</button>
                </div>
              </div>
              {list.length === 0 ? (
                <p className="text-sm text-slate-400">لا توجد وحدات بعد.</p>
              ) : (
                <ul className="divide-y divide-slate-100" data-units>
                  {list.map((u) => (
                    <li key={u.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold">{u.name}</div>
                        {(u.areaSqm || u.bedrooms || u.mode === "short") && (
                          <div className="text-xs text-slate-400">{[u.mode === "short" ? "إيجار قصير" : "", u.areaSqm ? `${u.areaSqm} م²` : "", u.bedrooms ? `${u.bedrooms} غرف` : ""].filter(Boolean).join(" · ")}</div>
                        )}
                      </div>
                      {u.status === "vacant" && u.mode !== "short" && (
                        <Link to={`/contracts?new=1&unit=${u.id}`} className="text-sm font-semibold text-brand-700 hover:underline" data-rent-unit>تأجير ←</Link>
                      )}
                      <select
                        className={`rounded-full border-0 px-3 py-1 text-xs font-semibold ${STATUS[u.status].tone}`}
                        value={u.status}
                        onChange={(e) => updateDoc(doc(db, "companies", cid, "units", u.id), { status: e.target.value })}
                        aria-label={`حالة ${u.name}`}
                      >
                        {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                      </select>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          );
        })}
      </div>
      <PropertyForm open={propOpen} onClose={() => setPropOpen(false)} />
      <UnitForm propertyId={unitFor} count={units.length} onClose={() => setUnitFor(null)} />
    </div>
  );
}

function PropertyForm({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { cid } = useSession();
  const [f, setF] = useState({ name: "", city: "", district: "" });
  const [err, setErr] = useState<string | null>(null);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    try {
      await addDoc(collection(db, "companies", cid, "properties"), f);
      setF({ name: "", city: "", district: "" });
      onClose();
    } catch (e) {
      setErr(errorText(e));
    }
  }
  return (
    <Modal open={open} title="عقار جديد" onClose={onClose}>
      <form onSubmit={save} className="space-y-3">
        <Field label="اسم العقار أو المجمع"><input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="المدينة"><input className="input" value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} /></Field>
          <Field label="الحي"><input className="input" value={f.district} onChange={(e) => setF({ ...f, district: e.target.value })} /></Field>
        </div>
        <ErrorNote text={err} />
        <button className="btn-primary w-full">حفظ</button>
      </form>
    </Modal>
  );
}

function UnitForm({ propertyId, count, onClose }: { propertyId: string | null; count: number; onClose: () => void }) {
  const { cid, company, profile } = useSession();
  const sub = company?.subscription;
  const full = !canAddUnits(sub, Math.max(count, company?.unitCount ?? 0));
  const [f, setF] = useState({ name: "", mode: "long", areaSqm: "", bedrooms: "" });
  const [err, setErr] = useState<string | null>(null);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (full) return;
    try {
      const unit: Unit = {
        propertyId: propertyId!,
        name: f.name,
        code: newCode(),
        mode: f.mode as Unit["mode"],
        status: "vacant",
        ...(f.areaSqm ? { areaSqm: Number(f.areaSqm) } : {}),
        ...(f.bedrooms ? { bedrooms: Number(f.bedrooms) } : {}),
      };
      await addDoc(collection(db, "companies", cid, "units"), unit);
      setF({ name: "", mode: f.mode, areaSqm: "", bedrooms: "" });
      onClose();
    } catch (e) {
      setErr(errorText(e));
    }
  }
  return (
    <Modal open={!!propertyId} title="وحدة جديدة" onClose={onClose}>
      {full && (
        <div className="mb-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
          وصلت إلى حد باقتك ({sub?.planName}: حتى <span className="num">{sub?.maxUnits}</span> وحدة).{" "}
          {profile?.role === "admin" ? <Link to="/subscription" className="font-bold underline">رقِّ الباقة</Link> : "اطلب من مدير الحساب ترقية الباقة."}
        </div>
      )}
      <form onSubmit={save} className="space-y-3">
        <Field label="اسم الوحدة"><input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="شقة 12" required /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="المساحة م²" hint="تُستخدم في تسعير التنظيف"><input className="input num" type="number" min={0} value={f.areaSqm} onChange={(e) => setF({ ...f, areaSqm: e.target.value })} /></Field>
          <Field label="غرف النوم"><input className="input num" type="number" min={0} value={f.bedrooms} onChange={(e) => setF({ ...f, bedrooms: e.target.value })} /></Field>
        </div>
        <ErrorNote text={err} />
        <button className="btn-primary w-full" disabled={full}>حفظ</button>
      </form>
    </Modal>
  );
}


