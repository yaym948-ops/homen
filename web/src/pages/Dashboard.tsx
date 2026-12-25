import { PORTAL_REQUEST_LABEL, type PortalRequest } from "../../../functions/src/core/portal";
import { clientActed } from "../components/ClientLinkPanel";
import { SmartBrief } from "../components/SmartBrief";
import { dropAudience, recentDrop } from "../../../functions/src/core/pricedrop";
import { useClientLinks } from "../lib/clientLink";
import { RemindButton } from "../components/RemindButton";
import { limit, orderBy, where } from "firebase/firestore";
import { TrendingDown, Heart, CalendarClock, CheckCircle2, ChevronLeft, Circle, DoorOpen, Gavel, Hourglass, Radar, Receipt, RefreshCw, SearchCheck, Users, Wallet, Wrench, type LucideIcon, Plus } from "lucide-react";
import { ListingSign } from "../components/AppIcons";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Money } from "../components/ui";
import { AR_MONTHS, type Contract, type OwnerAccount, type Property, type Unit, addDays, dateLong, todayRiyadh, type ExtensionRequest, type Installment, type PaymentClaim } from "../lib/format";
import { useCompanyCollection } from "../lib/hooks";
import { useSession } from "../lib/session";
import { vacancies } from "../../../functions/src/core/vacancy";
import { isOfficeRequest, matchesLead, needsFollowUp, isStale, staleDaysOf, type Lead, type Listing } from "../../../functions/src/core/broker";
import { useZoneOverrides } from "./BrokerZones";
import { unsentMarketMatches, type MarketAd } from "../../../functions/src/core/marketads";
import { openPalette } from "../components/CommandPalette";

const MONTHS = AR_MONTHS;

export function Dashboard() {
  const { profile } = useSession();
  const staff = profile?.role === "admin" || profile?.role === "agent" || profile?.role === "owner";
  const agent = profile?.role === "admin" || profile?.role === "agent";
  return (
    <div className="space-y-6">
      <Greeting name={profile?.name ?? ""} agent={agent} />
      {agent && <GettingStarted />}
      {staff && <MonthCard />}
      {staff && <SmartBrief />}
      {staff && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Inbox agent={agent} canSeeExtensions={profile?.role !== "owner"} />
          <WeekCard />
        </div>
      )}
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

/** The top of the home page: today's date, a greeting and the two things done most often. */
function Greeting({ name, agent }: { name: string; agent: boolean }) {
  const today = todayRiyadh();
  return (
    <header className="flex flex-wrap items-end justify-between gap-4 pt-1" data-greeting>
      <div className="min-w-0">
        <p className="text-[13px] font-medium text-slate-500" data-hijri>{dateLong(today)}، {hijriToday()}</p>
        <h1 className="no-rule mt-1 text-[clamp(28px,6vw,38px)] font-bold leading-tight tracking-tight">{greeting()}{name ? `، ${name.split(/\s+/)[0]}` : ""}</h1>
      </div>
      {agent && (
        <div className="flex gap-2" data-greeting-actions>
          <Link to="/payments" className="btn-ghost h-11 px-5"><Wallet className="h-4 w-4 text-brand-700" />تسجيل سداد</Link>
          <button type="button" onClick={openPalette} className="btn-primary h-11 px-5" data-new><Plus className="h-4 w-4" strokeWidth={2.4} />جديد</button>
        </div>
      )}
    </header>
  );
}

/** This month in one number: what came in out of what is due, a bar, and the three totals that need a hand. */
function MonthCard() {
  const today = todayRiyadh();
  const { rows, loading } = useMonthInstallments();
  const week = addDays(today, 7);
  const { rows: open } = useCompanyCollection<Installment>("installments", [where("status", "in", ["upcoming", "due", "late", "warned", "execution"]), where("dueDate", "<=", week), orderBy("dueDate")]);
  if (loading) return <div className="card h-[260px] animate-pulse" aria-hidden="true" />;
  const amt = (i: Installment) => (i.status === "paid" ? i.paidAmount ?? i.amount : i.amount);
  const total = rows.reduce((a, i) => a + amt(i), 0);
  const got = rows.filter((i) => i.status === "paid").reduce((a, i) => a + amt(i), 0);
  const pct = total ? Math.min(100, Math.round((got / total) * 100)) : 0;
  const left = Number(monthEnd(today).slice(8)) - Number(today.slice(8));
  const late = open.filter((i) => i.status === "late" || i.status === "warned");
  const soon = open.filter((i) => (i.status === "upcoming" || i.status === "due") && (i.extendedUntil || i.dueDate) >= today);
  const exec = open.filter((i) => i.status === "execution");
  const sum = (l: Installment[]) => l.reduce((a, i) => a + i.amount, 0);
  const tiles = [
    { key: "late", to: "/payments?tab=late", label: "متأخر", value: <Money h={sum(late)} />, sub: count(late.length), tint: "bg-[#FCF1EC] dark:bg-amber-400/10", ink: "text-[#A03914] dark:text-amber-300" },
    { key: "soon", to: "/payments?tab=upcoming", label: "مستحق خلال 7 أيام", value: <Money h={sum(soon)} />, sub: count(soon.length), tint: "bg-brand-50 dark:bg-white/[0.05]", ink: "text-brand-800 dark:text-brand-300" },
    { key: "exec", to: "/payments?tab=execution", label: "جاهز لطلب التنفيذ", value: <>{plural(exec.length, "عقد", "عقود")}</>, sub: exec.length ? "انتهت مهلة الإنذار" : "لا شيء الآن", tint: "bg-stone-50 dark:bg-stone-200/[0.06]", ink: "text-[#0B0D0C] dark:text-stone-300" },
  ];
  return (
    <section className="card !rounded-[32px] !p-6 sm:!p-8" data-month-card>
      <h2 className="h-dot text-[15px] font-semibold text-slate-600">تحصيل {MONTHS[Number(today.slice(5, 7)) - 1]}</h2>
      <p className="mt-3 text-[clamp(30px,7vw,46px)] font-bold leading-none tracking-tight" data-collected><Money h={got} /></p>
      <p className="mt-2 text-sm text-slate-500">من <Money h={total} /> مستحقة هذا الشهر</p>
      <div className="mt-5 h-2.5 overflow-hidden rounded-full bg-stone-100 dark:bg-white/10" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="نسبة التحصيل">
        {/* Half or more collected: a lavender gradient; less: red. */}
        <div className={`h-full rounded-full bg-gradient-to-l transition-all duration-700 ${pct >= 50 ? "from-[#B9A6EE] to-[#6E58A8] dark:from-[#DCD2FA] dark:to-[#9C86E0]" : "from-[#F28B82] to-[#C62828] dark:from-[#FCA5A5] dark:to-[#E5484D]"}`} style={{ width: `${pct}%` }} data-meter={pct >= 50 ? "high" : "low"} />
      </div>
      <div className="mt-2.5 flex flex-wrap justify-between gap-2 text-[13px] text-slate-500">
        <span><span className="num font-semibold text-ink-900">{pct}%</span> محصل</span>
        <span>{left === 0 ? "آخر يوم في الشهر" : <>باقي <span className="num">{left}</span> {left === 1 ? "يوم" : left <= 10 ? "أيام" : "يوماً"} على نهاية الشهر</>}</span>
      </div>
      <div className="mt-6 grid gap-2.5 sm:grid-cols-3 sm:gap-3">
        {tiles.map((t) => (
          <Link key={t.key} to={t.to} className={`group flex items-center justify-between gap-3 rounded-[20px] px-4 py-3 transition hover:-translate-y-0.5 sm:block sm:rounded-[22px] sm:p-4 ${t.tint}`} data-tile={t.key}>
            <span className="min-w-0">
              <span className={`block text-[13px] font-semibold ${t.ink}`}>{t.label}</span>
              <span className="mt-0.5 block text-xs text-slate-500 sm:hidden">{t.sub}</span>
            </span>
            <span className="shrink-0 text-[19px] font-bold leading-tight tracking-tight sm:mt-2 sm:block sm:text-[22px]">{t.value}</span>
            <span className="mt-1 hidden text-xs text-slate-500 sm:block">{t.sub}</span>
          </Link>
        ))}
      </div>
    </section>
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
    { done: owners.length > 0, title: "أضف المالك", hint: "ليصله كشف حساب شهري بإيجاراته", to: "/owners?new=1", cta: "إضافة مالك" },
    { done: properties.length > 0, title: "أضف عقاره", hint: "اختر مالكه من القائمة، وأرفق رابط الموقع", to: "/units?new=1", cta: "إضافة عقار" },
    { done: units.length > 0, title: "أضف وحدات العقار", hint: "الشقق أو المحلات داخل العقار", to: "/units", cta: "إضافة وحدات" },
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
  red: "bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-300",
  amber: "bg-amber-50 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300",
  sky: "bg-sky-50 text-sky-700 dark:bg-sky-400/15 dark:text-sky-300",
  brand: "bg-brand-50 text-brand-700 dark:bg-white/10 dark:text-brand-300",
  gold: "bg-[#F3EADB] text-[#55524C] dark:bg-[#A88F60]/15 dark:text-[#CBB07E]",
  emerald: "bg-emerald-50 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300",
};

function Row({ to, icon: Icon, tone, title, sub, cta, attr, pulse }: { to: string; icon: LucideIcon; tone: Tone; title: React.ReactNode; sub?: React.ReactNode; cta: string; attr: Record<string, string>; pulse?: boolean }) {
  return (
    <Link to={to} className="group flex items-center gap-3 rounded-2xl px-3 py-3 transition hover:bg-slate-50 dark:hover:bg-white/5" {...attr}>
      <span className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${TONE[tone]}`}>
        <Icon className="h-[18px] w-[18px]" strokeWidth={1.9} />
        {pulse && <><span className="absolute -end-0.5 -top-0.5 h-2.5 w-2.5 animate-ping rounded-full bg-rose-500" /><span className="absolute -end-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-rose-500 ring-2 ring-white dark:ring-ink-900" /></>}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold leading-snug">{title}</span>
        {sub && <span className="mt-0.5 block truncate text-xs text-slate-500">{sub}</span>}
      </span>
      <span className="shrink-0 rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-brand-700 shadow-[inset_0_0_0_1px_#CBB07E] transition group-hover:bg-brand-700 group-hover:text-white group-hover:shadow-none dark:bg-white/[0.06] dark:text-brand-300 dark:shadow-[inset_0_0_0_1px_rgb(196_182_234/0.2)]">{cta}</span>
    </Link>
  );
}

/** «دفعة واحدة» / «3 دفعات» / «لا دفعات». */
const count = (n: number) => (n === 0 ? "لا دفعات" : n === 1 ? "دفعة واحدة" : n === 2 ? "دفعتان" : <><span className="num">{n}</span> دفعات</>);
const plural = (n: number, one: string, many: string) => <><span className="num">{n}</span> {n === 1 ? one : many}</>;
const firstNames = (names: string[]) => names.slice(0, 3).map((x) => x.trim().split(/\s+/)[0]).join("، ") + (names.length > 3 ? "…" : "");

function Inbox({ agent, canSeeExtensions }: { agent: boolean; canSeeExtensions: boolean }) {
  return (
    <section className="card !rounded-[28px] !p-3 sm:!p-4" data-inbox>
      <h2 className="h-dot px-3 pb-2 pt-2 text-[17px] font-bold">تابع</h2>
      <div className="inbox-list space-y-0.5">
        <ExecutionRow />
        {agent && <PortalRequestsRow />}
        {agent && <BrokerRows />}
        {canSeeExtensions && <ClaimsRow />}
        {canSeeExtensions && <ExtensionsRow />}
        {canSeeExtensions && <RenewalRow />}
      </div>
      <div className="inbox-empty flex flex-col items-center px-6 py-10 text-center" data-inbox-empty>
        <CheckCircle2 className="h-9 w-9 text-saudi-600" strokeWidth={1.5} />
        <p className="mt-4 font-bold">لا شيء ينتظرك</p>
        <p className="mt-1 text-sm text-slate-500">الطلبات والتنبيهات الجديدة تظهر هنا أولاً بأول.</p>
      </div>
    </section>
  );
}

function ExecutionRow() {
  const { rows } = useCompanyCollection<Installment>("installments", [where("status", "==", "execution"), limit(50)]);
  if (!rows.length) return null;
  return <Row to="/payments?tab=execution" icon={Gavel} tone="red" title={<>{plural(rows.length, "دفعة جاهزة", "دفعات جاهزة")} لطلب التنفيذ</>} sub={`انتهت مهلة الإنذار، ${firstNames(rows.map((r) => r.tenantName))}`} cta="مراجعة" attr={{ "data-execution-row": "" }} />;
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
  // A just-reduced listing is counted under «نزل السعر» instead.
  const waiting = leads.filter((x) => listings.some((l) => !recentDrop(l) && matchesLead(l, x, ov) && !x.sentListings?.includes(l.id)));
  const now = Date.now();
  const follow = leads.filter((x) => needsFollowUp(x, now));
  const requests = leads.filter(isOfficeRequest);
  // How many of the office page's listings suit those requests (shown in the alert, sent from the broker page).
  const pageFits = new Set(requests.flatMap((x) => listings.filter((l) => l.published && matchesLead(l, x, ov) && !x.sentListings?.includes(l.id)).map((l) => l.id))).size;
  const { rows: market } = useCompanyCollection<MarketAd & { sentTo?: string[] }>("marketAds", [where("status", "==", "new")]);
  const marketFits = unsentMarketMatches(market, leads, (l, x) => matchesLead(l, x, ov));
  const { company } = useSession();
  const { rows: units, loading: lu } = useCompanyCollection<Unit & { listDismissed?: string }>("units");
  const { rows: contracts, loading: lc } = useCompanyCollection<Contract>("contracts");
  const { rows: properties, loading: lp } = useCompanyCollection<Property>("properties");
  const vacant = lu || lc || lp ? [] : vacancies(units, contracts, properties, listings, todayRiyadh(), units.map((u) => u.listDismissed).filter((x): x is string => !!x));
  const stale = listings.filter((l) => isStale(l, now, staleDaysOf(company)));
  const fitClients = new Set(marketFits.flatMap((f) => f.leads.map((x) => x.id))).size;
  // Clients who liked a listing or asked to view one on their own page since the office last reached them.
  const { cid, profile } = useSession();
  const links = useClientLinks(cid, profile?.role === "admin" || profile?.role === "agent");
  const acted = leads.filter((x) => clientActed(x, links[x.id]));
  const askViewing = acted.filter((x) => links[x.id]?.lastAction?.kind === "viewing").length;
  // Price cuts the interested clients have not heard about yet.
  const cuts = listings.filter((l) => recentDrop(l, now)).map((l) => dropAudience(l, leads, links, ov)).filter((w) => w.length);
  const cutLeads = [...new Map(cuts.flat().map((w) => [w.lead.id, w.lead])).values()];
  return (
    <>
      {cuts.length > 0 && <Row to="/broker" icon={TrendingDown} tone="red" pulse title={<>نزل سعر {cuts.length === 1 ? "عرض" : cuts.length === 2 ? "عرضين" : <><span className="num">{cuts.length}</span> عروض</>}، {cutLeads.length === 1 ? "وعميل مهتم لم يصله الخبر" : <>و<span className="num">{cutLeads.length}</span> عملاء مهتمون لم يصلهم الخبر</>}</>} sub={firstNames(cutLeads.map((x) => x.name))} cta="أبلغهم" attr={{ "data-price-drop-banner": "" }} />}
      {acted.length > 0 && <Row to="/broker?tab=leads" icon={Heart} tone="gold" pulse title={<>{plural(acted.length, "عميل تفاعل", "عملاء تفاعلوا")} مع صفحته الخاصة</>} sub={`${askViewing ? `${askViewing === 1 ? "طلب معاينة" : `${askViewing} طلبات معاينة`} · ` : ""}${firstNames(acted.map((x) => x.name))}`} cta={askViewing ? "رتّب المعاينة" : "تواصل"} attr={{ "data-client-acted-banner": "" }} />}
      {requests.length > 0 && <Row to={pageFits ? "/broker" : "/broker?tab=leads&show=office"} icon={SearchCheck} tone="gold" pulse title={<>{plural(requests.length, "طلب جديد", "طلبات جديدة")} من صفحة المكتب</>} sub={pageFits ? `يطابق ${pageFits === 1 ? "عرضاً" : pageFits + " عروض"} في صفحتك · ${firstNames(requests.map((x) => x.name))}` : firstNames(requests.map((x) => x.name))} cta={pageFits ? "أرسل العروض" : "تواصل"} attr={{ "data-office-requests-banner": "" }} />}
      {marketFits.length > 0 && <Row to="/broker?tab=market&matched=1" icon={Radar} tone="emerald" title={<>{plural(marketFits.length, "عرض سوق يناسب", "عروض سوق تناسب")} {fitClients === 1 ? "عميلاً لديك" : <><span className="num">{fitClients}</span> من عملائك</>}</>} sub="لم تُرسل لهم بعد" cta="أرسل" attr={{ "data-market-banner": "" }} />}
      {waiting.length > 0 && <Row to="/broker?tab=leads" icon={Users} tone="brand" title={<>{plural(waiting.length, "عميل يناسبه عرض", "عملاء يناسبهم عروض")} لديك</>} sub={`لم تُرسل بعد · ${firstNames(waiting.map((x) => x.name))}`} cta="إرسال" attr={{ "data-match-row": "" }} />}
      {follow.length > 0 && <Row to="/broker?tab=leads&show=follow" icon={Hourglass} tone="amber" title={<>{plural(follow.length, "عميل", "عملاء")} بلا تواصل منذ أسبوع</>} sub={firstNames(follow.map((x) => x.name))} cta="متابعة" attr={{ "data-follow-banner": "" }} />}
      {vacant.length > 0 && <Row to="/broker" icon={DoorOpen} tone="amber" title={<>{plural(vacant.length, "وحدة تُخلى قريباً أو فارغة", "وحدات تُخلى قريباً أو فارغة")}</>} sub="اعرضها للإيجار قبل أن تفرغ" cta="عرض" attr={{ "data-vacancy-banner": "" }} />}
      {stale.length > 0 && <Row to="/broker?show=stale" icon={ListingSign} tone="amber" title={<>{plural(stale.length, "عرض معروض منذ مدة طويلة", "عروض معروضة منذ مدة طويلة")}</>} sub="راجع السعر أو أغلقها" cta="مراجعة" attr={{ "data-stale-banner": "" }} />}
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
      <span className={`flex h-10 w-9 shrink-0 items-center justify-start border-s-2 ps-2 ${TONE.emerald}`}><RefreshCw className="h-5 w-5" strokeWidth={1.9} /></span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold">ردود المستأجرين على سؤال التجديد</span>
        <span className="mt-1 flex flex-wrap gap-2 text-xs">
          {yes > 0 && <Link to="/contracts?renewal=yes" className="rounded bg-saudi-50 px-2.5 py-1 font-semibold text-saudi-800 ring-1 ring-saudi-200 hover:bg-saudi-100" data-renewal-alert-yes><span className="num">{yes}</span> يرغب بالتجديد ←</Link>}
          {no > 0 && <Link to="/contracts?renewal=no" className="rounded bg-rose-50 px-2.5 py-1 font-semibold text-rose-700 ring-1 ring-rose-200 hover:bg-rose-100" data-renewal-alert-no><span className="num">{no}</span> لا يرغب ←</Link>}
        </span>
      </span>
    </div>
  );
}

// ───────── Rent: the numbers, the month at a glance, and who to follow up ─────────

const WEEKDAY = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];

/** The coming seven days as chips, with the rent that falls due in them. Pick a day to see only it. */
function WeekCard() {
  const today = todayRiyadh();
  const end = addDays(today, 6);
  const { rows } = useCompanyCollection<Installment>("installments", [where("status", "in", ["upcoming", "due", "late", "warned", "execution"]), where("dueDate", ">=", today), where("dueDate", "<=", end), orderBy("dueDate")], [today]);
  const [pick, setPick] = useState<string | null>(null);
  const days = useMemo(() => Array.from({ length: 7 }, (_, k) => addDays(today, k)), [today]);
  const on = (d: string) => (i: Installment) => i.dueDate === d;
  const list = pick ? rows.filter(on(pick)) : rows;
  return (
    <section className="card !rounded-[28px] !p-3 sm:!p-4" data-week>
      <div className="flex items-center justify-between gap-2 px-3 pt-2">
        <h2 className="h-dot text-[17px] font-bold">هذا الأسبوع</h2>
        <Link to="/payments?tab=upcoming" className="flex items-center gap-0.5 text-sm font-semibold text-brand-700 dark:text-brand-300">كل الدفعات <ChevronLeft className="h-4 w-4" /></Link>
      </div>
      <div className="mt-3 grid grid-cols-7 gap-1.5 px-1" role="group" aria-label="أيام الأسبوع">
        {days.map((d, k) => {
          const n = rows.filter(on(d)).length, sel = pick === d;
          const wd = new Date(`${d}T12:00:00Z`).getUTCDay();
          return (
            <button key={d} type="button" onClick={() => setPick(sel ? null : d)} aria-pressed={sel} aria-label={`${WEEKDAY[wd]} ${Number(d.slice(8))}: ${n} دفعة`}
              className={`flex min-w-0 flex-col items-center gap-0.5 rounded-2xl py-2 transition ${sel ? "bg-brand-700 text-white" : k === 0 ? "bg-brand-50 text-brand-800 dark:bg-white/10 dark:text-white" : "hover:bg-slate-50 dark:hover:bg-white/5"}`} data-week-day={d}>
              <span className={`text-[11px] ${sel ? "text-white/80" : "text-slate-500"}`}>{k === 0 ? "اليوم" : WEEKDAY[wd].replace("ال", "")}</span>
              <span className="num text-[15px] font-bold">{Number(d.slice(8))}</span>
              <span className={`h-1.5 w-1.5 rounded-full ${n ? (sel ? "bg-white" : "bg-brand-700 dark:bg-brand-300") : "bg-transparent"}`} aria-hidden="true" />
            </button>
          );
        })}
      </div>
      {list.length === 0 ? (
        <p className="px-3 py-8 text-center text-sm text-slate-400">{pick ? "لا دفعات في هذا اليوم." : "لا دفعات مستحقة هذا الأسبوع."}</p>
      ) : (
        <ul className="mt-2 space-y-0.5">{list.slice(0, 6).map((i) => <InstRow key={i.id} i={i} today={today} />)}</ul>
      )}
      {list.length > 6 && <p className="px-3 pb-1 pt-2 text-xs text-slate-500">و<span className="num">{list.length - 6}</span> دفعات أخرى في صفحة الدفعات.</p>}
    </section>
  );
}

function InstRow({ i, today }: { i: Installment & { id: string }; today: string }) {
  const due = i.extendedUntil || i.dueDate;
  const days = Math.round((Date.parse(due) - Date.parse(today)) / 864e5);
  return (
    <li className="flex items-center gap-3 rounded-2xl px-3 py-2.5 transition hover:bg-slate-50 dark:hover:bg-white/5" data-week-row>
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-100 text-sm font-bold text-slate-600 dark:bg-white/10 dark:text-slate-300" aria-hidden="true">{i.tenantName.trim().charAt(0)}</span>
      <Link to={`/contracts/${i.contractId}`} className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">{i.tenantName}</span>
        <span className="block truncate text-xs text-slate-500">{i.unitName}، {days <= 0 ? "تستحق اليوم" : <>بعد <span className="num">{days}</span> {days === 1 ? "يوم" : "أيام"}</>}</span>
      </Link>
      <span className="shrink-0 text-sm font-bold"><Money h={i.amount} /></span>
      <span className="shrink-0 max-sm:hidden"><RemindButton inst={i} /></span>
    </li>
  );
}
