// «كشوف الشهر»: each owner's monthly statement, who has had it, and sending it.
// On the 1st the server sends last month's statements on the office's WhatsApp Business line by itself;
// until that line is connected (or for a month the office wants to send now) the office walks the
// owners here, each chat opening with the owner's figures and live link ready.
import { doc, updateDoc } from "firebase/firestore";
import { CalendarClock, Check, CheckCircle2, FileText, Loader2, Send, SkipForward } from "lucide-react";
import { WaIcon } from "../components/BrandIcons";
import { useMemo, useState } from "react";
import { buildStatement, monthRange, ownerStatementText, previousMonth, statementHasActivity, type Expense, type OwnerAccount, type Payout, type Statement } from "../../../functions/src/core/statement";
import type { Installment, Property, Unit } from "../../../functions/src/core/types";
import { ErrorNote, Modal, Money } from "../components/ui";
import { db, errorText } from "../lib/firebase";
import { monthLabel, normalizePhone, todayRiyadh } from "../lib/format";
import type { WithId } from "../lib/hooks";
import { openOwnerPortal, ownerPortalUrl, syncOwnerPortal } from "../lib/ownerPortal";
import { useSession } from "../lib/session";

interface Row { owner: WithId<OwnerAccount>; s: Statement; sent: boolean }

export function MonthlyStatements({ owners, properties, units, installments, expenses, payouts, vatPct }: {
  owners: WithId<OwnerAccount>[]; properties: WithId<Property>[]; units: WithId<Unit>[]; installments: Installment[]; expenses: Expense[]; payouts: Payout[]; vatPct: number;
}) {
  const { cid, company, profile } = useSession();
  const today = todayRiyadh();
  const [month, setMonth] = useState(() => previousMonth(today));
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const rows: Row[] = useMemo(() => owners.map((owner) => {
    const props = new Set(properties.filter((p) => p.ownerId === owner.id).map((p) => p.id));
    const ids = new Set(units.filter((u) => props.has(u.propertyId)).map((u) => u.id));
    const s = buildStatement({ feePct: owner.managementFeePct || 0, vatPct, ...monthRange(month), installments: installments.filter((i) => ids.has(i.unitId)), expenses: expenses.filter((e) => e.ownerId === owner.id), payouts: payouts.filter((p) => p.ownerId === owner.id) });
    return { owner, s, sent: owner.statementSent?.month === month };
  }).filter((r) => statementHasActivity(r.s)), [owners, properties, units, installments, expenses, payouts, vatPct, month]);
  const sent = rows.filter((r) => r.sent).length;
  const [pending, setPending] = useState<boolean | null>(null);
  const auto = pending ?? company?.ownerStatements !== false;
  const isAdmin = profile?.role === "admin";
  // The job runs on the 1st of next month, 10:00 Riyadh time.
  const nextRun = `1 ${monthLabel(nextMonth(today.slice(0, 7))).split(" ")[0]}`;
  async function setAuto(v: boolean) {
    setErr(null);
    setPending(v);
    try { await updateDoc(doc(db, "companies", cid), { ownerStatements: v }); } catch (e) { setErr(errorText(e)); }
    setPending(null);
  }
  if (!owners.length) return null;
  const months = [previousMonth(today), today.slice(0, 7)];
  return (
    <section className="mb-5 overflow-hidden rounded-3xl bg-white ring-1 ring-slate-200/70 dark:bg-ink-900" data-statements>
      <div className="grid grid-cols-1 gap-4 p-5 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
        <div className="flex min-w-0 items-start gap-3.5">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#F3EADB] text-[#55524C] ring-1 ring-[#CBB07E]"><FileText className="h-5 w-5" /></span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold">كشوف الملاك</h2>
              <div className="flex rounded-full bg-slate-100 p-0.5 text-xs font-semibold" role="tablist">
                {months.map((m) => (
                  <button key={m} role="tab" aria-selected={month === m} onClick={() => setMonth(m)} className={`rounded px-3 py-1 transition ${month === m ? "bg-white text-ink-900 shadow-sm" : "text-slate-500"}`} data-statement-month={m}>{monthLabel(m)}</button>
                ))}
              </div>
            </div>
            <p className="mt-1 text-sm text-slate-500">
              {rows.length ? <>أُرسل كشف <b className="num text-ink-900">{sent}</b> من <b className="num text-ink-900">{rows.length}</b> {rows.length === 1 ? "مالك" : "ملاك"} لهم حركة في {monthLabel(month)}.</> : <>لا حركة على حسابات الملاك في {monthLabel(month)}.</>}
            </p>
            {rows.length > 0 && (
              <div className="mt-2.5 flex h-2 max-w-md gap-0.5 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
                {rows.map((r) => <span key={r.owner.id} className={`flex-1 ${r.sent ? "bg-saudi-500" : "bg-slate-200"}`} />)}
              </div>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className={`flex items-center gap-2.5 rounded-2xl px-3 py-2 text-sm ring-1 ${auto ? "bg-saudi-50 text-saudi-800 ring-saudi-200" : "bg-slate-50 text-slate-600 ring-slate-200"} ${isAdmin ? "cursor-pointer" : ""}`} title={isAdmin ? "" : "يغيّره مدير الحساب"} data-statements-auto>
            <CalendarClock className="h-4 w-4 shrink-0" />
            <span className="leading-tight">
              <span className="block font-semibold">إرسال تلقائي أول كل شهر</span>
              <span className="block text-[11px] opacity-75">{auto ? <>التالي <span className="num">{nextRun}</span>، 10 صباحاً</> : "متوقف"}</span>
            </span>
            <input type="checkbox" className="h-4 w-4" checked={auto} disabled={!isAdmin} onChange={(e) => setAuto(e.target.checked)} />
          </label>
          {rows.length > 0 && (
            <button className="btn-primary" onClick={() => setSending(true)} data-statements-send>
              <Send className="h-4 w-4" /> {sent === rows.length ? "إعادة الإرسال" : sent ? `إرسال الباقي (${rows.length - sent})` : "إرسال الكشوف"}
            </button>
          )}
        </div>
      </div>
      {rows.length > 0 && (
        <ul className="grid grid-cols-1 divide-y divide-slate-100 border-t border-slate-100 sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-3" data-statement-rows>
          {rows.map((r) => (
            <li key={r.owner.id} className="flex items-center gap-3 px-5 py-3 sm:border-b sm:border-slate-100" data-statement-row={r.sent ? "sent" : "pending"}>
              <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${r.sent ? "bg-saudi-500 text-white" : "ring-1 ring-slate-300"}`}>{r.sent && <Check className="h-3.5 w-3.5" />}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{r.owner.name}</span>
                <span className="block text-xs text-slate-500">{r.sent ? <>أُرسل {r.owner.statementSent!.by === "auto" ? "تلقائياً" : "يدوياً"}</> : "لم يُرسل"}</span>
              </span>
              <span className="text-end">
                <span className="block text-[11px] text-slate-400">{r.s.closing >= 0 ? "المستحق له" : "عليه"}</span>
                <span className="text-sm font-bold"><Money h={Math.abs(r.s.closing)} /></span>
              </span>
            </li>
          ))}
        </ul>
      )}
      <ErrorNote text={err} />
      {sending && <SendQueue rows={rows} month={month} onClose={() => setSending(false)} />}
    </section>
  );
}

function nextMonth(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  return new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 7);
}

/**
 * Walks the owners: each owner gets a live link first (made now when missing, refreshed otherwise),
 * then their chat opens with the statement ready. Each chat opened marks the month as sent.
 */
function SendQueue({ rows, month, onClose }: { rows: Row[]; month: string; onClose: () => void }) {
  const { cid, company } = useSession();
  const office = company?.displayName || company?.name || "المكتب";
  const [queue] = useState(() => [...rows.filter((r) => !r.sent), ...rows.filter((r) => r.sent)]);
  const [links, setLinks] = useState<Record<string, string> | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<Record<string, "sent" | "skip">>({});
  const next = queue.find((r) => !done[r.owner.id]);
  const sentCount = Object.values(done).filter((v) => v === "sent").length;
  const noPhone = (r: Row) => !normalizePhone(r.owner.phone || "");
  async function prepare() {
    setBusy(true); setErr(null);
    try {
      const out: Record<string, string> = {};
      for (const r of queue) {
        const token = r.owner.portalToken ? (await syncOwnerPortal(cid, r.owner.id, company, r.owner), r.owner.portalToken) : await openOwnerPortal(cid, r.owner.id, r.owner, company);
        out[r.owner.id] = ownerPortalUrl(token);
      }
      setLinks(out);
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  const text = (r: Row) => ownerStatementText({ ownerName: r.owner.name, office, month: monthLabel(month), s: r.s, url: links?.[r.owner.id] });
  const href = (r: Row) => `https://wa.me/${normalizePhone(r.owner.phone || "")}?text=${encodeURIComponent(text(r))}`;
  function opened(r: Row) {
    setDone((d) => ({ ...d, [r.owner.id]: "sent" }));
    void updateDoc(doc(db, "companies", cid, "owners", r.owner.id), { statementSent: { month, at: Date.now(), by: "manual" } }).catch(() => undefined);
  }
  return (
    <Modal open title={`كشوف ${monthLabel(month)}`} onClose={onClose}>
      <div className="space-y-4" data-statement-queue>
        {!links ? (
          <>
            <p className="text-sm leading-7 text-slate-600">
              يُرسل لكل مالك ملخص الشهر: المحصّل، والعمولة والمصاريف، والصافي، ورصيده، مع <b>رابط كشفه المباشر</b>. الملاك الذين ليس لهم رابط يُنشأ لهم الآن.
            </p>
            <div className="rounded-2xl bg-[#e7fbe4] p-3.5 text-sm leading-7 text-[#0b2321] ring-1 ring-[#c8eec2]" data-statement-preview>
              <div className="mb-1 text-[11px] font-semibold text-[#3d6b3a]">كما ستصل إلى {queue[0].owner.name}</div>
              <div className="whitespace-pre-line">{ownerStatementText({ ownerName: queue[0].owner.name, office, month: monthLabel(month), s: queue[0].s, url: "رابط الكشف" })}</div>
            </div>
            <ErrorNote text={err} />
            <div className="flex justify-end gap-2">
              <button className="btn-ghost" onClick={onClose}>إلغاء</button>
              <button className="btn-saudi" disabled={busy} onClick={prepare} data-statement-start>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <WaIcon className="h-4 w-4" />} {busy ? "تجهيز الروابط…" : "ابدأ الإرسال"}</button>
            </div>
          </>
        ) : (
          <>
            <div>
              <div className="mb-1.5 flex justify-between text-xs font-semibold text-slate-500"><span>أُرسل <span className="num">{sentCount}</span> من <span className="num">{queue.length}</span></span>{!next && <span className="text-saudi-700">اكتمل</span>}</div>
              <div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-saudi-500 transition-all" style={{ width: `${(Object.keys(done).length / queue.length) * 100}%` }} /></div>
            </div>
            {next ? (
              <div className="rounded-2xl bg-slate-50 p-4 ring-1 ring-slate-200/70" data-statement-next={next.owner.name}>
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs text-slate-500">التالي{next.sent && " · أُرسل له سابقاً"}</div>
                    <div className="mt-0.5 font-bold">{next.owner.name}</div>
                  </div>
                  <span className="text-end"><span className="block text-[11px] text-slate-400">{next.s.closing >= 0 ? "المستحق له" : "عليه"}</span><span className="font-bold"><Money h={Math.abs(next.s.closing)} /></span></span>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {noPhone(next) ? (
                    <span className="flex-1 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800 ring-1 ring-amber-200">لا يوجد جوال صحيح لهذا المالك. أضفه من بطاقته.</span>
                  ) : (
                    <a className="btn-saudi flex-1 justify-center" href={href(next)} target="_blank" rel="noreferrer" onClick={() => opened(next)} data-statement-send><WaIcon className="h-4 w-4" /> افتح واتساب {next.owner.name.split(/\s+/)[0]}</a>
                  )}
                  <button className="btn-ghost" onClick={() => setDone((d) => ({ ...d, [next.owner.id]: "skip" }))} data-statement-skip><SkipForward className="h-4 w-4" /> تخطٍّ</button>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-3 rounded-2xl bg-saudi-50 p-4 text-saudi-800 ring-1 ring-saudi-200" data-statement-done>
                <CheckCircle2 className="h-6 w-6 shrink-0" />
                <div className="text-sm"><b>انتهت الكشوف.</b> أُرسل <span className="num">{sentCount}</span> {sentCount === 1 ? "كشف" : "كشوف"}، ولن يرسلها الإرسال التلقائي مرة ثانية لهذا الشهر.</div>
              </div>
            )}
            <div className="flex justify-end"><button className="btn-primary" onClick={onClose}>{next ? "إغلاق" : "تم"}</button></div>
          </>
        )}
      </div>
    </Modal>
  );
}
