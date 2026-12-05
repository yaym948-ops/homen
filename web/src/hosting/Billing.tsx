import { collection, doc, getDoc, onSnapshot, orderBy, where } from "firebase/firestore";
import { CalendarPlus, Check, CheckCircle2, CreditCard, Loader2, Package, Trash2, XCircle } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Badge, ErrorNote, Field, Modal, PageHeader } from "../components/ui";
import { call, db, errorText } from "../lib/firebase";
import { DEFAULT_PRICING, addDays, cycleFor, oneTimePrice, todayRiyadh, type Cleaning, type HostOrder, type HostUnit, type HostingPricing, type Plan } from "../lib/format";
import { loadMoyasar, mountMoyasar } from "../lib/moyasar";
import { riyal, useHostCollection, type WithId } from "./data";
import { usedIn } from "./Host";

export function usePlans() {
  const [plans, setPlans] = useState<WithId<Plan>[]>([]);
  useEffect(() => onSnapshot(collection(db, "plans"), (s) => setPlans(s.docs.map((d) => ({ ...(d.data() as Plan), id: d.id })).sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0)))), []);
  return plans;
}

export function usePricing() {
  const [p, setP] = useState<HostingPricing>(DEFAULT_PRICING);
  useEffect(() => { getDoc(doc(db, "platform", "hosting")).then((s) => s.exists() && setP({ ...DEFAULT_PRICING, ...(s.data() as HostingPricing) })).catch(() => undefined); }, []);
  return p;
}

type Once = { key: string; unitId: string; date: string };

export function HostBilling() {
  const [params] = useSearchParams();
  const today = todayRiyadh();
  const plans = usePlans().filter((p) => p.active);
  const pricing = usePricing();
  const { rows: units } = useHostCollection<HostUnit>("units", [orderBy("createdAt")]);
  const { rows: cleanings } = useHostCollection<Cleaning>("cleanings", [where("date", ">=", addDays(today, -40)), orderBy("date")]);
  const { rows: orders } = useHostCollection<HostOrder>("orders", [orderBy("createdAt", "desc")]);
  const unpaid = cleanings.filter((c) => c.status === "awaiting_payment");

  const [pickClean, setPickClean] = useState<Set<string> | null>(null);
  const [subs, setSubs] = useState<Record<string, string>>({});
  const [once, setOnce] = useState<Once[]>([]);
  const [oUnit, setOUnit] = useState(params.get("unit") || "");
  const [oDate, setODate] = useState(addDays(today, 1));
  const [checkout, setCheckout] = useState<{ orderId: string; amount: number; description: string; publishableKey: string } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Defaults from links: ?cleaning=<id> pays that one; ?unit=<id> preselects a package for it.
  const selected = pickClean ?? new Set(params.get("cleaning") ? [params.get("cleaning")!] : unpaid.map((c) => c.id));
  useEffect(() => {
    const u = params.get("unit");
    if (u && plans[0] && !params.get("once") && subs[u] === undefined) setSubs((s) => ({ ...s, [u]: plans[0].id }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plans.length]);
  useEffect(() => { if (!oUnit && units[0]) setOUnit(units[0].id); }, [units, oUnit]);

  const toggle = (id: string) => {
    const s = new Set(selected);
    if (s.has(id)) s.delete(id);
    else s.add(id);
    setPickClean(s);
  };
  const lines = useMemo(() => {
    const out: { label: string; amount: number }[] = [];
    unpaid.filter((c) => selected.has(c.id)).forEach((c) => out.push({ label: `تنظيف ${c.unitName} — ${c.date}`, amount: c.price }));
    Object.entries(subs).forEach(([unitId, planId]) => {
      const p = plans.find((x) => x.id === planId);
      const u = units.find((x) => x.id === unitId);
      if (p && u) out.push({ label: `${p.name} — ${u.name}`, amount: p.price });
    });
    once.forEach((o) => {
      const u = units.find((x) => x.id === o.unitId);
      if (u) out.push({ label: `لمرة واحدة — ${u.name} — ${o.date}`, amount: oneTimePrice(pricing, u.bedrooms) });
    });
    return out;
  }, [unpaid, selected, subs, once, plans, units, pricing]);
  const total = lines.reduce((a, l) => a + l.amount, 0);

  async function pay() {
    setErr(null);
    setBusy(true);
    try {
      const items = [
        ...unpaid.filter((c) => selected.has(c.id)).map((c) => ({ kind: "cleaning", cleaningId: c.id })),
        ...Object.entries(subs).filter(([, p]) => p).map(([unitId, planId]) => ({ kind: "subscription", unitId, planId })),
        ...once.map((o) => ({ kind: "one_time", unitId: o.unitId, date: o.date })),
      ];
      setCheckout(await call<unknown, { orderId: string; amount: number; description: string; publishableKey: string }>("hostCheckout")({ items }));
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  const onceUnit = units.find((u) => u.id === oUnit);
  return (
    <div className="space-y-6">
      <PageHeader title="الباقات والدفع" subtitle="اشترك في باقة شهرية لكل وحدة، أو ادفع للتنظيف مرة واحدة" />
      <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          {unpaid.length > 0 && (
            <section className="card">
              <h2 className="mb-1 font-bold">تنظيفات بانتظار الدفع</h2>
              <p className="mb-4 text-xs text-slate-400">لن ينفّذها الفريق قبل الدفع. الاشتراك في باقة يغطي ما يدخل في حصتها تلقائياً.</p>
              <ul className="divide-y divide-slate-100">
                {unpaid.map((c) => (
                  <li key={c.id}>
                    <label className="flex cursor-pointer items-center justify-between gap-3 py-2.5">
                      <span className="flex items-center gap-3">
                        <input type="checkbox" className="h-4 w-4 accent-brand-600" checked={selected.has(c.id)} onChange={() => toggle(c.id)} />
                        <span><span className="font-semibold">{c.unitName}</span> <span className="text-sm text-slate-400">· <span className="num">{c.date}</span></span></span>
                      </span>
                      <span className="num text-sm font-semibold">{riyal(c.price)}</span>
                    </label>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="card">
            <h2 className="mb-1 flex items-center gap-2 font-bold"><Package className="h-4 w-4 text-saudi-500" /> الباقات الشهرية</h2>
            <p className="mb-4 text-xs text-slate-400">عدد تنظيفات شهرياً لكل وحدة؛ وما زاد يُحسب بسعر التنظيف الإضافي. التجديد المبكر يبدأ بعد نهاية الشهر الحالي.</p>
            {plans.length === 0 ? <p className="text-sm text-slate-400">لا باقات متاحة حالياً.</p> : (
              <>
                <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {plans.map((p, i) => (
                    <div key={p.id} className={`rounded-2xl p-4 ring-1 ${i === 1 ? "bg-ink-900 text-white ring-ink-900" : "bg-white ring-slate-200"}`}>
                      <div className="font-bold">{p.name}</div>
                      <div className="mt-2 text-2xl font-bold"><span className="num">{riyal(p.price)}</span><span className="text-xs font-normal text-slate-400"> / شهر للوحدة</span></div>
                      <ul className={`mt-3 space-y-1 text-sm ${i === 1 ? "text-slate-300" : "text-slate-600"}`}>
                        <li className="flex items-center gap-1.5"><Check className="h-3.5 w-3.5 text-saudi-300" /> <span className="num">{p.cleaningsPerMonth}</span> تنظيفات شهرياً</li>
                        <li className="flex items-center gap-1.5"><Check className="h-3.5 w-3.5 text-saudi-300" /> الإضافي <span className="num">{riyal(p.extraPrice)}</span></li>
                        {p.description && <li className="text-xs opacity-80">{p.description}</li>}
                      </ul>
                    </div>
                  ))}
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead><tr><th className="th">الوحدة</th><th className="th">الحالي</th><th className="th">اشتراك / تجديد شهر</th></tr></thead>
                    <tbody>
                      {units.map((u) => {
                        const cyc = cycleFor(u, today);
                        return (
                          <tr key={u.id}>
                            <td className="td font-semibold">{u.name}</td>
                            <td className="td text-sm">{cyc ? <span>{cyc.planName} · <span className="num">{usedIn(u, cleanings, u.id, today)}/{cyc.quota}</span> · حتى <span className="num">{cyc.end}</span></span> : <span className="text-slate-400">بدون باقة</span>}</td>
                            <td className="td">
                              <select className="input w-auto py-1.5 text-sm" value={subs[u.id] || ""} onChange={(e) => setSubs({ ...subs, [u.id]: e.target.value })}>
                                <option value="">—</option>
                                {plans.map((p) => <option key={p.id} value={p.id}>{p.name} · {riyal(p.price)}</option>)}
                              </select>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>

          <section className="card">
            <h2 className="mb-1 flex items-center gap-2 font-bold"><CalendarPlus className="h-4 w-4 text-brand-600" /> تنظيف لمرة واحدة</h2>
            <p className="mb-4 text-xs text-slate-400">بدون اشتراك: <span className="num">{riyal(pricing.oneTimePrice)}</span> للوحدة بغرفة واحدة، و<span className="num">{riyal(pricing.perBedroom)}</span> لكل غرفة إضافية.</p>
            {units.length === 0 ? <p className="text-sm text-slate-400"><Link to="/host/units?new=1" className="font-semibold text-brand-700">أضف وحدة</Link> أولاً.</p> : (
              <div className="flex flex-wrap items-end gap-3">
                <Field label="الوحدة"><select className="input w-auto" value={oUnit} onChange={(e) => setOUnit(e.target.value)}>{units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></Field>
                <Field label="التاريخ"><input className="input num w-auto" type="date" min={addDays(today, 1)} max={addDays(today, 60)} value={oDate} onChange={(e) => setODate(e.target.value)} /></Field>
                <button className="btn-ghost" type="button" disabled={!onceUnit || !oDate} onClick={() => setOnce([...once, { key: `${oUnit}-${oDate}-${Date.now()}`, unitId: oUnit, date: oDate }])}>
                  إضافة · {onceUnit ? riyal(oneTimePrice(pricing, onceUnit.bedrooms)) : ""}
                </button>
              </div>
            )}
            {once.length > 0 && (
              <ul className="mt-4 space-y-1.5">
                {once.map((o) => (
                  <li key={o.key} className="flex items-center justify-between rounded-xl bg-sand-50 px-3 py-2 text-sm">
                    <span>{units.find((u) => u.id === o.unitId)?.name} · <span className="num">{o.date}</span></span>
                    <button className="text-slate-400 hover:text-red-600" onClick={() => setOnce(once.filter((x) => x.key !== o.key))} aria-label="حذف"><Trash2 className="h-4 w-4" /></button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <aside className="xl:sticky xl:top-6 xl:self-start">
          <div className="card">
            <h2 className="mb-4 font-bold">الملخص</h2>
            {lines.length === 0 ? <p className="text-sm text-slate-400">اختر باقة أو تنظيفاً.</p> : (
              <ul className="space-y-2 text-sm">
                {lines.map((l, i) => (
                  <li key={i} className="flex justify-between gap-3"><span className="text-slate-600">{l.label}</span><span className="num shrink-0 font-semibold">{riyal(l.amount)}</span></li>
                ))}
              </ul>
            )}
            <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-4">
              <span className="font-semibold">الإجمالي</span>
              <span className="num text-xl font-bold">{riyal(total)}</span>
            </div>
            <ErrorNote text={err} />
            <button className="btn-brand mt-4 w-full py-3" disabled={!lines.length || busy} onClick={pay}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <CreditCard className="h-4 w-4" />} ادفع الآن
            </button>
            <p className="mt-2 text-center text-[11px] text-slate-400">مدى · Apple Pay · فيزا وماستركارد · STC Pay</p>
          </div>
        </aside>
      </div>

      <section className="card p-0">
        <h2 className="p-5 pb-3 font-bold">سجل المدفوعات</h2>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead><tr><th className="th">التاريخ</th><th className="th">البنود</th><th className="th">المبلغ</th><th className="th">الحالة</th></tr></thead>
            <tbody>
              {orders.filter((o) => o.status !== "awaiting_payment").map((o) => (
                <tr key={o.id}>
                  <td className="td num text-sm">{new Date(o.paidAt || o.createdAt).toLocaleDateString("en-CA")}</td>
                  <td className="td text-sm">{o.items.map((i) => i.label).join("، ")}</td>
                  <td className="td num">{riyal(o.amount)}</td>
                  <td className="td">{o.status === "paid" ? <Badge tone="bg-saudi-50 text-saudi-600">مدفوع</Badge> : <Badge tone="bg-red-50 text-red-700">فشل</Badge>}</td>
                </tr>
              ))}
              {!orders.some((o) => o.status !== "awaiting_payment") && <tr><td colSpan={4} className="td text-center text-slate-400">لا مدفوعات بعد</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      {checkout && <PayModal o={checkout} onClose={() => setCheckout(null)} />}
    </div>
  );
}

/** Moyasar's form for an order on homeN's own account. `back` is the page Moyasar returns to. */
export function PayModal({ o, onClose, back = "/host/paid", attach }: { o: { orderId: string; amount: number; description: string; publishableKey: string }; onClose: () => void; back?: string; attach?: string }) {
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    loadMoyasar()
      .then(() => mountMoyasar({ element: ".host-moyasar", amount: o.amount, description: o.description, publishableKey: o.publishableKey, callbackUrl: `${window.location.origin}${back}?order=${o.orderId}`, orderId: o.orderId,
        onCompleted: attach ? (paymentId) => call(attach)({ orderId: o.orderId, paymentId }) : undefined }))
      .catch((e) => setErr(errorText(e)));
  }, [o, back, attach]);
  return (
    <Modal open title={`الدفع · ${riyal(o.amount)}`} onClose={onClose}>
      <ErrorNote text={err} />
      <div className="host-moyasar" dir="ltr" />
    </Modal>
  );
}

export function HostPaid() {
  return <PaidResult confirm="hostConfirmPayment" home="/host" />;
}

/** Moyasar redirects here (?order=…&id=…&status=…); the server verifies the payment. */
export function PaidResult({ confirm, home }: { confirm: string; home: string }) {
  const [params] = useSearchParams();
  const [r, setR] = useState<{ status: string; amount: number; items: string[] } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    const orderId = params.get("order");
    const paymentId = params.get("id");
    if (!orderId || !paymentId) return setErr("رابط غير مكتمل");
    call<unknown, { status: string; amount: number; items: string[] }>(confirm)({ orderId, paymentId }).then(setR).catch((e) => setErr(errorText(e)));
  }, [params, confirm]);
  const ok = r?.status === "paid";
  return (
    <div className="mx-auto max-w-md py-10">
      <div className="card text-center">
        {!r && !err && <><Loader2 className="mx-auto h-10 w-10 animate-spin text-brand-500" /><p className="mt-4 text-slate-500">نتحقق من عملية الدفع…</p></>}
        {(err || (r && !ok)) && (
          <>
            <XCircle className="mx-auto h-12 w-12 text-red-500" />
            <h1 className="mt-4 text-xl font-bold">لم تكتمل عملية الدفع</h1>
            <p className="mt-2 text-sm text-slate-500">{err || params.get("message") || "لم يُخصم أي مبلغ. حاول مرة أخرى."}</p>
          </>
        )}
        {ok && (
          <>
            <CheckCircle2 className="mx-auto h-12 w-12 text-saudi-500" />
            <h1 className="mt-4 text-xl font-bold">تم الدفع بنجاح</h1>
            <p className="num mt-1 text-2xl font-bold">{riyal(r.amount)}</p>
            <ul className="mt-4 space-y-1 text-sm text-slate-600">{r.items.map((i) => <li key={i}>{i}</li>)}</ul>
          </>
        )}
        {(r || err) && <Link to={home} className="btn-primary mt-6 w-full">متابعة</Link>}
      </div>
    </div>
  );
}
