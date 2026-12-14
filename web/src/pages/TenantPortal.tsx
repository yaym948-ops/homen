import { addDoc, collection, doc, getDoc } from "firebase/firestore";
import { CalendarDays, Check, CheckCircle2, FileText, Hash, Loader2, MessageCircle, Send, Wrench } from "lucide-react";
import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { isPortalToken, nextPayment, payStatus, PORTAL_REQUEST_KINDS, PORTAL_REQUEST_LABEL, type PortalRequestKind, type TenantPortal } from "../../../functions/src/core/portal";
import { Logo } from "../components/Logo";
import { ErrorNote, Money, Ring } from "../components/ui";
import { db, errorText } from "../lib/firebase";
import { diffDays, FREQUENCY_LABEL, todayRiyadh } from "../lib/format";

const KIND_HINT: Record<PortalRequestKind, string> = {
  maintenance: "مثال: تسريب ماء تحت مغسلة المطبخ منذ أمس، والوقت المناسب بعد العصر.",
  payment: "مثال: حوّلت دفعة هذا الشهر من حساب أخي، أو أطلب مهلة أسبوع.",
  renewal: "مثال: أرغب في تجديد العقد سنة، أو سأخلي الوحدة في نهاية العقد.",
  other: "اكتب طلبك أو استفسارك.",
};

/** The tenant's own page: contract, payments and requests. No login; the link is the key. */
export function TenantPortalPage() {
  const { token = "" } = useParams();
  const [p, setP] = useState<TenantPortal | null | undefined>(undefined);
  useEffect(() => {
    if (!isPortalToken(token)) { setP(null); return; }
    getDoc(doc(db, "tenantPortals", token)).then((s) => setP(s.exists() ? (s.data() as TenantPortal) : null)).catch(() => setP(null));
  }, [token]);
  useEffect(() => { document.title = p ? `${p.unitName} · ${p.office.name}` : "صفحة المستأجر"; }, [p]);

  if (p === undefined) return <div className="flex min-h-screen items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-brand-500" /></div>;
  if (p === null) return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center" data-portal-missing>
      <Logo size="text-3xl" />
      <h1 className="text-lg font-bold">هذا الرابط غير متاح</h1>
      <p className="max-w-sm text-sm text-slate-500">قد يكون المكتب أوقفه أو أرسل لك رابطاً جديداً. تواصل مع مكتب العقار ليرسله لك.</p>
    </div>
  );

  const today = todayRiyadh();
  const pays = p.payments.map((x) => ({ ...x, status: x.status === "paid" ? "paid" as const : payStatus({ status: "upcoming", dueDate: x.dueDate }, today) }));
  const next = nextPayment({ payments: pays });
  const paid = pays.filter((x) => x.status === "paid").reduce((a, x) => a + x.amount, 0);
  const pct = p.totalAmount ? Math.min(100, Math.round((paid / p.totalAmount) * 100)) : 0;
  const span = Math.max(1, diffDays(p.startDate, p.endDate));
  const gone = Math.min(span, Math.max(0, diffDays(p.startDate, today)));
  const left = diffDays(today, p.endDate);
  const first = p.tenantName.trim().split(/\s+/)[0];
  const wa = (text: string) => (p.office.phone ? `https://wa.me/${p.office.phone}?text=${encodeURIComponent(text)}` : undefined);
  const nd = next ? diffDays(today, next.dueDate) : 0;

  return (
    <div className="min-h-screen bg-[#F6F3EC] pb-16 dark:bg-ink-950" data-portal>
      <header className="relative overflow-hidden bg-ink-900 px-4 pb-24 pt-5 text-white sm:px-6">
        <div className="najdi-light pointer-events-none absolute inset-0 opacity-60" aria-hidden="true" />
        <div className="relative mx-auto flex max-w-3xl items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="truncate text-sm font-bold text-[#F1D78C]">{p.office.name}</div>
            <div className="text-[11px] text-white/60">صفحتك الخاصة كمستأجر</div>
          </div>
          {p.office.phone && <a className="inline-flex items-center gap-1.5 rounded-full bg-[#25D366] px-3.5 py-2 text-sm font-semibold text-white shadow-lg" href={wa(`السلام عليكم، أنا ${p.tenantName} مستأجر ${p.unitName}.`)} target="_blank" rel="noreferrer" data-portal-wa><MessageCircle className="h-4 w-4" /> واتساب المكتب</a>}
        </div>
        <div className="relative mx-auto mt-6 max-w-3xl">
          <h1 className="text-2xl font-bold !text-white sm:text-3xl">أهلاً {first} 👋</h1>
          <p className="mt-1 text-white/70">{p.unitName}</p>
        </div>
      </header>

      <main className="relative mx-auto -mt-16 max-w-3xl space-y-4 px-4 sm:px-6">
        {p.ended && <div className="rounded-2xl bg-slate-800 px-4 py-3 text-sm text-white" data-portal-ended>انتهى هذا العقد. للاستفسار تواصل مع المكتب.</div>}

        <section className={`relative overflow-hidden rounded-3xl p-5 shadow-xl sm:p-6 ${!next ? "bg-saudi-600 text-white" : next.status === "late" ? "bg-gradient-to-br from-amber-400 to-orange-500 text-ink-950" : "bg-white dark:bg-ink-800"}`} data-portal-next={next?.status ?? "done"}>
          {next ? (
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className={`text-sm font-semibold ${next.status === "late" ? "text-ink-950/70" : "text-slate-500"}`}>الدفعة القادمة · <span className="num">{next.seq}</span> من <span className="num">{pays.length}</span></div>
                <div className="mt-1 text-3xl font-bold sm:text-4xl"><Money h={next.amount} /></div>
                <div className={`mt-1 text-sm font-semibold ${next.status === "late" ? "" : next.status === "due" ? "text-amber-700" : "text-slate-500"}`}>
                  {next.status === "late" ? <>متأخرة <span className="num">{-nd}</span> يوماً · كانت تستحق <span className="num">{next.dueDate}</span></> : nd === 0 ? "تستحق اليوم" : <>تستحق <span className="num">{next.dueDate}</span> · بعد <span className="num">{nd}</span> يوماً</>}
                </div>
              </div>
              {p.office.phone && (
                <a className={`inline-flex items-center gap-2 rounded-2xl px-4 py-3 text-sm font-bold shadow ${next.status === "late" ? "bg-ink-900 text-white" : "bg-brand-600 text-white"}`} data-portal-paid-msg
                  href={wa(`السلام عليكم، سددت الدفعة ${next.seq} لعقد ${p.unitName} بمبلغ ${(next.amount / 100).toLocaleString("en-US")} ريال. أرفقت الإيصال.`)} target="_blank" rel="noreferrer">
                  <Send className="h-4 w-4" /> سددت؟ أرسل الإيصال
                </a>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-3"><CheckCircle2 className="h-8 w-8" /><div><div className="text-xl font-bold">سددت كل الدفعات</div><div className="text-sm text-white/80">شكراً لالتزامك.</div></div></div>
          )}
        </section>

        <section className="grid gap-4 sm:grid-cols-[1fr_auto]">
          <div className="rounded-3xl bg-white p-5 shadow-sm dark:bg-ink-800" data-portal-contract>
            <h2 className="mb-3 font-bold">عقدك</h2>
            <div className="flex justify-between text-xs text-slate-500"><span className="num">{p.startDate}</span><span className="num">{p.endDate}</span></div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10"><div className="h-full rounded-full bg-brand-500" style={{ width: `${(gone / span) * 100}%` }} /></div>
            <div className="mt-1.5 text-sm font-semibold">{p.ended ? "منتهٍ" : left < 0 ? "انتهت مدته" : left === 0 ? "ينتهي اليوم" : <>باقٍ <span className="num">{left}</span> يوماً</>}</div>
            <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
              <div><dt className="text-xs text-slate-500">قيمة العقد</dt><dd className="font-bold"><Money h={p.totalAmount} /></dd></div>
              <div><dt className="text-xs text-slate-500">الدفع</dt><dd className="font-bold">{FREQUENCY_LABEL[p.frequency] ?? "—"}</dd></div>
              {p.ejarNumber && <div className="col-span-2"><dt className="flex items-center gap-1 text-xs text-slate-500"><Hash className="h-3.5 w-3.5" /> رقم عقد إيجار</dt><dd className="num font-bold">{p.ejarNumber}</dd></div>}
            </dl>
          </div>
          <div className="flex items-center gap-4 rounded-3xl bg-white p-5 shadow-sm dark:bg-ink-800 sm:flex-col sm:justify-center">
            <div className="relative h-24 w-24 shrink-0">
              <Ring pct={pct} className="h-24 w-24" color="rgb(var(--brand-500, 25 179 174))" width={10} label={`سددت ${pct}%`} />
              <span className="num absolute inset-0 flex items-center justify-center text-xl font-bold">{pct}%</span>
            </div>
            <div className="sm:text-center"><div className="text-xs text-slate-500">سددت</div><div className="font-bold"><Money h={paid} /></div></div>
          </div>
        </section>

        <section className="rounded-3xl bg-white p-5 shadow-sm dark:bg-ink-800" data-portal-payments>
          <h2 className="mb-4 flex items-center gap-2 font-bold"><CalendarDays className="h-5 w-5 text-brand-600" /> الدفعات</h2>
          <ol className="space-y-2.5">
            {pays.map((x) => (
              <li key={x.id} className={`flex items-center gap-3 rounded-2xl p-3 ring-1 ${x.status === "late" ? "bg-amber-50 ring-amber-200" : x.status === "paid" ? "bg-saudi-50/60 ring-saudi-100" : "bg-slate-50 ring-slate-200/70 dark:bg-white/5 dark:ring-white/10"}`} data-portal-pay={x.status}>
                <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold ${x.status === "paid" ? "bg-saudi-500 text-white" : x.status === "late" ? "bg-amber-400 text-ink-950" : "bg-white text-slate-500 ring-1 ring-slate-200"}`}>{x.status === "paid" ? <Check className="h-4 w-4" /> : <span className="num">{x.seq}</span>}</span>
                <div className="min-w-0 flex-1">
                  <div className="font-semibold"><Money h={x.amount} /></div>
                  <div className="text-xs text-slate-500">
                    {x.status === "paid" ? <>سُددت{x.paidAt ? <> <span className="num">{new Date(x.paidAt).toLocaleDateString("en-CA", { timeZone: "Asia/Riyadh" })}</span></> : null}</> : <>تستحق <span className="num">{x.dueDate}</span>{x.status === "late" && <span className="font-semibold text-amber-700"> · متأخرة</span>}</>}
                  </div>
                </div>
                {x.status === "paid" && x.invoiceToken && <a className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700" href={`/invoice/${p.cid}/${x.id}/${x.invoiceToken}`} target="_blank" rel="noreferrer" data-portal-invoice><FileText className="h-4 w-4" /> الفاتورة</a>}
              </li>
            ))}
          </ol>
        </section>

        <RequestForm p={p} token={token} />

        <p className="pt-2 text-center text-[11px] text-slate-400">آخر تحديث <span className="num">{new Date(p.updatedAt).toLocaleString("en-GB", { timeZone: "Asia/Riyadh", dateStyle: "short", timeStyle: "short" })}</span> · هذه الصفحة خاصة بك، فلا تشارك رابطها · <span dir="ltr">homeN</span></p>
      </main>
    </div>
  );
}

function RequestForm({ p, token }: { p: TenantPortal; token: string }) {
  const [kind, setKind] = useState<PortalRequestKind>("maintenance");
  const [text, setText] = useState("");
  const [trap, setTrap] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (trap || text.trim().length < 3) return;
    setBusy(true); setErr(null);
    try {
      await addDoc(collection(db, "companies", p.cid, "portalRequests"), { token, contractId: p.contractId, kind, text: text.trim().slice(0, 1000), tenantName: p.tenantName, unitName: p.unitName, status: "new", at: Date.now() });
      setSent(true); setText("");
    } catch (e) { setErr(errorText(e)); }
    finally { setBusy(false); }
  }
  return (
    <section className="rounded-3xl bg-white p-5 shadow-sm dark:bg-ink-800" data-portal-request>
      <h2 className="mb-1 flex items-center gap-2 font-bold"><Wrench className="h-5 w-5 text-brand-600" /> طلب أو بلاغ</h2>
      <p className="mb-4 text-xs text-slate-500">يصل طلبك للمكتب مباشرة، ويتواصلون معك على جوالك.</p>
      {sent ? (
        <div className="flex items-center justify-between gap-3 rounded-2xl bg-saudi-50 p-4 text-saudi-800" data-portal-sent>
          <span className="flex items-center gap-2 font-semibold"><CheckCircle2 className="h-5 w-5" /> وصل طلبك للمكتب</span>
          <button className="text-sm font-semibold underline" onClick={() => setSent(false)}>طلب آخر</button>
        </div>
      ) : (
        <form onSubmit={send} className="space-y-3">
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="نوع الطلب">
            {PORTAL_REQUEST_KINDS.map((k) => (
              <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => setKind(k)} data-portal-kind={k}
                className={`rounded-full px-3.5 py-1.5 text-sm font-semibold ring-1 transition ${kind === k ? "bg-ink-900 text-white ring-ink-900" : "bg-white text-slate-600 ring-slate-200 dark:bg-transparent dark:text-white/70 dark:ring-white/15"}`}>{PORTAL_REQUEST_LABEL[k]}</button>
            ))}
          </div>
          <textarea className="input min-h-[7rem]" value={text} onChange={(e) => setText(e.target.value)} placeholder={KIND_HINT[kind]} maxLength={1000} required data-portal-text />
          <input className="hidden" tabIndex={-1} autoComplete="off" value={trap} onChange={(e) => setTrap(e.target.value)} aria-hidden="true" />
          <ErrorNote text={err} />
          <button className="btn-primary w-full" disabled={busy || text.trim().length < 3} data-portal-send>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} إرسال للمكتب</button>
        </form>
      )}
    </section>
  );
}
