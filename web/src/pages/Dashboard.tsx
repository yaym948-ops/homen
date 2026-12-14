import { PORTAL_REQUEST_LABEL, type PortalRequest } from "../../../functions/src/core/portal";
import { RemindButton } from "../components/RemindButton";
import { limit, orderBy, where } from "firebase/firestore";
import { AlertTriangle, CalendarClock, CheckCircle2, ChevronLeft, Circle, DoorOpen, FilePlus2, Gavel, Hourglass, Megaphone, Radar, Receipt, RefreshCw, Search, SearchCheck, Sparkles, UserPlus, Users, Wallet, Wrench, type LucideIcon } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Mark } from "../components/Logo";
import { Link } from "react-router-dom";
import { Badge, Money, Stat } from "../components/ui";
import { INSTALLMENT_STATUS, type Contract, type OwnerAccount, type Property, type Unit, addDays, dateLong, todayRiyadh, type ExtensionRequest, type Installment, type PaymentClaim } from "../lib/format";
import { useCompanyCollection } from "../lib/hooks";
import { useSession } from "../lib/session";
import { vacancies } from "../../../functions/src/core/vacancy";
import { isOfficeRequest, matchesLead, needsFollowUp, isStale, staleDaysOf, type Lead, type Listing } from "../../../functions/src/core/broker";
import { useZoneOverrides } from "./BrokerZones";
import { unsentMarketMatches, type MarketAd } from "../../../functions/src/core/marketads";
import { openPalette } from "../components/CommandPalette";

const MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];

export function Dashboard() {
  const { profile } = useSession();
  const staff = profile?.role === "admin" || profile?.role === "agent" || profile?.role === "owner";
  const agent = profile?.role === "admin" || profile?.role === "agent";
  return (
    <div>
      <Hero name={profile?.name ?? ""} agent={agent} staff={staff} />
      {agent && <GettingStarted />}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="min-w-0 space-y-6 max-lg:order-2">
          {staff && <RentOverview />}
        </div>
        <div className="min-w-0 space-y-6 max-lg:order-1">
          {staff && <Inbox agent={agent} canSeeExtensions={profile?.role !== "owner"} />}
        </div>
      </div>
    </div>
  );
}

/** Today's Hijri date (Umm al-Qura), e.g. «23 جمادى الآخرة 1448 هـ». */
const hijriToday = () => { try { return new Intl.DateTimeFormat("ar-SA-u-ca-islamic-umalqura-nu-latn", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Riyadh" }).format(new Date()); } catch { return ""; } };

const greeting = () => {
  const h = Number(new Intl.DateTimeFormat("en-US", { hour: "numeric", hourCycle: "h23", timeZone: "Asia/Riyadh" }).format(new Date()));
  return h < 12 ? "صباح الخير" : "مساء الخير";
};

const monthEnd = (day: string) => { const [y, m] = day.split("-").map(Number); return `${day.slice(0, 8)}${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, "0")}`; };

/** This month's installments (all of them, any status), shared by the hero meter and the month strip. */
function useMonthInstallments() {
  const today = todayRiyadh();
  const from = today.slice(0, 8) + "01", to = monthEnd(today);
  return useCompanyCollection<Installment>("installments", [where("dueDate", ">=", from), where("dueDate", "<=", to)], [from]);
}

/** The home banner: greeting, today, this month's collection meter and (on wide screens) the quick actions. */
function Hero({ name, agent, staff }: { name: string; agent: boolean; staff: boolean }) {
  const { company } = useSession();
  const today = todayRiyadh();
  return (
    <section className="relative mb-6 overflow-hidden rounded-[28px] bg-ink-900 p-5 text-white shadow-[0_24px_48px_-28px_rgba(4,40,39,0.9)] sm:mb-8 sm:p-8" data-hero>
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(90%_120%_at_100%_0%,rgba(25,179,174,0.55),transparent_60%),radial-gradient(60%_90%_at_0%_100%,rgba(217,180,90,0.22),transparent_60%)]" aria-hidden="true" />
      <div className="najdi-light pointer-events-none absolute inset-0 opacity-70" aria-hidden="true" />
      <Mark variant="line" tone="light" className="pointer-events-none absolute -bottom-14 end-[38%] h-64 w-64 opacity-[0.07] max-lg:hidden" />
      <div className="relative grid items-center gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,25rem)]">
        <div className="min-w-0">
          {company?.logoUrl ? (
            <div className="mb-4 flex items-center gap-3" data-hero-logo>
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white p-1.5 shadow-sm"><img src={company.logoUrl} alt="" className="max-h-full max-w-full object-contain" /></span>
              <span className="text-sm font-semibold text-white/90">{company.displayName}</span>
            </div>
          ) : null}
          <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-white/70">{dateLong(today)}<span className="rounded-full bg-white/[0.08] px-2.5 py-0.5 text-xs text-[#F1D78C] ring-1 ring-[#E9C873]/25" data-hijri>{hijriToday()}</span></p>
          <h1 className="mt-2 text-[26px] font-bold leading-tight tracking-tight !text-white sm:text-[34px]">{greeting()}{name ? `، ${name.split(/\s+/)[0]}` : ""}</h1>
          {agent && (
            <div className="mt-5 flex flex-wrap gap-2 max-sm:hidden" data-hero-actions>
              <Link to="/contracts?new=1" className="inline-flex items-center gap-2 rounded-xl bg-[#fff] px-4 py-2.5 text-sm font-semibold text-[#0b2321] shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"><FilePlus2 className="h-4 w-4 text-brand-600" /> عقد جديد</Link>
              <Link to="/owners?new=1" className="inline-flex items-center gap-2 rounded-xl bg-white/10 px-4 py-2.5 text-sm font-semibold text-white ring-1 ring-white/15 backdrop-blur transition hover:bg-white/20"><UserPlus className="h-4 w-4" /> مالك جديد</Link>
              <Link to="/broker?new=1" className="inline-flex items-center gap-2 rounded-xl bg-white/10 px-4 py-2.5 text-sm font-semibold text-white ring-1 ring-white/15 backdrop-blur transition hover:bg-white/20"><Megaphone className="h-4 w-4" /> عرض جديد</Link>
              <button type="button" onClick={openPalette} className="inline-flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold text-white/70 transition hover:bg-white/10 hover:text-white"><Search className="h-4 w-4" /> بحث <kbd className="rounded bg-white/10 px-1.5 py-0.5 font-sans text-[10px] text-white/60">Ctrl K</kbd></button>
            </div>
          )}
        </div>
        {staff && <CollectionMeter />}
      </div>
    </section>
  );
}

/** This month in money: collected out of what falls due, and how the rest splits. */
function CollectionMeter() {
  const { rows, loading } = useMonthInstallments();
  const today = todayRiyadh();
  if (loading) return <div className="h-[148px] rounded-3xl bg-white/[0.06] ring-1 ring-white/10" aria-hidden="true" />;
  const amt = (i: Installment) => (i.status === "paid" ? i.paidAmount ?? i.amount : i.amount);
  const total = rows.reduce((a, i) => a + amt(i), 0);
  const paid = rows.filter((i) => i.status === "paid");
  const late = rows.filter((i) => ["late", "warned", "execution"].includes(i.status) || (i.status !== "paid" && (i.extendedUntil || i.dueDate) < today));
  const rest = rows.filter((i) => !paid.includes(i) && !late.includes(i));
  const sum = (l: Installment[]) => l.reduce((a, i) => a + amt(i), 0);
  const pct = total ? Math.round((sum(paid) / total) * 100) : 0;
  const parts = [
    { key: "paid", label: "مسدد", n: paid.length, h: sum(paid), cls: "bg-[#5FD4B7]", dot: "bg-[#5FD4B7]" },
    { key: "late", label: "متأخر", n: late.length, h: sum(late), cls: "bg-[#F2B84B]", dot: "bg-[#F2B84B]" },
    { key: "rest", label: "قادم", n: rest.length, h: sum(rest), cls: "bg-white/20", dot: "bg-white/40" },
  ];
  return (
    <div className="rounded-3xl bg-white/[0.07] p-4 ring-1 ring-white/12 backdrop-blur-md sm:p-5" data-collection-ring>
      <div className="flex items-end justify-between gap-3">
        <div>
          <div className="text-xs font-semibold text-white/60">تحصيل {MONTHS[Number(today.slice(5, 7)) - 1]}</div>
          <div className="mt-1 text-2xl font-bold leading-none sm:text-[28px]"><Money h={sum(paid)} /></div>
          <div className="mt-1.5 text-xs text-white/55">من <Money h={total} /> مستحقة هذا الشهر</div>
        </div>
        <div className="text-end"><div className="num text-3xl font-bold leading-none text-[#F1D78C] sm:text-4xl">{pct}%</div></div>
      </div>
      <div className="mt-4 flex h-2.5 gap-1 overflow-hidden rounded-full bg-white/10" role="img" aria-label={`نسبة التحصيل ${pct}%`}>
        {total > 0 && parts.filter((x) => x.h > 0).map((x) => <span key={x.key} className={`${x.cls} rounded-full transition-all duration-700`} style={{ width: `${(x.h / total) * 100}%` }} />)}
      </div>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-white/70">
        {parts.map((x) => <span key={x.key} className="flex items-center gap-1.5"><span className={`h-2 w-2 rounded-full ${x.dot}`} aria-hidden="true" />{x.label} <span className="num font-semibold text-white">{x.n}</span></span>)}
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

// ───────── «يحتاجك الآن»: everything waiting for the office, in one list, most urgent first ─────────

type Tone = "red" | "amber" | "sky" | "brand" | "gold" | "emerald";
const TONE: Record<Tone, string> = {
  red: "bg-red-50 text-red-600 ring-red-100 dark:bg-red-500/15 dark:ring-red-500/20",
  amber: "bg-amber-50 text-amber-600 ring-amber-100 dark:bg-amber-500/15 dark:ring-amber-500/20",
  sky: "bg-sky-50 text-sky-600 ring-sky-100 dark:bg-sky-500/15 dark:ring-sky-500/20",
  brand: "bg-brand-50 text-brand-600 ring-brand-100 dark:bg-brand-500/15 dark:ring-brand-500/20",
  gold: "bg-[#FBF3DC] text-[#9A7420] ring-[#F1D78C] dark:bg-[#E9C873]/15 dark:text-[#F1D78C] dark:ring-[#E9C873]/25",
  emerald: "bg-emerald-50 text-emerald-600 ring-emerald-100 dark:bg-emerald-500/15 dark:ring-emerald-500/20",
};

function Row({ to, icon: Icon, tone, title, sub, cta, attr, pulse }: { to: string; icon: LucideIcon; tone: Tone; title: React.ReactNode; sub?: React.ReactNode; cta: string; attr: Record<string, string>; pulse?: boolean }) {
  return (
    <Link to={to} className="group flex items-center gap-3 px-4 py-3.5 transition hover:bg-slate-50/80 dark:hover:bg-white/5" {...attr}>
      <span className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ring-1 ${TONE[tone]}`}>
        <Icon className="h-5 w-5" strokeWidth={1.9} />
        {pulse && <><span className="absolute -end-0.5 -top-0.5 h-2.5 w-2.5 animate-ping rounded-full bg-rose-500" /><span className="absolute -end-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-rose-500 ring-2 ring-white dark:ring-ink-900" /></>}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold leading-snug">{title}</span>
        {sub && <span className="mt-0.5 block truncate text-xs text-slate-500">{sub}</span>}
      </span>
      <span className="flex shrink-0 items-center gap-0.5 text-xs font-semibold text-brand-700 transition group-hover:-translate-x-0.5 dark:text-brand-300">{cta}<ChevronLeft className="h-4 w-4" /></span>
    </Link>
  );
}

const plural = (n: number, one: string, many: string) => <><span className="num">{n}</span> {n === 1 ? one : many}</>;
const firstNames = (names: string[]) => names.slice(0, 3).map((x) => x.trim().split(/\s+/)[0]).join("، ") + (names.length > 3 ? "…" : "");

function Inbox({ agent, canSeeExtensions }: { agent: boolean; canSeeExtensions: boolean }) {
  return (
    <section className="card overflow-hidden p-0" data-inbox>
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-3.5 dark:border-white/10">
        <h2 className="flex items-center gap-2 font-bold"><Sparkles className="h-[18px] w-[18px] text-[#C9A13F]" /> يحتاجك الآن</h2>
      </div>
      <div className="inbox-list divide-y divide-slate-100 dark:divide-white/10">
        <ExecutionRow />
        {agent && <PortalRequestsRow />}
        {agent && <BrokerRows />}
        {canSeeExtensions && <ClaimsRow />}
        {canSeeExtensions && <ExtensionsRow />}
        {canSeeExtensions && <RenewalRow />}
      </div>
      <div className="inbox-empty flex flex-col items-center px-6 py-10 text-center" data-inbox-empty>
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-saudi-50 text-saudi-600 ring-8 ring-saudi-50/50 dark:bg-saudi-500/15"><CheckCircle2 className="h-7 w-7" /></span>
        <p className="mt-4 font-bold">لا شيء ينتظرك</p>
        <p className="mt-1 text-sm text-slate-500">الطلبات والتنبيهات الجديدة تظهر هنا أولاً بأول.</p>
      </div>
    </section>
  );
}

function ExecutionRow() {
  const { rows } = useCompanyCollection<Installment>("installments", [where("status", "==", "execution"), limit(50)]);
  if (!rows.length) return null;
  return <Row to="/payments?tab=execution" icon={Gavel} tone="red" title={<>{plural(rows.length, "دفعة جاهزة", "دفعات جاهزة")} لطلب التنفيذ</>} sub={`انتهت مهلة الإنذار · ${firstNames(rows.map((r) => r.tenantName))}`} cta="مراجعة" attr={{ "data-execution-row": "" }} />;
}

/** New requests tenants sent from their portal pages (staff only: the collection is not readable by others). */
function PortalRequestsRow() {
  const { rows } = useCompanyCollection<PortalRequest>("portalRequests", [where("status", "==", "new")]);
  if (!rows.length) return null;
  const r = [...rows].sort((a, b) => b.at - a.at)[0];
  return (
    <Row to={`/contracts/${r.contractId}`} icon={Wrench} tone="sky" pulse
      title={rows.length === 1 ? "طلب جديد من مستأجر" : <>{plural(rows.length, "طلب", "طلبات")} جديدة من المستأجرين</>}
      sub={<>{PORTAL_REQUEST_LABEL[r.kind] ?? r.kind} · {r.tenantName.split(/\s+/)[0]} · {r.unitName} — {r.text}</>} cta="فتح" attr={{ "data-portal-banner": "" }} />
  );
}

function BrokerRows() {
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
  const stale = listings.filter((l) => isStale(l, now, staleDaysOf(company)));
  const fitClients = new Set(marketFits.flatMap((f) => f.leads.map((x) => x.id))).size;
  return (
    <>
      {requests.length > 0 && <Row to="/broker?tab=leads&show=office" icon={SearchCheck} tone="gold" pulse title={<>{plural(requests.length, "طلب جديد", "طلبات جديدة")} من صفحة المكتب</>} sub={firstNames(requests.map((x) => x.name))} cta="تواصل" attr={{ "data-office-requests-banner": "" }} />}
      {marketFits.length > 0 && <Row to="/broker?tab=market&matched=1" icon={Radar} tone="emerald" title={<>{plural(marketFits.length, "عرض سوق يناسب", "عروض سوق تناسب")} {fitClients === 1 ? "عميلاً لديك" : <><span className="num">{fitClients}</span> من عملائك</>}</>} sub="لم تُرسل لهم بعد" cta="أرسل" attr={{ "data-market-banner": "" }} />}
      {waiting.length > 0 && <Row to="/broker?tab=leads" icon={Users} tone="brand" title={<>{plural(waiting.length, "عميل يناسبه عرض", "عملاء يناسبهم عروض")} لديك</>} sub={`لم تُرسل بعد · ${firstNames(waiting.map((x) => x.name))}`} cta="إرسال" attr={{ "data-match-row": "" }} />}
      {follow.length > 0 && <Row to="/broker?tab=leads&show=follow" icon={Hourglass} tone="amber" title={<>{plural(follow.length, "عميل", "عملاء")} بلا تواصل منذ أسبوع</>} sub={firstNames(follow.map((x) => x.name))} cta="متابعة" attr={{ "data-follow-banner": "" }} />}
      {vacant.length > 0 && <Row to="/broker" icon={DoorOpen} tone="amber" title={<>{plural(vacant.length, "وحدة تُخلى قريباً أو فارغة", "وحدات تُخلى قريباً أو فارغة")}</>} sub="اعرضها للإيجار قبل أن تفرغ" cta="عرض" attr={{ "data-vacancy-banner": "" }} />}
      {stale.length > 0 && <Row to="/broker?show=stale" icon={Megaphone} tone="amber" title={<>{plural(stale.length, "عرض معروض منذ مدة طويلة", "عروض معروضة منذ مدة طويلة")}</>} sub="راجع السعر أو أغلقها" cta="مراجعة" attr={{ "data-stale-banner": "" }} />}
    </>
  );
}

function ClaimsRow() {
  const { rows } = useCompanyCollection<PaymentClaim>("paymentClaims", [where("status", "==", "pending"), limit(20)]);
  if (!rows.length) return null;
  return <Row to="/payments" icon={Receipt} tone="brand" title={<>{plural(rows.length, "إيصال تحويل", "إيصالات تحويل")} بانتظار التأكيد</>} sub="أرسلها المستأجرون على واتساب" cta="تأكيد" attr={{ "data-claims-row": "" }} />;
}

function ExtensionsRow() {
  const { rows } = useCompanyCollection<ExtensionRequest>("extensions", [where("status", "==", "pending"), limit(20)]);
  if (!rows.length) return null;
  return <Row to="/payments?tab=extensions" icon={CalendarClock} tone="amber" title={<>{plural(rows.length, "طلب مهلة", "طلبات مهلة")} بانتظار ردك</>} sub={firstNames(rows.map((r) => r.tenantName))} cta="مراجعة" attr={{ "data-extensions-row": "" }} />;
}

/** Tenants who answered the WhatsApp renewal question and still need follow-up (no renewal on the unit yet). */
function RenewalRow() {
  const { rows } = useCompanyCollection<Contract>("contracts", [where("status", "==", "active")]);
  const open = rows.filter((c) => c.renewalAnswer && !rows.some((o) => o.id !== c.id && o.unitId === c.unitId && o.startDate > c.endDate));
  const yes = open.filter((c) => c.renewalAnswer === "yes").length, no = open.length - yes;
  if (!open.length) return null;
  return (
    <div className="flex items-center gap-3 px-4 py-3.5" data-renewal-alert>
      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ring-1 ${TONE.emerald}`}><RefreshCw className="h-5 w-5" strokeWidth={1.9} /></span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold">ردود المستأجرين على سؤال التجديد</span>
        <span className="mt-1 flex flex-wrap gap-2 text-xs">
          {yes > 0 && <Link to="/contracts?renewal=yes" className="rounded-full bg-saudi-50 px-2.5 py-1 font-semibold text-saudi-800 ring-1 ring-saudi-200 hover:bg-saudi-100" data-renewal-alert-yes><span className="num">{yes}</span> يرغب بالتجديد ←</Link>}
          {no > 0 && <Link to="/contracts?renewal=no" className="rounded-full bg-rose-50 px-2.5 py-1 font-semibold text-rose-700 ring-1 ring-rose-200 hover:bg-rose-100" data-renewal-alert-no><span className="num">{no}</span> لا يرغب ←</Link>}
        </span>
      </span>
    </div>
  );
}

// ───────── Rent: the numbers, the month at a glance, and who to follow up ─────────

function RentOverview() {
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
  const follow = [...execution, ...late, ...dueSoon].slice(0, 8);

  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:gap-4">
        <Stat label="مستحق خلال 7 أيام" icon={CalendarClock} value={<Money h={sum(dueSoon)} />} hint={`${dueSoon.length} دفعة`} />
        <Stat label="متأخر" icon={AlertTriangle} accent="amber" value={<Money h={sum(late)} />} tone="text-amber-700" hint={`${late.length} دفعة`} />
        <Stat label="جاهز لطلب التنفيذ" icon={Gavel} accent={execution.length ? "red" : "slate"} value={execution.length} tone={execution.length ? "text-red-700" : "text-slate-900"} hint="انتهت مهلة الإنذار" />
        <Stat label="محصّل هذا الشهر" icon={Wallet} accent="saudi" value={<Money h={collected} />} tone="text-saudi-600" />
      </div>
      <MonthStrip />
      <section className="card overflow-hidden p-0" data-follow-list>
        <div className="flex items-center justify-between px-5 py-4">
          <h2 className="font-bold">يحتاج متابعة</h2>
          <Link to="/payments" className="flex items-center gap-0.5 text-sm font-semibold text-brand-700">كل الدفعات <ChevronLeft className="h-4 w-4" /></Link>
        </div>
        {follow.length === 0 ? (
          <p className="px-5 pb-6 text-sm text-slate-400">لا شيء مستحق هذا الأسبوع</p>
        ) : (
          <ul className="divide-y divide-slate-100 border-t border-slate-100 dark:divide-white/10 dark:border-white/10">
            {follow.map((i) => <InstRow key={i.id} i={i} today={today} />)}
          </ul>
        )}
      </section>
    </>
  );
}

function InstRow({ i, today }: { i: Installment & { id: string }; today: string }) {
  const due = i.extendedUntil || i.dueDate;
  const days = Math.round((Date.parse(due) - Date.parse(today)) / 864e5);
  const lateish = ["late", "warned", "execution"].includes(i.status);
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3">
      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-bold ${lateish ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300"}`} aria-hidden="true">{i.tenantName.trim().charAt(0)}</span>
      <Link to={`/contracts/${i.contractId}`} className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{i.tenantName}</span>
        <span className="block truncate text-xs text-slate-500">{i.unitName} · <span className={lateish ? "font-semibold text-amber-700" : ""}>{days < 0 ? <>متأخرة <span className="num">{-days}</span> يوماً</> : days === 0 ? "تستحق اليوم" : <>بعد <span className="num">{days}</span> {days === 1 ? "يوم" : "أيام"}</>}</span></span>
      </Link>
      <span className="text-end">
        <span className="block font-bold"><Money h={i.amount} /></span>
        <Badge tone={INSTALLMENT_STATUS[i.status].tone}>{INSTALLMENT_STATUS[i.status].label}</Badge>
      </span>
      <span className="max-sm:w-full max-sm:text-end"><RemindButton inst={i} /></span>
    </li>
  );
}

/** Every day of this month with what falls due on it: paid, late or still to come. Pick a day to see who. */
function MonthStrip() {
  const { rows, loading } = useMonthInstallments();
  const today = todayRiyadh();
  const last = Number(monthEnd(today).slice(8));
  const byDay = useMemo(() => {
    const m = new Map<number, (Installment & { id: string })[]>();
    for (const i of rows) { const d = Number(i.dueDate.slice(8)); m.set(d, [...(m.get(d) ?? []), i]); }
    return m;
  }, [rows]);
  const todayN = Number(today.slice(8));
  const firstOpen = [...byDay.keys()].sort((a, b) => a - b).find((d) => d >= todayN && byDay.get(d)!.some((i) => i.status !== "paid"));
  const [pick, setPick] = useState<number | null>(null);
  const day = pick ?? (byDay.has(todayN) ? todayN : firstOpen ?? null);
  const max = Math.max(1, ...[...byDay.values()].map((l) => l.reduce((a, i) => a + i.amount, 0)));
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // centre today inside the strip only — scrollIntoView would also scroll the page
    const box = scroller.current, el = box?.querySelector<HTMLElement>("[data-day-today]");
    if (box && el) box.scrollLeft += el.getBoundingClientRect().left - box.getBoundingClientRect().left - (box.clientWidth - el.offsetWidth) / 2;
  }, [loading]);
  if (loading || rows.length === 0) return null;
  const isLate = (i: Installment) => i.status !== "paid" && (["late", "warned", "execution"].includes(i.status) || (i.extendedUntil || i.dueDate) < today);
  const list = day ? byDay.get(day) ?? [] : [];
  const ym = today.slice(0, 7);
  return (
    <section className="card" data-month-strip>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-bold">تقويم {MONTHS[Number(today.slice(5, 7)) - 1]}</h2>
        <div className="flex gap-3 text-[11px] text-slate-500">
          <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-saudi-500" />مسدد</span>
          <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-amber-400" />متأخر</span>
          <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-slate-300 dark:bg-white/25" />قادم</span>
        </div>
      </div>
      <div ref={scroller} className="-mx-2 mt-4 overflow-x-auto px-2 pb-1" style={{ scrollbarWidth: "thin" }}>
        <div className="flex h-28 min-w-[640px] items-end gap-[3px]">
          {Array.from({ length: last }, (_, k) => k + 1).map((d) => {
            const l = byDay.get(d) ?? [];
            const tot = l.reduce((a, i) => a + i.amount, 0);
            const seg = (f: (i: Installment) => boolean) => l.filter(f).reduce((a, i) => a + i.amount, 0);
            const pd = seg((i) => i.status === "paid"), lt = seg(isLate), up = tot - pd - lt;
            const h = tot ? Math.max(10, (tot / max) * 100) : 0;
            const isToday = d === todayN, on = d === day;
            const wd = new Date(`${ym}-${String(d).padStart(2, "0")}T12:00:00Z`).getUTCDay();
            return (
              <button key={d} type="button" disabled={!l.length} onClick={() => setPick(d)} aria-pressed={on} aria-label={`${d} ${MONTHS[Number(today.slice(5, 7)) - 1]}: ${l.length} دفعة`}
                className={`group relative flex h-full min-w-0 flex-1 flex-col items-center justify-end rounded-lg pb-0.5 transition ${on ? "bg-brand-50 ring-1 ring-brand-200 dark:bg-white/10 dark:ring-white/15" : l.length ? "hover:bg-slate-50 dark:hover:bg-white/5" : ""}`}
                data-day={d} {...(isToday ? { "data-day-today": "" } : {})}>
                {tot > 0 && (
                  <span className="flex w-[62%] max-w-[14px] flex-col-reverse overflow-hidden rounded-t-[4px] rounded-b-[2px]" style={{ height: `${h * 0.72}%` }}>
                    {pd > 0 && <span className="bg-saudi-500" style={{ height: `${(pd / tot) * 100}%` }} />}
                    {lt > 0 && <span className="bg-amber-400" style={{ height: `${(lt / tot) * 100}%` }} />}
                    {up > 0 && <span className="bg-slate-300 dark:bg-white/25" style={{ height: `${(up / tot) * 100}%` }} />}
                  </span>
                )}
                <span className={`num mt-1 flex h-5 w-5 items-center justify-center rounded-full text-[10px] ${isToday ? "bg-ink-900 font-bold text-white dark:bg-white dark:text-ink-900" : wd === 5 || wd === 6 ? "text-slate-300" : "text-slate-500"}`}>{d}</span>
              </button>
            );
          })}
        </div>
      </div>
      {day && (
        <div className="mt-3 rounded-2xl bg-slate-50 p-3 ring-1 ring-slate-200/70 dark:bg-white/5 dark:ring-white/10" data-month-day={day}>
          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="font-bold">{day === todayN ? "اليوم" : `${day} ${MONTHS[Number(today.slice(5, 7)) - 1]}`}</span>
            <span className="text-slate-500"><span className="num">{list.length}</span> دفعة · <Money h={list.reduce((a, i) => a + i.amount, 0)} /></span>
          </div>
          {list.length === 0 ? <p className="text-xs text-slate-400">لا دفعات في هذا اليوم.</p> : (
            <ul className="space-y-1.5">
              {list.map((i) => (
                <li key={i.id}><Link to={`/contracts/${i.contractId}`} className="flex items-center justify-between gap-3 rounded-xl bg-white px-3 py-2 text-sm ring-1 ring-slate-200/60 hover:ring-brand-200 dark:bg-ink-900 dark:ring-white/10">
                  <span className="min-w-0 truncate"><span className="font-semibold">{i.tenantName}</span> <span className="text-slate-500">· {i.unitName}</span></span>
                  <span className="flex shrink-0 items-center gap-2"><Money h={i.paidAmount ?? i.amount} /><Badge tone={INSTALLMENT_STATUS[i.status].tone}>{INSTALLMENT_STATUS[i.status].label}</Badge></span>
                </Link></li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
