import { doc, getDoc } from "firebase/firestore";
import { ArrowDownLeft, Banknote, Building2, HandCoins, Loader2, Printer, Receipt, Wallet } from "lucide-react";
import { WaIcon } from "../components/BrandIcons";
import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { isPortalToken } from "../../../functions/src/core/portal";
import type { OwnerPortal, OwnerPortalMonth } from "../../../functions/src/core/ownerportal";
import { Logo } from "../components/Logo";
import { Money } from "../components/ui";
import { db } from "../lib/firebase";

const MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
const monthName = (ym: string) => MONTHS[Number(ym.slice(5, 7)) - 1];
const monthLabel = (ym: string) => `${monthName(ym)} ${ym.slice(0, 4)}`;

/** The owner's own page: balance, monthly statements and properties. No login; the link is the key. */
export function OwnerPortalPage() {
  const { token = "" } = useParams();
  const [p, setP] = useState<OwnerPortal | null | undefined>(undefined);
  const [ym, setYm] = useState("");
  useEffect(() => {
    if (!isPortalToken(token)) { setP(null); return; }
    getDoc(doc(db, "ownerPortals", token)).then((s) => setP(s.exists() ? (s.data() as OwnerPortal) : null)).catch(() => setP(null));
  }, [token]);
  useEffect(() => { document.title = p ? `كشف ${p.ownerName} · ${p.office.name}` : "كشف حساب المالك"; }, [p]);

  if (p === undefined) return <div className="flex min-h-screen items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-brand-500" /></div>;
  if (p === null) return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center" data-owner-missing>
      <Logo size="text-3xl" />
      <h1 className="text-lg font-bold">هذا الرابط غير متاح</h1>
      <p className="max-w-sm text-sm text-slate-500">قد يكون المكتب أوقفه أو أرسل لك رابطاً جديداً. تواصل مع مكتب العقار ليرسله لك.</p>
    </div>
  );

  const m = p.months.find((x) => x.ym === ym) ?? p.months[0];
  const first = p.ownerName.trim().split(/\s+/)[0];
  const wa = (text: string) => (p.office.phone ? `https://wa.me/${p.office.phone}?text=${encodeURIComponent(text)}` : undefined);
  const units = p.properties.reduce((a, x) => a + x.units, 0);
  const rented = p.properties.reduce((a, x) => a + x.rented, 0);
  const owed = p.balance >= 0;

  return (
    <div className="min-h-screen bg-[#F6F3EC] pb-16 print:bg-white dark:bg-ink-950" data-owner-portal>
      <header className="relative overflow-hidden bg-ink-900 px-4 pb-28 pt-5 text-white print:hidden sm:px-6">
        <div className="relative mx-auto flex max-w-3xl items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            {p.office.logoUrl && <img src={p.office.logoUrl} alt="" className="h-9 w-9 shrink-0 rounded-lg bg-white object-contain p-0.5" />}
            <div className="min-w-0">
              <div className="truncate text-sm font-bold text-[#F1D78C]">{p.office.name}</div>
              <div className="text-[11px] text-white/60">كشف حسابك كمالك</div>
            </div>
          </div>
          {p.office.phone && <a className="inline-flex shrink-0 items-center gap-1.5 rounded bg-[#25D366] px-3.5 py-2 text-sm font-semibold text-white shadow-lg" href={wa(`السلام عليكم، أنا ${p.ownerName}.`)} target="_blank" rel="noreferrer" data-owner-wa><WaIcon className="h-4 w-4" /> واتساب المكتب</a>}
        </div>
        <div className="relative mx-auto mt-6 max-w-3xl">
          <h1 className="text-2xl font-bold !text-white sm:text-3xl">أهلاً {first} 👋</h1>
          <p className="mt-1 text-white/70">
            <span className="num">{p.properties.length}</span> {p.properties.length === 1 ? "عقار" : "عقارات"} · <span className="num">{rented}</span> من <span className="num">{units}</span> وحدة مؤجرة
          </p>
        </div>
      </header>

      <main className="relative mx-auto -mt-20 max-w-3xl space-y-4 px-4 print:mt-0 sm:px-6">
        <section className={`relative overflow-hidden rounded-3xl p-5 shadow-xl sm:p-6 ${owed ? "bg-ink-950 text-white" : "bg-white text-ink-900 ring-2 ring-amber-300"}`} data-owner-balance={p.balance}>
          <Wallet className="absolute -bottom-6 -start-6 h-32 w-32 opacity-10" aria-hidden="true" />
          <div className={`text-sm font-semibold ${owed ? "text-white/80" : "text-amber-700"}`}>{owed ? "رصيدك لدى المكتب" : "مستحق للمكتب عليك"}</div>
          <div className="mt-1 text-4xl font-bold tracking-tight sm:text-5xl"><Money h={Math.abs(p.balance)} /></div>
          <p className={`mt-2 text-xs ${owed ? "text-white/70" : "text-slate-500"}`}>بعد عمولة الإدارة {p.vatPct ? "وضريبتها " : ""}والمصاريف والتحويلات، حتى <span className="num">{new Date(p.updatedAt).toLocaleDateString("en-CA", { timeZone: "Asia/Riyadh" })}</span></p>
          {owed && p.balance > 0 && p.office.phone && (
            <a className="mt-4 inline-flex items-center gap-2 rounded-2xl bg-white px-4 py-2.5 text-sm font-bold text-brand-800 shadow print:hidden" href={wa(`السلام عليكم، أنا ${p.ownerName}. أرجو تحويل رصيدي لديكم.`)} target="_blank" rel="noreferrer" data-owner-ask-payout>
              <ArrowDownLeft className="h-4 w-4" /> اطلب تحويل الرصيد
            </a>
          )}
        </section>

        {(p.notes?.length ?? 0) > 0 && <Brief notes={p.notes} />}

        {p.months.length > 1 && <Trend months={p.months} picked={m.ym} onPick={setYm} />}

        <nav className="chips print:hidden" aria-label="الشهر" data-owner-months>
          {p.months.map((x) => (
            <button key={x.ym} type="button" onClick={() => setYm(x.ym)} aria-pressed={x.ym === m.ym} data-owner-month={x.ym}
              className={`rounded px-4 py-2 text-sm font-semibold ring-1 transition ${x.ym === m.ym ? "bg-ink-900 text-white ring-ink-900" : "bg-white text-slate-600 ring-slate-200 hover:ring-slate-300 dark:bg-ink-800 dark:text-slate-200"}`}>
              {monthName(x.ym)} <span className="num text-xs opacity-60">{x.ym.slice(2, 4)}</span>
            </button>
          ))}
        </nav>

        <MonthCard m={m} feePct={p.feePct} vatPct={p.vatPct} />

        <Lines icon={HandCoins} title="التحصيلات" empty="لا تحصيلات في هذا الشهر" rows={m.collections} tone="text-saudi-700" testid="collections" />
        <Lines icon={Receipt} title="المصاريف" empty="لا مصاريف في هذا الشهر" rows={m.expenseLines} tone="text-amber-700" minus testid="expenses" />
        <Lines icon={Banknote} title="التحويلات لك" empty="لا تحويلات في هذا الشهر" rows={m.payoutLines} tone="text-brand-700" testid="payouts" />

        {p.properties.length > 0 && (
          <section className="rounded-3xl bg-white p-5 shadow-sm dark:bg-ink-800" data-owner-properties>
            <h2 className="mb-3 flex items-center gap-2 font-bold"><Building2 className="h-5 w-5 text-brand-600" /> عقاراتك</h2>
            <ul className="grid gap-2 sm:grid-cols-2">
              {p.properties.map((x) => {
                const pct = x.units ? Math.round((x.rented / x.units) * 100) : 0;
                return (
                  <li key={x.name} className="rounded-2xl bg-slate-50 p-3 ring-1 ring-slate-200/70 dark:bg-white/5 dark:ring-white/10">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-semibold">{x.name}</span>
                      <span className="num shrink-0 text-xs text-slate-500">{x.rented}/{x.units}</span>
                    </div>
                    <div className="mt-2 flex h-2 gap-0.5 overflow-hidden rounded-full bg-slate-200/70" aria-label={`مؤجرة ${x.rented} من ${x.units}`}>
                      {Array.from({ length: Math.min(x.units, 40) }, (_, i) => <span key={i} className={`flex-1 ${i < Math.round((x.rented / Math.max(1, x.units)) * Math.min(x.units, 40)) ? "bg-saudi-500" : "bg-slate-300/60"}`} />)}
                    </div>
                    <div className="mt-1 text-[11px] text-slate-500">{x.units ? <>مؤجرة <span className="num">{pct}%</span></> : "لا وحدات مسجلة"}</div>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        <div className="flex justify-center print:hidden">
          <button className="inline-flex items-center gap-1.5 rounded px-4 py-2 text-sm font-semibold text-slate-600 ring-1 ring-slate-300 hover:bg-white" onClick={() => window.print()}><Printer className="h-4 w-4" /> طباعة كشف {monthLabel(m.ym)}</button>
        </div>
        <p className="pt-1 text-center text-[11px] text-slate-400">آخر تحديث <span className="num">{new Date(p.updatedAt).toLocaleString("en-GB", { timeZone: "Asia/Riyadh", dateStyle: "short", timeStyle: "short" })}</span> · هذه الصفحة خاصة بك، فلا تشارك رابطها · <span dir="ltr">homeN</span></p>
      </main>
    </div>
  );
}

const DOT = { watch: "bg-amber-400 ring-amber-100", good: "bg-saudi-500 ring-saudi-100", info: "bg-lavender-300 ring-lavender-100" } as const;
const TONE = { watch: "يستحق المتابعة", good: "تحسّن", info: "للاطلاع" } as const;

/** «التقرير الذكي» for the owner's properties, worked out by the office's system from the same records as the statement. */
function Brief({ notes }: { notes: OwnerPortal["notes"] }) {
  return (
    <section className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-lavender-200/70 dark:bg-ink-800 dark:ring-white/10" data-owner-brief>
      <h2 className="font-bold">التقرير الذكي</h2>
      <p className="mt-0.5 text-xs text-slate-500">ما تغيّر في عقاراتك خلال آخر 30 يوماً، محسوباً من سجلات المكتب</p>
      <ul className="mt-4 grid gap-2.5 sm:grid-cols-2">
        {notes.map((n, i) => (
          <li key={i} className="flex items-start gap-3 rounded-2xl bg-slate-50/80 px-4 py-3 ring-1 ring-slate-200/60 dark:bg-white/[0.04] dark:ring-white/10" data-owner-brief-note={n.tone}>
            <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ring-4 ${DOT[n.tone] ?? DOT.info}`} title={TONE[n.tone]} aria-label={TONE[n.tone]} />
            <span className="min-w-0 flex-1 text-sm leading-6 text-ink-900">{n.text}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The month as a flow: what came in, what came off it, what is left, then the running balance. */
function MonthCard({ m, feePct, vatPct }: { m: OwnerPortalMonth; feePct: number; vatPct: number }) {
  const parts = [
    { key: "net", label: "صافي لك", h: Math.max(0, m.net), cls: "bg-saudi-500" },
    { key: "fee", label: `عمولة الإدارة ${feePct}%`, h: m.fee, cls: "bg-brand-500" },
    { key: "vat", label: `ضريبة العمولة ${vatPct}%`, h: m.feeVat, cls: "bg-brand-300" },
    { key: "exp", label: "المصاريف", h: m.expenses, cls: "bg-amber-400" },
  ].filter((x) => x.h > 0);
  const total = parts.reduce((a, x) => a + x.h, 0);
  return (
    <section className="rounded-3xl bg-white p-5 shadow-sm dark:bg-ink-800" data-owner-month-card={m.ym}>
      <h2 className="font-bold">كشف {monthLabel(m.ym)}</h2>
      {total > 0 && (
        <>
          <div className="mt-4 flex h-4 gap-0.5 overflow-hidden rounded-full" aria-hidden="true">
            {parts.map((x) => <span key={x.key} className={x.cls} style={{ width: `${(x.h / total) * 100}%` }} title={x.label} />)}
          </div>
          <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
            {parts.map((x) => <li key={x.key} className="flex items-center gap-1.5"><span className={`h-2 w-2 rounded-full ${x.cls}`} aria-hidden="true" />{x.label}</li>)}
          </ul>
        </>
      )}
      <dl className="mt-4 divide-y divide-slate-100 text-sm dark:divide-white/10" data-owner-month-table>
        <Row label="المحصّل من الإيجارات" h={m.collected} strong />
        {m.fee > 0 && <Row label={`عمولة الإدارة (${feePct}%)`} h={-m.fee} />}
        {m.feeVat > 0 && <Row label={`ضريبة القيمة المضافة على العمولة (${vatPct}%)`} h={-m.feeVat} testid="vat" />}
        {m.expenses > 0 && <Row label="مصاريف العقارات" h={-m.expenses} />}
        <Row label="صافي الشهر" h={m.net} strong />
        <Row label="رصيد بداية الشهر" h={m.opening} muted />
        {m.payouts > 0 && <Row label="المحوّل لك" h={-m.payouts} />}
        <Row label="رصيد نهاية الشهر" h={m.closing} strong big />
      </dl>
    </section>
  );
}

function Row({ label, h, strong, big, muted, testid }: { label: string; h: number; strong?: boolean; big?: boolean; muted?: boolean; testid?: string }) {
  return (
    <div className={`flex items-center justify-between gap-3 py-2 ${muted ? "text-slate-500" : ""}`} data-row={testid}>
      <dt className={strong ? "font-semibold" : ""}>{label}</dt>
      <dd className={`text-end ${strong ? "font-bold" : ""} ${big ? "text-lg" : ""} ${h < 0 ? "text-red-700" : ""}`}><Money h={h} /></dd>
    </div>
  );
}

/** Collected vs net, month by month (oldest on the right, as Arabic reads). */
function Trend({ months, picked, onPick }: { months: OwnerPortalMonth[]; picked: string; onPick: (ym: string) => void }) {
  const list = months.slice(0, 6).reverse();
  const max = Math.max(1, ...list.map((x) => x.collected));
  return (
    <section className="rounded-3xl bg-white p-5 shadow-sm print:hidden dark:bg-ink-800" data-owner-trend>
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-bold">آخر الأشهر</h2>
        <div className="flex gap-3 text-[11px] text-slate-500">
          <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-slate-300" />المحصّل</span>
          <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-saudi-500" />الصافي لك</span>
        </div>
      </div>
      <div className="mt-4 flex h-28 items-end gap-2">
        {list.map((x) => (
          <button key={x.ym} type="button" onClick={() => onPick(x.ym)} className={`group flex h-full flex-1 flex-col justify-end rounded-xl px-1 pb-1 transition ${x.ym === picked ? "bg-brand-50 dark:bg-white/10" : "hover:bg-slate-50 dark:hover:bg-white/5"}`} aria-label={`${monthLabel(x.ym)}: الصافي ${(x.net / 100).toLocaleString("en-US")} ريال`}>
            <div className="relative mx-auto w-full max-w-9 flex-1">
              <span className="absolute inset-x-0 bottom-0 rounded-t-md bg-slate-200 dark:bg-white/15" style={{ height: `${(x.collected / max) * 100}%` }} />
              <span className="absolute inset-x-1.5 bottom-0 rounded-t-md bg-saudi-500" style={{ height: `${(Math.max(0, x.net) / max) * 100}%` }} />
            </div>
            <span className={`mt-1 text-center text-[11px] ${x.ym === picked ? "font-bold text-ink-900 dark:text-white" : "text-slate-500"}`}>{monthName(x.ym).slice(0, 3)}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

function Lines({ icon: Icon, title, empty, rows, tone, minus, testid }: { icon: typeof Receipt; title: string; empty: string; rows: { date: string; label: string; amount: number; category?: string }[]; tone: string; minus?: boolean; testid: string }) {
  return (
    <section className="rounded-3xl bg-white p-5 shadow-sm dark:bg-ink-800" data-owner-lines={testid}>
      <h2 className="mb-2 flex items-center gap-2 font-bold"><Icon className={`h-5 w-5 ${tone}`} /> {title} {rows.length > 0 && <span className="num text-xs font-normal text-slate-400">({rows.length})</span>}</h2>
      {rows.length === 0 ? <p className="py-2 text-sm text-slate-400">{empty}</p> : (
        <ul className="divide-y divide-slate-100 dark:divide-white/10">
          {rows.map((r, i) => (
            <li key={i} className="flex items-center gap-3 py-2.5 text-sm">
              <span className="num w-12 shrink-0 text-xs text-slate-400">{r.date.slice(5).replace("-", "/")}</span>
              <span className="min-w-0 flex-1">
                {r.category && <span className="me-1.5 rounded bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-amber-200">{r.category}</span>}
                <span className="text-slate-700 dark:text-slate-200">{r.label}</span>
              </span>
              <span className={`shrink-0 font-semibold ${minus ? "text-red-700" : ""}`}><Money h={minus ? -r.amount : r.amount} /></span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
