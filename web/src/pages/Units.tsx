import { addDoc, collection, doc, updateDoc } from "firebase/firestore";
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { Empty, ErrorNote, Field, Modal, PageHeader } from "../components/ui";
import { db, errorText } from "../lib/firebase";
import { canAddUnits, type Property, type Unit, type UnitStatus } from "../lib/format";
import { Link } from "react-router-dom";
import { useCompanyCollection } from "../lib/hooks";
import { useSession } from "../lib/session";

const STATUS: Record<UnitStatus, { label: string; tone: string }> = {
  vacant: { label: "شاغرة", tone: "bg-slate-100 text-slate-600" },
  rented: { label: "مؤجرة", tone: "bg-saudi-100 text-saudi-700" },
  maintenance: { label: "صيانة", tone: "bg-amber-100 text-amber-800" },
  cleaning: { label: "تنظيف", tone: "bg-brand-100 text-brand-800" },
};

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
  const [propOpen, setPropOpen] = useState(false);
  const [unitFor, setUnitFor] = useState<string | null>(null);
  const [qrUnit, setQrUnit] = useState<(Unit & { id: string }) | null>(null);

  return (
    <div>
      <PageHeader
        title="العقارات والوحدات"
        subtitle="كل وحدة لها رمز QR يفتح صفحة الخدمات الخاصة بها"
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
                </div>
                <button className="btn-ghost" onClick={() => setUnitFor(p.id)}>+ وحدة</button>
              </div>
              {list.length === 0 ? (
                <p className="text-sm text-slate-400">لا توجد وحدات بعد.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="stack w-full">
                    <thead><tr><th className="th">الوحدة</th><th className="th">الحالة</th><th className="th">المساحة</th><th className="th"></th></tr></thead>
                    <tbody>
                      {list.map((u) => (
                        <tr key={u.id}>
                          <td className="td font-semibold">{u.name}</td>
                          <td className="td" data-label="الحالة">
                            <select
                              className={`rounded-full border-0 px-3 py-1 text-xs font-semibold ${STATUS[u.status].tone}`}
                              value={u.status}
                              onChange={(e) => updateDoc(doc(db, "companies", cid, "units", u.id), { status: e.target.value })}
                              aria-label="حالة الوحدة"
                            >
                              {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                            </select>
                          </td>
                          <td className="td" data-label="المساحة"><span className="num">{u.areaSqm ? `${u.areaSqm} m²` : "—"}</span></td>
                          <td className="td text-end">
                            <button className="text-sm font-semibold text-brand-700" onClick={() => setQrUnit(u)}>رمز QR</button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          );
        })}
      </div>
      <PropertyForm open={propOpen} onClose={() => setPropOpen(false)} />
      <UnitForm propertyId={unitFor} count={units.length} onClose={() => setUnitFor(null)} />
      <QrModal unit={qrUnit} onClose={() => setQrUnit(null)} />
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

function QrModal({ unit, onClose }: { unit: (Unit & { id: string }) | null; onClose: () => void }) {
  const { cid, company } = useSession();
  const [src, setSrc] = useState("");
  const url = unit ? landingUrl(cid, unit.code) : "";
  useEffect(() => {
    if (!url) return;
    QRCode.toDataURL(url, { width: 640, margin: 1, color: { dark: "#0A615F", light: "#ffffff" } }).then(setSrc);
  }, [url]);
  return (
    <Modal open={!!unit} title={`رمز QR — ${unit?.name ?? ""}`} onClose={onClose}>
      <div className="space-y-4 text-center">
        <div id="qr-print" className="mx-auto max-w-xs rounded-2xl border-4 border-brand-500 p-5">
          <p className="text-lg font-bold">خدمات الوحدة</p>
          <p className="text-sm text-slate-500">امسح الرمز لطلب التنظيف والخدمات</p>
          {src && <img src={src} alt="QR" className="mx-auto my-3 w-56" />}
          <p className="text-sm font-semibold">{company?.displayName} · {unit?.name}</p>
        </div>
        <p className="num break-all text-xs text-slate-400">{url}</p>
        <div className="flex justify-center gap-2">
          <a className="btn-primary" href={src} download={`qr-${unit?.name}.png`}>تحميل الصورة</a>
          <button className="btn-ghost" onClick={() => navigator.clipboard.writeText(url)}>نسخ الرابط</button>
          <a className="btn-ghost" href={url} target="_blank" rel="noreferrer">فتح الصفحة</a>
        </div>
      </div>
    </Modal>
  );
}

