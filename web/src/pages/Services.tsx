import { addDoc, collection, doc, limit, orderBy, updateDoc } from "firebase/firestore";
import { useState } from "react";
import { Badge, Empty, ErrorNote, Field, Modal, Money, PageHeader } from "../components/ui";
import { db, errorText } from "../lib/firebase";
import { ORDER_STATUS, toHalalas, type MessageLog, type Service, type ServiceOrder, phoneText } from "../lib/format";
import { useCompanyCollection, type WithId } from "../lib/hooks";
import { useSession } from "../lib/session";

export function Services() {
  const { cid } = useSession();
  const { rows: services } = useCompanyCollection<Service>("services", [orderBy("sort")]);
  const { rows: orders, loading } = useCompanyCollection<ServiceOrder>("orders", [orderBy("createdAt", "desc"), limit(100)]);
  const [edit, setEdit] = useState<WithId<Service> | "new" | null>(null);
  const shown = orders.filter((o) => o.status !== "awaiting_payment");
  const setStatus = (id: string, status: string) => updateDoc(doc(db, "companies", cid, "orders", id), { status });

  return (
    <div>
      <PageHeader
        title="الخدمات والطلبات"
        subtitle="تظهر الخدمات المفعّلة في صفحة الهبوط لكل وحدة (رمز QR أو الرابط في رسائل الواتساب)"
        actions={<button className="btn-primary" onClick={() => setEdit("new")}>+ خدمة</button>}
      />
      <div className="mb-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {services.map((s) => (
          <button key={s.id} onClick={() => setEdit(s)} className={`card text-start transition hover:border-brand-300 ${s.active ? "" : "opacity-60"}`}>
            <div className="flex items-start justify-between">
              <div className="font-bold">{s.name}</div>
              {!s.active && <Badge tone="bg-slate-100 text-slate-500">موقوفة</Badge>}
            </div>
            {s.description && <p className="mt-1 text-sm text-slate-500">{s.description}</p>}
            <div className="mt-3 text-lg font-bold text-brand-700">
              <Money h={s.price} />
              {!!s.pricePerSqm && <span className="text-sm font-normal text-slate-500"> + <Money h={s.pricePerSqm} /> لكل م²</span>}
            </div>
          </button>
        ))}
        {services.length === 0 && <Empty>أضف أول خدمة: تنظيف عادي، تنظيف عميق، غسيل مكيفات…</Empty>}
      </div>

      <h2 className="mb-3 text-lg font-bold">الطلبات</h2>
      {!loading && shown.length === 0 ? (
        <Empty>لا توجد طلبات مدفوعة بعد.</Empty>
      ) : (
        <div className="card overflow-x-auto p-0">
          <table className="w-full">
            <thead><tr><th className="th">الخدمة</th><th className="th">الوحدة</th><th className="th">العميل</th><th className="th">الموعد</th><th className="th">المبلغ</th><th className="th">الحالة</th></tr></thead>
            <tbody>
              {shown.map((o) => (
                <tr key={o.id}>
                  <td className="td font-semibold">{o.serviceName}</td>
                  <td className="td">{o.unitName}</td>
                  <td className="td">{o.customerName}<a className="num block text-xs text-slate-400" href={`https://wa.me/${o.customerPhone}`} target="_blank" rel="noreferrer">{phoneText(o.customerPhone)}</a></td>
                  <td className="td num">{o.date}</td>
                  <td className="td"><Money h={o.amount} /></td>
                  <td className="td">
                    {["paid", "scheduled"].includes(o.status) ? (
                      <select className={`rounded-full border-0 px-3 py-1 text-xs font-semibold ${ORDER_STATUS[o.status].tone}`} value={o.status} onChange={(e) => setStatus(o.id, e.target.value)} aria-label="حالة الطلب">
                        <option value="paid" disabled>{ORDER_STATUS.paid.label}</option>
                        <option value="scheduled">{ORDER_STATUS.scheduled.label}</option>
                        <option value="done">{ORDER_STATUS.done.label}</option>
                        <option value="cancelled">{ORDER_STATUS.cancelled.label}</option>
                      </select>
                    ) : (
                      <Badge tone={ORDER_STATUS[o.status].tone}>{ORDER_STATUS[o.status].label}</Badge>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <ServiceForm service={edit} count={services.length} onClose={() => setEdit(null)} />
    </div>
  );
}

function ServiceForm({ service, count, onClose }: { service: WithId<Service> | "new" | null; count: number; onClose: () => void }) {
  const { cid } = useSession();
  const s = service && service !== "new" ? service : null;
  const [f, setF] = useState({ name: "", description: "", price: "", pricePerSqm: "", durationHours: "", active: true });
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const key = service === "new" ? "new" : s?.id ?? null;
  if (key !== loadedFor) {
    setLoadedFor(key);
    setF(s
      ? { name: s.name, description: s.description || "", price: String(s.price / 100), pricePerSqm: s.pricePerSqm ? String(s.pricePerSqm / 100) : "", durationHours: s.durationHours ? String(s.durationHours) : "", active: s.active }
      : { name: "", description: "", price: "", pricePerSqm: "", durationHours: "", active: true });
  }
  const [err, setErr] = useState<string | null>(null);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    const data: Service = {
      name: f.name,
      description: f.description,
      price: toHalalas(f.price),
      active: f.active,
      sort: s?.sort ?? count,
      ...(f.pricePerSqm ? { pricePerSqm: toHalalas(f.pricePerSqm) } : {}),
      ...(f.durationHours ? { durationHours: Number(f.durationHours) } : {}),
    };
    try {
      if (s) await updateDoc(doc(db, "companies", cid, "services", s.id), { ...data, pricePerSqm: data.pricePerSqm ?? 0 });
      else await addDoc(collection(db, "companies", cid, "services"), data);
      onClose();
    } catch (e) {
      setErr(errorText(e));
    }
  }
  return (
    <Modal open={!!service} title={s ? "تعديل الخدمة" : "خدمة جديدة"} onClose={onClose}>
      <form onSubmit={save} className="space-y-3">
        <Field label="اسم الخدمة"><input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required placeholder="تنظيف عميق" /></Field>
        <Field label="وصف قصير"><input className="input" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="السعر الأساسي (ريال)"><input className="input num" type="number" min={1} step="0.01" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} required /></Field>
          <Field label="إضافة لكل م² (اختياري)" hint="يُضرب في مساحة الوحدة"><input className="input num" type="number" min={0} step="0.01" value={f.pricePerSqm} onChange={(e) => setF({ ...f, pricePerSqm: e.target.value })} /></Field>
        </div>
        <Field label="المدة التقريبية (ساعات)"><input className="input num" type="number" min={0} step="0.5" value={f.durationHours} onChange={(e) => setF({ ...f, durationHours: e.target.value })} /></Field>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /> تظهر في صفحة الخدمات</label>
        <ErrorNote text={err} />
        <button className="btn-primary w-full">حفظ</button>
      </form>
    </Modal>
  );
}

const KIND_LABEL: Record<string, string> = {
  reminder_before: "تذكير قبل الاستحقاق",
  reminder_due: "يوم الاستحقاق",
  late_notice: "إشعار تأخر",
  final_warning: "إنذار نهائي",
  extension_received: "استلام طلب مهلة",
  extension_approved: "موافقة على مهلة",
  extension_rejected: "رفض مهلة",
  service_paid: "تأكيد خدمة",
  owner_statement: "كشف مالك",
  care_renewal: "تجديد عقد نظافة",
  sub_renewal: "تجديد اشتراك homeN",
  sub_ended: "انتهاء اشتراك homeN",
  rent_receipt: "إيصال سداد",
  receipt_rejected: "رفض إيصال",
  other: "أخرى",
};

export function Messages() {
  const { rows, loading } = useCompanyCollection<MessageLog>("messages", [orderBy("createdAt", "desc"), limit(200)]);
  return (
    <div>
      <PageHeader title="سجل الرسائل" subtitle="رسائل واتساب التي أرسلها النظام ونتيجتها، ورسائل المستأجرين الواردة" />
      {!loading && rows.length === 0 ? (
        <Empty>لم تُرسل رسائل بعد.</Empty>
      ) : (
        <div className="card overflow-x-auto p-0">
          <table className="w-full">
            <thead><tr><th className="th">الوقت</th><th className="th">النوع</th><th className="th">الرقم</th><th className="th">النص</th><th className="th">الحالة</th></tr></thead>
            <tbody>
              {rows.map((m) => (
                <tr key={m.id} className={m.direction === "in" ? "bg-brand-50/50" : ""}>
                  <td className="td num whitespace-nowrap text-xs">{new Date(m.createdAt).toLocaleString("en-GB")}</td>
                  <td className="td whitespace-nowrap">{m.direction === "in" ? "رسالة من المستأجر" : m.auto && m.kind === "other" ? "رد آلي" : KIND_LABEL[m.kind] ?? m.kind}</td>
                  <td className="td num text-xs">{m.direction === "in" ? <a className="text-brand-700" href={`https://wa.me/${m.to}`} target="_blank" rel="noreferrer">{m.to}</a> : m.to}</td>
                  <td className={`td max-w-md text-xs ${m.direction === "in" ? "font-semibold text-slate-800" : "text-slate-600"}`}>{m.body}</td>
                  <td className="td">
                    {m.status === "sent" && <Badge tone="bg-saudi-100 text-saudi-700">أُرسلت</Badge>}
                    {m.status === "failed" && <Badge tone="bg-red-100 text-red-700">فشلت</Badge>}
                    {m.status === "skipped" && <Badge tone="bg-slate-100 text-slate-500">لم تُرسل</Badge>}
                    {m.status === "received" && <Badge tone="bg-brand-100 text-brand-700">واردة</Badge>}
                    {m.error && <div className="mt-1 text-xs text-red-600">{m.error === "WhatsApp is not configured" ? "الواتساب غير مربوط بعد" : m.error}</div>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
