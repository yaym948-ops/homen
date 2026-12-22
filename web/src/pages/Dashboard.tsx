import { PORTAL_REQUEST_LABEL, type PortalRequest } from "../../../functions/src/core/portal";
import { clientActed } from "../components/ClientLinkPanel";
import { dropAudience, recentDrop } from "../../../functions/src/core/pricedrop";
import { useClientLinks } from "../lib/clientLink";
import { RemindButton } from "../components/RemindButton";
import { doc, getDoc, limit, orderBy, where } from "firebase/firestore";
import { db } from "../lib/firebase";
import { TrendingDown, Heart, AlertTriangle, CalendarClock, CheckCircle2, ChevronLeft, Circle, DoorOpen, FilePlus2, Gavel, Hourglass, Radar, Receipt, RefreshCw, Search, SearchCheck, UserPlus, Users, Wallet, Wrench, type LucideIcon } from "lucide-react";
import { ListingSign } from "../components/AppIcons";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Badge, Money, Stat } from "../components/ui";
import { AR_MONTHS, INSTALLMENT_STATUS, type Contract, type OwnerAccount, type Property, type Unit, addDays, dateLong, todayRiyadh, type ExtensionRequest, type Installment, type PaymentClaim } from "../lib/format";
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

/** The cover photo of one of the office's active listings, for the home banner (none: the drawn house). */
function useHeroPhoto(): string | null {
  const { cid } = useSession();
  const { rows } = useCompanyCollection<Listing>("listings", [where("status", "==", "active"), limit(6)]);
  const pick = rows.find((l) => l.thumb);
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    if (!cid || !pick) return setSrc(null);
    setSrc(pick.thumb ?? null);
    let live = true;
    getDoc(doc(db, "companies", cid, "listingPhotos", pick.id))
      .then((d) => { const data = d.data()?.data as string | undefined; if (live && data) setSrc(data); })
      .catch(() => undefined);
    return () => { live = false; };
  }, [cid, pick?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  return src;
}

/** A modern two-storey house in fine green lines with lit windows: the banner's picture when there is no photo. */
function HouseArt() {
  return (
    <svg viewBox="0 0 440 280" className="pointer-events-none absolute bottom-0 end-[14%] -z-10 h-[92%] max-w-[60%] opacity-90 max-lg:end-0 max-sm:opacity-35" fill="none" aria-hidden="true" data-hero-house>
      <defs>
        <linearGradient id="hx-win" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#30A46C" stopOpacity=".55" /><stop offset="1" stopColor="#30A46C" stopOpacity=".12" /></linearGradient>
        <linearGradient id="hx-wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".1" /><stop offset="1" stopColor="#fff" stopOpacity=".02" /></linearGradient>
      </defs>
      <path d="M20 262h400" stroke="#30A46C" strokeOpacity=".35" />
      <path d="M60 262V150h190v112" fill="url(#hx-wall)" stroke="#fff" strokeOpacity=".35" />
      <path d="M40 150h230" stroke="#fff" strokeOpacity=".7" strokeWidth="5" strokeLinecap="round" />
      <path d="M150 150V64h220v86" fill="url(#hx-wall)" stroke="#fff" strokeOpacity=".35" />
      <path d="M130 64h262" stroke="#fff" strokeOpacity=".8" strokeWidth="6" strokeLinecap="round" />
      <path d="M250 262V150h120v112" fill="url(#hx-wall)" stroke="#fff" strokeOpacity=".3" />
      <rect x="170" y="84" width="84" height="48" rx="3" fill="url(#hx-win)" stroke="#30A46C" strokeOpacity=".6" />
      <rect x="270" y="84" width="82" height="48" rx="3" fill="url(#hx-win)" stroke="#30A46C" strokeOpacity=".6" />
      <rect x="80" y="172" width="70" height="56" rx="3" fill="url(#hx-win)" stroke="#30A46C" strokeOpacity=".5" />
      <rect x="268" y="170" width="84" height="92" rx="3" fill="url(#hx-win)" stroke="#30A46C" strokeOpacity=".5" />
      <path d="M176 262v-62h40v62" stroke="#fff" strokeOpacity=".45" />
      <path d="M150 150h100" stroke="#fff" strokeOpacity=".25" />
      <circle cx="398" cy="226" r="20" fill="#30A46C" fillOpacity=".12" /><circle cx="398" cy="226" r="11" fill="#30A46C" fillOpacity=".25" />
      <path d="M392 262c0-14 6-24 6-24s6 10 6 24" stroke="#30A46C" strokeOpacity=".5" />
      <g transform="translate(300 30)"><path d="M14 0a14 14 0 0 1 14 14c0 10-14 24-14 24S0 24 0 14A14 14 0 0 1 14 0z" fill="#30A46C" /><circle cx="14" cy="14" r="5" fill="#07130D" /></g>
    </svg>
  );
}

/** The home banner: deep forest glass over a listing photo (or the drawn house), the greeting, quick actions and the month's collection. */
function Hero({ name, agent, staff }: { name: string; agent: boolean; staff: boolean }) {
  const { company } = useSession();
  const today = todayRiyadh();
  const photo = useHeroPhoto();
  const actions = [
    { to: "/contracts?new=1", label: "عقد جديد", icon: FilePlus2 },
    { to: "/owners?new=1", label: "مالك جديد", icon: UserPlus },
    { to: "/broker?new=1", label: "عرض جديد", icon: ListingSign },
  ];
  return (
    <section className="forest-panel relative isolate mb-6 overflow-hidden rounded-[30px] p-5 text-white shadow-[0_30px_70px_-34px_rgba(7,19,13,0.75)] sm:mb-9 sm:p-8 lg:p-10" data-hero="today" data-hero-forest>
      {photo ? <img src={photo} alt="" aria-hidden="true" className="absolute inset-0 -z-10 h-full w-full object-cover opacity-50" data-hero-photo /> : <HouseArt />}
      <div className="pointer-events-none absolute inset-0 -z-10 bg-gradient-to-l from-forest-950/95 via-forest-950/70 to-forest-950/25" aria-hidden="true" />
      <div className="grid items-end gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,25rem)] lg:gap-10">
        <div className="min-w-0">
          {company?.logoUrl ? (
            <div className="mb-4 flex items-center gap-3" data-hero-logo>
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px] bg-white p-1.5 shadow-sm"><img src={company.logoUrl} alt="" className="max-h-full max-w-full object-contain" /></span>
              <span className="text-sm font-semibold text-white/80">{company.displayName}</span>
            </div>
          ) : null}
          <p className="flex flex-wrap items-center gap-2 text-[13px] font-semibold text-white/65">{dateLong(today)}<span className="text-[#30A46C]" data-hijri>· {hijriToday()}</span></p>
          <h1 className="no-rule mt-1 text-[clamp(32px,9vw,54px)] font-extrabold leading-[1.2] tracking-tight !text-white">{greeting()}{name ? `، ${name.split(/\s+/)[0]}` : ""}</h1>
          <p className="mt-1.5 text-sm text-white/60">هذا ما يجري في مكتبك اليوم.</p>
          {agent && (
            <div className="mt-6 flex flex-wrap gap-2.5 max-sm:hidden" data-hero-actions>
              {actions.map((a) => (
                <Link key={a.to} to={a.to} className="glass group flex w-[92px] flex-col items-center gap-2 rounded-2xl px-2 py-3 text-center text-xs font-semibold text-white transition hover:-translate-y-0.5 hover:border-[#30A46C]/50">
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-[#30A46C] transition group-hover:bg-[#30A46C] group-hover:text-forest-950"><a.icon className="h-[19px] w-[19px]" /></span>{a.label}
                </Link>
              ))}
              <button type="button" onClick={openPalette} className="glass group flex w-[92px] flex-col items-center gap-2 rounded-2xl px-2 py-3 text-xs font-semibold text-white transition hover:-translate-y-0.5 hover:border-[#30A46C]/50">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-[#30A46C] transition group-hover:bg-[#30A46C] group-hover:text-forest-950"><Search className="h-[19px] w-[19px]" /></span>بحث
              </button>
            </div>
          )}
        </div>
        {staff && <CollectionMeter />}
      </div>
    </section>
  );
}

/** This month in money, as a widget: a ring fills as rent comes in; the rest splits into late and coming. */
function CollectionMeter() {
  const { rows, loading } = useMonthInstallments();
  const today = todayRiyadh();
  if (loading) return <div className="card h-[150px] animate-pulse" aria-hidden="true" />;
  const amt = (i: Installment) => (i.status === "paid" ? i.paidAmount ?? i.amount : i.amount);
  const total = rows.reduce((a, i) => a + amt(i), 0);
  const paid = rows.filter((i) => i.status === "paid");
  const late = rows.filter((i) => ["late", "warned", "execution"].includes(i.status) || (i.status !== "paid" && (i.extendedUntil || i.dueDate) < today));
  const rest = rows.filter((i) => !paid.includes(i) && !late.includes(i));
  const sum = (l: Installment[]) => l.reduce((a, i) => a + amt(i), 0);
  const pct = total ? Math.round((sum(paid) / total) * 100) : 0;
  const latePct = total ? (sum(late) / total) * 100 : 0;
  const parts = [
    { key: "paid", label: "مسدد", n: paid.length, dot: "bg-brand-500" },
    { key: "late", label: "متأخر", n: late.length, dot: "bg-amber-400" },
    { key: "rest", label: "قادم", n: rest.length, dot: "bg-slate-300" },
  ];
  const R = 46, C = 2 * Math.PI * R;
  return (
    <div className="card flex items-center gap-5 !p-5 text-ink-900 sm:!p-6" data-collection-ring>
      <div className="relative h-[116px] w-[116px] shrink-0" role="img" aria-label={`نسبة التحصيل ${pct}%`}>
        <svg viewBox="0 0 116 116" className="h-full w-full -rotate-90">
          <defs><linearGradient id="ring-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#30A46C" /><stop offset="1" stopColor="#1E6F48" /></linearGradient></defs>
          <circle cx="58" cy="58" r={R} fill="none" strokeWidth="12" className="stroke-black/[0.06] dark:stroke-white/10" />
          {latePct > 0 && <circle cx="58" cy="58" r={R} fill="none" stroke="#FBBF24" strokeWidth="12" strokeLinecap="round" strokeDasharray={`${(latePct / 100) * C} ${C}`} strokeDashoffset={-(pct / 100) * C} opacity="0.9" />}
          {pct > 0 && <circle cx="58" cy="58" r={R} fill="none" stroke="url(#ring-g)" strokeWidth="12" strokeLinecap="round" strokeDasharray={`${(pct / 100) * C} ${C}`} className="transition-all duration-700" />}
        </svg>
        <span className="num absolute inset-0 flex items-center justify-center text-[26px] font-extrabold tracking-tight">{pct}%</span>
      </div>
      <div className="min-w-0">
        <div className="text-[13px] font-semibold text-slate-500">تحصيل {MONTHS[Number(today.slice(5, 7)) - 1]}</div>
        <div className="mt-1 text-[26px] font-extrabold leading-none tracking-tight"><Money h={sum(paid)} /></div>
        <div className="mt-1.5 text-xs text-slate-500">من <Money h={total} /> مستحقة هذا الشهر</div>
        <div className="mt-3 flex flex-wrap gap-x-3.5 gap-y-1 text-xs text-slate-500">
          {parts.map((x) => <span key={x.key} className="flex items-center gap-1.5"><span className={`h-2 w-2 rounded-full ${x.dot}`} aria-hidden="true" />{x.label} <span className="num font-semibold text-ink-900">{x.n}</span></span>)}
        </div>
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
  red: "border-red-600 text-red-600 dark:border-red-400 dark:text-red-400",
  amber: "border-amber-500 text-amber-600 dark:text-amber-400",
  sky: "border-sky-600 text-sky-600 dark:text-sky-400",
  brand: "border-brand-600 text-brand-600 dark:text-brand-400",
  gold: "border-[#C9A227] text-[#9A7420] dark:text-[#F1D78C]",
  emerald: "border-emerald-600 text-emerald-600 dark:text-emerald-400",
};

function Row({ to, icon: Icon, tone, title, sub, cta, attr, pulse }: { to: string; icon: LucideIcon; tone: Tone; title: React.ReactNode; sub?: React.ReactNode; cta: string; attr: Record<string, string>; pulse?: boolean }) {
  return (
    <Link to={to} className="group flex items-center gap-3 px-4 py-3.5 transition hover:bg-slate-50/80 dark:hover:bg-white/5" {...attr}>
      <span className={`relative flex h-10 w-9 shrink-0 items-center justify-start border-s-2 ps-2 ${TONE[tone]}`}>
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
        <h2 className="font-bold">يحتاجك الآن</h2>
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
          <Link to="/payments" className="tap flex items-center gap-0.5 text-sm font-semibold text-brand-700">كل الدفعات <ChevronLeft className="h-4 w-4" /></Link>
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
