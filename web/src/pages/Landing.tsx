import { useEffect, useRef, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { Logo } from "../components/Logo";
import { ErrorNote, Field } from "../components/ui";
import { call, errorText } from "../lib/firebase";

interface LandingData {
  company: { name: string; phone: string | null; logoUrl: string | null };
  unit: { name: string; code: string };
  services: { id: string; name: string; description: string; durationHours: number | null; price: number }[];
  paymentsEnabled: boolean;
  earliestDate: string;
}

interface OrderStart {
  orderId: string;
  amount: number;
  description: string;
  publishableKey: string;
}

declare global {
  interface Window {
    Moyasar?: { init: (cfg: Record<string, unknown>) => void };
  }
}

const MOYASAR_VERSION = "1.14.0";

function loadMoyasar(): Promise<void> {
  if (window.Moyasar) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const css = document.createElement("link");
    css.rel = "stylesheet";
    css.href = `https://cdn.moyasar.com/mpf/${MOYASAR_VERSION}/moyasar.css`;
    document.head.appendChild(css);
    const s = document.createElement("script");
    s.src = `https://cdn.moyasar.com/mpf/${MOYASAR_VERSION}/moyasar.js`;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("تعذّر تحميل بوابة الدفع"));
    document.head.appendChild(s);
  });
}

const price = (h: number) => (h / 100).toLocaleString("en-US", { maximumFractionDigits: 2 });

function Frame({ children, company }: { children: React.ReactNode; company?: string }) {
  return (
    <div className="min-h-screen bg-gradient-to-b from-brand-50 to-white">
      <div className="mx-auto max-w-xl px-4 py-8">
        {children}
        <p className="mt-10 text-center text-xs text-slate-400">
          {company && <>{company} · </>}يعمل بواسطة <Logo size="text-sm" />
        </p>
      </div>
    </div>
  );
}

/** Public page reached from the QR code in a unit or the link in WhatsApp messages. */
export function Landing() {
  const { cid = "", code = "" } = useParams();
  const [data, setData] = useState<LandingData | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [f, setF] = useState({ name: "", phone: "", date: "", notes: "" });
  const [order, setOrder] = useState<OrderStart | null>(null);
  const [busy, setBusy] = useState(false);
  const formRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    call<unknown, LandingData>("getLanding")({ companyId: cid, unitCode: code })
      .then((d) => { setData(d); setF((x) => ({ ...x, date: d.earliestDate })); })
      .catch(() => setErr("الرابط غير صحيح أو لم تعد الصفحة متاحة"));
  }, [cid, code]);

  useEffect(() => {
    if (!order || !data) return;
    loadMoyasar()
      .then(() => {
        window.Moyasar!.init({
          element: ".mysr-form",
          amount: order.amount,
          currency: "SAR",
          description: order.description,
          publishable_api_key: order.publishableKey,
          callback_url: `${window.location.origin}/s/${cid}/${code}/paid?order=${order.orderId}`,
          methods: ["creditcard", "stcpay"],
          metadata: { order_id: order.orderId },
          language: "ar",
        });
        formRef.current?.scrollIntoView({ behavior: "smooth" });
      })
      .catch((e) => setErr(e.message));
  }, [order, data, cid, code]);

  async function start(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    try {
      setOrder(await call<unknown, OrderStart>("createServiceOrder")({ companyId: cid, unitCode: code, serviceId: picked, ...f }));
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  if (!data) return <Frame>{err ? <ErrorNote text={err} /> : <p className="text-center text-slate-400">جارٍ التحميل…</p>}</Frame>;
  const service = data.services.find((s) => s.id === picked);

  return (
    <Frame company={data.company.name}>
      <header className="mb-6 text-center">
        {data.company.logoUrl && <img src={data.company.logoUrl} alt="" className="mx-auto mb-3 h-14" />}
        <h1 className="text-2xl font-bold">خدمات {data.unit.name}</h1>
        <p className="mt-1 text-slate-500">{data.company.name} — اطلب الخدمة وادفع إلكترونياً</p>
      </header>

      {data.services.length === 0 && <p className="text-center text-slate-500">لا توجد خدمات متاحة حالياً.</p>}

      {!order && (
        <div className="space-y-3">
          {data.services.map((s) => (
            <button
              key={s.id}
              onClick={() => setPicked(s.id)}
              className={`w-full rounded-2xl border-2 bg-white p-4 text-start transition ${picked === s.id ? "border-brand-500 shadow-md" : "border-transparent shadow-sm hover:border-brand-200"}`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="font-bold">{s.name}</div>
                  {s.description && <div className="mt-1 text-sm text-slate-500">{s.description}</div>}
                  {s.durationHours && <div className="mt-1 text-xs text-slate-400">المدة التقريبية {s.durationHours} ساعات</div>}
                </div>
                <div className="whitespace-nowrap text-lg font-bold text-brand-700"><span className="num">{price(s.price)}</span> ر.س</div>
              </div>
            </button>
          ))}
        </div>
      )}

      {service && !order && (
        <form onSubmit={start} className="card mt-6 space-y-3">
          <h2 className="font-bold">بيانات الطلب: {service.name}</h2>
          <Field label="الاسم"><input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required maxLength={80} /></Field>
          <Field label="رقم الجوال (واتساب)" hint="يصلك تأكيد الطلب عليه"><input className="input num text-start" inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} placeholder="05XXXXXXXX" required /></Field>
          <Field label="التاريخ المناسب"><input className="input num" type="date" min={data.earliestDate} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} required /></Field>
          <Field label="ملاحظات (اختياري)"><textarea className="input" rows={2} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} maxLength={500} /></Field>
          <ErrorNote text={err} />
          {data.paymentsEnabled ? (
            <button className="btn-primary w-full py-3 text-base" disabled={busy}>متابعة للدفع · <span className="num">{price(service.price)}</span> ر.س</button>
          ) : (
            <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">الدفع الإلكتروني غير مفعّل بعد{data.company.phone ? `. للطلب تواصل على ${data.company.phone}` : ""}.</p>
          )}
        </form>
      )}

      {order && (
        <div ref={formRef} className="card mt-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-bold">الدفع</h2>
            <span className="font-bold text-brand-700"><span className="num">{price(order.amount)}</span> ر.س</span>
          </div>
          <div className="mysr-form" dir="ltr" />
          <ErrorNote text={err} />
          <button className="mt-3 text-sm text-slate-500" onClick={() => setOrder(null)}>رجوع</button>
        </div>
      )}
    </Frame>
  );
}

/** Moyasar redirects here with ?id=<payment>&status=…; the server confirms the payment before anything else. */
export function LandingPaid() {
  const { cid = "", code = "" } = useParams();
  const [params] = useSearchParams();
  const [state, setState] = useState<{ status: string; serviceName?: string; date?: string; amount?: number } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    const orderId = params.get("order");
    const paymentId = params.get("id");
    if (!orderId || !paymentId) return setErr("بيانات الدفع ناقصة");
    call<unknown, { status: string; serviceName: string; date: string; amount: number }>("confirmServicePayment")({ companyId: cid, orderId, paymentId })
      .then(setState)
      .catch((e) => setErr(errorText(e)));
  }, [cid, params]);

  const ok = state && ["paid", "scheduled", "done"].includes(state.status);
  return (
    <Frame>
      <div className="card text-center">
        {!state && !err && <p className="text-slate-500">جارٍ التحقق من الدفع…</p>}
        {ok && (
          <>
            <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-full bg-saudi-100 text-3xl text-saudi-600">✓</div>
            <h1 className="text-xl font-bold">تم تأكيد طلبك</h1>
            <p className="mt-2 text-slate-600">{state.serviceName} بتاريخ <span className="num">{state.date}</span></p>
            <p className="mt-1 text-sm text-slate-500">وصلك التأكيد على الواتساب، وسيتواصل معك فريق التشغيل.</p>
          </>
        )}
        {(err || (state && !ok)) && (
          <>
            <h1 className="text-xl font-bold text-red-700">لم يكتمل الدفع</h1>
            <p className="mt-2 text-sm text-slate-500">{err || params.get("message") || "يمكنك المحاولة مرة أخرى. إذا خُصم المبلغ من حسابك تواصل مع الشركة."}</p>
          </>
        )}
        <a href={`/s/${cid}/${code}`} className="btn-ghost mt-6">العودة للخدمات</a>
      </div>
    </Frame>
  );
}
