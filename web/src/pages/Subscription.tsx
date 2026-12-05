import { collection, doc, onSnapshot, orderBy, query, where } from "firebase/firestore";
import { AlertTriangle, Check, Clock, Crown, Lock, Printer, Receipt, Sparkles } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Badge, ErrorNote, Modal, PageHeader } from "../components/ui";
import { useEntity } from "./Legal";
import { PaidResult, PayModal } from "../hosting/Billing";
import { riyal } from "../hosting/data";
import { call, db, errorText } from "../lib/firebase";
import {
  DEFAULT_SUB_PRICING,
  REFUND_DAYS,
  GRACE_DAYS,
  SUB_STATE_LABEL,
  addDays,
  daysLeft,
  periodPrice,
  planFits,
  purchaseFor,
  subState,
  todayRiyadh,
  type BillingPeriod,
  type CompanyPlan,
  type CompanySubscription,
  type SubPricing,
  type SubState,
} from "../lib/format";
import type { WithId } from "../lib/hooks";
import { useSession } from "../lib/session";

/**
 * homeN subscription for property companies: tiers by number of units, monthly or yearly.
 * 14-day trial for new companies; 7 days of grace after the end, then read-only until renewal.
 */

type Checkout = { orderId: string; amount: number; description: string; publishableKey: string };

export function useCompanyPlans(includeHidden = false) {
  const [plans, setPlans] = useState<WithId<CompanyPlan>[] | null>(null);
  useEffect(
    () => onSnapshot(query(collection(db, "companyPlans"), orderBy("sort")), (s) =>
      setPlans(s.docs.map((d) => ({ ...(d.data() as CompanyPlan), id: d.id })).filter((p) => includeHidden || p.active)), () => setPlans([])),
    [includeHidden],
  );
  return plans;
}

export function useSubPricing(): SubPricing {
  const [p, setP] = useState<SubPricing>(DEFAULT_SUB_PRICING);
  useEffect(() => onSnapshot(doc(db, "platform", "pricing"), (s) => setP({ ...DEFAULT_SUB_PRICING, ...(s.data() || {}) } as SubPricing), () => undefined), []);
  return p;
}

export const STATE_TONE: Record<SubState, string> = {
  none: "bg-slate-100 text-slate-500",
  trial: "bg-brand-50 text-brand-700",
  active: "bg-saudi-50 text-saudi-600",
  grace: "bg-amber-50 text-amber-700",
  readonly: "bg-red-50 text-red-600",
};

/** "يوم واحد" / "يومان" / "3 أيام" / "11 يوماً" */
export function DaysAr({ n }: { n: number }) {
  if (n === 1) return <>يوم واحد</>;
  if (n === 2) return <>يومان</>;
  return <><span className="num">{n}</span> {n >= 3 && n <= 10 ? "أيام" : "يوماً"}</>;
}

export const unitsLabel = (n: number | null) => (n == null ? "وحدات غير محدودة" : `حتى ${n} وحدة`);

export function PeriodToggle({ period, setPeriod, freeMonths }: { period: BillingPeriod; setPeriod: (p: BillingPeriod) => void; freeMonths: number }) {
  return (
    <div className="inline-flex rounded-xl bg-slate-100 p-1 text-sm font-semibold">
      {(["monthly", "yearly"] as const).map((p) => (
        <button
          key={p}
          type="button"
          onClick={() => setPeriod(p)}
          className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-4 py-1.5 transition ${period === p ? "bg-white text-ink-900 shadow-soft" : "text-slate-500"}`}
        >
          {p === "monthly" ? "شهري" : "سنوي"}
          {p === "yearly" && freeMonths > 0 && <span className="rounded-full bg-saudi-50 px-2 py-0.5 text-[11px] text-saudi-600">{freeMonths === 1 ? "شهر مجاناً" : freeMonths === 2 ? "شهران مجاناً" : `${freeMonths} أشهر مجاناً`}</span>}
        </button>
      ))}
    </div>
  );
}

/** One card per plan; used on the subscription page and the public homepage. */
export function PlanCard({
  plan, period, pricing, highlight, children,
}: { plan: CompanyPlan; period: BillingPeriod; pricing: SubPricing; highlight?: string; children?: React.ReactNode }) {
  const price = periodPrice(plan, period, pricing);
  return (
    <div className={`card flex flex-col ${highlight ? "ring-2 ring-brand-400" : ""}`}>
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-bold">{plan.name}</h3>
        {highlight && <Badge tone="bg-brand-50 text-brand-700"><span className="inline-flex items-center gap-1"><Crown className="h-3 w-3" />{highlight}</span></Badge>}
      </div>
      <p className="mt-1 text-sm text-slate-500">{plan.description || unitsLabel(plan.maxUnits)}</p>
      <div className="mt-4">
        <span className="num text-3xl font-bold">{riyal(price)}</span>
        <span className="text-sm text-slate-400"> / {period === "yearly" ? "سنوياً" : "شهرياً"}</span>
      </div>
      <div className="mt-1 h-5 text-xs text-slate-500">
        {period === "yearly" && price < plan.monthlyPrice * 12 && <>يعادل <span className="num">{riyal(Math.round(price / 12 / 100) * 100)}</span> شهرياً بدل <span className="num">{riyal(plan.monthlyPrice)}</span></>}
      </div>
      <ul className="mt-4 flex-1 space-y-2 text-sm text-slate-600">
        <li className="flex gap-2"><Check className="h-4 w-4 shrink-0 text-saudi-500" /> {unitsLabel(plan.maxUnits)}</li>
        <li className="flex gap-2"><Check className="h-4 w-4 shrink-0 text-saudi-500" /> تذكيرات واتساب تلقائية للمستأجرين</li>
        <li className="flex gap-2"><Check className="h-4 w-4 shrink-0 text-saudi-500" /> العقود والدفعات وكشوف الملاك</li>
        <li className="flex gap-2"><Check className="h-4 w-4 shrink-0 text-saudi-500" /> مستخدمون بلا حد</li>
      </ul>
      {children && <div className="mt-5">{children}</div>}
    </div>
  );
}

/** Shown at the top of every company page when the trial or the paid period is ending or over. */
export function SubscriptionBanner() {
  const { company, profile } = useSession();
  const s = company?.subscription;
  const today = todayRiyadh();
  const state = subState(s, today);
  if (!s || state === "none") return null;
  const left = daysLeft(s, today);
  const isAdmin = profile?.role === "admin";
  const link = isAdmin ? <Link to="/subscription" className="font-bold underline underline-offset-4">{state === "trial" ? "اختر باقتك" : "جدّد الآن"}</Link> : <span>تواصل مع مدير الحساب للتجديد.</span>;
  if (state === "readonly")
    return (
      <div className="mb-6 flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
        <Lock className="mt-0.5 h-5 w-5 shrink-0" />
        <div>انتهى الاشتراك والحساب الآن <b>للقراءة فقط</b>: بياناتك محفوظة، لكن التذكيرات متوقفة ولا يمكن إضافة سجلات أو تعديلها حتى التجديد. {link}</div>
      </div>
    );
  if (state === "grace")
    return (
      <div className="mb-6 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
        <div>انتهى {s.period === "trial" ? "تجربتك المجانية" : "اشتراكك"} في <span className="num">{s.end}</span>. يتحول الحساب إلى القراءة فقط في <span className="num">{addDays(s.end, GRACE_DAYS + 1)}</span>. {link}</div>
      </div>
    );
  if (state === "trial" || left <= 5)
    return (
      <div className="mb-6 flex items-start gap-3 rounded-2xl border border-brand-200 bg-brand-50 p-4 text-sm text-ink-800">
        {state === "trial" ? <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-brand-600" /> : <Clock className="mt-0.5 h-5 w-5 shrink-0 text-brand-600" />}
        <div>
          {state === "trial" ? <>أنت في التجربة المجانية بكل المزايا</> : <>ينتهي اشتراكك</>}
          {" — "}
          {left === 0 ? "اليوم هو اليوم الأخير" : <>باقٍ <DaysAr n={left} /></>}. {link}
        </div>
      </div>
    );
  return null;
}

function CurrentCard({ s, units }: { s: CompanySubscription | undefined; units: number }) {
  const today = todayRiyadh();
  const state = subState(s, today);
  if (!s) return (
    <div className="card">
      <div className="text-sm text-slate-500">حسابك من قبل إطلاق الباقات، ولا يخضع لحد حالياً. يمكنك الاشتراك في أي وقت.</div>
    </div>
  );
  const left = daysLeft(s, today);
  return (
    <div className="card">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-sm text-slate-500">اشتراكك الحالي</div>
          <div className="mt-1 flex items-center gap-2 text-xl font-bold">{s.planName} <Badge tone={STATE_TONE[state]}>{SUB_STATE_LABEL[state]}</Badge></div>
        </div>
        <div className="text-left text-sm text-slate-500">
          {state === "readonly" ? <span className="font-semibold text-red-600">للقراءة فقط منذ <span className="num">{addDays(s.end, GRACE_DAYS + 1)}</span></span>
            : left >= 0 ? <>حتى <span className="num font-semibold text-ink-900">{s.end}</span> · باقٍ <DaysAr n={left} /></>
            : <>انتهى <span className="num">{s.end}</span> · قراءة فقط في <span className="num">{addDays(s.end, GRACE_DAYS + 1)}</span></>}
        </div>
      </div>
      <div className="mt-4">
        <div className="flex justify-between text-sm"><span className="text-slate-500">الوحدات</span><span className="num font-semibold">{units}{s.maxUnits != null && ` / ${s.maxUnits}`}</span></div>
        {s.maxUnits != null && (
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100">
            <div className={`h-full rounded-full ${units >= s.maxUnits ? "bg-red-500" : "bg-brand-500"}`} style={{ width: `${Math.min(100, (units / s.maxUnits) * 100)}%` }} />
          </div>
        )}
      </div>
    </div>
  );
}

export function Subscription() {
  const { company, profile } = useSession();
  const plans = useCompanyPlans();
  const pricing = useSubPricing();
  const [period, setPeriod] = useState<BillingPeriod>("yearly");
  const [checkout, setCheckout] = useState<Checkout | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const s = company?.subscription;
  const units = company?.unitCount ?? 0;
  const today = todayRiyadh();
  const current = useMemo(() => plans?.find((p) => p.id === s?.planId) || null, [plans, s]);
  const best = useMemo(() => plans?.find((p) => planFits(p, units))?.id, [plans, units]);
  const isAdmin = profile?.role === "admin";
  const paidOrders = usePaidOrders();

  async function buy(planId: string) {
    setErr(null);
    setBusy(planId);
    try {
      setCheckout(await call<unknown, Checkout>("companySubCheckout")({ planId, period }));
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader title="الاشتراك" subtitle="باقات homeN حسب عدد الوحدات، شهرياً أو سنوياً بخصم." />
      <CurrentCard s={s} units={units} />
      {isAdmin && <RefundFirst orders={paidOrders} />}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold">الباقات</h2>
        <PeriodToggle period={period} setPeriod={setPeriod} freeMonths={pricing.yearlyFreeMonths} />
      </div>
      <ErrorNote text={err} />
      {plans && plans.length === 0 && <div className="card text-sm text-slate-500">لم تُنشر الباقات بعد. تواصل مع homeN.</div>}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {(plans || []).map((p) => {
          const fits = planFits(p, units);
          const q = purchaseFor(s, p, current, period, today, pricing);
          const same = s?.planId === p.id;
          let label = same ? "تجديد" : current && p.monthlyPrice > current.monthlyPrice && subState(s, today) === "active" ? "ترقية الآن" : "اشترك";
          if (typeof q !== "string" && q.when === "after") label = `${same ? "تجديد" : "انتقال"} من ${addDays(s!.end, 1)}`;
          return (
            <PlanCard key={p.id} plan={p} period={period} pricing={pricing} highlight={p.id === best && !same ? "الأنسب لك" : undefined}>
              {!fits ? (
                <p className="rounded-xl bg-slate-50 p-3 text-center text-xs text-slate-500">لديك <span className="num">{units}</span> وحدة — أكثر من حد هذه الباقة</p>
              ) : typeof q === "string" ? (
                <p className="rounded-xl bg-slate-50 p-3 text-center text-xs text-slate-500">{q}</p>
              ) : (
                <>
                  {q.credit > 0 && <p className="mb-2 text-center text-xs text-saudi-600">رصيد من اشتراكك الحالي: −<span className="num">{riyal(q.credit)}</span></p>}
                  <button className={same || p.id === best ? "btn-primary w-full" : "btn-ghost w-full border border-slate-200"} disabled={!isAdmin || busy !== null} onClick={() => buy(p.id)}>
                    {busy === p.id ? "…" : <>{label} · <span className="num">{riyal(q.amount)}</span></>}
                  </button>
                </>
              )}
            </PlanCard>
          );
        })}
      </div>
      {!isAdmin && <p className="text-sm text-slate-500">الاشتراك يديره مدير الحساب.</p>}
      {isAdmin && paidOrders && <PaymentHistory orders={paidOrders} />}
      <p className="text-xs leading-6 text-slate-400">
        الأسعار بالريال السعودي. عند انتهاء الاشتراك تُمنح مهلة <span className="num">{GRACE_DAYS}</span> أيام، ثم يصبح الحساب للقراءة فقط مع حفظ كل البيانات حتى التجديد.
        الترقية لباقة أكبر تبدأ فوراً ويُخصم منها ما تبقى من اشتراكك الحالي؛ التجديد أو الانتقال لباقة أصغر يبدأ بعد نهاية الفترة الحالية.
        أول دفعة اشتراك قابلة للاسترداد كاملةً خلال <span className="num">{REFUND_DAYS}</span> أيام من دفعها.
      </p>
      {checkout && <PayModal o={checkout} onClose={() => setCheckout(null)} back="/subscription/paid" attach="companySubAttach" />}
    </div>
  );
}

interface PaidOrder {
  id: string; status: string; amount: number; price: number; credit: number; paidAt?: number; refundedAt?: number;
  planName: string; period: BillingPeriod; start: string; end: string; paymentId?: string;
}

/** Paid (and refunded) subscription orders, newest first. Only the company admin can read them. */
function usePaidOrders() {
  const { cid } = useSession();
  const [orders, setOrders] = useState<PaidOrder[] | null>(null);
  useEffect(
    () => onSnapshot(query(collection(db, "companies", cid, "subOrders"), where("status", "in", ["paid", "refunding", "refunded"])),
      (s) => setOrders(s.docs.map((d) => ({ ...(d.data() as Omit<PaidOrder, "id">), id: d.id })).sort((a, b) => (b.paidAt || 0) - (a.paidAt || 0))), () => setOrders([])),
    [cid],
  );
  return orders;
}

/** Keeps a date or number left-to-right inside Arabic text (Unicode isolate). */
const ltr = (t: string) => `\u2066${t}\u2069`;
const dateOf = (ms?: number) => (ms ? new Date(ms).toLocaleDateString("en-CA", { timeZone: "Asia/Riyadh" }) : "—");
const ORDER_STATUS: Record<string, { label: string; tone: string }> = {
  paid: { label: "مدفوع", tone: "bg-saudi-50 text-saudi-600" },
  refunding: { label: "قيد الاسترداد", tone: "bg-amber-50 text-amber-700" },
  refunded: { label: "مسترد", tone: "bg-slate-100 text-slate-500" },
};

function PaymentHistory({ orders }: { orders: PaidOrder[] }) {
  const [receipt, setReceipt] = useState<PaidOrder | null>(null);
  if (!orders.length) return null;
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-bold">سجل المدفوعات</h2>
      <div className="card overflow-x-auto p-0">
        <table className="w-full">
          <thead><tr><th className="th">التاريخ</th><th className="th">الباقة</th><th className="th">الفترة</th><th className="th">المبلغ</th><th className="th">الحالة</th><th className="th" /></tr></thead>
          <tbody>
            {orders.map((o) => (
              <tr key={o.id} className="border-t border-slate-100">
                <td className="td num">{dateOf(o.paidAt)}</td>
                <td className="td">{o.planName} <span className="text-xs text-slate-400">· {o.period === "yearly" ? "سنوي" : "شهري"}</span></td>
                <td className="td text-slate-600">من <span className="num">{o.start}</span> إلى <span className="num">{o.end}</span></td>
                <td className="td num font-semibold">{riyal(o.amount)}</td>
                <td className="td"><Badge tone={ORDER_STATUS[o.status]?.tone || ""}>{ORDER_STATUS[o.status]?.label || o.status}</Badge></td>
                <td className="td text-left"><button className="btn-ghost px-2.5 text-xs" onClick={() => setReceipt(o)}><Receipt className="h-4 w-4" /> إيصال</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {receipt && <ReceiptModal o={receipt} onClose={() => setReceipt(null)} />}
    </section>
  );
}

/** A payment receipt (not a tax invoice) the admin can print or save as PDF. */
function ReceiptModal({ o, onClose }: { o: PaidOrder; onClose: () => void }) {
  const { company } = useSession();
  const e = useEntity();
  const rows: [string, string][] = [
    ["رقم الإيصال", o.id],
    ["تاريخ الدفع", dateOf(o.paidAt)],
    ["العميل", company?.name || ""],
    ["الباقة", `${o.planName} — ${o.period === "yearly" ? "سنوي" : "شهري"}`],
    ["فترة الاشتراك", `من ${ltr(o.start)} إلى ${ltr(o.end)}`],
    ["السعر", riyal(o.price ?? o.amount)],
    ...(o.credit ? ([["رصيد من الاشتراك السابق", `− ${riyal(o.credit)}`]] as [string, string][]) : []),
    ["المبلغ المدفوع", riyal(o.amount)],
    ["طريقة الدفع", "إلكتروني عبر ميسّر"],
    ["رقم العملية", o.paymentId || "—"],
    ...(o.status === "refunded" ? ([["الحالة", `مسترد بتاريخ ${ltr(dateOf(o.refundedAt))}`]] as [string, string][]) : []),
  ];
  const seller = `${e.legalName || "homeN"}${e.crNumber ? ` · سجل تجاري ${e.crNumber}` : ""}`;
  function print() {
    const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
    const w = window.open("", "_blank", "width=720,height=900");
    if (!w) return;
    w.document.write(`<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><title>إيصال ${esc(o.id)}</title>
<style>body{font-family:Tahoma,Arial,sans-serif;color:#0A1F1F;margin:40px}h1{color:#19B3AE;font-size:22px;margin:0}
.m{color:#64748b;font-size:13px}table{width:100%;border-collapse:collapse;margin-top:24px}td{padding:10px 4px;border-bottom:1px solid #e2e8f0;font-size:14px}
td:last-child{text-align:left;font-weight:bold;direction:ltr;unicode-bidi:plaintext}.n{margin-top:28px;font-size:12px;color:#64748b}</style></head><body>
<h1>homeN — إيصال دفع</h1><div class="m">${esc(seller)}${e.email ? " · " + esc(e.email) : ""}${e.phone ? " · " + esc(e.phone) : ""}</div>
<table>${rows.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join("")}</table>
<p class="n">هذا إيصال بدفعة إلكترونية، وليس فاتورة ضريبية.</p><script>window.onload=()=>window.print()</script></body></html>`);
    w.document.close();
  }
  return (
    <Modal open title="إيصال دفع" onClose={onClose}>
      <div className="text-sm text-slate-500">{seller}</div>
      <dl className="mt-4 divide-y divide-slate-100 text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4 py-2"><dt className="text-slate-500">{k}</dt><dd dir="auto" className="font-semibold">{v}</dd></div>
        ))}
      </dl>
      <p className="mt-4 text-xs text-slate-400">هذا إيصال بدفعة إلكترونية، وليس فاتورة ضريبية.</p>
      <button className="btn-primary mt-4 w-full" onClick={print}><Printer className="h-4 w-4" /> طباعة / حفظ PDF</button>
    </Modal>
  );
}

/** Terms §6: the first subscription payment can be refunded in full within 7 days. */
function RefundFirst({ orders }: { orders: PaidOrder[] | null }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  if (!orders || orders.length !== 1) return null;
  const o = orders[0];
  const until = (o.paidAt || 0) + REFUND_DAYS * 86400000;
  if (o.status === "refunded") return <div className="card text-sm text-slate-600">استُرد مبلغ <span className="num">{riyal(o.amount)}</span> إلى بطاقتك، وانتهى الاشتراك.</div>;
  if (o.status !== "paid" || Date.now() > until || done) return null;
  async function refund() {
    if (!confirm(`استرداد ${riyal(o.amount)} كاملاً وإنهاء الاشتراك الآن؟ يصبح الحساب للقراءة فقط حتى تشترك من جديد.`)) return;
    setBusy(true);
    setErr(null);
    try {
      await call("companySubRefund")({});
      setDone(true);
    } catch (e) { setErr(errorText(e)); } finally { setBusy(false); }
  }
  return (
    <div className="card flex flex-wrap items-center justify-between gap-3 text-sm">
      <div className="text-slate-600">
        ضمان الاسترداد: يمكنك استرداد أول دفعة (<span className="num">{riyal(o.amount)}</span>) كاملةً حتى{" "}
        <span className="num">{new Date(until).toLocaleDateString("en-CA", { timeZone: "Asia/Riyadh" })}</span>.
        <ErrorNote text={err} />
      </div>
      <button className="btn-ghost border border-slate-200 text-red-600" disabled={busy} onClick={refund}>{busy ? "…" : "استرداد وإلغاء الاشتراك"}</button>
    </div>
  );
}

export function SubscriptionPaid() {
  return <PaidResult confirm="companySubConfirm" home="/subscription" />;
}
