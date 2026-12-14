import { PORTAL_REQUEST_LABEL, type PortalRequest } from "../../../functions/src/core/portal";
import { RemindButton } from "../components/RemindButton";
import { limit, orderBy, where } from "firebase/firestore";
import { Wrench, AlertTriangle, CalendarClock, DoorOpen, CheckCircle2, Circle, FilePlus2, Gavel, Megaphone, Radar, SearchCheck, UserPlus, Users, Wallet } from "lucide-react";
import { Mark } from "../components/Logo";
import { Link } from "react-router-dom";
import { Badge, Money, Ring, Stat } from "../components/ui";
import { INSTALLMENT_STATUS, type Contract, type OwnerAccount, type Property, type Unit, addDays, dateLong, todayRiyadh, type ExtensionRequest, type Installment, type PaymentClaim } from "../lib/format";
import { useCompanyCollection } from "../lib/hooks";
import { useSession } from "../lib/session";
import { vacancies } from "../../../functions/src/core/vacancy";
import { isOfficeRequest, matchesLead, needsFollowUp, isStale, staleDaysOf, type Lead, type Listing } from "../../../functions/src/core/broker";
import { useZoneOverrides } from "./BrokerZones";
import { unsentMarketMatches, type MarketAd } from "../../../functions/src/core/marketads";

export function Dashboard() {
  const { profile } = useSession();
  const staff = profile?.role === "admin" || profile?.role === "agent" || profile?.role === "owner";
  const agent = profile?.role === "admin" || profile?.role === "agent";
  return (
    <div>
      <Hero name={profile?.name ?? ""} agent={agent} staff={staff} />
      {agent && <GettingStarted />}
      {agent && <LeadMatches />}
      {staff && <RentOverview canSeeExtensions={profile?.role !== "owner"} />}
    </div>
  );
}

/** Today's Hijri date (Umm al-Qura), e.g. «23 جمادى الآخرة 1448 هـ». */
const hijriToday = () => { try { return new Intl.DateTimeFormat("ar-SA-u-ca-islamic-umalqura-nu-latn", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Riyadh" }).format(new Date()); } catch { return ""; } };

const greeting = () => {
  const h = Number(new Intl.DateTimeFormat("en-US", { hour: "numeric", hourCycle: "h23", timeZone: "Asia/Riyadh" }).format(new Date()));
  return h < 12 ? "صباح الخير" : "مساء الخير";
};

/** The home banner: greeting, today, this month's collection ring and the quick actions. */
function Hero({ name, agent, staff }: { name: string; agent: boolean; staff: boolean }) {
  const { company } = useSession();
  return (
    <section className="relative mb-6 overflow-hidden rounded-3xl bg-gradient-to-br from-brand-500 via-brand-600 to-brand-800 p-5 text-white shadow-[0_20px_40px_-24px_rgba(15,154,150,0.8)] sm:mb-8 sm:p-8" data-hero>
      <div className="najdi-light pointer-events-none absolute inset-0" aria-hidden="true" />
      <Mark variant="line" tone="light" className="pointer-events-none absolute -bottom-10 -start-8 max-sm:hidden h-56 w-56 opacity-[0.12] sm:h-72 sm:w-72" />
      <div className="relative flex flex-wrap items-center justify-between gap-6">
        <div className="min-w-0">
          {company?.logoUrl ? (
            <div className="mb-4 flex items-center gap-3" data-hero-logo>
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white p-1.5 shadow-sm"><img src={company.logoUrl} alt="" className="max-h-full max-w-full object-contain" /></span>
              <span className="text-sm font-semibold text-white/90">{company.displayName}</span>
            </div>
          ) : null}
          <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-white/75">{dateLong(todayRiyadh())}<span className="rounded-full bg-white/10 px-2.5 py-0.5 text-xs text-[#F1D78C] ring-1 ring-[#E9C873]/25" data-hijri>{hijriToday()}</span></p>
          <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-white sm:text-[32px]">{greeting()}{name ? `، ${name}` : ""}</h1>
          {agent && (
            <div className="mt-5 flex flex-wrap gap-2">
              <Link to="/contracts?new=1" className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-brand-800 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"><FilePlus2 className="h-4 w-4" /> عقد جديد</Link>
              <Link to="/owners?new=1" className="inline-flex items-center gap-2 rounded-xl bg-white/15 px-4 py-2.5 text-sm font-semibold text-white ring-1 ring-white/25 backdrop-blur transition hover:bg-white/25"><UserPlus className="h-4 w-4" /> مالك جديد</Link>
              <Link to="/broker?new=1" className="inline-flex items-center gap-2 rounded-xl bg-white/15 px-4 py-2.5 text-sm font-semibold text-white ring-1 ring-white/25 backdrop-blur transition hover:bg-white/25"><Megaphone className="h-4 w-4" /> عرض جديد</Link>
            </div>
          )}
        </div>
        {staff && <CollectionRing />}
      </div>
    </section>
  );
}

/** Share of this month's installments due so far that are paid. */
function CollectionRing() {
  const today = todayRiyadh();
  const monthStart = today.slice(0, 8) + "01";
  const { rows, loading } = useCompanyCollection<Installment>("installments", [where("dueDate", ">=", monthStart), where("dueDate", "<=", today)], [today]);
  const due = rows;
  if (loading || due.length === 0) return null;
  const paid = due.filter((i) => i.status === "paid").length;
  const pct = Math.round((paid / due.length) * 100);
  return (
    <div className="flex items-center gap-4 rounded-2xl bg-white/10 p-3 pe-5 max-sm:w-full max-sm:py-2.5 ring-1 ring-white/20 backdrop-blur" data-collection-ring>
      <Ring pct={pct} className="h-14 w-14 sm:h-20 sm:w-20" track="rgba(255,255,255,0.2)" color="#fff" label={`نسبة التحصيل ${pct}%`} />
      <div>
        <div className="text-2xl font-bold leading-none"><span className="num">{pct}%</span></div>
        <div className="mt-1.5 text-sm text-white/80">تحصيل هذا الشهر</div>
        <div className="mt-0.5 text-xs text-white/60"><span className="num">{paid}</span> من <span className="num">{due.length}</span> دفعة</div>
      </div>
    </div>
  );
}

/** «ابدأ هنا»: the first steps in order, ticked as they get done; gone once all are. */
function GettingStarted() {
  const { company, profile } = useSession();
  const { rows: properties, loading: l1 } = useCompanyCollection<Property>("properties", [limit(1)]);
  const { rows: units, loading: l2 } = useCompanyCollection<Unit>("units", [limit(1)]);
  const { rows: owners, loading: l3 } = useCompanyCollection<OwnerAccount>("owners", [limit(1)]);
  const { rows: contracts, loading: l4 } = useCompanyCollection<Contract>("contracts", [limit(1)]);
  if (l1 || l2 || l3 || l4) return null;
  const steps = [
    ...(profile?.role === "admin" ? [{ done: !!company?.phone, title: "أكمل بيانات الشركة", hint: "الاسم ورقم التواصل يظهران في رسائل المستأجرين", to: "/settings", cta: "الإعدادات" }] : []),
    { done: properties.length > 0, title: "أضف أول عقار", hint: "العمارة أو المجمّع ومدينته وحيّه", to: "/units?new=1", cta: "إضافة عقار" },
    { done: units.length > 0, title: "أضف وحدات العقار", hint: "الشقق أو المحلات داخل العقار", to: "/units", cta: "إضافة وحدات" },
    { done: owners.length > 0, title: "أضف المالك", hint: "ليصله كشف حساب شهري بإيجاراته", to: "/owners?new=1", cta: "إضافة مالك" },
    { done: contracts.length > 0, title: "ارفع أول عقد", hint: "يُنشأ جدول الدفعات ويبدأ التذكير التلقائي", to: "/contracts?new=1", cta: "رفع عقد" },
  ];
  const done = steps.filter((x) => x.done).length;
  if (done === steps.length) return null;
  const next = steps.findIndex((x) => !x.done);
  return (
    <section className="card mb-6" data-getting-started>
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <h2 className="font-bold">ابدأ هنا</h2>
          <p className="text-sm text-slate-500">خطوات قليلة ويبدأ النظام بالتذكير والتحصيل عنك</p>
        </div>
        <span className="text-sm font-semibold text-brand-700"><span className="num">{done}</span> من <span className="num">{steps.length}</span></span>
      </div>
      <div className="mb-4 h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-brand-500" style={{ width: `${(done / steps.length) * 100}%` }} /></div>
      <ol className="space-y-2">
        {steps.map((x, i) => (
          <li key={x.title} className={`flex items-center gap-3 rounded-xl px-3 py-2.5 ${i === next ? "bg-brand-50 ring-1 ring-brand-200" : ""}`} data-step={x.done ? "done" : "todo"}>
            {x.done ? <CheckCircle2 className="h-5 w-5 shrink-0 text-saudi-600" /> : <Circle className="h-5 w-5 shrink-0 text-slate-300" />}
            <div className="min-w-0 flex-1">
              <div className={`text-sm font-semibold ${x.done ? "text-slate-400 line-through" : ""}`}>{x.title}</div>
              {!x.done && <div className="text-xs text-slate-500">{x.hint}</div>}
            </div>
            {!x.done && <Link to={x.to} className={i === next ? "btn-primary px-3 py-1.5 text-sm" : "text-sm font-semibold text-brand-700"}>{x.cta}</Link>}
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Clients with a matching listing they have not been sent yet. */
/** New requests tenants sent from their portal pages (staff only: the collection is not readable by others). */
function PortalRequestsBanner() {
  const { profile } = useSession();
  return profile?.role === "admin" || profile?.role === "agent" ? <PortalRequestsList /> : null;
}
function PortalRequestsList() {
  const { rows } = useCompanyCollection<PortalRequest>("portalRequests", [where("status", "==", "new")]);
  if (!rows.length) return null;
  const list = [...rows].sort((a, b) => b.at - a.at);
  return (
    <section className="mb-6 rounded-2xl border border-sky-200 bg-sky-50 p-4 text-sky-950" data-portal-banner>
      <div className="mb-2 flex items-center gap-2 font-semibold"><Wrench className="h-5 w-5 shrink-0 text-sky-600" /><span><span className="num">{rows.length}</span> {rows.length === 1 ? "طلب جديد من مستأجر" : "طلبات جديدة من المستأجرين"}</span></div>
      <ul className="space-y-1.5 text-sm">
        {list.slice(0, 4).map((r) => (
          <li key={r.id}><Link to={`/contracts/${r.contractId}`} className="flex items-center justify-between gap-3 rounded-xl bg-white/70 px-3 py-2 hover:bg-white">
            <span className="min-w-0 truncate"><span className="font-semibold">{PORTAL_REQUEST_LABEL[r.kind] ?? r.kind}</span> · {r.tenantName.split(/\s+/)[0]} · {r.unitName} — <span className="text-sky-800/80">{r.text}</span></span>
            <span className="shrink-0 text-xs font-semibold">فتح ←</span>
          </Link></li>
        ))}
      </ul>
    </section>
  );
}

function LeadMatches() {
  const ov = useZoneOverrides();
  const { rows: listings } = useCompanyCollection<Listing>("listings", [where("status", "==", "active")]);
  const { rows: leads } = useCompanyCollection<Lead & { sentListings?: string[] }>("leads", [where("status", "in", ["new", "contacted", "viewing", "negotiating"])]);
  const waiting = leads.filter((x) => listings.some((l) => matchesLead(l, x, ov) && !x.sentListings?.includes(l.id)));
  const now = Date.now();
  const follow = leads.filter((x) => needsFollowUp(x, now));
  const requests = leads.filter(isOfficeRequest);
  const { rows: market } = useCompanyCollection<MarketAd & { sentTo?: string[] }>("marketAds", [where("status", "==", "new")]);
  const marketFits = unsentMarketMatches(market, leads, (l, x) => matchesLead(l, x, ov));
  const { company } = useSession();
  const { rows: units, loading: lu } = useCompanyCollection<Unit & { listDismissed?: string }>("units");
  const { rows: contracts, loading: lc } = useCompanyCollection<Contract>("contracts");
  const { rows: properties, loading: lp } = useCompanyCollection<Property>("properties");
  const vacant = lu || lc || lp ? [] : vacancies(units, contracts, properties, listings, todayRiyadh(), units.map((u) => u.listDismissed).filter((x): x is string => !!x));
  const staleDays = staleDaysOf(company);
  const stale = listings.filter((l) => isStale(l, now, staleDays));
  return (
    <>
    <PortalRequestsBanner />
    {requests.length > 0 && (
      <Link to="/broker?tab=leads&show=office" className="mb-6 flex items-center justify-between gap-3 rounded-2xl border border-[#E9C873] bg-gradient-to-l from-[#FBF3DC] to-[#F6E7BD] p-4 text-ink-900 shadow-sm transition hover:brightness-105" data-office-requests-banner>
        <span className="flex items-center gap-3 font-semibold"><span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-ink-900 text-[#E9C873]"><SearchCheck className="h-5 w-5" /><span className="absolute -end-1 -top-1 h-3 w-3 animate-ping rounded-full bg-rose-500" /><span className="absolute -end-1 -top-1 h-3 w-3 rounded-full bg-rose-500" /></span><span><span className="num">{requests.length}</span> {requests.length === 1 ? "طلب جديد" : "طلبات جديدة"} من صفحة المكتب · {requests.slice(0, 2).map((x) => x.name.split(/\s+/)[0]).join("، ")}{requests.length > 2 ? "…" : ""}</span></span>
        <span className="shrink-0 text-sm font-semibold">تواصل ←</span>
      </Link>
    )}
    {marketFits.length > 0 && (
      <Link to="/broker?tab=market&matched=1" className="mb-6 flex items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-900 transition hover:bg-emerald-100" data-market-banner>
        <span className="flex items-center gap-3 font-semibold"><Radar className="h-5 w-5 shrink-0 text-emerald-600" /><span><span className="num">{marketFits.length}</span> {marketFits.length === 1 ? "عرض سوق يناسب" : "عروض سوق تناسب"} {(() => { const n = new Set(marketFits.flatMap((f) => f.leads.map((x) => x.id))).size; return n === 1 ? "عميلاً لديك" : <><span className="num">{n}</span> من عملائك</>; })()} · لم تُرسل بعد</span></span>
        <span className="shrink-0 text-sm font-semibold">أرسل ←</span>
      </Link>
    )}
    {vacant.length > 0 && (
      <Link to="/broker" className="mb-6 flex items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-amber-900 transition hover:bg-amber-100" data-vacancy-banner>
        <span className="flex items-center gap-3 font-semibold"><DoorOpen className="h-5 w-5 shrink-0 text-amber-600" /><span><span className="num">{vacant.length}</span> {vacant.length === 1 ? "وحدة تُخلى قريباً أو فارغة" : "وحدات تُخلى قريباً أو فارغة"} · اعرضها للإيجار</span></span>
        <span className="shrink-0 text-sm font-semibold">عرض ←</span>
      </Link>
    )}
    {stale.length > 0 && (
      <Link to="/broker?show=stale" className="mb-6 flex items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-amber-900 transition hover:bg-amber-100" data-stale-banner>
        <span className="flex items-center gap-3 font-semibold"><Megaphone className="h-5 w-5 text-amber-600" /><span><span className="num">{stale.length}</span> {stale.length === 1 ? "عرض معروض منذ مدة طويلة" : "عروض معروضة منذ مدة طويلة"} · راجع السعر أو أغلقها</span></span>
        <span className="text-sm font-semibold">مراجعة ←</span>
      </Link>
    )}
    {follow.length > 0 && (
      <Link to="/broker?tab=leads&show=follow" className="mb-6 flex items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-amber-900 transition hover:bg-amber-100" data-follow-banner>
        <span className="flex items-center gap-3 font-semibold"><Users className="h-5 w-5 text-amber-600" /><span><span className="num">{follow.length}</span> {follow.length === 1 ? "عميل" : "عملاء"} لم تتواصل معهم منذ أسبوع أو أكثر</span></span>
        <span className="text-sm font-semibold">متابعة ←</span>
      </Link>
    )}
    {waiting.length > 0 && (
    <Link to="/broker?tab=leads" className="mb-6 flex items-center justify-between gap-3 rounded-2xl border border-brand-200 bg-brand-50 p-4 text-brand-900 transition hover:bg-brand-100">
      <span className="flex items-center gap-3 font-semibold"><Users className="h-5 w-5 text-brand-600" /><span><span className="num">{waiting.length}</span> {waiting.length === 1 ? "عميل يناسبه عرض" : "عملاء يناسبهم عروض"} لم تُرسل لهم بعد</span></span>
      <span className="text-sm font-semibold">إرسال ←</span>
    </Link>
    )}
    </>
  );
}

function RentOverview({ canSeeExtensions }: { canSeeExtensions: boolean }) {
  const today = todayRiyadh();
  const week = addDays(today, 7);
  const { rows: open } = useCompanyCollection<Installment>("installments", [where("status", "in", ["upcoming", "due", "late", "warned", "execution"]), where("dueDate", "<=", week), orderBy("dueDate")]);
  const monthStart = today.slice(0, 8) + "01";
  const { rows: paid } = useCompanyCollection<Installment>("installments", [where("status", "==", "paid"), where("dueDate", ">=", monthStart), orderBy("dueDate")]);
  const dueSoon = open.filter((i) => i.status === "upcoming" || i.status === "due");
  const late = open.filter((i) => i.status === "late" || i.status === "warned");
  const execution = open.filter((i) => i.status === "execution");
  const sum = (l: Installment[]) => l.reduce((a, i) => a + i.amount, 0);
  const collected = paid.filter((i) => i.paidAt && new Date(i.paidAt) >= new Date(monthStart)).reduce((a, i) => a + (i.paidAmount ?? i.amount), 0);

  return (
    <>
      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <Stat label="مستحق خلال 7 أيام" icon={CalendarClock} value={<Money h={sum(dueSoon)} />} hint={`${dueSoon.length} دفعة`} />
        <Stat label="متأخر" icon={AlertTriangle} accent="amber" value={<Money h={sum(late)} />} tone="text-amber-700" hint={`${late.length} دفعة`} />
        <Stat label="جاهز لطلب التنفيذ" icon={Gavel} accent={execution.length ? "red" : "slate"} value={execution.length} tone={execution.length ? "text-red-700" : "text-slate-900"} hint="انتهت مهلة الإنذار" />
        <Stat label="محصّل هذا الشهر" icon={Wallet} accent="saudi" value={<Money h={collected} />} tone="text-saudi-600" />
      </div>
      {canSeeExtensions && <PendingExtensions />}
      {canSeeExtensions && <PendingClaims />}
      {canSeeExtensions && <RenewalAnswers />}
      <section className="card mb-6 overflow-x-auto p-0">
        <div className="flex items-center justify-between p-4">
          <h2 className="font-bold">يحتاج متابعة</h2>
          <Link to="/payments" className="text-sm font-semibold text-brand-700">كل الدفعات ←</Link>
        </div>
        <table className="stack w-full">
          <tbody>
            {[...execution, ...late, ...dueSoon].slice(0, 10).map((i) => (
              <tr key={i.id}>
                <td className="td"><Link to={`/contracts/${i.contractId}`} className="font-semibold">{i.tenantName}</Link></td>
                <td className="td" data-label="الوحدة">{i.unitName}</td>
                <td className="td" data-label="الاستحقاق"><span className="num">{i.extendedUntil || i.dueDate}</span></td>
                <td className="td" data-label="المبلغ"><Money h={i.amount} /></td>
                <td className="td" data-label="الحالة"><Badge tone={INSTALLMENT_STATUS[i.status].tone}>{INSTALLMENT_STATUS[i.status].label}</Badge></td>
                <td className="td text-end"><RemindButton inst={i} /></td>
              </tr>
            ))}
            {open.length === 0 && <tr><td className="td text-center text-slate-400" colSpan={6}>لا شيء مستحق هذا الأسبوع</td></tr>}
          </tbody>
        </table>
      </section>
    </>
  );
}

function PendingExtensions() {
  const { rows } = useCompanyCollection<ExtensionRequest>("extensions", [where("status", "==", "pending"), limit(20)]);
  if (!rows.length) return null;
  return (
    <Link to="/payments?tab=extensions" className="mb-6 flex items-center justify-between rounded-2xl bg-amber-50 p-4 text-amber-900 ring-1 ring-amber-200">
      <span className="font-semibold">{rows.length} طلب مهلة بانتظار ردك</span>
      <span className="text-sm">مراجعة ←</span>
    </Link>
  );
}

/** Tenants who answered the WhatsApp renewal question and still need follow-up (no renewal on the unit yet). */
function RenewalAnswers() {
  const { rows } = useCompanyCollection<Contract>("contracts", [where("status", "==", "active")]);
  const open = rows.filter((c) => c.renewalAnswer && !rows.some((o) => o.id !== c.id && o.unitId === c.unitId && o.startDate > c.endDate));
  const yes = open.filter((c) => c.renewalAnswer === "yes").length, no = open.length - yes;
  if (!open.length) return null;
  return (
    <div className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl bg-saudi-50 p-4 text-saudi-900 ring-1 ring-saudi-200" data-renewal-alert>
      <span className="font-semibold">ردود المستأجرين على سؤال التجديد:</span>
      {yes > 0 && <Link to="/contracts?renewal=yes" className="font-semibold underline-offset-4 hover:underline" data-renewal-alert-yes><span className="num">{yes}</span> يرغب بالتجديد ←</Link>}
      {no > 0 && <Link to="/contracts?renewal=no" className="font-semibold text-rose-700 underline-offset-4 hover:underline" data-renewal-alert-no><span className="num">{no}</span> لا يرغب ←</Link>}
    </div>
  );
}

function PendingClaims() {
  const { rows } = useCompanyCollection<PaymentClaim>("paymentClaims", [where("status", "==", "pending"), limit(20)]);
  if (!rows.length) return null;
  return (
    <Link to="/payments" className="mb-6 flex items-center justify-between rounded-2xl bg-brand-50 p-4 text-brand-900 ring-1 ring-brand-200">
      <span className="font-semibold">{rows.length} إيصال تحويل من المستأجرين بانتظار التأكيد</span>
      <span className="text-sm">مراجعة ←</span>
    </Link>
  );
}


