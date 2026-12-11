import { AlertCircle, ArrowDownLeft, Bot, CheckCheck, MessageCircle, MinusCircle, RotateCw, Search, Send } from "lucide-react";
import { waUrl } from "../../../functions/src/core/messages";
import { addDoc, collection, doc, limit, orderBy, updateDoc, where } from "firebase/firestore";
import { useState } from "react";
import { Badge, Empty, ErrorNote, Field, Modal, Money, PageHeader, Stat } from "../components/ui";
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
  renewal_offer: "سؤال تجديد العقد",
  receipt_rejected: "رفض إيصال",
  other: "أخرى",
};

const MSG_FILTERS = [
  { key: "all", label: "الكل" },
  { key: "in", label: "رسائل المستأجرين" },
  { key: "failed", label: "لم تصل" },
] as const;

/** «اليوم 5:03 م» / «أمس 9:00 ص» / «7 ديسمبر 9:00 ص». */
function whenText(ms: number): string {
  const tz = { timeZone: "Asia/Riyadh" } as const;
  const day = (t: number) => new Date(t).toLocaleDateString("en-CA", tz);
  const time = new Date(ms).toLocaleTimeString("ar-SA-u-nu-latn", { ...tz, hour: "numeric", minute: "2-digit" });
  const d = day(ms), today = day(Date.now()), yesterday = day(Date.now() - 864e5);
  const date = d === today ? "اليوم" : d === yesterday ? "أمس" : new Date(ms).toLocaleDateString("ar-SA-u-ca-gregory-nu-latn", { ...tz, day: "numeric", month: "long" });
  return `${date} ${time}`;
}

/** Riyadh calendar day of a timestamp, and its heading: «اليوم» / «أمس» / «الأحد 7 ديسمبر». */
const riyadhDay = (t: number) => new Date(t).toLocaleDateString("en-CA", { timeZone: "Asia/Riyadh" });
function dayHeading(ms: number): string {
  const d = riyadhDay(ms);
  if (d === riyadhDay(Date.now())) return "اليوم";
  if (d === riyadhDay(Date.now() - 864e5)) return "أمس";
  return new Date(ms).toLocaleDateString("ar-SA-u-ca-gregory-nu-latn", { timeZone: "Asia/Riyadh", weekday: "long", day: "numeric", month: "long" });
}
const timeText = (ms: number) => new Date(ms).toLocaleTimeString("ar-SA-u-nu-latn", { timeZone: "Asia/Riyadh", hour: "numeric", minute: "2-digit" });

export function Messages() {
  const { rows, loading } = useCompanyCollection<MessageLog>("messages", [orderBy("createdAt", "desc"), limit(200)]);
  const { rows: contracts } = useCompanyCollection<{ tenantPhone: string; tenantName: string; unitName: string }>("contracts");
  const [show, setShow] = useState<(typeof MSG_FILTERS)[number]["key"]>("all");
  const [q, setQ] = useState("");
  const [thread, setThread] = useState<string | null>(null);
  const who = new Map(contracts.map((c) => [c.tenantPhone, { name: c.tenantName, unit: c.unitName }]));
  const keep = (m: MessageLog) => (show === "in" ? m.direction === "in" : show === "failed" ? m.status === "failed" || m.status === "skipped" : true);
  const term = q.trim();
  const match = (m: MessageLog) => !term || m.body.includes(term) || phoneText(m.to).includes(term) || m.to.includes(term) || (who.get(m.to)?.name ?? "").includes(term);
  const list = rows.filter((m) => keep(m) && match(m));
  const count = (k: string) => rows.filter((m) => (k === "in" ? m.direction === "in" : m.status === "failed" || m.status === "skipped")).length;
  const out = rows.filter((m) => m.direction !== "in");
  const sentOk = out.filter((m) => m.status === "sent").length;
  const today = riyadhDay(Date.now());
  const days: { day: string; ms: number; items: WithId<MessageLog>[] }[] = [];
  for (const m of list) {
    const d = riyadhDay(m.createdAt);
    const last = days[days.length - 1];
    if (last && last.day === d) last.items.push(m); else days.push({ day: d, ms: m.createdAt, items: [m] });
  }
  return (
    <div>
      <PageHeader title="سجل الرسائل" subtitle="رسائل واتساب التي أرسلها النظام ونتيجتها، ورسائل المستأجرين الواردة" />
      {rows.length > 0 && (
        <>
          <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4" data-msg-stats>
            <Stat label="أُرسلت اليوم" value={<span className="num">{out.filter((m) => riyadhDay(m.createdAt) === today && m.status === "sent").length}</span>} icon={Send} />
            <Stat label="نسبة الوصول" value={<span className="num">{out.length ? Math.round((sentOk / out.length) * 100) : 0}%</span>} tone="text-saudi-700" hint={`${sentOk} من ${out.length} رسالة`} icon={CheckCheck} accent="saudi" />
            <Stat label="رسائل المستأجرين" value={<span className="num">{count("in")}</span>} icon={ArrowDownLeft} accent="slate" />
            <Stat label="لم تصل" value={<span className="num">{count("failed")}</span>} tone={count("failed") ? "text-red-700" : "text-slate-900"} icon={AlertCircle} accent={count("failed") ? "red" : "slate"} />
          </div>
          <div className="mb-5 flex flex-wrap items-center gap-3">
            <div className="chips">
              {MSG_FILTERS.map((x) => (
                <button key={x.key} onClick={() => setShow(x.key)} className={`rounded-full px-4 py-1.5 text-sm font-semibold ${show === x.key ? "bg-brand-600 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200"}`} data-msg-filter={x.key}>
                  {x.label}{x.key !== "all" && count(x.key) > 0 && <span className="num ms-1.5 opacity-80">({count(x.key)})</span>}
                </button>
              ))}
            </div>
            <label className="relative w-full sm:ms-auto sm:max-w-xs">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              <input className="input ps-9" placeholder="ابحث بالاسم أو الجوال أو نص الرسالة" value={q} onChange={(e) => setQ(e.target.value)} data-msg-search />
            </label>
          </div>
        </>
      )}
      {!loading && list.length === 0 ? (
        <Empty>{rows.length === 0 ? "لم تُرسل رسائل بعد." : "لا رسائل هنا."}</Empty>
      ) : (
        <div className="space-y-6" data-messages>
          {days.map((g) => (
            <section key={g.day}>
              <div className="sticky top-0 z-[1] mb-3 flex justify-center">
                <span className="rounded-full bg-white/90 px-3 py-1 text-xs font-semibold text-slate-500 shadow-sm ring-1 ring-slate-200 backdrop-blur" data-msg-day>{dayHeading(g.ms)}</span>
              </div>
              <ul className="space-y-3">
                {g.items.map((m) => <Bubble key={m.id} m={m} person={who.get(m.to)} onOpenThread={() => setThread(m.to)} />)}
              </ul>
            </section>
          ))}
        </div>
      )}
      <Thread phone={thread} person={thread ? who.get(thread) : undefined} onClose={() => setThread(null)} />
    </div>
  );
}

type Person = { name: string; unit: string };

/** One message: the tenant's on the start side, ours on the end side. */
function Bubble({ m, person, onOpenThread, inThread }: { m: WithId<MessageLog>; person?: Person; onOpenThread?: () => void; inThread?: boolean }) {
  const inbound = m.direction === "in";
  const label = inbound ? "رسالة من المستأجر" : m.auto && m.kind === "other" ? "رد آلي" : KIND_LABEL[m.kind] ?? m.kind;
  const bad = m.status === "failed";
  const undelivered = m.status === "failed" || m.status === "skipped";
  return (
    <li className={`flex items-end gap-2.5 ${inbound ? "" : "flex-row-reverse"}`} data-msg={inbound ? "in" : "out"}>
      {!inThread && (
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold ${inbound ? "bg-gradient-to-br from-brand-400 to-brand-600 text-white" : "bg-slate-100 text-slate-500 ring-1 ring-slate-200"}`} aria-hidden="true">
          {inbound ? (person?.name.trim().charAt(0) || "؟") : m.auto ? <Bot className="h-4 w-4" /> : <Send className="h-4 w-4" />}
        </span>
      )}
      <div className={`min-w-0 max-w-[min(36rem,85%)] rounded-2xl px-4 py-3 shadow-sm ring-1 ${inbound ? "rounded-es-md bg-brand-50 ring-brand-100" : bad ? "rounded-ee-md bg-white ring-red-200" : "rounded-ee-md bg-white ring-slate-200/70"}`}>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className={`text-sm font-semibold ${inbound ? "text-brand-800" : "text-slate-800"}`}>{label}</span>
          {m.status === "failed" && <Badge tone="bg-red-100 text-red-700">لم تصل</Badge>}
          {m.status === "skipped" && <Badge tone="bg-slate-100 text-slate-500">لم تُرسل</Badge>}
        </div>
        {!inThread && (
          <button type="button" onClick={onOpenThread} className="mt-0.5 text-start text-xs text-slate-500 hover:text-brand-700" data-open-thread title="كل رسائل هذا الرقم">
            {person && <span className="font-semibold text-slate-600 underline decoration-slate-300 underline-offset-2">{person.name}</span>}{person && <> · {person.unit} · </>}
            <span className="num text-brand-700">{phoneText(m.to)}</span>
          </button>
        )}
        <p className={`mt-2 whitespace-pre-line text-sm leading-6 [overflow-wrap:anywhere] ${inbound ? "font-medium text-slate-800" : "text-slate-600"} ${inThread ? "" : "line-clamp-4"}`}>{m.body}</p>
        {m.error && <div className="mt-1.5 flex items-center gap-1 text-xs text-red-600"><MinusCircle className="h-3.5 w-3.5" aria-hidden="true" />{m.error === "WhatsApp is not configured" ? "الواتساب غير مربوط بعد" : m.error}</div>}
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
          {inbound ? (
            <a href={`https://wa.me/${m.to}`} target="_blank" rel="noreferrer" className="btn-saudi inline-flex px-3 py-1.5 text-sm" data-reply>
              <MessageCircle className="h-4 w-4" /> ردّ على واتساب
            </a>
          ) : undelivered ? (
            <a href={waUrl(m.to, m.body)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-full bg-slate-50 px-3 py-1.5 text-sm font-semibold text-brand-700 ring-1 ring-slate-200 hover:bg-brand-50" data-resend title="يفتح واتساب والرسالة جاهزة، اضغط إرسال">
              <RotateCw className="h-3.5 w-3.5" aria-hidden="true" /> إعادة الإرسال
            </a>
          ) : <span />}
          <span className="flex items-center gap-1 text-[11px] text-slate-400" title={whenText(m.createdAt)}>
            <span className="num">{inThread ? whenText(m.createdAt) : timeText(m.createdAt)}</span>
            {m.status === "sent" && <CheckCheck className="h-3.5 w-3.5 text-saudi-600" aria-label="أُرسلت" />}
          </span>
        </div>
      </div>
    </li>
  );
}

/** Every message to and from one number, oldest first. */
function Thread({ phone, person, onClose }: { phone: string | null; person?: Person; onClose: () => void }) {
  const { rows } = useCompanyCollection<MessageLog>("messages", [where("to", "==", phone ?? "-"), limit(300)], [phone]);
  const list = [...rows].sort((a, b) => a.createdAt - b.createdAt);
  return (
    <Modal open={!!phone} title={person ? `محادثة ${person.name}` : `محادثة ${phone ? phoneText(phone) : ""}`} onClose={onClose} wide>
      {phone && (
        <div data-thread>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-slate-50 px-4 py-3 ring-1 ring-slate-200/70">
            <div className="text-sm">
              {person && <div className="font-semibold">{person.name} · <span className="text-slate-500">{person.unit}</span></div>}
              <div className="num text-xs text-slate-500">{phoneText(phone)} · <span className="num">{list.length}</span> {list.length === 1 ? "رسالة" : "رسائل"}</div>
            </div>
            <a href={`https://wa.me/${phone}`} target="_blank" rel="noreferrer" className="btn-saudi px-3 py-1.5 text-sm"><MessageCircle className="h-4 w-4" /> فتح في واتساب</a>
          </div>
          <ul className="max-h-[60vh] space-y-3 overflow-y-auto pe-1">
            {list.map((m) => <Bubble key={m.id} m={m} person={person} inThread />)}
          </ul>
        </div>
      )}
    </Modal>
  );
}
