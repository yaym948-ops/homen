import { addDoc, arrayUnion, collection, deleteDoc, deleteField, doc, getDoc, setDoc, writeBatch, limit, orderBy, updateDoc } from "firebase/firestore";
import { safeHref } from "../../../functions/src/core/safeurl";
import { MapText } from "../components/MapLink";
import { ClientLinkLine, ClientLinkModal, clientActed, type LinkRow } from "../components/ClientLinkPanel";
import { DROP_REASON_LABEL, dropAudience, priceDropMessage, recentDrop, type DropTarget } from "../../../functions/src/core/pricedrop";
import { removeClientLink, useClientLinkAttach, useClientLinks, useSyncClientLinks } from "../lib/clientLink";
import { PHOTO, THUMB, jpegDataUrl } from "../lib/image";
import { Check, Film, Link2, Tags, SearchCheck, ArrowDownUp, Compass, Radar, Smartphone, LayoutGrid, List, Search, Bath, BedDouble, Building, Building2, Home, LandPlot, Ruler, Store, Tent, Warehouse, BarChart3, CheckCircle2, ClipboardPaste, Coins, FileText, Upload, Copy, Download, ExternalLink, ImagePlus, Loader2, MapPin, Pencil, Plus, RefreshCw, Share2, Wand2, Trash2, TrendingDown, TrendingUp, Minus, Users, Phone, Globe, FileSignature, CalendarClock, CalendarPlus, Rotate3d, LayoutTemplate, X as XIcon } from "lucide-react";
import { ListingSign } from "../components/AppIcons";
import { AppBadge, BrandIcon, WaIcon, type Brand } from "../components/BrandIcons";
import { MEDIA_LABEL, MotionCapture, MotionViewer, type MotionMedia } from "../components/Motion";
import { SpecCard, ThemePicker } from "../components/ListingCard";
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { PublicLinkCard, ShareImages, ToContract, publicUrl, resyncIfPublished, syncPublic, unpublish } from "./BrokerPublic";
import { tagged } from "../lib/cardStats";
import { CardsWeek, StatLine, useCardTotals } from "../components/CardStats";
import { UnitNote, VacancySuggestions } from "./BrokerVacancy";
import { LeadListChips, ListActions, ListPicker, ListsBar, useLeadLists } from "./BrokerLists";
import { useUnitKinds } from "./PropertyBulk";
import { cleanKind } from "../../../functions/src/core/bulk";
import { BookViewing, LEAD_STAGE, LeadViewingLine, LostModal, Pipeline, StagePicker, Viewings, nextViewingOf, type ViewingRow } from "./BrokerViewings";
import { BarList } from "../components/charts";
import { PARSED_LABELS, findAds, findRequests, parseAdText, parseLeadText, type FoundAd, type FoundLead, type ParsedAd, type ParsedLead } from "../../../functions/src/core/adparse";
import { listingKey } from "../../../functions/src/core/brokerimport";
import { GRADES, ZONES, gradeOf, zoneOf, zoneOfDistrict } from "../../../functions/src/core/zones";
import { Badge, Empty, ErrorNote, Field, Modal, Money, PageHeader } from "../components/ui";
import {
  COMMISSION_DEFAULTS,
  commissionByBroker,
  commissionPctOf,
  daysSinceContact,
  followUpMessage,
  needsFollowUp,
  FOLLOW_UP_DAYS,
  LISTING_CATEGORIES,
  commissionOf,
  daysOnMarket,
  daysText,
  isReduced,
  isStale,
  staleDaysOf,
  commissionSummary,
  SAUDI_CITIES,
  leadMessage,
  leadWhatsAppUrl,
  matchesLead,
  marketPosition,
  type MarketPosition,
  isOpenLead,
  LEAD_SORTS,
  sortLeads,
  type LeadSort,
  type Viewing,
  parseDistricts,
  type Lead,
  type LeadStatus,
  adText,
  adTitle,
  dealLabel,
  districtTally,
  riyalText,
  GALLERY_MAX,
  shareUrl,
  type AdPlatform,
  isOfficeRequest,
  officeReply,
  requestReply,
  NEW_REQUEST_DAYS,
  isOfficeSlug,
  RESERVED_SLUGS,
  type Listing,
  type ListingDeal,
  type MarketReport,
  cardThemeOf,
  type CardTheme,
  officeLook,
  withoutMapLine,
} from "../../../functions/src/core/broker";
import { call, db, errorText } from "../lib/firebase";
import { deleteMedia, loadMedia, privateMedia, saveMedia } from "../lib/mediaStore";
import { RequestNotifyToggle } from "../components/RequestAlerts";
import { normalizePhone, toHalalas, phoneText } from "../lib/format";
import { useCompanyCollection, type WithId } from "../lib/hooks";
import { useSession } from "../lib/session";
import { useZoneOverrides, Zones } from "./BrokerZones";
import { Market } from "./BrokerMarket";
import { ContactsImport } from "./BrokerContacts";
import { TabHero } from "./BrokerHero";
import { officeUrl } from "./OfficePublic";
import { Templates } from "./BrokerTemplates";
import { InvestFields, investFromDraft } from "../components/InvestFields";
import { ClipStills } from "../components/ClipStills";
import { validInvest } from "../../../functions/src/core/invest";
import { MapIcon } from "../components/MapLink";
import { cleanMapUrl, findMapLink, stripMapLinks } from "../../../functions/src/core/maplink";

const DemandMap = lazy(() => import("./BrokerDemandMap").then((m) => ({ default: m.DemandMap })));
const PriceMap = lazy(() => import("./BrokerPriceMap").then((m) => ({ default: m.PriceMap })));

const TABS = [
  { key: "listings", label: "العروض", icon: ListingSign },
  { key: "leads", label: "العملاء المهتمون", icon: Users },
  { key: "market", label: "عروض السوق", icon: Radar },
  { key: "viewings", label: "المعاينات", icon: CalendarClock },
  { key: "ads", label: "الإعلانات", icon: Share2 },
  { key: "templates", label: "القوالب", icon: LayoutTemplate },
  { key: "prices", label: "تحليل الأسعار", icon: BarChart3 },
  { key: "areas", label: "المناطق الأكثر مبيعاً", icon: MapPin },
  { key: "zones", label: "الأحياء والجهات", icon: Compass },
] as const;
type Tab = (typeof TABS)[number]["key"];

const CATEGORY_ICON: Record<string, typeof Home> = { "شقة": Building, "فيلا": Home, "دور": Home, "دوبلكس": Home, "أرض": LandPlot, "عمارة": Building2, "محل": Store, "مكتب": Building2, "استراحة": Tent, "مستودع": Warehouse };

export function Broker() {
  const [params, setParams] = useSearchParams();
  const tab = (TABS.find((t) => t.key === params.get("tab"))?.key || "listings") as Tab;
  const go = (t: Tab, extra: Record<string, string> = {}) => setParams({ ...(t === "listings" ? {} : { tab: t }), ...extra });
  const { rows: listings, loading } = useCompanyCollection<Listing>("listings", [orderBy("createdAt", "desc")]);
  const { rows: leads, loading: leadsLoading } = useCompanyCollection<LeadDoc>("leads", [orderBy("createdAt", "desc")]);
  const { rows: viewings, loading: viewingsLoading } = useCompanyCollection<Viewing>("viewings", [orderBy("at", "desc"), limit(500)]);
  const { cid: bcid, company: bcompany, profile: bprofile } = useSession();
  const linkStaff = bprofile?.role === "admin" || bprofile?.role === "agent";
  const links = useClientLinks(bcid, linkStaff);
  useSyncClientLinks(bcid, leads, links, bcompany, linkStaff);
  const today = new Date(Date.now() + 3 * 3_600_000).toISOString().slice(0, 10);
  const hero = (() => {
    const now = Date.now();
    const active = listings.filter((l) => l.status === "active");
    const closed = listings.filter((l) => l.status === "closed");
    const day = (t: number) => new Date(t + 3 * 3_600_000).toISOString().slice(0, 10);
    const week = day(now + 7 * 86_400_000);
    const upcoming = viewings.filter((v) => v.status === "scheduled" && day(v.at) >= today);
    switch (tab) {
      // Listings keep their own stats band (counts, value, commissions).
      case "leads": return <TabHero art="leads" icon={Users} eyebrow="العملاء المهتمون" title="" gold="عرضه يجده تلقائياً" text="سجّل الطلب مرة، ويطابقه النظام مع عروضك وعروض السوق، ويذكّرك بمن تأخرت عنه." stats={[{ n: leads.filter((l) => isOpenLead(l.status)).length, label: "يبحثون الآن" }, { n: leads.filter((l) => needsFollowUp(l, now)).length, label: "يحتاج متابعة", tone: "warn" }, { n: leads.filter(isOfficeRequest).length, label: "طلب من الصفحة" }, { n: leads.filter((l) => l.status === "viewing").length, label: "في المعاينة" }]} />;
      case "viewings": return <TabHero art="viewings" icon={CalendarClock} eyebrow="المعاينات" title="" gold="لا موعد يفوتك" text="احجز المعاينة من بطاقة العميل، وسجّل نتيجتها وتابع ما بعدها بضغطة." stats={[{ n: upcoming.filter((v) => day(v.at) === today).length, label: "اليوم" }, { n: upcoming.filter((v) => day(v.at) <= week).length, label: "هذا الأسبوع" }, { n: viewings.filter((v) => v.status === "done").length, label: "تمت" }]} />;
      case "ads": return <TabHero art="ads" icon={Share2} eyebrow="الإعلانات" title="إعلانك جاهز لكل منصة،" gold="بضغطة واحدة" text="واتساب وإنستغرام وX وصورة الإعلان، بالجهة والفئة ورقم الترخيص." stats={[{ n: active.length, label: "عرض جاهز للإعلان" }, { n: active.filter((l) => !l.adLicense).length, label: "بلا رقم ترخيص", tone: "warn" }]} />;
      case "prices": return <TabHero art="prices" icon={BarChart3} eyebrow="تحليل الأسعار" title="" gold="بأرقام السوق" text="مقارنة بالسوق وبصفقاتك المغلقة في نفس الحي، مع المصادر." stats={[{ n: new Set(active.map((l) => l.city)).size, label: "مدن في عروضك" }, { n: closed.length, label: "صفقة للمقارنة" }]} />;
      case "areas": return <TabHero art="areas" icon={MapPin} eyebrow="المناطق" title="" gold="أين الطلب" text="الأحياء الأنشط في صفقاتك، لتعرف أين تركّز عروضك القادمة." stats={[{ n: new Set(closed.map((l) => `${l.city}|${l.district}`)).size, label: "حي أغلقت فيه" }, { n: closed.length, label: "صفقة" }]} />;
      default: return null;
    }
  })();
  return (
    <div>
      <PageHeader title="الوسيط العقاري" subtitle="عروضك، وإعلانات جاهزة للنشر، وتحليل أسعار المناطق" />
      <div className="chips mb-6" data-broker-tabs>
        {TABS.map(({ key, label, icon: Icon }) => {
          const officeNew = key === "leads" ? leads.filter(isOfficeRequest).length : 0;
          const n = key === "listings" ? listings.filter((l) => l.status === "active").length : key === "leads" ? leads.filter((l) => isOpenLead(l.status)).length : key === "viewings" ? viewings.filter((v) => v.status === "scheduled" && new Date(v.at + 3 * 3_600_000).toISOString().slice(0, 10) >= today).length : null;
          return (
            <button key={key} onClick={() => go(key)} className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold transition ${tab === key ? "tab-active" : "bg-black/[0.05] text-slate-600 hover:bg-black/[0.08] hover:text-ink-900 dark:bg-white/10 dark:hover:bg-white/15"}`}>
              <Icon className={`h-4 w-4 ${tab === key ? "text-[#E9C873]" : ""}`} /> {label}
              {n !== null && n > 0 && <span className={`num rounded-full px-1.5 text-[11px] ${tab === key ? "bg-white/20" : "bg-slate-100 text-slate-500"}`}>{n}</span>}
              {key === "leads" && officeNew > 0 && <span className="num relative -ms-0.5 rounded-full bg-rose-500 px-1.5 text-[11px] text-white shadow-sm" title="طلبات جديدة من صفحة المكتب" data-office-new-badge>{officeNew}</span>}
            </button>
          );
        })}
      </div>
      {hero}
      {tab === "listings" && <Listings links={links} onFollow={() => go("leads", { show: "follow" })} listings={listings} leads={leads} loading={loading} startNew={params.get("new") === "1" && !params.get("unit")} autoUnit={params.get("unit") || undefined} initialShow={params.get("show") === "stale" ? "stale" : "active"} onAd={(id) => go("ads", { id })} onLeads={(id) => go("leads", { listing: id })} onCompare={(l) => go("prices", { city: l.city, district: l.district, category: l.category, deal: l.deal })} />}
      {tab === "viewings" && <Viewings viewings={viewings} leads={leads} listings={listings} loading={viewingsLoading} />}
      {tab === "leads" && <Leads leads={leads} links={links} viewings={viewings} listings={listings} loading={leadsLoading} listingId={params.get("listing") || ""} initialShow={params.get("show") === "follow" ? "follow" : params.get("show") === "office" ? "office" : "open"} onAll={() => go("leads")} />}
      {tab === "templates" && <Templates listings={listings} />}
      {tab === "ads" && <Ads listings={listings} pick={params.get("id") || ""} onPick={(id) => go("ads", { id })} />}
      {tab === "prices" && <Prices listings={listings} initial={params.get("city") ? { city: params.get("city")!, district: params.get("district") || "", category: params.get("category") || "شقة", deal: params.get("deal") === "rent" ? "rent" : "sale" } : undefined} />}
      {tab === "areas" && <Areas listings={listings} leads={leads} />}
      {tab === "market" && <Market leads={leads} initialMatched={params.get("matched") === "1"} onListings={() => go("listings")} />}
      {tab === "zones" && <Zones listings={listings} leads={leads} />}
    </div>
  );
}

/* ───────── Overview & commissions ───────── */
/** Halalas as a short riyal figure that fits a tile: 4.1 مليون, 850 ألف. */
function shortRiyals(h: number) {
  const r = Math.round(h / 100);
  const fmt = (v: number) => (v >= 100 ? Math.round(v) : Math.round(v * 10) / 10).toLocaleString("en-US");
  const [n, unit] = r >= 1e6 ? [fmt(r / 1e6), "مليون"] : r >= 1e4 ? [fmt(r / 1e3), "ألف"] : [r.toLocaleString("en-US"), ""];
  return <><span className="num">{n}</span> <span className="text-xs font-semibold text-white/85 sm:text-sm">{unit}<span className={unit ? "max-sm:hidden" : ""}> ر.س</span></span></>;
}
function Commissions({ listings, leads, onFollow, onStale }: { listings: Listing[]; leads: LeadDoc[]; onFollow: () => void; onStale: () => void }) {
  const { user, profile, company } = useSession();
  const admin = profile?.role === "admin";
  const mine = useMemo(() => (admin ? listings : listings.filter((l) => l.createdBy === user?.uid)), [admin, listings, user?.uid]);
  const myLeads = useMemo(() => (admin ? leads : leads.filter((l) => l.createdBy === user?.uid)), [admin, leads, user?.uid]);
  const s = useMemo(() => commissionSummary(mine, Date.now()), [mine]);
  const brokers = useMemo(() => (admin ? commissionByBroker(listings, Date.now()) : []), [admin, listings]);
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...s.byMonth.map(([, v]) => v));
  const monthName = (k: string) => new Date(`${k}-15`).toLocaleDateString("ar-SA-u-ca-gregory-nu-latn", { month: "short" });
  if (mine.length === 0) return null;
  const now = Date.now();
  const staleDays = staleDaysOf(company);
  const active = mine.filter((l) => l.status === "active");
  const stale = active.filter((l) => isStale(l, now, staleDays)).length;
  const follow = myLeads.filter((x) => needsFollowUp(x, now)).length;
  const tiles = [
    { label: "عروض معروضة", value: <span className="num">{active.length}</span>, sub: <><span className="num">{active.filter((l) => l.deal === "sale").length}</span> بيع · <span className="num">{active.filter((l) => l.deal === "rent").length}</span> إيجار</> },
    { label: "قيمة المعروض", value: <span title={`${riyalText(active.reduce((a, l) => a + l.price, 0))} ر.س`}>{shortRiyals(active.reduce((a, l) => a + l.price, 0))}</span>, sub: stale ? <button className="font-semibold text-amber-200 underline-offset-2 hover:underline" onClick={onStale} data-hero-stale><span className="num">{stale}</span> عرض قديم ←</button> : "كل العروض حديثة" },
    { label: "عملاء يبحثون", value: <span className="num">{myLeads.filter((x) => isOpenLead(x.status)).length}</span>, sub: follow ? <button className="font-semibold text-amber-200 underline-offset-2 hover:underline" onClick={onFollow} data-hero-follow><span className="num">{follow}</span> بحاجة متابعة ←</button> : "تواصلت مع الجميع" },
  ];
  return (
    <>
      <section className="relative mb-6 overflow-hidden rounded-3xl bg-ink-950 p-5 text-white sm:p-7" data-hero data-commissions>
        <div className="relative grid gap-6 lg:grid-cols-[1.25fr_1fr] lg:items-center">
          <div>
            <div className="grid grid-cols-3 gap-2.5 sm:gap-3" data-broker-tiles>
              {tiles.map((t) => (
                <div key={t.label} className="min-w-0 rounded-2xl bg-white/10 p-3 ring-1 ring-white/15 backdrop-blur sm:p-4">
                  <div className="truncate text-[11px] font-medium text-white/75 sm:text-xs">{t.label}</div>
                  <div className="mt-1 truncate text-lg font-bold sm:text-2xl">{t.value}</div>
                  <div className="mt-0.5 truncate text-[11px] text-white/70 sm:text-xs">{t.sub}</div>
                </div>
              ))}
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
              <span className="flex items-center gap-1.5 font-bold"><Coins className="h-4 w-4" aria-hidden="true" /> {admin ? "عمولات الوسطاء" : "عمولاتك"}</span>
              {[["هذا الشهر", s.month], ["هذه السنة", s.year], ["متوقعة", s.pipeline]].map(([label, v]) => (
                <span key={label as string} className="whitespace-nowrap"><span className="text-white/70">{label}:</span> <span className="font-bold"><Money h={v as number} /></span></span>
              ))}
            </div>
          </div>
          <div className="rounded-2xl bg-white/10 p-4 ring-1 ring-white/15">
            <div className="mb-2 flex items-center justify-between text-xs text-white/75">
              <span>العمولة آخر ستة أشهر</span>
              <span className="num font-semibold text-white">{hover !== null ? `${monthName(s.byMonth[hover][0])}: ${riyalText(s.byMonth[hover][1])} ر.س` : ""}</span>
            </div>
            <div className="flex h-20 items-end gap-2 sm:h-24" role="img" aria-label="العمولة آخر ستة أشهر">
              {s.byMonth.map(([k, v], i) => (
                <div key={k} className="flex flex-1 cursor-default flex-col items-center gap-1" onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} title={`${monthName(k)}: ${riyalText(v)} ريال`}>
                  <div className={`w-full max-w-[32px] rounded-t-md transition ${hover === i ? "bg-white" : "bg-white/70"}`} style={{ height: `${Math.max(v ? 6 : 3, (v / max) * 72)}px`, opacity: v ? 1 : 0.3 }} />
                  <span className="text-[11px] text-white/70">{monthName(k)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
      {admin && brokers.length > 1 && (
        <section className="card mb-6 p-0" data-brokers>
          <h2 className="flex items-center gap-2 px-5 pt-5 font-bold"><Users className="h-4 w-4 text-brand-600" aria-hidden="true" /> العمولة لكل وسيط</h2>
          <div className="mt-3 overflow-x-auto">
            <table className="stack w-full">
              <thead><tr><th className="th">الوسيط</th><th className="th">صفقات السنة</th><th className="th">هذا الشهر</th><th className="th">هذه السنة</th><th className="th">متوقعة</th></tr></thead>
              <tbody>
                {brokers.map((x) => (
                  <tr key={x.uid} className="border-t border-slate-100">
                    <td data-label="الوسيط" className="td font-semibold">{x.name || "—"}{x.uid === user?.uid && <span className="text-xs font-normal text-slate-400"> (أنت)</span>}</td>
                    <td data-label="صفقات السنة" className="td"><span className="num">{x.deals}</span></td>
                    <td data-label="هذا الشهر" className="td"><Money h={x.month} /></td>
                    <td data-label="هذه السنة" className="td font-semibold"><Money h={x.year} /></td>
                    <td data-label="متوقعة" className="td text-slate-500"><Money h={x.pipeline} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      <p className="-mt-3 mb-6 text-xs text-slate-400">العمولة من سعر الإغلاق ونسبة السعي لكل عرض (افتراضياً 2.5% للبيع و5% من الإيجار السنوي).</p>
    </>
  );
}

/* ───────── Listings ───────── */
type ListingSort = "new" | "oldest" | "priceHigh" | "priceLow";

function Listings({ listings, leads, links, loading, startNew, autoUnit, initialShow, onAd, onLeads, onFollow, onCompare }: { links: Record<string, LinkRow>; onCompare: (l: Listing) => void; autoUnit?: string; onFollow: () => void; listings: WithId<Listing>[]; leads: WithId<LeadDoc>[]; loading: boolean; startNew: boolean; initialShow: "active" | "stale"; onAd: (id: string) => void; onLeads: (id: string) => void }) {
  const ov = useZoneOverrides();
  const { cid } = useSession();
  const [edit, setEdit] = useState<WithId<Listing> | "new" | null>(startNew ? "new" : null);
  const [closing, setClosing] = useState<WithId<Listing> | null>(null);
  const [contracting, setContracting] = useState<WithId<Listing> | null>(null);
  const [fromText, setFromText] = useState(false);
  const [prefill, setPrefill] = useState<Partial<ListingFormState> | undefined>(undefined);
  /** The form was filled from a pasted ad: offer to publish its card straight away. */
  const [fromAd, setFromAd] = useState(false);
  const [ready, setReady] = useState<string | null>(null);
  /** Clients a just-published listing suits are shown once its card dialog closes. */
  const readyId = useRef<string | null>(null);
  const [afterReady, setAfterReady] = useState<string | null>(null);
  const [show, setShow] = useState<"active" | "stale" | "closed">(initialShow);
  const [reducing, setReducing] = useState<WithId<Listing> | null>(null);
  const { company } = useSession();
  const { rows: reports } = useCompanyCollection<MarketReport>("marketReports", [orderBy("askedAt", "desc"), limit(200)]);
  const closedAll = useMemo(() => listings.filter((l) => l.status === "closed"), [listings]);
  const market = useMemo(() => {
    const t = Date.now();
    return new Map(listings.filter((l) => l.status === "active").map((l) => [l.id, marketPosition(l, reports, closedAll, t)]));
  }, [listings, reports, closedAll]);
  const staleDays = staleDaysOf(company);
  const totals = useCardTotals(cid);
  const now = Date.now();
  const inTab = (l: Listing, t: typeof show) => (t === "stale" ? isStale(l, now, staleDays) : l.status === t);
  const staleCount = listings.filter((l) => isStale(l, now, staleDays)).length;
  const [q, setQ] = useState("");
  const [deal, setDeal] = useState<"all" | ListingDeal>("all");
  const [city, setCity] = useState("");
  const [zone, setZone] = useState("");
  const [grade, setGrade] = useState("");
  const term = q.trim();
  const cities = useMemo(() => [...new Set(listings.map((l) => l.city).filter(Boolean))].sort((a, b) => a.localeCompare(b, "ar")), [listings]);
  const filtered = !!(city || zone || grade);
  const [sort, setSort] = useState<ListingSort>("new");
  const [view, setViewState] = useState<"cards" | "list">(() => { try { return localStorage.getItem("homen.listingView") === "list" ? "list" : "cards"; } catch { return "cards"; } });
  const setView = (v: "cards" | "list") => { setViewState(v); try { localStorage.setItem("homen.listingView", v); } catch { /* private mode */ } };
  const shownPrice = (l: Listing) => (l.status === "closed" ? l.closedPrice ?? l.price : l.price);
  const rows = listings
    .filter((l) => inTab(l, show) && (deal === "all" || l.deal === deal) && (!city || l.city === city) && (!zone || zoneOf(l, ov) === zone) && (!grade || gradeOf(l, ov) === grade) && (!term || `${l.category} ${l.district} ${l.city} ${l.features ?? ""} ${l.adLicense ?? ""}`.includes(term)))
    .sort((a, b) => (sort === "priceHigh" ? shownPrice(b) - shownPrice(a) : sort === "priceLow" ? shownPrice(a) - shownPrice(b) : sort === "oldest" ? a.createdAt - b.createdAt : b.createdAt - a.createdAt));
  async function remove(l: WithId<Listing>) {
    if (!confirm(`حذف العرض «${adTitle(l)}»؟`)) return;
    if (l.published) await unpublish(cid!, l.id).catch(() => null);
    await deleteDoc(doc(db, "companies", cid!, "listings", l.id));
    if (l.thumb) await deleteDoc(doc(db, "companies", cid!, "listingPhotos", l.id)).catch(() => null);
    for (const g of l.gallery || []) await deleteDoc(doc(db, "companies", cid!, "listingPhotos", g)).catch(() => null);
    if (l.media) await deleteMedia(privateMedia(db, cid!, l.id));
  }
  return (
    <>
      <Commissions listings={listings} leads={leads} onFollow={onFollow} onStale={() => setShow("stale")} />
      <NewRequests listings={listings} leads={leads} />
      <PriceDrops listings={listings} leads={leads} links={links} />
      <NewMatches listings={listings} leads={leads} />
      <OfficeLink listings={listings} />
      {cid && <CardsWeek cid={cid} listings={listings} totals={totals} />}
      <VacancySuggestions listings={listings} autoUnit={autoUnit} onList={(p) => { setPrefill(p); setEdit("new"); }} />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex rounded-xl bg-white p-1 text-sm font-semibold ring-1 ring-slate-200">
          {(["active", "stale", "closed"] as const).filter((s) => s !== "stale" || staleCount > 0 || show === "stale").map((s) => (
            <button key={s} data-tab={s} onClick={() => setShow(s)} className={`rounded-lg px-3 py-1.5 transition ${show === s ? "bg-ink-900 text-white" : s === "stale" ? "text-amber-700 hover:text-ink-900" : "text-slate-500 hover:text-ink-900"}`}>
              {s === "active" ? "معروضة" : s === "stale" ? "قديمة" : "مُباعة / مؤجرة"} <span className="num">({listings.filter((l) => inTab(l, s)).length})</span>
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="btn-ghost" onClick={() => setFromText(true)}><FileText className="h-4 w-4" /> من نص إعلان</button>
          <button className="btn-primary" onClick={() => { setPrefill(undefined); setEdit("new"); }}><Plus className="h-4 w-4" /> عرض جديد</button>
        </div>
      </div>
      {listings.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <div className="relative min-w-[14rem] flex-1">
            <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input className="input ps-9" type="search" placeholder="بحث بالحي أو المدينة أو النوع" value={q} onChange={(e) => setQ(e.target.value)} data-listing-search />
          </div>
          <div className="flex rounded-xl bg-white p-1 text-sm font-semibold ring-1 ring-slate-200" data-deal-filter>
            {([["all", "الكل"], ["sale", "بيع"], ["rent", "إيجار"]] as const).map(([k, label]) => (
              <button key={k} data-deal={k} onClick={() => setDeal(k)} className={`rounded-lg px-3 py-1.5 transition ${deal === k ? "bg-ink-900 text-white" : "text-slate-500 hover:text-ink-900"}`}>{label}</button>
            ))}
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-500">
            <ArrowDownUp className="h-4 w-4" aria-hidden="true" />
            <select className="input w-auto py-2 text-sm" value={sort} onChange={(e) => setSort(e.target.value as ListingSort)} aria-label="ترتيب العروض" data-listing-sort>
              <option value="new">الأحدث إضافة</option>
              <option value="oldest">الأقدم عرضاً</option>
              <option value="priceHigh">الأعلى سعراً</option>
              <option value="priceLow">الأقل سعراً</option>
            </select>
          </label>
          <div className="flex rounded-xl bg-white p-1 ring-1 ring-slate-200" role="group" aria-label="طريقة العرض" data-view-toggle>
            {([["cards", LayoutGrid, "بطاقات"], ["list", List, "قائمة"]] as const).map(([k, Icon, label]) => (
              <button key={k} data-view={k} onClick={() => setView(k)} aria-pressed={view === k} title={label} aria-label={label} className={`rounded-lg p-1.5 transition ${view === k ? "bg-ink-900 text-white" : "text-slate-500 hover:text-ink-900"}`}><Icon className="h-4 w-4" /></button>
            ))}
          </div>
        </div>
      )}
      {listings.length > 0 && (
        <div className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl bg-white/70 p-2.5 ring-1 ring-slate-200/70" data-sort-filters>
          {cities.length > 1 && (
            <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
              <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
              <select className="input w-auto py-1.5 text-sm" value={city} onChange={(e) => setCity(e.target.value)} aria-label="المدينة" data-city-filter>
                <option value="">كل المدن</option>
                {cities.map((c) => <option key={c} value={c}>{c} ({listings.filter((l) => inTab(l, show) && l.city === c).length})</option>)}
              </select>
            </label>
          )}
          <div className="chips items-center" role="group" aria-label="الجهة" data-zone-filter>
            <span className="text-xs font-semibold text-slate-500">الجهة</span>
            {["", ...ZONES].map((z) => {
              const n = z ? listings.filter((l) => inTab(l, show) && (!city || l.city === city) && zoneOf(l, ov) === z).length : 0;
              if (z && !n && zone !== z) return null;
              return <button key={z || "all"} data-zone={z || "all"} aria-pressed={zone === z} onClick={() => setZone(z)} className={`rounded px-3 py-1 text-xs font-semibold ring-1 transition ${zone === z ? "bg-ink-900 text-white ring-ink-900" : "bg-white text-slate-600 ring-slate-200 hover:ring-slate-300"}`}>{z || "الكل"}{z && <span className="num ms-1 opacity-60">{n}</span>}</button>;
            })}
          </div>
          <div className="chips items-center" role="group" aria-label="الفئة" data-grade-filter>
            <span className="text-xs font-semibold text-slate-500">الفئة</span>
            {["", ...GRADES].map((g) => {
              const n = g ? listings.filter((l) => inTab(l, show) && (!city || l.city === city) && gradeOf(l, ov) === g).length : 0;
              if (g && !n && grade !== g) return null;
              return <button key={g || "all"} data-grade={g || "all"} aria-pressed={grade === g} onClick={() => setGrade(g)} className={`rounded px-3 py-1 text-xs font-semibold ring-1 transition ${grade === g ? "bg-saudi-500 text-white ring-saudi-500" : "bg-white text-slate-600 ring-slate-200 hover:ring-slate-300"}`}>{g ? `فئة ${g}` : "الكل"}{g && <span className="num ms-1 opacity-60">{n}</span>}</button>;
            })}
          </div>
          {filtered && <button className="ms-auto text-xs font-semibold text-brand-700 hover:underline" onClick={() => { setCity(""); setZone(""); setGrade(""); }} data-clear-filters>مسح الفرز</button>}
        </div>
      )}
      {!loading && rows.length === 0 && (term || deal !== "all" || filtered) ? (
        <Empty>{term ? `لا عرض يطابق «${term}» هنا.` : filtered ? "لا عروض بهذا الفرز هنا." : `لا عروض ${deal === "sale" ? "بيع" : "إيجار"} هنا.`}</Empty>
      ) : !loading && rows.length === 0 ? (
        <Empty>{show === "stale" ? `لا عروض قديمة. كل عروض البيع أحدث من ${staleDays.sale} يوماً وعروض الإيجار أحدث من ${staleDays.rent} يوماً.` : show === "active" ? "لا عروض بعد. أضف عرضك الأول لتجهّز إعلانه بضغطة." : "لا صفقات مغلقة بعد. عند البيع أو التأجير اضغط «تمت الصفقة» ليدخل العرض في تحليل المناطق."}</Empty>
      ) : (
        view === "list" ? (
        <div className="card overflow-hidden p-0" data-listing-list>
          <table className="stack w-full text-sm">
            <thead><tr><th className="th">العرض</th><th className="th">السعر</th><th className="th">العمولة</th><th className="th">مدة العرض</th><th className="th">العملاء</th><th className="th" /></tr></thead>
            <tbody>
              {rows.map((l) => {
                const Icon = CATEGORY_ICON[l.category] ?? Building;
                const n = daysOnMarket(l, now);
                const stale = isStale(l, now, staleDays);
                const matches = leads.filter((x) => matchesLead(l, x, ov)).length;
                return (
                  <tr key={l.id} className="border-t border-slate-100 align-middle hover:bg-slate-50/70" data-listing-row>
                    <td className="td">
                      <div className="flex items-center gap-3">
                        {l.thumb ? <img src={l.thumb} alt="" className={`h-10 w-10 shrink-0 rounded-xl object-cover ${l.status === "closed" ? "grayscale" : ""}`} /> : <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white ${l.status === "closed" ? "bg-slate-500" : l.deal === "sale" ? "bg-ink-950" : "bg-saudi-500"}`}><Icon className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" /></span>}
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5 font-bold">{l.category} في {l.district}
                            <span className={`rounded px-2 py-0.5 text-[11px] font-semibold ${l.status === "closed" ? "bg-slate-100 text-slate-500" : l.deal === "sale" ? "bg-brand-50 text-brand-700" : "bg-saudi-50 text-saudi-700"}`}>{l.status === "closed" ? (l.deal === "sale" ? "مُباع" : "مؤجَّر") : dealLabel(l.deal)}</span>
                            {l.status === "active" && isReduced(l) && <span className="rounded bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-700">مخفّض</span>}
                            {l.media && <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600" data-has-media={l.media}><Rotate3d className="h-3 w-3" />{l.media === "spin" ? "⁦360°⁩" : "متحركة"}</span>}
                            <PlaceTags l={l} />
                          </div>
                          <div className="text-xs text-slate-500">{l.city}{l.areaSqm ? <> · <span className="num">{l.areaSqm}</span> م²</> : null}{l.rooms ? <> · <span className="num">{l.rooms}</span> غرف</> : null}</div>
                          {l.published && <StatLine t={totals.get(l.id)} className="mt-0.5" />}
                          {l.status === "active" && market.get(l.id) && <div className="mt-1"><MarketBadge p={market.get(l.id)!} onReduce={() => setReducing(l)} /></div>}
                        </div>
                      </div>
                    </td>
                    <td className="td whitespace-nowrap font-bold" data-label="السعر"><Money h={shownPrice(l)} />{l.deal === "rent" && <span className="text-xs font-normal text-slate-400"> / سنوياً</span>}</td>
                    <td className="td whitespace-nowrap text-saudi-700" data-label="العمولة"><Money h={commissionOf(l)} /></td>
                    <td className={`td whitespace-nowrap ${stale ? "font-semibold text-amber-700" : "text-slate-500"}`} data-label="مدة العرض">{l.status === "closed" ? "مغلق" : n === 0 ? "اليوم" : daysText(n)}{stale && " · قديم"}</td>
                    <td className="td" data-label="العملاء">{matches > 0 ? <button className="rounded bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800 ring-1 ring-amber-200 hover:bg-amber-100" onClick={() => onLeads(l.id)}><span className="num">{matches}</span> مناسب</button> : <span className="text-slate-300">—</span>}</td>
                    <td className="td">
                      <div className="flex items-center justify-end gap-1 max-sm:justify-start">
                        <button className="btn-brand px-2.5 py-1.5 text-xs" onClick={() => onAd(l.id)}><ListingSign className="h-3.5 w-3.5" /> الإعلان</button>
                        {l.status === "active" ? (
                          <button className="btn-ghost px-2.5 py-1.5 text-xs" onClick={() => setClosing(l)}><CheckCircle2 className="h-3.5 w-3.5" /> تمت الصفقة</button>
                        ) : (
                          <button className="btn-ghost px-2.5 py-1.5 text-xs" onClick={() => updateDoc(doc(db, "companies", cid!, "listings", l.id), { status: "active" })}>إعادة للعرض</button>
                        )}
                        {l.status === "closed" && l.deal === "rent" && (l.contractId ? <Link className="btn-ghost px-2.5 py-1.5 text-xs text-saudi-700" to={`/contracts/${l.contractId}`}><FileSignature className="h-3.5 w-3.5" /> العقد</Link> : <button className="btn-ghost px-2.5 py-1.5 text-xs text-brand-700" onClick={() => setContracting(l)} data-to-contract-btn><FileSignature className="h-3.5 w-3.5" /> عقد إدارة</button>)}
                        <button className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-ink-900" onClick={() => setEdit(l)} aria-label="تعديل"><Pencil className="h-4 w-4" /></button>
                        <button className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600" onClick={() => remove(l)} aria-label="حذف"><Trash2 className="h-4 w-4" /></button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {rows.map((l) => (
            <article key={l.id} className="card card-hover group flex flex-col overflow-hidden p-0" data-listing>
              {(() => { const Icon = CATEGORY_ICON[l.category] ?? Building; return (
              <div className={`relative overflow-hidden ${l.thumb ? "h-40" : "h-24"} ${l.status === "closed" ? "bg-slate-500" : l.deal === "sale" ? "bg-ink-950" : "bg-saudi-500"}`} data-cover>
                {l.thumb ? (
                  <>
                    <img src={l.thumb} alt="" className={`absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-105 ${l.status === "closed" ? "grayscale" : ""}`} data-thumb />
                    <div className="absolute inset-0 bg-gradient-to-b from-black/35 via-transparent to-black/25" aria-hidden="true" />
                  </>
                ) : (
                  <>
                    <Icon className="absolute -bottom-4 end-4 h-24 w-24 text-white/15 transition duration-300 group-hover:scale-105" strokeWidth={1.3} aria-hidden="true" />
                  </>
                )}
                <div className="relative flex items-start justify-between gap-2 p-4">
                  <span className="flex flex-wrap gap-1">
                    <span className="rounded bg-white/95 px-2.5 py-1 text-xs font-bold text-[#0A1F1F] shadow-sm">{l.status === "closed" ? (l.deal === "sale" ? "مُباع" : "مؤجَّر") : dealLabel(l.deal)}</span>
                    {l.published && <span className="inline-flex items-center gap-1 rounded bg-black/40 px-2 py-1 text-[11px] font-semibold text-white backdrop-blur" data-published><Globe className="h-3 w-3" />منشورة</span>}
                    {(l.gallery?.length ?? 0) > 0 && <span className="num rounded bg-black/40 px-2 py-1 text-[11px] font-semibold text-white backdrop-blur">{(l.gallery?.length ?? 0) + 1} صور</span>}
                    {l.media && <span className="inline-flex items-center gap-1 rounded bg-black/40 px-2 py-1 text-[11px] font-semibold text-white backdrop-blur" data-has-media={l.media}><Rotate3d className="h-3 w-3" />{l.media === "spin" ? "⁦360°⁩" : "متحركة"}</span>}
                  </span>
                  <span className="flex gap-1">
                    <button className="rounded-lg bg-white/15 p-1.5 text-white backdrop-blur transition hover:bg-white/30" onClick={() => setEdit(l)} aria-label="تعديل"><Pencil className="h-4 w-4" /></button>
                    <button className="rounded-lg bg-white/15 p-1.5 text-white backdrop-blur transition hover:bg-red-500/80" onClick={() => remove(l)} aria-label="حذف"><Trash2 className="h-4 w-4" /></button>
                  </span>
                </div>
                {l.status === "active" && isReduced(l) && <span className="absolute bottom-3 start-4 rounded bg-red-600 px-2.5 py-0.5 text-[11px] font-bold text-white shadow">سعر مخفّض</span>}
              </div>
              ); })()}
              <div className="flex flex-1 flex-col p-5">
              <h3 className="font-bold">{l.category} في {l.district}</h3>
              <p className="flex flex-wrap items-center gap-1 text-sm text-slate-500"><MapPin className="h-3.5 w-3.5" /> {l.city}<PlaceTags l={l} />{l.mapUrl && <MapIcon url={l.mapUrl} label="الموقع" />}</p>
              {l.published && <StatLine t={totals.get(l.id)} className="mt-1" />}
              <div className="mt-3 text-2xl font-bold tracking-tight"><Money h={l.status === "closed" ? l.closedPrice ?? l.price : l.price} />{l.deal === "rent" && <span className="text-sm font-normal text-slate-400"> / سنوياً</span>}</div>
              {l.status === "active" && (market.get(l.id) ? <div className="mt-1.5"><MarketBadge p={market.get(l.id)!} onReduce={() => setReducing(l)} /></div> : <span className="mt-1 flex flex-wrap items-center gap-x-3 text-xs font-semibold"><button className="text-brand-700 hover:underline" onClick={() => onCompare(l)} data-compare>قارن بسعر السوق ←</button><button className="inline-flex items-center gap-1 text-red-700 hover:underline" onClick={() => setReducing(l)} data-reduce-price><TrendingDown className="h-3.5 w-3.5" /> خفّض السعر</button></span>)}
              {l.status === "active" && isReduced(l) && <div className="text-xs font-semibold text-red-700" data-reduced><TrendingDown className="inline h-3.5 w-3.5" /> سعر مخفّض، كان <span className="line-through"><Money h={l.previousPrice!} /></span></div>}
              <div className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-saudi-700" data-commission>
                <Coins className="h-3.5 w-3.5" /> {l.status === "closed" ? "العمولة" : "العمولة المتوقعة"}: <Money h={commissionOf(l)} /> <span className="num font-normal text-slate-400">({commissionPctOf(l)}%)</span>
              </div>
              {(() => {
                const n = daysOnMarket(l, now);
                if (l.status === "closed") return l.closedAt ? <div className="mt-1 text-xs text-slate-500" data-dom>أُغلق بعد {n === 0 ? "أقل من يوم" : daysText(n)} من عرضه</div> : null;
                return isStale(l, now, staleDays) ? (
                  <div className="mt-2 flex items-center justify-between gap-2 rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800 ring-1 ring-amber-200" data-dom data-stale>
                    <span>معروض منذ {daysText(n)} · خفّض السعر أو أغلق العرض إن لم يعد متاحاً</span>
                    <button className="shrink-0 rounded-md bg-white px-2 py-1 text-amber-800 ring-1 ring-amber-300 hover:bg-amber-100" onClick={() => setReducing(l)} data-reduce>تخفيض السعر</button>
                  </div>
                ) : <div className="mt-1 text-xs text-slate-500" data-dom>{n === 0 ? "أُضيف اليوم" : `معروض منذ ${daysText(n)}`}</div>;
              })()}
              {(l.areaSqm || l.rooms || l.baths) && (
                <div className="mt-3 flex flex-wrap gap-1.5 text-xs text-slate-600" data-specs>
                  {l.areaSqm ? <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1"><Ruler className="h-3.5 w-3.5 text-slate-400" /><span className="num">{l.areaSqm}</span> م²</span> : null}
                  {l.rooms ? <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1"><BedDouble className="h-3.5 w-3.5 text-slate-400" /><span className="num">{l.rooms}</span> غرف</span> : null}
                  {l.baths ? <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1"><Bath className="h-3.5 w-3.5 text-slate-400" /><span className="num">{l.baths}</span> دورات مياه</span> : null}
                </div>
              )}
              {(() => { const n = leads.filter((x) => matchesLead(l, x, ov)).length; return n > 0 && (
                <button className="mt-3 inline-flex w-fit items-center gap-1.5 rounded bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800 ring-1 ring-amber-200 hover:bg-amber-100" onClick={() => onLeads(l.id)}>
                  <Users className="h-3.5 w-3.5" /> <span className="num">{n}</span> {n === 1 ? "عميل يناسبه هذا العرض" : "عملاء يناسبهم هذا العرض"}
                </button>
              ); })()}
              <div className="mt-auto flex flex-wrap gap-2 border-t border-slate-100 pt-4 [&>*]:flex-1">
                <button className="btn-brand px-3 py-2" onClick={() => onAd(l.id)}><ListingSign className="h-4 w-4" /> الإعلان</button>
                {l.status === "active" ? (
                  <button className="btn-ghost px-3 py-2" onClick={() => setClosing(l)}><CheckCircle2 className="h-4 w-4" /> تمت الصفقة</button>
                ) : (
                  <button className="btn-ghost px-3 py-2" onClick={() => updateDoc(doc(db, "companies", cid!, "listings", l.id), { status: "active" })}>إعادة للعرض</button>
                )}
                {l.status === "closed" && l.deal === "rent" && (l.contractId ? <Link className="btn-ghost px-3 py-2 text-saudi-700" to={`/contracts/${l.contractId}`}><FileSignature className="h-4 w-4" /> عقد الإدارة</Link> : <button className="btn-saudi px-3 py-2" onClick={() => setContracting(l)} data-to-contract-btn><FileSignature className="h-4 w-4" /> إنشاء عقد إدارة</button>)}
              </div>
              </div>
            </article>
          ))}
        </div>
        )
      )}
      {edit && <ListingForm listing={edit === "new" ? null : edit} prefill={edit === "new" ? prefill : undefined} publishDefault={edit === "new" && fromAd} onPublished={(id) => { readyId.current = id; setReady(id); }} onSaved={(id, l) => { if (!leads.some((x) => matchesLead(l, x, ov))) return; if (readyId.current === id) setAfterReady(id); else onLeads(id); }} onClose={() => { setEdit(null); setPrefill(undefined); setFromAd(false); }} />}
      {ready && <CardReady id={ready} onClose={() => { setReady(null); readyId.current = null; if (afterReady) { setAfterReady(null); onLeads(afterReady); } }} />}
      {fromText && <AdTextImport listings={listings} onAdded={(added) => { const ids = added.filter(([, l]) => leads.some((x) => matchesLead(l, x, ov))).map(([id]) => id); if (ids.length) onLeads(ids.join(",")); }} onClose={() => setFromText(false)} onUse={(p) => { setFromText(false); setPrefill(p); setFromAd(true); setEdit("new"); }} />}
      {closing && <CloseDeal listing={closing} onClose={() => setClosing(null)} onContract={(l) => { setClosing(null); setContracting(l); }} />}
      {contracting && <ToContract listing={contracting} leads={leads} onClose={() => setContracting(null)} />}
      {reducing && <ReducePrice leads={leads} links={links} market={market.get(reducing.id) ?? null} listing={reducing} onClose={() => setReducing(null)} onDone={() => { const id = reducing.id; setReducing(null); onAd(id); }} />}
    </>
  );
}

const emptyForm = { deal: "sale" as ListingDeal, category: "شقة", city: "الرياض", district: "", price: "", areaSqm: "", rooms: "", baths: "", features: "", mapUrl: "", contactPhone: "", adLicense: "", commissionPct: "", unitId: "", unitLabel: "", zone: "", grade: "", cardTheme: "classic" as CardTheme, invIncome: "", invExpenses: "", invOcc: "", invUnits: "" };

/** New client requests (from the office page or added by the team) that fit listings already on the office page:
 *  each one tap from a WhatsApp reply with up to three of them and their links. */
function NewRequests({ listings, leads }: { listings: WithId<Listing>[]; leads: WithId<LeadDoc>[] }) {
  const ov = useZoneOverrides();
  const { cid, company } = useSession();
  const page = useClientLinkAttach();
  const since = Date.now() - NEW_REQUEST_DAYS * 86_400_000;
  const onPage = listings.filter((l) => l.status === "active" && l.published);
  const rows = leads
    .filter((x) => isOpenLead(x.status) && x.createdAt >= since)
    .map((lead) => ({ lead, fits: onPage.filter((l) => matchesLead(l, lead, ov) && !lead.sentListings?.includes(l.id)) }))
    .filter((r) => r.fits.length)
    .sort((a, b) => Number(isOfficeRequest(b.lead)) - Number(isOfficeRequest(a.lead)) || b.lead.createdAt - a.lead.createdAt);
  if (!rows.length || !cid) return null;
  const send = (lead: WithId<LeadDoc>, picks: WithId<Listing>[]) =>
    updateDoc(doc(db, "companies", cid, "leads", lead.id), { sentListings: arrayUnion(...picks.map((l) => l.id)), contactedAt: Date.now(), ...(lead.status === "new" ? { status: "contacted" } : {}) }).catch(() => undefined);
  return (
    <section className="card relative mb-4 overflow-hidden p-0" data-new-requests>
      <span className="absolute inset-y-0 start-0 w-1 bg-rose-400" aria-hidden="true" />
      <div className="flex items-center gap-3 p-4">
        <span className="relative flex h-10 w-10 items-center justify-center rounded-md text-rose-600 ring-1 ring-inset ring-slate-200 dark:ring-white/15"><SearchCheck className="h-5 w-5" /><span className="absolute -end-1 -top-1 h-3 w-3 animate-ping rounded-full bg-rose-400" /><span className="absolute -end-1 -top-1 h-3 w-3 rounded-full bg-rose-500" /></span>
        <span>
          <span className="block font-bold">طلبات تطابق عروض صفحتك</span>
          <span className="block text-xs text-slate-500"><span className="num">{rows.length}</span> {rows.length === 1 ? "عميل يبحث عن عقار متاح عندك" : "عملاء يبحثون عن عقارات متاحة عندك"}، أرسل لهم العروض بضغطة</span>
        </span>
      </div>
      <ul className="divide-y divide-slate-100 border-t border-slate-100 dark:divide-white/10 dark:border-white/10">
        {rows.map(({ lead, fits }) => {
          const picks = fits.slice(0, 3);
          const text = page.attach(lead, requestReply(lead, picks.map((l) => ({ l, link: publicUrl(cid, l.id) })), company?.displayName || company?.name));
          return (
            <li key={lead.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3" data-new-request={lead.id}>
              <span className="min-w-0 flex-1 text-sm">
                <span className="font-semibold">{lead.name}</span>
                {lead.source === "office" && <span className="ms-1.5 rounded bg-[#F1D78C]/60 px-1.5 py-0.5 text-[11px] font-semibold text-ink-900">من صفحة المكتب</span>}
                <span className="text-slate-500"> · يبحث عن {lead.categories.length ? lead.categories.join(" أو ") : "عقار"} {dealLabel(lead.deal)} في {lead.city}</span>
                <span className="mt-1 flex flex-wrap gap-1.5" data-request-fits>
                  {fits.slice(0, 4).map((l) => <span key={l.id} className="rounded bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600 dark:bg-white/10 dark:text-slate-300">{l.category} في {l.district} · <Money h={l.price} /></span>)}
                  {fits.length > 4 && <span className="num self-center text-[11px] text-slate-400">+{fits.length - 4}</span>}
                </span>
              </span>
              <a href={leadWhatsAppUrl(lead.phone, text)} target="_blank" rel="noreferrer" onClick={() => { page.ensure(lead); void send(lead, picks); }} data-send-request
                className="inline-flex items-center gap-1.5 rounded bg-saudi-500 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-saudi-600">
                <WaIcon className="h-3.5 w-3.5" /> أرسل {picks.length === 1 ? "العرض" : <><span className="num">{picks.length}</span> عروض</>}
              </a>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** The message for one client about a cut: the client's page or the listing's page, else the full ad. */
function useDropMessage() {
  const ov = useZoneOverrides();
  const { cid, company } = useSession();
  const page = useClientLinkAttach();
  const name = company?.displayName || company?.name;
  return (l: WithId<Listing>, lead: WithId<LeadDoc>) => {
    const head = priceDropMessage(l, lead, l.published && cid ? tagged(publicUrl(cid, l.id), "wa") : undefined, l.published ? name : undefined);
    return page.attach(lead, l.published ? head : `${head}\n\n${adText(l, "whatsapp", name, ov)}`);
  };
}

/** Records that the client was told about this cut (and sent the listing), so they are not asked again. */
function toldDrop(cid: string, lead: WithId<LeadDoc>, l: WithId<Listing>) {
  return updateDoc(doc(db, "companies", cid, "leads", lead.id), {
    [`priceTold.${l.id}`]: l.repricedAt ?? Date.now(), sentListings: arrayUnion(l.id), contactedAt: Date.now(), ...(lead.status === "new" ? { status: "contacted" } : {}),
  }).catch(() => undefined);
}

/** One button per client: their first name, why they care, and WhatsApp with the «نزل السعر» message. */
function DropButtons({ l, who, done, onSend }: { l: WithId<Listing>; who: DropTarget<WithId<LeadDoc>>[]; done?: Set<string>; onSend?: (id: string) => void }) {
  const { cid } = useSession();
  const page = useClientLinkAttach();
  const message = useDropMessage();
  return (
    <span className="flex flex-wrap gap-1.5" data-drop-buttons>
      {who.map(({ lead, reason }) => done?.has(lead.id) ? (
        <span key={lead.id} className="inline-flex items-center gap-1 rounded bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-500 dark:bg-white/10" data-drop-sent={lead.id}><Check className="h-3.5 w-3.5" /> {lead.name.split(/\s+/)[0]}</span>
      ) : (
        <a key={lead.id} href={leadWhatsAppUrl(lead.phone, message(l, lead))} target="_blank" rel="noreferrer" onClick={() => { page.ensure(lead); onSend?.(lead.id); void toldDrop(cid!, lead, l); }} data-send-drop={lead.id} data-drop-reason={reason}
          className="inline-flex items-center gap-1.5 rounded bg-saudi-500 px-2.5 py-1 text-xs font-semibold text-white shadow-sm transition hover:bg-saudi-600">
          <WaIcon className="h-3.5 w-3.5" /> {lead.name.split(/\s+/)[0] || "عميل"} <span className="font-normal opacity-80">· {DROP_REASON_LABEL[reason]}</span>
        </a>
      ))}
    </span>
  );
}

/** «نزل السعر»: listings cut in the last two weeks, with the clients who have not heard yet. */
function PriceDrops({ listings, leads, links }: { listings: WithId<Listing>[]; leads: WithId<LeadDoc>[]; links: Record<string, LinkRow> }) {
  const ov = useZoneOverrides();
  const now = Date.now();
  const rows = listings
    .filter((l) => recentDrop(l, now))
    .map((l) => ({ l, who: dropAudience(l, leads, links, ov) }))
    .filter((r) => r.who.length)
    .sort((a, b) => (b.l.repricedAt ?? 0) - (a.l.repricedAt ?? 0));
  if (!rows.length) return null;
  const total = new Set(rows.flatMap((r) => r.who.map((w) => w.lead.id))).size;
  return (
    <section className="card relative mb-4 overflow-hidden p-0" data-price-drops>
      <span className="absolute inset-y-0 start-0 w-1 bg-red-500" aria-hidden="true" />
      <div className="flex items-center gap-3 p-4">
        <span className="relative flex h-10 w-10 items-center justify-center rounded-md text-red-600 ring-1 ring-inset ring-slate-200 dark:ring-white/15"><TrendingDown className="h-5 w-5" /><span className="absolute -end-1 -top-1 h-3 w-3 animate-ping rounded-full bg-red-400" /><span className="absolute -end-1 -top-1 h-3 w-3 rounded-full bg-red-500" /></span>
        <span>
          <span className="block font-bold">نزل السعر، أبلغ المهتمين</span>
          <span className="block text-xs text-slate-500"><span className="num">{total}</span> {total === 1 ? "عميل لم يصله" : "عملاء لم يصلهم"} خبر التخفيض، والرسالة جاهزة بالسعر القديم والجديد</span>
        </span>
      </div>
      <ul className="divide-y divide-slate-100 border-t border-slate-100 dark:divide-white/10 dark:border-white/10">
        {rows.map(({ l, who }) => (
          <li key={l.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3" data-price-drop={l.id}>
            <span className="min-w-0 flex-1 text-sm">
              <span className="font-semibold">{l.category} في {l.district}</span>
              <span className="text-slate-500"> · <span className="line-through opacity-70"><Money h={l.previousPrice!} /></span> ← <span className="font-semibold text-red-700"><Money h={l.price} /></span></span>
            </span>
            <DropButtons l={l} who={who.slice(0, 8)} />
            {who.length > 8 && <span className="num self-center text-xs text-slate-500">+{who.length - 8}</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Days a new listing keeps alerting about clients it suits. */
const NEW_MATCH_DAYS = 14;

/** New listings that suit clients who have not been sent them yet, each client one tap from WhatsApp. */
function NewMatches({ listings, leads }: { listings: WithId<Listing>[]; leads: WithId<LeadDoc>[] }) {
  const ov = useZoneOverrides();
  const { cid, company } = useSession();
  const page = useClientLinkAttach();
  const [open, setOpen] = useState(true);
  const since = Date.now() - NEW_MATCH_DAYS * 86_400_000;
  // A new client already shown under «طلبات تطابق عروض صفحتك» is not repeated here for the same published listing.
  const requestsSince = Date.now() - NEW_REQUEST_DAYS * 86_400_000;
  const rows = listings
    // A just-reduced listing is announced under «نزل السعر» instead.
    .filter((l) => l.status === "active" && l.createdAt >= since && !recentDrop(l))
    .map((l) => ({ l, who: leads.filter((x) => matchesLead(l, x, ov) && !x.sentListings?.includes(l.id) && !(l.published && isOpenLead(x.status) && x.createdAt >= requestsSince)) }))
    .filter((r) => r.who.length);
  if (!rows.length) return null;
  const total = rows.reduce((n, r) => n + r.who.length, 0);
  const sent = (lead: WithId<LeadDoc>, l: WithId<Listing>) =>
    updateDoc(doc(db, "companies", cid!, "leads", lead.id), { sentListings: arrayUnion(l.id), contactedAt: Date.now(), ...(lead.status === "new" ? { status: "contacted" } : {}) }).catch(() => undefined);
  return (
    <section className="card relative mb-4 overflow-hidden border-saudi-200 p-0" data-new-matches>
      <span className="absolute inset-y-0 start-0 w-1 bg-[#E9C873]" aria-hidden="true" />
      <button className="flex w-full items-center justify-between gap-3 p-4 text-start" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span className="flex items-center gap-3">
          <span className="relative flex h-10 w-10 items-center justify-center rounded-md bg-transparent text-saudi-700 ring-1 ring-inset ring-slate-200 dark:ring-white/15"><Users className="h-5 w-5" /><span className="absolute -end-1 -top-1 h-3 w-3 animate-ping rounded-full bg-[#E9C873]" /><span className="absolute -end-1 -top-1 h-3 w-3 rounded-full bg-[#D9B45A]" /></span>
          <span>
            <span className="block font-bold">عروض جديدة تناسب عملاءك</span>
            <span className="block text-xs text-slate-500"><span className="num">{total}</span> {total === 1 ? "عميل" : "عملاء"} لم يصلهم عرض جديد يطابق طلبهم</span>
          </span>
        </span>
        <span className="text-xs font-semibold text-brand-700">{open ? "إخفاء" : "عرض"}</span>
      </button>
      {open && (
        <ul className="divide-y divide-slate-100 border-t border-slate-100">
          {rows.map(({ l, who }) => (
            <li key={l.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3" data-new-match={l.id}>
              <span className="min-w-0 flex-1 text-sm"><span className="font-semibold">{l.category} في {l.district}</span> <span className="text-slate-500">· <Money h={l.price} /></span>{isReduced(l) && <span className="ms-1.5 rounded bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-700">مخفّض</span>}</span>
              <span className="flex flex-wrap gap-1.5">
                {who.slice(0, 6).map((lead) => (
                  <a key={lead.id} href={leadWhatsAppUrl(lead.phone, page.attach(lead, leadMessage(l, lead, company?.displayName, ov)))} target="_blank" rel="noreferrer" onClick={() => { page.ensure(lead); void sent(lead, l); }} data-send-match
                    className="inline-flex items-center gap-1.5 rounded bg-saudi-500 px-3 py-1 text-xs font-semibold text-white shadow-sm transition hover:bg-saudi-600">
                    <WaIcon className="h-3.5 w-3.5" /> {lead.name.split(/\s+/)[0] || "عميل"}
                  </a>
                ))}
                {who.length > 6 && <span className="num self-center text-xs text-slate-500">+{who.length - 6}</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** The office's public catalogue link: every published listing, with filters for visitors. */
function OfficeLink({ listings }: { listings: Listing[] }) {
  const { cid, company, profile } = useSession();
  const [copied, setCopied] = useState(false);
  const [editing, setEditing] = useState(false);
  const n = listings.filter((l) => l.published && l.status === "active").length;
  if (!cid || !listings.length) return null;
  const slug = company?.officeSlug;
  const url = officeUrl(cid, slug);
  const admin = profile?.role === "admin";
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-3 ring-1 ring-slate-200/70" data-office-link>
      <div className="flex min-w-0 items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E9C873] text-ink-900"><Globe className="h-5 w-5" /></span>
        <div className="min-w-0">
          <div className="text-sm font-bold">صفحة عروض مكتبك {slug && <span className="num ms-1 rounded-md bg-sand-100 px-1.5 py-0.5 text-xs font-semibold text-slate-600" dir="ltr" data-office-slug>/o/{slug}</span>}</div>
          <div className="text-xs text-slate-500">{n ? <><span className="num">{n}</span> عرض منشور، والزائر يفرزها بالمدينة والجهة والفئة</> : "انشر صفحة أي عرض من «الإعلانات» ليظهر هنا"}{!slug && admin && " · اختر اسماً للرابط ليظهر زر «أبحث عن عقار»"}</div>
          {slug && <div className="mt-1"><RequestNotifyToggle /></div>}
        </div>
      </div>
      <div className="flex gap-2">
        {admin && <button className="btn-ghost px-3 py-1.5 text-xs" onClick={() => setEditing(true)} data-office-settings><Pencil className="h-3.5 w-3.5" /> {slug ? "الرابط والواتساب" : "اسم الرابط"}</button>}
        <button className="btn-ghost px-3 py-1.5 text-xs" onClick={() => { navigator.clipboard?.writeText(url).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }).catch(() => undefined); }} data-office-copy><Copy className="h-3.5 w-3.5" /> {copied ? "نُسخ" : "نسخ الرابط"}</button>
        <a className="btn-primary px-3 py-1.5 text-xs" href={url} target="_blank" rel="noreferrer" data-office-open><ExternalLink className="h-3.5 w-3.5" /> فتح</a>
      </div>
      {editing && <OfficeSettings onClose={() => setEditing(false)} />}
    </div>
  );
}

/** The office page's name (/o/alnakheel) and WhatsApp number; the name also turns on visitor requests. */
function OfficeSettings({ onClose }: { onClose: () => void }) {
  const { cid, company } = useSession();
  const [slug, setSlug] = useState(company?.officeSlug ?? "");
  const [phone, setPhone] = useState(company?.officePhone ? phoneText(company.officePhone) : company?.phone ?? "");
  const [info, setInfo] = useState({ about: "", address: "", fal: "", mapUrl: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!company?.officeSlug) return;
    getDoc(doc(db, "offices", company.officeSlug)).then((d) => {
      const x = d.data();
      if (x) setInfo({ about: x.about ?? "", address: x.address ?? "", fal: x.fal ?? "", mapUrl: x.mapUrl ?? "" });
    }).catch(() => undefined);
  }, [company?.officeSlug]);

  async function save() {
    if (!cid) return;
    setError("");
    const s = slug.trim().toLowerCase();
    const mapUrl = info.mapUrl.trim();
    if (mapUrl && !/^https:\/\/\S+$/.test(mapUrl)) return setError("رابط الموقع يبدأ بـ https://، انسخه من خرائط Google.");
    const fal = info.fal.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632)).replace(/\D/g, "");
    const p = phone.trim() ? normalizePhone(phone) : "";
    if (s && (!isOfficeSlug(s) || RESERVED_SLUGS.includes(s))) return setError("الاسم من ٣ إلى ٣٠ حرفاً إنجليزياً صغيراً أو رقماً أو شرطة، مثل alnakheel");
    if (p === null) return setError("رقم الواتساب غير صحيح.");
    setBusy(true);
    try {
      const old = company?.officeSlug;
      if (s && s !== old) {
        const taken = await getDoc(doc(db, "offices", s));
        if (taken.exists() && taken.data().cid !== cid) { setBusy(false); return setError("هذا الاسم محجوز لمكتب آخر، جرّب غيره."); }
      }
      const b = writeBatch(db);
      if (old && old !== s) b.delete(doc(db, "offices", old));
      if (s) b.set(doc(db, "offices", s), { cid, phone: p ?? "", about: info.about.trim().slice(0, 400), address: info.address.trim().slice(0, 150), fal: fal.slice(0, 15), mapUrl, ...officeLook(company), updatedAt: Date.now() });
      b.update(doc(db, "companies", cid), { officeSlug: s || deleteField(), officePhone: p || deleteField() });
      await b.commit();
      onClose();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open title="رابط صفحة المكتب" onClose={onClose}>
      <div className="space-y-4" data-office-form>
        <Field label="اسم الرابط" hint="حروف إنجليزية صغيرة وأرقام وشرطة. يفعّل زر «أبحث عن عقار» في الصفحة.">
          <div className="flex items-center gap-1 rounded-xl bg-sand-50 ps-3 ring-1 ring-slate-200" dir="ltr">
            <span className="shrink-0 text-xs text-slate-400">{location.host}/o/</span>
            <input className="input border-0 bg-transparent ps-0 shadow-none ring-0" placeholder="alnakheel" value={slug} onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))} maxLength={30} data-office-slug-input />
          </div>
        </Field>
        <Field label="رقم واتساب المكتب" hint="يظهر زر واتساب عائم في الصفحة.">
          <input className="input" dir="ltr" inputMode="tel" placeholder="05XXXXXXXX" value={phone} onChange={(e) => setPhone(e.target.value)} data-office-phone-input />
        </Field>
        <div className={`space-y-3 rounded-2xl bg-sand-50 p-3 ring-1 ring-slate-200/70 ${slug ? "" : "opacity-60"}`}>
          <div className="text-sm font-bold">نبذة وموقع المكتب {!slug && <span className="text-xs font-normal text-slate-500">· تظهر بعد اختيار اسم الرابط</span>}</div>
          <Field label="نبذة قصيرة"><textarea className="input min-h-[4.5rem]" maxLength={400} disabled={!slug} placeholder="مثال: مكتب متخصص في شقق وفلل شمال الرياض منذ ٢٠١٠" value={info.about} onChange={(e) => setInfo({ ...info, about: e.target.value })} data-office-about-input /></Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="العنوان"><input className="input" maxLength={150} disabled={!slug} placeholder="الرياض، حي الياسمين، طريق أنس بن مالك" value={info.address} onChange={(e) => setInfo({ ...info, address: e.target.value })} data-office-address-input /></Field>
            <Field label="رقم رخصة فال"><input className="input num" dir="ltr" inputMode="numeric" maxLength={15} disabled={!slug} value={info.fal} onChange={(e) => setInfo({ ...info, fal: e.target.value })} data-office-fal-input /></Field>
          </div>
          <Field label="رابط الموقع على الخريطة" hint="من خرائط Google: مشاركة ← نسخ الرابط."><input className="input" dir="ltr" maxLength={300} disabled={!slug} placeholder="https://maps.app.goo.gl/..." value={info.mapUrl} onChange={(e) => setInfo({ ...info, mapUrl: e.target.value })} data-office-map-input /></Field>
        </div>
        {error && <ErrorNote text={error} />}
        <div className="flex justify-end gap-2">
          <button className="btn-ghost" onClick={onClose}>إلغاء</button>
          <button className="btn-primary" disabled={busy} onClick={save} data-office-save>{busy && <Loader2 className="h-4 w-4 animate-spin" />} حفظ</button>
        </div>
      </div>
    </Modal>
  );
}

/** Zone and class chips on a listing. */
function PlaceTags({ l }: { l: Listing }) {
  const ov = useZoneOverrides();
  const z = zoneOf(l, ov);
  const g = gradeOf(l, ov);
  if (!z && !g) return null;
  return (
    <span className="inline-flex gap-1" data-place-tags>
      {z && <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600" data-zone-tag>{z} {l.city}</span>}
      {g && <span className="rounded bg-saudi-50 px-2 py-0.5 text-[11px] font-semibold text-saudi-700" data-grade-tag>فئة {g}</span>}
    </span>
  );
}

type ListingFormState = typeof emptyForm;

/** Parsed ad → form strings. */
function parsedToForm(p: ParsedAd): Partial<ListingFormState> {
  const out: Partial<ListingFormState> = {};
  if (p.deal) out.deal = p.deal;
  for (const k of ["category", "city", "district", "features", "mapUrl", "contactPhone", "adLicense", "zone", "grade"] as const) if (p[k]) out[k] = p[k]!;
  if (p.price) out.price = String(p.price / 100);
  for (const k of ["areaSqm", "rooms", "baths"] as const) if (p[k]) out[k] = String(p[k]);
  return out;
}

/** Paste, upload a .txt file, or drop one onto the box. */
function TextSource({ text, setText, placeholder }: { text: string; setText: (t: string) => void; placeholder: string }) {
  const [note, setNote] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  async function readFile(file?: File | null) {
    if (!file) return;
    if (file.size > 200_000 || !(/^text\//.test(file.type) || /\.txt$/i.test(file.name))) return setNote("ارفع ملفاً نصياً (.txt) صغيراً");
    setNote(null);
    setText(await file.text());
  }
  async function paste() {
    try { setText(await navigator.clipboard.readText()); setNote(null); } catch { setNote("لم يسمح المتصفح بالقراءة من الحافظة؛ الصق النص بنفسك (Ctrl+V)."); }
  }
  return (
    <>
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" className="btn-ghost px-3 py-2 text-sm" onClick={paste}><ClipboardPaste className="h-4 w-4" /> لصق من الحافظة</button>
        <button type="button" className="btn-ghost px-3 py-2 text-sm" onClick={() => fileRef.current?.click()}><Upload className="h-4 w-4" /> رفع ملف نص</button>
        <input ref={fileRef} type="file" accept=".txt,text/plain" className="hidden" data-ad-file onChange={(e) => { readFile(e.target.files?.[0]); e.target.value = ""; }} />
      </div>
      <textarea
        className={`input mt-3 min-h-[200px] leading-7 ${drag ? "ring-2 ring-brand-400" : ""}`}
        placeholder={placeholder}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); readFile(e.dataTransfer.files?.[0]); }}
        data-ad-text
      />
      {note && <p className="mt-2 text-xs text-amber-700">{note}</p>}
    </>
  );
}

function AdTextImport({ listings, onClose, onUse, onAdded }: { listings: Listing[]; onClose: () => void; onUse: (p: Partial<ListingFormState>) => void; onAdded?: (added: [string, Listing][]) => void }) {
  const { company } = useSession();
  const [text, setText] = useState("");
  const [theme, setTheme] = useState<CardTheme>(() => cardThemeOf(company?.brokerCardTheme));
  const many = useMemo(() => findAds(text), [text]);
  const requests = useMemo(() => findRequests(text).length, [text]);
  const parsed = useMemo(() => parseAdText(text), [text]);
  const found = (Object.keys(PARSED_LABELS) as (keyof ParsedAd)[]).filter((k) => parsed[k] != null);
  const show = (k: keyof ParsedAd) => {
    const v = parsed[k]!;
    if (k === "deal") return dealLabel(v as ListingDeal);
    if (k === "price") return `${riyalText(v as number)} ريال`;
    if (k === "areaSqm") return `${v} م²`;
    if (k === "features") return `${String(v).split("\n").length} ميزة`;
    if (k === "mapUrl") return <MapPin className="inline h-3.5 w-3.5" aria-label="مرفق" />;
    return String(v);
  };
  return (
    <Modal open title="عرض من نص إعلان" onClose={onClose} wide>
      <p className="text-sm text-slate-500">الصق نص إعلان من واتساب أو X أو حراج، أو ارفع ملف نص (ولو كان محادثة قروب مصدّرة فيها عدة إعلانات)، ونستخرج منه الصفقة والنوع والحي والسعر والمساحة والجوال والترخيص. تراجع الحقول قبل الحفظ.</p>
      <TextSource text={text} setText={setText} placeholder={"مثال:\nفيلا للبيع في حي الملقا بالرياض\nالمساحة 400 م² · 5 غرف · 6 دورات مياه\nالسعر 2,500,000 ريال\nللتواصل 0551234567"} />
      {requests > 0 && <p className="mt-2 text-xs text-brand-700" data-has-requests>وفي النص <span className="num">{requests}</span> {requests === 1 ? "طلب عميل" : "طلبات عملاء"} («مطلوب…»، «أبغى…»): أضفها من تبويب «العملاء المهتمون» ← «من نص طلب».</p>}
      {many.length >= 2 ? <BulkAds ads={many} listings={listings} onDone={(added) => { onClose(); onAdded?.(added); }} /> : <>
      {text.trim() && (
        <div className="mt-4" data-ad-found>
          <div className="text-xs font-semibold text-slate-500">{found.length ? `وجدنا ${found.filter((k) => k !== "mapUrl").length} من ${Object.keys(PARSED_LABELS).length - 1} حقول${parsed.mapUrl ? " والموقع على الخريطة" : ""}` : "لم نجد بيانات عقار في النص"}</div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {(Object.keys(PARSED_LABELS) as (keyof ParsedAd)[]).filter((k) => k !== "mapUrl" || parsed.mapUrl).map((k) => (
              <span key={k} data-found-field={k} className={`rounded px-2.5 py-1 text-xs ${parsed[k] != null ? "bg-brand-50 font-semibold text-brand-800 ring-1 ring-brand-200" : "bg-slate-100 text-slate-400"}`}>
                {PARSED_LABELS[k]}{parsed[k] != null && <>: {k === "contactPhone" || k === "adLicense" ? <span className="num">{show(k)}</span> : show(k)}</>}
              </span>
            ))}
          </div>
        </div>
      )}
      {(parsed.category || parsed.price) && (
        <div className="mt-5" data-ad-preview>
          <div className="mb-2 flex items-center justify-between text-xs font-semibold text-slate-500"><span>معاينة البطاقة</span><span className="font-normal text-slate-400">أضف الصور والتصوير المتحرك في الخطوة التالية</span></div>
          <div className="mb-3"><ThemePicker value={theme} onChange={setTheme} brand={company?.brokerBrandColor} /></div>
          <div className="mx-auto max-w-sm">
            <SpecCard compact slides={[]} l={{ deal: parsed.deal ?? "sale", category: parsed.category ?? "عقار", city: parsed.city ?? "", district: parsed.district ?? "—", price: parsed.price ?? 0, zone: parsed.zone, grade: parsed.grade, areaSqm: parsed.areaSqm, rooms: parsed.rooms, baths: parsed.baths, mapUrl: parsed.mapUrl, features: parsed.features, adLicense: parsed.adLicense, cardTheme: theme, companyLogo: company?.logoUrl || undefined, brandColor: company?.brokerBrandColor }} />
          </div>
        </div>
      )}
      <button className="btn-primary mt-5 w-full" disabled={!found.length} onClick={() => onUse({ ...parsedToForm(parsed), cardTheme: theme })} data-ad-to-card><Wand2 className="h-4 w-4" /> حوّله إلى بطاقة</button>
      </>}
    </Modal>
  );
}

const REQ_LABEL: Record<FoundAd["missing"][number], string> = { deal: "الصفقة", category: "النوع", city: "المدينة", district: "الحي", price: "السعر" };

function BulkAds({ ads, listings, onDone }: { ads: FoundAd[]; listings: Listing[]; onDone: (added: [string, Listing][]) => void }) {
  const { cid, user, profile, company } = useSession();
  const [city, setCity] = useState("");
  const [off, setOff] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const existing = useMemo(() => new Set(listings.map(listingKey)), [listings]);
  const rows = useMemo(() => {
    const seen = new Set<string>();
    return ads.map((a) => {
      const p = { ...a.parsed, city: a.parsed.city ?? (city.trim() || undefined) };
      const missing = a.missing.filter((k) => p[k] == null);
      const key = missing.length ? "" : listingKey(p as Listing);
      const dup = !!key && (existing.has(key) || seen.has(key));
      if (key) seen.add(key);
      return { p, missing, dup, text: a.text };
    });
  }, [ads, city, existing]);
  const chosen = rows.map((r, i) => ({ r, i })).filter(({ r, i }) => !r.missing.length && !r.dup && !off.has(i));
  const needCity = ads.some((a) => a.missing.includes("city"));

  async function add() {
    setBusy(true);
    setErr(null);
    try {
      const now = Date.now();
      const added: [string, Listing][] = [];
      for (let i = 0; i < chosen.length; i += 400) {
        const b = writeBatch(db);
        for (const { r } of chosen.slice(i, i + 400)) {
          const p = r.p;
          const data: Record<string, unknown> = { deal: p.deal, category: p.category, city: p.city, district: p.district, price: p.price, status: "active", createdAt: now, createdBy: user!.uid, createdByName: profile?.name ?? "" };
          for (const k of ["areaSqm", "rooms", "baths", "features", "mapUrl", "contactPhone", "adLicense", "zone", "grade"] as const) if (p[k] != null) data[k] = p[k];
          if (company?.brokerCardTheme) data.cardTheme = cardThemeOf(company.brokerCardTheme);
          const ref = doc(collection(db, "companies", cid!, "listings"));
          b.set(ref, data);
          added.push([ref.id, data as unknown as Listing]);
        }
        await b.commit();
      }
      onDone(added);
    } catch (e) {
      setErr(errorText(e));
      setBusy(false);
    }
  }
  return (
    <div className="mt-4" data-bulk>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="text-sm font-semibold">وجدنا <span className="num">{ads.length}</span> إعلانات في النص</div>
        {needCity && (
          <label className="text-xs text-slate-500">
            مدينة الإعلانات التي لا تذكرها
            <input className="input mt-1 w-44 py-1.5" list="sa-cities-bulk" value={city} onChange={(e) => setCity(e.target.value)} placeholder="مثل: الرياض" data-bulk-city />
            <datalist id="sa-cities-bulk">{SAUDI_CITIES.map((c) => <option key={c} value={c} />)}</datalist>
          </label>
        )}
      </div>
      <ul className="mt-3 max-h-[320px] divide-y divide-slate-100 overflow-y-auto rounded-xl ring-1 ring-slate-200">
        {rows.map((r, i) => {
          const ready = !r.missing.length && !r.dup;
          return (
            <li key={i} className={`flex items-start gap-3 p-3 text-sm ${ready ? "" : "bg-slate-50"}`} data-bulk-row={ready ? "ready" : r.dup ? "dup" : "missing"}>
              <input type="checkbox" className="mt-1 h-4 w-4 accent-brand-600" disabled={!ready} checked={ready && !off.has(i)} onChange={(e) => { const n = new Set(off); e.target.checked ? n.delete(i) : n.add(i); setOff(n); }} aria-label="إضافة هذا الإعلان" />
              <div className="min-w-0 flex-1">
                <div className="font-semibold">{[r.p.category, r.p.deal && dealLabel(r.p.deal), r.p.district && `في ${r.p.district}`, r.p.city].filter(Boolean).join(" ") || "إعلان"}{(r.p.zone || r.p.grade) && <span className="ms-1.5 inline-flex gap-1 align-middle text-[11px]" data-bulk-tags>{r.p.zone && <span className="rounded-full bg-slate-100 px-1.5 text-slate-600">{r.p.zone}</span>}{r.p.grade && <span className="rounded-full bg-saudi-50 px-1.5 text-saudi-700">فئة {r.p.grade}</span>}</span>}{r.p.price ? <> · <Money h={r.p.price} /></> : null}</div>
                <div className="mt-0.5 truncate text-xs text-slate-400">{r.text.replace(/\s+/g, " ").slice(0, 110)}</div>
                {r.dup && <div className="mt-1 text-xs font-semibold text-slate-500">موجود مسبقاً</div>}
                {!r.dup && r.missing.length > 0 && <div className="mt-1 text-xs font-semibold text-amber-700">ناقص: {r.missing.map((k) => REQ_LABEL[k]).join("، ")}</div>}
              </div>
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-xs text-slate-400">الإعلانات الناقصة لا تُضاف؛ انسخ نصها والصقه وحده لتكملها في النموذج.</p>
      <ErrorNote text={err} />
      <button className="btn-primary mt-4 w-full" disabled={busy || !chosen.length} onClick={add} data-bulk-add>{busy ? "جارٍ الإضافة…" : `إضافة ${chosen.length} ${chosen.length === 1 ? "عرض" : "عروض"}`}</button>
    </div>
  );
}

/** Property types to pick from: the standard ones, the office's own, and whatever is already chosen. */
function categoryOptions(custom: string[], ...chosen: string[]): string[] {
  return [...new Set([...LISTING_CATEGORIES, ...custom, ...chosen.filter(Boolean)])];
}

function ListingForm({ listing, prefill, publishDefault, onPublished, onClose, onSaved }: { listing: WithId<Listing> | null; prefill?: Partial<ListingFormState>; publishDefault?: boolean; onPublished?: (id: string) => void; onClose: () => void; onSaved?: (id: string, l: Listing) => void }) {
  const ov = useZoneOverrides();
  const { cid, user, profile, company } = useSession();
  const unitKinds = useUnitKinds();
  const [f, setF] = useState(() =>
    listing
      ? { deal: listing.deal, category: listing.category, city: listing.city, district: listing.district, price: String(listing.price / 100), areaSqm: String(listing.areaSqm ?? ""), rooms: String(listing.rooms ?? ""), baths: String(listing.baths ?? ""), features: listing.features ?? "", mapUrl: listing.mapUrl ?? "", contactPhone: listing.contactPhone ?? "", adLicense: listing.adLicense ?? "", commissionPct: listing.commissionPct != null ? String(listing.commissionPct) : "", unitId: listing.unitId ?? "", unitLabel: "", zone: listing.zone ?? "", grade: listing.grade ?? "", cardTheme: cardThemeOf(listing.cardTheme),
          invIncome: listing.invest ? String(listing.invest.income / 100) : "", invExpenses: listing.invest?.expenses ? String(listing.invest.expenses / 100) : "",
          invOcc: listing.invest?.occupancyPct != null ? String(listing.invest.occupancyPct) : "", invUnits: listing.invest?.units ? String(listing.invest.units) : "" }
      : { ...emptyForm, cardTheme: cardThemeOf(company?.brokerCardTheme), contactPhone: "", ...prefill },
  );
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Photo: undefined = unchanged, null = removed, else the new thumb + full photo.
  const [photo, setPhoto] = useState<{ thumb: string; full: string } | null | undefined>(undefined);
  const [reading, setReading] = useState(false);
  const preview = photo === undefined ? listing?.thumb : photo?.thumb;
  // Animated photo / 360° turn: undefined = unchanged, null = removed, else the new frames.
  const [media, setMedia] = useState<MotionMedia | null | undefined>(undefined);
  const [savedMedia, setSavedMedia] = useState<MotionMedia | null>(null);
  const [capturing, setCapturing] = useState(false);
  const [publishNow, setPublishNow] = useState(!!publishDefault);
  useEffect(() => {
    if (!listing?.media) return;
    loadMedia(privateMedia(db, cid!, listing.id)).then((m) => m && setSavedMedia(m)).catch(() => null);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const shownMedia = media === undefined ? savedMedia : media;
  // Extra photos: kept ones are loaded from listingPhotos; new ones are written on save.
  const [gallery, setGallery] = useState<{ id: string; data: string; fresh?: boolean }[]>([]);
  const [galleryReady, setGalleryReady] = useState(!listing?.gallery?.length);
  useEffect(() => {
    if (!listing?.gallery?.length) return;
    Promise.all(listing.gallery.map(async (id) => ({ id, data: ((await getDoc(doc(db, "companies", cid!, "listingPhotos", id))).data()?.data as string) || "" })))
      .then((g) => { setGallery(g.filter((x) => x.data)); setGalleryReady(true); }).catch(() => setGalleryReady(true));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  async function addGallery(files: FileList | null) {
    if (!files?.length) return;
    setReading(true); setErr(null);
    try {
      const room = GALLERY_MAX - gallery.length;
      const add = await Promise.all([...files].slice(0, Math.max(0, room)).map(async (file) => ({ id: doc(collection(db, "companies", cid!, "listingPhotos")).id, data: await jpegDataUrl(file, PHOTO.side, 450_000), fresh: true })));
      setGallery((g) => [...g, ...add].slice(0, GALLERY_MAX));
      if (files.length > room) setErr(`يمكن إضافة ${GALLERY_MAX} صور إضافية بحد أقصى.`);
    } catch (e) { setErr(errorText(e)); } finally { setReading(false); }
  }
  /** «صور من مقطع»: the stills the office chose. With no cover yet, the first one becomes the cover. */
  const [clip, setClip] = useState<File | null>(null);
  async function addStills(blobs: Blob[]) {
    let rest = blobs;
    if (!preview && rest.length) {
      setPhoto({ thumb: await jpegDataUrl(rest[0], THUMB.side, THUMB.chars), full: await jpegDataUrl(rest[0], PHOTO.side, PHOTO.chars) });
      rest = rest.slice(1);
    }
    const add = await Promise.all(rest.slice(0, Math.max(0, GALLERY_MAX - gallery.length)).map(async (b) => ({ id: doc(collection(db, "companies", cid!, "listingPhotos")).id, data: await jpegDataUrl(b, PHOTO.side, 450_000), fresh: true })));
    setGallery((g) => [...g, ...add].slice(0, GALLERY_MAX));
  }
  async function pickPhoto(file?: File | null) {
    if (!file) return;
    setReading(true); setErr(null);
    try { setPhoto({ thumb: await jpegDataUrl(file, THUMB.side, THUMB.chars), full: await jpegDataUrl(file, PHOTO.side, PHOTO.chars) }); }
    catch (e) { setErr(errorText(e)); }
    finally { setReading(false); }
  }
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const int = (v: string) => (v.trim() ? Math.round(Number(v)) : undefined);

  /** Editing an active listing's price down: announce it as a cut (old price struck through, interested clients told). */
  const [asCut, setAsCut] = useState(true);
  const lowered = !!listing && listing.status === "active" && toHalalas(f.price) > 0 && toHalalas(f.price) < listing.price;
  async function save(e: React.FormEvent) {
    e.preventDefault();
    const price = toHalalas(f.price);
    if (!(price > 0)) return setErr("أدخل السعر");
    if (!f.district.trim()) return setErr("أدخل الحي");
    const phone = f.contactPhone.trim() ? normalizePhone(f.contactPhone) : "";
    if (f.contactPhone.trim() && !phone) return setErr("رقم الجوال غير صحيح");
    const pct = f.commissionPct.trim() === "" ? null : Number(f.commissionPct);
    if (pct !== null && !(pct >= 0 && pct <= 10)) return setErr("نسبة العمولة بين 0 و10%");
    // A Google Maps link typed or pasted into the features moves to the map field (shown as a pin icon).
    const mapUrl = f.mapUrl.trim() ? cleanMapUrl(f.mapUrl) : findMapLink(f.features) ?? "";
    if (mapUrl === null) return setErr("رابط الموقع غير صحيح، انسخه من خرائط Google: مشاركة ← نسخ الرابط.");
    // Investor figures belong to a sale; a rental (or a cleared income) drops them.
    const invest = f.deal === "sale" ? investFromDraft(f) : null;
    if (invest && !validInvest(invest)) return setErr("أرقام الاستثمار غير صحيحة: الدخل أكبر من صفر، ونسبة الإشغال بين 0 و100");
    const data: Record<string, unknown> = {
      commissionPct: pct === null ? (listing ? deleteField() : undefined) : Math.round(pct * 100) / 100,
      deal: f.deal, category: f.category, city: f.city.trim(), district: f.district.trim().replace(/^حي\s+/, ""), price,
      areaSqm: int(f.areaSqm) ?? null, rooms: int(f.rooms) ?? null, baths: int(f.baths) ?? null,
      features: stripMapLinks(f.features), contactPhone: f.contactPhone.trim(), adLicense: f.adLicense.trim(),
      mapUrl: mapUrl || (listing ? deleteField() : undefined),
    };
    if (data.mapUrl === undefined) delete data.mapUrl;
    if (lowered && asCut) { data.previousPrice = Math.max(listing!.previousPrice ?? 0, listing!.price); data.repricedAt = Date.now(); }
    else if (listing?.previousPrice && price >= listing.previousPrice) data.previousPrice = deleteField();
    for (const k of ["areaSqm", "rooms", "baths"]) if (data[k] === null) delete data[k];
    if (data.commissionPct === undefined) delete data.commissionPct;
    if (f.unitId) data.unitId = f.unitId;
    const z = f.zone || zoneOfDistrict(f.city, f.district, ov);
    if (z) data.zone = z; else if (listing?.zone) data.zone = deleteField();
    if (f.grade) data.grade = f.grade; else if (listing?.grade) data.grade = deleteField();
    if (f.cardTheme !== "classic") data.cardTheme = f.cardTheme; else if (listing?.cardTheme) data.cardTheme = deleteField();
    if (invest) data.invest = invest; else if (listing?.invest) data.invest = deleteField();
    if (photo) data.thumb = photo.thumb;
    else if (photo === null && listing?.thumb) data.thumb = deleteField();
    if (galleryReady) data.gallery = gallery.map((g) => g.id);
    if (media) data.media = media.kind;
    else if (media === null && listing?.media) data.media = deleteField();
    setBusy(true);
    setErr(null);
    try {
      let id = listing?.id;
      let created: Listing | null = null;
      if (listing) await updateDoc(doc(db, "companies", cid!, "listings", listing.id), data);
      else {
        const full = { ...data, status: "active", createdAt: Date.now(), createdBy: user!.uid, createdByName: profile?.name ?? "" };
        const ref = await addDoc(collection(db, "companies", cid!, "listings"), full);
        id = ref.id;
        created = full as unknown as Listing;
      }
      const photoRef = doc(db, "companies", cid!, "listingPhotos", id!);
      if (photo) await setDoc(photoRef, { data: photo.full, updatedAt: Date.now() });
      else if (photo === null && listing?.thumb) await deleteDoc(photoRef);
      if (galleryReady) {
        for (const g of gallery.filter((x) => x.fresh)) await setDoc(doc(db, "companies", cid!, "listingPhotos", g.id), { data: g.data, updatedAt: Date.now() });
        for (const old of listing?.gallery || []) if (!gallery.some((g) => g.id === old)) await deleteDoc(doc(db, "companies", cid!, "listingPhotos", old)).catch(() => null);
      }
      if (media) await saveMedia(privateMedia(db, cid!, id!), media, { updatedAt: Date.now() });
      else if (media === null && listing?.media) await deleteMedia(privateMedia(db, cid!, id!));
      if (listing?.published) await resyncIfPublished(cid!, id!, company);
      if (!listing && publishNow) {
        // The card is a bonus on top of the saved listing: if publishing fails it can be done from the ad tab.
        try {
          const saved = (await getDoc(doc(db, "companies", cid!, "listings", id!))).data() as Listing;
          await syncPublic(cid!, id!, saved, company);
          await updateDoc(doc(db, "companies", cid!, "listings", id!), { published: true });
          onPublished?.(id!);
        } catch (e2) { console.warn("card publish failed", e2); }
      }
      // Last, once everything is written: this may switch tabs (to clients it suits).
      if (created) onSaved?.(id!, created);
      if (!(LISTING_CATEGORIES as readonly string[]).includes(f.category)) await unitKinds.remember([f.category]);
      onClose();
    } catch (e) {
      setErr(errorText(e));
      setBusy(false);
    }
  }
  return (
    <Modal open title={listing ? "تعديل العرض" : "عرض جديد"} onClose={onClose} wide>
      <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
        {f.unitId && f.unitLabel && <div className="sm:col-span-2"><UnitNote label={f.unitLabel} /></div>}
        <div className="sm:col-span-2" data-photo-field>
          <label className="group relative flex h-36 cursor-pointer items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50 text-sm text-slate-500 transition hover:border-brand-300 hover:bg-brand-50/40">
            {preview ? (
              <>
                <img src={preview} alt="صورة العقار" className="absolute inset-0 h-full w-full object-cover" />
                <span className="relative rounded bg-black/55 px-3 py-1.5 text-xs font-semibold text-white opacity-0 backdrop-blur transition group-hover:opacity-100">تغيير الصورة</span>
              </>
            ) : (
              <span className="flex flex-col items-center gap-1.5">
                {reading ? <Loader2 className="h-6 w-6 animate-spin text-brand-500" /> : <ImagePlus className="h-7 w-7 text-brand-500" />}
                <span className="font-semibold text-ink-900">{reading ? "جارٍ تجهيز الصورة…" : "أضف صورة العقار"}</span>
                <span className="text-xs text-slate-400">تظهر على بطاقة العرض وفي صورة الإعلان</span>
              </span>
            )}
            <input type="file" accept="image/*" className="hidden" onChange={(e) => { pickPhoto(e.target.files?.[0]); e.target.value = ""; }} data-photo-input />
          </label>
          {preview && <button type="button" className="mt-1.5 text-xs text-slate-400 hover:text-red-600" onClick={() => setPhoto(null)}>إزالة الصورة</button>}
          <div className="mt-3" data-gallery>
            <div className="mb-1.5 flex items-center justify-between text-xs text-slate-500"><span className="font-semibold">صور إضافية</span><span><span className="num">{gallery.length}</span> من <span className="num">{GALLERY_MAX}</span> · تظهر في صفحة العرض</span></div>
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
              {gallery.map((g) => (
                <div key={g.id} className="relative aspect-square overflow-hidden rounded-xl ring-1 ring-slate-200" data-gallery-item>
                  <img src={g.data} alt="" className="h-full w-full object-cover" />
                  <button type="button" className="absolute end-1 top-1 rounded-full bg-black/55 p-1 text-white hover:bg-red-600" onClick={() => setGallery(gallery.filter((x) => x.id !== g.id))} aria-label="إزالة الصورة"><XIcon className="h-3 w-3" /></button>
                </div>
              ))}
              {gallery.length < GALLERY_MAX && (
                <label className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-slate-200 text-slate-400 transition hover:border-brand-300 hover:text-brand-600">
                  {!galleryReady || reading ? <Loader2 className="h-5 w-5 animate-spin" /> : <Plus className="h-5 w-5" />}
                  <span className="text-[10px] font-semibold">إضافة</span>
                  <input type="file" accept="image/*" multiple className="hidden" disabled={!galleryReady} onChange={(e) => { addGallery(e.target.files); e.target.value = ""; }} data-gallery-input />
                </label>
              )}
              {gallery.length < GALLERY_MAX && (
                <label className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-lavender-200 bg-lavender-50/50 text-brand-700 transition hover:border-brand-700/40 dark:border-white/15 dark:bg-white/[0.04] dark:text-[#8FD1AE]" title="نختار أوضح اللقطات من مقطع جوال، وتختار منها ما تريد" data-clip-tile>
                  <Film className="h-5 w-5" />
                  <span className="text-[10px] font-semibold">من مقطع</span>
                  <input type="file" accept="video/*" className="hidden" disabled={!galleryReady} onChange={(e) => { const v = e.target.files?.[0]; e.target.value = ""; if (v) setClip(v); }} data-clip-input />
                </label>
              )}
            </div>
          </div>
          <div className="mt-3 rounded-2xl border border-slate-200 p-3 dark:border-white/10" data-motion-field>
            {shownMedia ? (
              <div className="flex items-center gap-3">
                <MotionViewer media={shownMedia} compact className="h-16 w-20 shrink-0 rounded-xl" />
                <div className="min-w-0 flex-1"><div className="text-sm font-semibold" data-motion-label>{MEDIA_LABEL[shownMedia.kind]}</div><div className="text-xs text-slate-500">تظهر في بطاقة العرض بعد الصورة الأولى</div></div>
                <button type="button" className="btn-ghost px-3 text-sm" onClick={() => setCapturing(true)}>تغيير</button>
                <button type="button" className="text-xs text-slate-400 hover:text-red-600" onClick={() => setMedia(null)} data-motion-remove>إزالة</button>
              </div>
            ) : (
              <button type="button" className="flex w-full items-center gap-3 text-start" onClick={() => setCapturing(true)} data-motion-open>
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-ink-950 text-white dark:bg-[#F2F1EE] dark:text-ink-950"><Rotate3d className="h-5 w-5" /></span>
                <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">صورة متحركة أو جولة ⁦360°⁩</span><span className="block text-xs text-slate-500">صوّرها بكاميرا الجوال، أو من مقطع فيديو، وتظهر في البطاقة</span></span>
                <Plus className="h-4 w-4 shrink-0 text-slate-400" />
              </button>
            )}
          </div>
          {capturing && <MotionCapture onClose={() => setCapturing(false)} onUse={(m) => { setMedia(m); setCapturing(false); }} />}
        </div>
        <Field label="نوع الصفقة">
          <div className="flex rounded-xl bg-slate-100 p-1 text-sm font-semibold">
            {(["sale", "rent"] as const).map((d) => (
              <button type="button" key={d} onClick={() => setF({ ...f, deal: d })} className={`flex-1 rounded-lg py-2 ${f.deal === d ? "bg-white text-ink-900 shadow-sm" : "text-slate-500"}`}>{dealLabel(d)}</button>
            ))}
          </div>
        </Field>
        <Field label="نوع العقار">
          <select className="input" value={f.category} onChange={(e) => { if (e.target.value !== "__new") return setF({ ...f, category: e.target.value }); const k = cleanKind(prompt("اكتب نوع العقار:") ?? ""); if (k) setF({ ...f, category: k }); }} data-listing-category>
            {categoryOptions(unitKinds.custom, f.category).map((c) => <option key={c}>{c}</option>)}
            <option value="__new">+ نوع آخر…</option>
          </select>
        </Field>
        <div className="grid grid-cols-2 gap-3 sm:contents">
        <Field label="المدينة">
          <input className="input" list="sa-cities" value={f.city} onChange={set("city")} required />
        </Field>
        <Field label="الحي"><input className="input" value={f.district} onChange={set("district")} placeholder="مثل: الملقا" required /></Field>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:contents">
        <Field label="الجهة في المدينة">
          <select className="input" value={f.zone} onChange={set("zone")} data-form-zone>
            <option value="">{zoneOfDistrict(f.city, f.district, ov) ? `تلقائي من الحي: ${zoneOfDistrict(f.city, f.district, ov)}` : "غير محددة"}</option>
            {ZONES.map((z) => <option key={z} value={z}>{z}</option>)}
          </select>
        </Field>
        <Field label="الفئة">
          <div className="flex rounded-xl bg-slate-100 p-1 text-sm font-semibold" role="group" aria-label="الفئة" data-form-grade>
            {["", ...GRADES].map((g) => (
              <button type="button" key={g || "none"} data-grade={g || "none"} onClick={() => setF({ ...f, grade: g })} className={`flex-1 rounded-lg py-1.5 ${f.grade === g ? "bg-white text-ink-900 shadow-sm" : "text-slate-500"}`}>{g || "—"}</button>
            ))}
          </div>
        </Field>
        </div>
        <Field label={f.deal === "sale" ? "السعر (ريال)" : "الإيجار السنوي (ريال)"}><input className="input num" inputMode="decimal" value={f.price} onChange={set("price")} required />
          {lowered && (
            <label className="mt-1.5 flex items-start gap-2 text-xs text-red-800" data-form-cut>
              <input type="checkbox" className="mt-0.5 h-4 w-4 accent-red-600" checked={asCut} onChange={(e) => setAsCut(e.target.checked)} />
              <span>أعلنه كتخفيض: يظهر السعر القديم <span className="num line-through">{riyalText(listing!.price)}</span> مشطوباً، ونبلّغ العملاء المهتمين</span>
            </label>
          )}
        </Field>
        <div className="grid grid-cols-3 gap-3 sm:col-span-2">
        <Field label="المساحة (م²)"><input className="input num" inputMode="numeric" value={f.areaSqm} onChange={set("areaSqm")} /></Field>
        <Field label="الغرف"><input className="input num" inputMode="numeric" value={f.rooms} onChange={set("rooms")} /></Field>
        <Field label="دورات المياه"><input className="input num" inputMode="numeric" value={f.baths} onChange={set("baths")} /></Field>
        </div>
        <div className="sm:col-span-2">
          <Field label="المميزات" hint="كل ميزة في سطر أو بفاصلة: مسبح، مدخل خاص، قريبة من المترو">
            <textarea className="input min-h-[84px]" value={f.features} onChange={set("features")} />
          </Field>
        </div>
        <div className="sm:col-span-2">
          <Field label="موقع العقار على الخريطة" hint="رابط من خرائط Google: مشاركة ← نسخ الرابط. يظهر في البطاقة كأيقونة الموقع.">
            <div className="flex items-center gap-2">
              <input className="input min-w-0 flex-1 text-start" dir="ltr" inputMode="url" maxLength={500} placeholder="https://maps.app.goo.gl/…" value={f.mapUrl} onChange={set("mapUrl")} data-listing-map />
              {cleanMapUrl(f.mapUrl) && <MapIcon url={cleanMapUrl(f.mapUrl)!} className="shrink-0" />}
            </div>
          </Field>
        </div>
        <Field label="جوال التواصل في الإعلان"><input className="input num" inputMode="tel" placeholder="05XXXXXXXX" value={f.contactPhone} onChange={set("contactPhone")} /></Field>
        <Field label="رقم ترخيص الإعلان (فال)" hint="من الهيئة العامة للعقار، يظهر في كل إعلان"><input className="input num" value={f.adLicense} onChange={set("adLicense")} /></Field>
        <Field label="عمولتك (السعي) %" hint={(() => { const h = toHalalas(f.price); const p = f.commissionPct.trim() ? Number(f.commissionPct) : COMMISSION_DEFAULTS[f.deal]; const note = f.deal === "sale" ? "الحد النظامي للبيع 2.5%" : "الافتراضي 5% من الإيجار السنوي"; return h > 0 && p >= 0 ? `= ${riyalText(Math.round((h * p) / 100))} ريال — ${note}` : note; })()}>
          <input className="input num" inputMode="decimal" placeholder={String(COMMISSION_DEFAULTS[f.deal])} value={f.commissionPct} onChange={set("commissionPct")} />
        </Field>
        {f.deal === "sale" && <InvestFields cid={cid!} price={toHalalas(f.price)} value={f} onChange={(v) => setF((x) => ({ ...x, ...v }))} />}
        <div className="sm:col-span-2" data-theme-field>
          <span className="label">اختر قالبك</span>
          <ThemePicker value={f.cardTheme} onChange={(t) => setF((x) => ({ ...x, cardTheme: t }))} brand={company?.brokerBrandColor} />
          {f.cardTheme === "investor" && !(f.deal === "sale" && investFromDraft(f)) && (
            <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800" data-invest-hint>
              {f.deal === "sale" ? "أضف الدخل السنوي في «أرقام الاستثمار» ليظهر القالب كاملاً؛ بدونه يظهر مثل «هادئ»." : "قالب «المستثمر» للبيع؛ في الإيجار يظهر مثل «هادئ»."}
            </p>
          )}
        </div>
        <div className="sm:col-span-2 space-y-3">
          <ErrorNote text={err} />
          {!listing && <label className="flex items-center gap-2 text-sm" data-publish-now><input type="checkbox" className="h-4 w-4 accent-brand-600" checked={publishNow} onChange={(e) => setPublishNow(e.target.checked)} /> انشر بطاقة العرض الآن واحصل على رابطها</label>}
          <button className="btn-primary w-full" disabled={busy || reading} data-listing-save>{busy ? "جارٍ الحفظ…" : !listing && publishNow ? "حفظ ونشر البطاقة" : "حفظ العرض"}</button>
        </div>
      </form>
      {clip && <ClipStills file={clip} room={GALLERY_MAX - gallery.length + (preview ? 0 : 1)} onAdd={addStills} onClose={() => setClip(null)} />}
      <datalist id="sa-cities">{SAUDI_CITIES.map((c) => <option key={c} value={c} />)}</datalist>
    </Modal>
  );
}

/** Right after a card is published: its link and share pictures, ready to paste into the ad or send. */
function CardReady({ id, onClose }: { id: string; onClose: () => void }) {
  const { cid } = useSession();
  const url = publicUrl(cid!, id);
  const [copied, setCopied] = useState(false);
  const [l, setL] = useState<Listing | null>(null);
  useEffect(() => { getDoc(doc(db, "companies", cid!, "listings", id)).then((d) => setL((d.data() as Listing) ?? null)).catch(() => null); }, [cid, id]);
  async function copy() { await navigator.clipboard?.writeText(url).catch(() => null); setCopied(true); setTimeout(() => setCopied(false), 1800); }
  return (
    <Modal open title="بطاقة العرض جاهزة" onClose={onClose}>
      <div className="space-y-4" data-card-ready>
        <p className="text-sm leading-6 text-slate-600">شارك البطاقة <b className="text-ink-900">مع صورتها</b> فيرى العميل العقار وسعره قبل أن يفتح الرابط، أو انشر صورة القصة وأضف عليها ملصق الرابط.</p>
        <ShareImages id={id} listing={l} />
        <input className="input num text-start text-sm" dir="ltr" readOnly value={url} onFocus={(e) => e.target.select()} data-card-url />
        <div className="grid grid-cols-2 gap-2">
          <button type="button" className="btn-ghost justify-center" onClick={copy} data-card-copy>{copied ? <CheckCircle2 className="h-4 w-4" /> : <Copy className="h-4 w-4" />} {copied ? "نُسخ" : "نسخ الرابط"}</button>
          <a className="btn-ghost justify-center" href={`https://wa.me/?text=${encodeURIComponent(url)}`} target="_blank" rel="noreferrer"><WaIcon className="h-4 w-4" /> واتساب</a>
          <a className="btn-ghost col-span-2 justify-center" href={url} target="_blank" rel="noreferrer" data-card-open><ExternalLink className="h-4 w-4" /> فتح البطاقة</a>
        </div>
      </div>
    </Modal>
  );
}

/** Lower the asking price: the old one is kept for the ad («سعر مخفّض، بدلاً من …») and the stale clock restarts. */
const MARKET_TONE: Record<MarketPosition["level"], string> = {
  high: "bg-red-50 text-red-700 ring-red-200",
  fair: "bg-saudi-50 text-saudi-700 ring-saudi-200",
  low: "bg-sky-50 text-sky-700 ring-sky-200",
};

/** «أعلى من السوق 18%» with how it was worked out in the tooltip. */
function MarketBadge({ p, onReduce }: { p: MarketPosition; onReduce: () => void }) {
  const unit = p.perSqm ? "ريال للمتر" : "ريال";
  const label = p.level === "high" ? `أعلى من السوق ${p.diffPct}%` : p.level === "low" ? `أقل من السوق ${Math.abs(p.diffPct)}%` : "ضمن سعر السوق";
  const basis = p.source === "market" ? `تحليل السوق (${new Date(p.at!).toLocaleDateString("en-CA")})` : `متوسط ${p.deals} صفقات أغلقتها في الحي`;
  const title = `سعرك ${p.value.toLocaleString("en-US")} ${unit}، والمعتاد ${p.typical.toLocaleString("en-US")} ${unit}${p.low !== undefined ? ` (من ${p.low.toLocaleString("en-US")} إلى ${p.high!.toLocaleString("en-US")})` : ""} حسب ${basis}`;
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5" data-market={p.level}>
      <span className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-semibold ring-1 ${MARKET_TONE[p.level]}`} title={title}>
        {p.level === "high" ? <TrendingUp className="h-3 w-3" /> : p.level === "low" ? <TrendingDown className="h-3 w-3" /> : <Minus className="h-3 w-3" />}
        <span className="num">{label}</span>
      </span>
      <span className="text-[11px] text-slate-400">{p.source === "market" ? "حسب تحليل السوق" : `حسب ${p.deals} صفقات لك`}</span>
      {p.level === "high" && <button className="text-[11px] font-semibold text-red-700 hover:underline" onClick={onReduce} data-market-reduce>تخفيض</button>}
    </span>
  );
}

function ReducePrice({ listing, market, leads, links, onClose, onDone }: { listing: WithId<Listing>; market?: MarketPosition | null; leads: WithId<LeadDoc>[]; links: Record<string, LinkRow>; onClose: () => void; onDone: () => void }) {
  const { cid, company } = useSession();
  const ov = useZoneOverrides();
  const [price, setPrice] = useState("");
  const [err, setErr] = useState<string | null>(null);
  /** After saving: the clients to tell, worked out once so a sent one stays on the list with a tick. */
  const [after, setAfter] = useState<{ l: WithId<Listing>; who: DropTarget<WithId<LeadDoc>>[] } | null>(null);
  const [sent, setSent] = useState<Set<string>>(new Set());
  const cut = (pct: number) => setPrice(String(Math.round((listing.price * (100 - pct)) / 100 / 1000) * 10));
  async function save(e: React.FormEvent) {
    e.preventDefault();
    const h = toHalalas(price);
    if (!(h > 0)) return setErr("أدخل السعر الجديد");
    if (h >= listing.price) return setErr("السعر الجديد يجب أن يكون أقل من الحالي");
    try {
      const cut = { price: h, previousPrice: Math.max(listing.previousPrice ?? 0, listing.price), repricedAt: Date.now() };
      await updateDoc(doc(db, "companies", cid!, "listings", listing.id), cut);
      resyncIfPublished(cid!, listing.id, company);
      const l = { ...listing, ...cut };
      const who = dropAudience(l, leads, links, ov);
      if (who.length) setAfter({ l, who });
      else onDone();
    } catch (e) {
      setErr(errorText(e));
    }
  }
  if (after) {
    const { l, who } = after;
    return (
      <Modal open title="نزل السعر" onClose={onClose}>
        <div className="space-y-4" data-drop-after>
          <p className="flex items-center gap-2 rounded-xl bg-saudi-50 px-3 py-2 text-sm text-saudi-800 ring-1 ring-saudi-200 dark:bg-saudi-500/10 dark:text-saudi-200"><Check className="h-4 w-4 shrink-0" /> صار السعر <Money h={l.price} /> بدل <span className="line-through opacity-70"><Money h={l.previousPrice!} /></span></p>
          <div>
            <div className="text-sm font-bold"><span className="num">{who.length}</span> {who.length === 1 ? "عميل مهتم" : "عملاء مهتمون"} بهذا العرض</div>
            <p className="mt-0.5 text-xs text-slate-500">رسالة جاهزة لكل واحد بالسعر القديم والجديد ورابط صفحته. يظهر التخفيض أيضاً في صفحته الخاصة.</p>
          </div>
          <DropButtons l={l} who={who} done={sent} onSend={(id) => setSent((x) => new Set(x).add(id))} />
          <div className="flex gap-2 pt-1">
            <button className="btn-primary flex-1" onClick={onDone} data-drop-ad>تجهيز الإعلان</button>
            <button className="btn-ghost" onClick={onClose}>إغلاق</button>
          </div>
        </div>
      </Modal>
    );
  }
  return (
    <Modal open title="تخفيض السعر" onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        <p className="text-sm text-slate-500">{adTitle(listing)} · السعر الحالي <Money h={listing.price} />. يظهر السعر القديم في الإعلان بعبارة «سعر مخفّض».</p>
        {market && market.level === "high" && (() => {
          const target = Math.round((market.perSqm ? market.typical * (listing.areaSqm || 0) : market.typical) / 1000) * 1000;
          return target > 0 && target * 100 < listing.price ? (
            <button type="button" onClick={() => setPrice(String(target))} className="w-full rounded-xl bg-amber-50 px-3 py-2 text-start text-sm text-amber-900 ring-1 ring-amber-200 hover:bg-amber-100" data-market-target>
              السعر المعتاد في الحي <span className="num font-bold">{target.toLocaleString("en-US")}</span> ريال{market.perSqm ? <> (<span className="num">{market.typical.toLocaleString("en-US")}</span> للمتر)</> : null}. اضغط لاستخدامه.
            </button>
          ) : null;
        })()}
        <div className="flex gap-2">
          {[3, 5, 10].map((p) => <button key={p} type="button" className="btn-ghost flex-1 py-2" onClick={() => cut(p)}>-<span className="num">{p}</span>%</button>)}
        </div>
        <Field label={listing.deal === "sale" ? "السعر الجديد (ريال)" : "الإيجار السنوي الجديد (ريال)"}><input className="input num" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} autoFocus data-new-price /></Field>
        <ErrorNote text={err} />
        <button className="btn-primary w-full">حفظ وتجهيز الإعلان</button>
      </form>
    </Modal>
  );
}

function CloseDeal({ listing, onClose, onContract }: { listing: WithId<Listing>; onClose: () => void; onContract: (l: WithId<Listing>) => void }) {
  const { cid, company } = useSession();
  const [price, setPrice] = useState(String(listing.price / 100));
  const [err, setErr] = useState<string | null>(null);
  const [saved, setSaved] = useState<WithId<Listing> | null>(null);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    const h = toHalalas(price);
    if (!(h > 0)) return setErr("أدخل المبلغ");
    try {
      await updateDoc(doc(db, "companies", cid!, "listings", listing.id), { status: "closed", closedPrice: h, closedAt: Date.now() });
      resyncIfPublished(cid!, listing.id, company);
      if (listing.deal === "rent") setSaved({ ...listing, status: "closed", closedPrice: h, closedAt: Date.now() });
      else onClose();
    } catch (e) {
      setErr(errorText(e));
    }
  }
  return (
    <Modal open title={listing.deal === "sale" ? "تم البيع" : "تم التأجير"} onClose={onClose}>
      {saved ? (
        <div className="space-y-4" data-closed-next>
          <div className="flex items-center gap-3 rounded-2xl bg-saudi-50 p-4 text-saudi-700"><CheckCircle2 className="h-5 w-5 shrink-0" /> تم حفظ الصفقة.</div>
          <p className="text-sm text-slate-600">هل ستدير هذه الوحدة بعد تأجيرها؟ أنشئ عقد الإدارة الآن لتُجدول الدفعات وتبدأ تذكيرات المستأجر تلقائياً.</p>
          <div className="flex flex-wrap gap-2">
            <button className="btn-primary flex-1" onClick={() => onContract(saved)} data-closed-contract><FileSignature className="h-4 w-4" /> إنشاء عقد إدارة</button>
            <button className="btn-ghost flex-1 border border-slate-200" onClick={onClose}>لاحقاً</button>
          </div>
        </div>
      ) : (
      <form onSubmit={save} className="space-y-4">
        <p className="text-sm text-slate-500">{adTitle(listing)}. يدخل المبلغ في تحليل «المناطق الأكثر مبيعاً».</p>
        <Field label={listing.deal === "sale" ? "سعر البيع النهائي (ريال)" : "الإيجار السنوي النهائي (ريال)"}><input className="input num" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} autoFocus /></Field>
        <ErrorNote text={err} />
        <button className="btn-primary w-full">حفظ الصفقة</button>
      </form>
      )}
    </Modal>
  );
}

/* ───────── Leads ───────── */

type LeadDoc = Lead & { sentListings?: string[]; priceTold?: Record<string, number> };
const budgetText = (l: Lead) =>
  l.budgetMin && l.budgetMax ? `${riyalText(l.budgetMin)} – ${riyalText(l.budgetMax)} ريال` : l.budgetMax ? `حتى ${riyalText(l.budgetMax)} ريال` : l.budgetMin ? `من ${riyalText(l.budgetMin)} ريال` : "ميزانية مفتوحة";

function Leads({ leads, links, viewings, listings, loading, listingId, initialShow, onAll }: { leads: WithId<LeadDoc>[]; links: Record<string, LinkRow>; viewings: ViewingRow[]; listings: WithId<Listing>[]; loading: boolean; listingId: string; initialShow: "open" | "follow" | "office"; onAll: () => void }) {
  const ov = useZoneOverrides();
  const { cid, company } = useSession();
  const [edit, setEdit] = useState<WithId<LeadDoc> | "new" | null>(null);
  const [show, setShow] = useState<"open" | "follow" | "office" | "closed">(initialShow);
  const [importingContacts, setImportingContacts] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [fromText, setFromText] = useState(false);
  const [prefill, setPrefill] = useState<Partial<LeadFormState> | undefined>(undefined);
  /** Clients just added from text: shown alone, with their matching offers open. */
  const [added, setAdded] = useState<string[] | null>(null);
  const [q, setQ] = useState("");
  const [stage, setStage] = useState<LeadStatus | null>(null);
  const [booking, setBooking] = useState<WithId<LeadDoc> | null>(null);
  const [losing, setLosing] = useState<WithId<LeadDoc> | null>(null);
  const [linking, setLinking] = useState<WithId<LeadDoc> | null>(null);
  const { rows: lists } = useLeadLists();
  const [listId, setListId] = useState<string | null>(null);
  const [tagging, setTagging] = useState<string | null>(null);
  const [sort, setSortState] = useState<LeadSort>(() => { try { const v = localStorage.getItem("homen:leadSort"); return LEAD_SORTS.some((x) => x.key === v) ? (v as LeadSort) : "recent"; } catch { return "recent"; } });
  const setSort = (v: LeadSort) => { setSortState(v); try { localStorage.setItem("homen:leadSort", v); } catch { /* private mode */ } };
  const now = Date.now();
  const focusList = listingId ? listingId.split(",").map((id) => listings.find((l) => l.id === id)).filter((l): l is WithId<Listing> => !!l) : [];
  const focus = focusList.length === 1 ? focusList[0] : undefined;
  const multi = focusList.length > 1;
  const inTab = (x: LeadDoc, s: typeof show) => (s === "follow" ? needsFollowUp(x, now) : s === "office" ? isOfficeRequest(x) : (s === "closed") === !isOpenLead(x.status));
  // Search by name or phone (05…, 5…, 9665…) across all tabs.
  const term = q.trim();
  const digits = term.replace(/\D/g, "").replace(/^0/, "").replace(/^966/, "");
  const found = (x: LeadDoc) => x.name.includes(term) || (digits.length >= 3 && x.phone.includes(digits)) || (x.notes ?? "").includes(term);
  const rows = focus ? leads.filter((x) => matchesLead(focus, x, ov)) : multi ? leads.filter((x) => focusList.some((l) => matchesLead(l, x, ov))) : added ? leads.filter((x) => added.includes(x.id)) : term ? leads.filter(found) : listId ? leads.filter((x) => x.lists?.includes(listId)) : stage ? leads.filter((x) => x.status === stage) : leads.filter((x) => inTab(x, show));
  const sorted = focus || multi || added ? rows : sortLeads(rows, sort, (id) => nextViewingOf(viewings, id)?.at);
  const addedWithMatches = added ? rows.filter((x) => listings.some((l) => matchesLead(l, x, ov))).length : 0;
  const touched = (lead: WithId<LeadDoc>) => ({ contactedAt: Date.now(), ...(lead.status === "new" ? { status: "contacted" } : {}) });

  async function sent(lead: WithId<LeadDoc>, listing: WithId<Listing>) {
    await updateDoc(doc(db, "companies", cid!, "leads", lead.id), { sentListings: arrayUnion(listing.id), ...touched(lead) });
  }
  const logContact = (lead: WithId<LeadDoc>) => updateDoc(doc(db, "companies", cid!, "leads", lead.id), touched(lead));
  async function remove(lead: WithId<LeadDoc>) {
    if (!confirm(`حذف العميل «${lead.name}»؟`)) return;
    await deleteDoc(doc(db, "companies", cid!, "leads", lead.id));
    await removeClientLink(lead.linkToken);
  }
  const page = useClientLinkAttach();
  const SendLink = ({ lead, listing }: { lead: WithId<LeadDoc>; listing: WithId<Listing> }) => {
    const done = lead.sentListings?.includes(listing.id);
    return (
      <a className={done ? "btn-ghost px-3 py-1.5 text-xs" : "btn-saudi px-3 py-1.5 text-xs"} href={leadWhatsAppUrl(lead.phone, page.attach(lead, leadMessage(listing, lead, company?.displayName, company?.districtZones)))} target="_blank" rel="noreferrer" onClick={() => { page.ensure(lead); void sent(lead, listing); }} data-send-listing>
        <WaIcon className="h-3.5 w-3.5" /> {done ? "أُرسل · إرسال مجدداً" : "إرسال على واتساب"}
      </a>
    );
  };

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        {multi ? (
          <div className="text-sm" data-multi-focus>
            <span className="text-slate-500">عملاء يناسبهم </span><span className="font-bold"><span className="num">{focusList.length}</span> عروض أضفتها</span>
            <button className="ms-3 font-semibold text-brand-700" onClick={onAll}>كل العملاء</button>
          </div>
        ) : added && !focus ? (
          <div className="text-sm" data-added>
            <span className="font-bold">أُضيف <span className="num">{added.length}</span> {added.length === 1 ? "عميل" : "عملاء"}</span>
            <span className="text-slate-500"> · {addedWithMatches ? <><span className="num">{addedWithMatches}</span> منهم تناسبهم عروض لديك، أرسلها الآن</> : "لا عروض مناسبة لهم حالياً، وسننبهك عند إضافة عرض يناسبهم"}</span>
            <button className="ms-3 font-semibold text-brand-700" onClick={() => setAdded(null)}>كل العملاء</button>
          </div>
        ) : focus ? (
          <div className="text-sm">
            <span className="text-slate-500">عملاء يناسبهم: </span><span className="font-bold">{adTitle(focus)}</span>
            <button className="ms-3 font-semibold text-brand-700" onClick={onAll}>كل العملاء</button>
          </div>
        ) : (
          <div className="flex rounded-xl bg-white p-1 text-sm font-semibold ring-1 ring-slate-200">
            {(["open", "follow", "office", "closed"] as const).filter((s) => s !== "office" || show === "office" || leads.some(isOfficeRequest)).map((s) => (
              <button key={s} onClick={() => { setShow(s); setStage(null); setListId(null); }} data-lead-tab={s} className={`rounded-lg px-3 py-1.5 transition ${show === s && !stage && !listId ? "bg-ink-900 text-white" : (s === "follow" || s === "office") && leads.some((x) => inTab(x, s)) ? "text-amber-700 hover:text-ink-900" : "text-slate-500 hover:text-ink-900"}`}>
                {s === "open" ? "يبحثون الآن" : s === "follow" ? "يحتاج متابعة" : s === "office" ? "طلبات الصفحة" : "مُغلق"} <span className="num">({leads.filter((x) => inTab(x, s)).length})</span>
              </button>
            ))}
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <button className="btn-ghost" onClick={() => setImportingContacts(true)} data-contacts-open><Smartphone className="h-4 w-4" /> من جهات الجوال</button>
          <button className="btn-ghost" onClick={() => setFromText(true)}><FileText className="h-4 w-4" /> من نص طلب</button>
          <button className="btn-primary" onClick={() => { setPrefill(undefined); setEdit("new"); }}><Plus className="h-4 w-4" /> عميل جديد</button>
        </div>
      </div>
      {importingContacts && <ContactsImport known={leads.map((x) => x.phone)} onClose={() => setImportingContacts(false)} onDone={() => { setImportingContacts(false); setShow("open"); setStage(null); }} />}
      {!focus && !multi && !added && !term && leads.length > 0 && <Pipeline leads={leads} stage={stage} onStage={(s) => { setStage(s); setListId(null); }} />}
      {!focus && !multi && !added && leads.length > 0 && <ListsBar leads={leads} lists={lists} active={term ? null : listId} onPick={(id) => { setListId(id); setStage(null); setQ(""); }} />}
      {!focus && !multi && !added && !term && listId && lists.some((l) => l.id === listId) && <ListActions list={lists.find((l) => l.id === listId)!} members={rows} lists={lists} company={company?.displayName} />}
      {!focus && !multi && !added && leads.length > 0 && (
        <div className="mb-4 flex gap-2">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input className="input ps-9" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث باسم العميل أو جواله" aria-label="بحث العملاء" data-lead-search />
            {term && <span className="absolute end-3 top-1/2 -translate-y-1/2 text-xs text-slate-400"><span className="num">{rows.length}</span> نتيجة في كل العملاء</span>}
          </div>
          <label className="relative shrink-0">
            <span className="sr-only">ترتيب العملاء</span>
            <ArrowDownUp className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <select className="input w-auto ps-9 pe-8 text-sm" value={sort} onChange={(e) => setSort(e.target.value as LeadSort)} data-lead-sort>
              {LEAD_SORTS.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
            </select>
          </label>
        </div>
      )}
      {!loading && rows.length === 0 ? (
        <Empty>{term && !focus && !multi && !added ? `لا عميل باسم أو جوال «${term}».` : listId ? "لا عملاء في هذه القائمة بعد. اضغط زر القوائم على بطاقة أي عميل لإضافته." : stage ? `لا عملاء في مرحلة «${LEAD_STAGE[stage].label}».` : focus ? "لا عملاء يناسبهم هذا العرض حالياً." : show === "follow" ? `تواصلت مع كل عملائك خلال آخر ${FOLLOW_UP_DAYS} أيام.` : show === "office" ? "لا طلبات جديدة من صفحة المكتب. تختفي الطلبات من هنا بعد التواصل مع أصحابها." : show === "open" ? "سجّل من يبحث عن عقار: نوعه وحيّه وميزانيته، ويقترح النظام عليه العروض المناسبة تلقائياً." : "لا عملاء مغلقين."}</Empty>
      ) : (
        <div className="space-y-3">
          {sorted.map((lead) => {
            const matches = (multi ? focusList : listings).filter((l) => matchesLead(l, lead, ov));
            const expanded = openId === lead.id || !!focus || ((!!added || multi) && openId !== `-${lead.id}`);
            return (
              <article key={lead.id} className={`card relative overflow-hidden ${!isOpenLead(lead.status) ? "opacity-80" : ""}`} data-lead>
                <span className={`absolute inset-y-0 start-0 w-1 ${!isOpenLead(lead.status) ? "bg-slate-300" : needsFollowUp(lead, now) ? "bg-amber-400" : lead.deal === "sale" ? "bg-brand-400" : "bg-saudi-300"}`} aria-hidden="true" />
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 flex-1 items-start gap-3 max-sm:basis-full">
                    <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-base font-bold text-white shadow-sm ${lead.deal === "sale" ? "bg-ink-950" : "bg-saudi-500"}`} aria-hidden="true">{lead.name.trim().charAt(0) || "؟"}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-bold">{lead.name}{lead.source === "office" && <span className="ms-2 rounded bg-[#F1D78C]/60 px-2 py-0.5 align-middle text-[11px] font-semibold text-ink-900" data-lead-source>من صفحة المكتب</span>}</h3>
                      <StagePicker lead={lead} onLost={() => setLosing(lead)} />
                      <LeadListChips lead={lead} lists={lists} />
                    </div>
                    <a href={`tel:+${lead.phone}`} className="tap num mt-0.5 inline-flex items-center gap-1 text-xs text-slate-400 hover:text-brand-700"><Phone className="h-3 w-3" />{phoneText(lead.phone)}</a>
                    <div className="mt-2.5 flex flex-wrap gap-1.5 text-xs" data-wants aria-label={`يريد ${lead.categories.length ? lead.categories.join(" أو ") : "أي عقار"} ${dealLabel(lead.deal)} في ${lead.districts.length ? lead.districts.join("، ") : "أي حي"}`}>
                      <span className={`inline-flex items-center rounded-lg px-2 py-1 font-semibold ${lead.deal === "sale" ? "bg-brand-50 text-brand-800" : "bg-saudi-50 text-saudi-700"}`}>{dealLabel(lead.deal)}</span>
                      <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-slate-600">{(() => { const I = CATEGORY_ICON[lead.categories[0]] ?? Building; return <I className="h-3.5 w-3.5 text-slate-400" />; })()}{lead.categories.length ? lead.categories.join(" أو ") : "أي عقار"}</span>
                      <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-slate-600"><MapPin className="h-3.5 w-3.5 text-slate-400" />{lead.districts.length ? lead.districts.join("، ") : "أي حي"} · {lead.city}</span>
                      {!!lead.zones?.length && <span className="rounded-lg bg-amber-50 px-2 py-1 font-semibold text-amber-800" data-lead-zone-tag>{lead.zones.join(" أو ")} {lead.city}</span>}
                      {lead.grade && <span className="rounded-lg bg-saudi-50 px-2 py-1 font-semibold text-saudi-700" data-lead-grade-tag>فئة {lead.grade}</span>}
                      <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-slate-600"><Coins className="h-3.5 w-3.5 text-slate-400" /><span className="num">{budgetText(lead)}</span></span>
                    </div>
                    {lead.notes && <p className="mt-2 rounded-lg bg-sand-50 px-2.5 py-1.5 text-xs text-slate-500" data-lead-notes><MapText text={lead.notes} /></p>}
                    <ClientLinkLine lead={lead} link={links[lead.id]} listings={listings} />
                    {lead.status === "lost" && lead.lostReason && <p className="mt-2 text-xs text-slate-500" data-lost-text>السبب: {lead.lostReason}</p>}
                    {(() => { const v = nextViewingOf(viewings, lead.id); return v ? <LeadViewingLine v={v} /> : null; })()}
                    {isOpenLead(lead.status) && (() => {
                      const d = daysSinceContact(lead, now);
                      const late = needsFollowUp(lead, now);
                      const when = d === 0 ? "اليوم" : d === 1 ? "أمس" : d === 2 ? "قبل يومين" : d <= 10 ? `قبل ${d} أيام` : `قبل ${d} يوماً`;
                      return (
                        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs" data-follow={late ? "due" : "ok"}>
                          <span className={late ? "font-semibold text-amber-700" : "text-slate-400"}>{lead.contactedAt ? `آخر تواصل ${when}` : `أُضيف ${when} ولم يُتواصل معه`}</span>
                          {late && <a className="btn-saudi px-2.5 py-1 text-xs" href={leadWhatsAppUrl(lead.phone, page.attach(lead, followUpMessage(lead, company?.displayName)))} target="_blank" rel="noreferrer" onClick={() => { page.ensure(lead); void logContact(lead); }} data-follow-send><WaIcon className="h-3.5 w-3.5" /> متابعة على واتساب</a>}
                          {isOfficeRequest(lead) && (() => {
                            const picks = matches.slice(0, 3);
                            const text = page.attach(lead, officeReply(lead, picks.map((l) => ({ l, link: l.published ? publicUrl(cid!, l.id) : undefined })), company?.displayName || company?.name));
                            return <a className="btn-gold px-2.5 py-1 text-xs" href={leadWhatsAppUrl(lead.phone, text)} target="_blank" rel="noreferrer" onClick={() => { page.ensure(lead); void updateDoc(doc(db, "companies", cid!, "leads", lead.id), { ...touched(lead), ...(picks.length ? { sentListings: arrayUnion(...picks.map((l) => l.id)) } : {}) }); }} data-office-reply><WaIcon className="h-3.5 w-3.5" /> رد جاهز{picks.length ? ` بـ${picks.length} عروض` : ""}</a>;
                          })()}
                          <button className="font-semibold text-brand-700 hover:underline" onClick={() => logContact(lead)}>تواصلت معه</button>
                          <button className="inline-flex items-center gap-1 font-semibold text-violet-700 hover:underline" onClick={() => setBooking(lead)} data-book-viewing><CalendarPlus className="h-3.5 w-3.5" /> حجز معاينة</button>
                        </div>
                      );
                    })()}
                  </div>
                  </div>
                  <div className="flex items-center gap-1 max-sm:w-full max-sm:border-t max-sm:border-slate-100 max-sm:pt-3">
                    {focus ? <SendLink lead={lead} listing={focus} /> : (
                      <button className={`inline-flex items-center gap-1 rounded px-3 py-1 text-xs font-semibold transition max-sm:me-auto ${matches.length ? "bg-amber-50 text-amber-800 ring-1 ring-amber-200 hover:bg-amber-100" : "bg-slate-100 text-slate-500"}`} onClick={() => setOpenId(expanded ? (added || multi ? `-${lead.id}` : null) : lead.id)} disabled={!matches.length}>
                        <span className="num">{matches.length}</span> عرض مناسب{(() => { const u = matches.filter((l) => !lead.sentListings?.includes(l.id)).length; return u > 0 && <> · <span className="num">{u}</span> لم يُرسل</>; })()}
                      </button>
                    )}
                    <button className={`relative rounded-lg p-1.5 hover:bg-slate-100 ${links[lead.id] ? "text-brand-600" : "text-slate-400 hover:text-ink-900"}`} onClick={() => setLinking(lead)} aria-label="صفحة العميل" title="صفحة العميل الخاصة: عروضه المناسبة في رابط واحد" data-client-link-btn>
                      <Link2 className="h-4 w-4" />{clientActed(lead, links[lead.id]) && <span className="absolute end-0.5 top-0.5 h-2 w-2 rounded-full bg-rose-500" />}
                    </button>
                    <button className={`rounded-lg p-1.5 hover:bg-slate-100 ${lead.lists?.length ? "text-brand-600" : "text-slate-400 hover:text-ink-900"}`} onClick={() => setTagging(lead.id)} aria-label="القوائم" title="أضفه إلى قائمة" data-lead-lists-btn><Tags className="h-4 w-4" /></button>
                    <button className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-ink-900" onClick={() => setEdit(lead)} aria-label="تعديل"><Pencil className="h-4 w-4" /></button>
                    <button className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-red-600" onClick={() => remove(lead)} aria-label="حذف"><Trash2 className="h-4 w-4" /></button>
                  </div>
                </div>
                {!focus && expanded && matches.length > 0 && (
                  <ul className="mt-4 divide-y divide-slate-100 border-t border-slate-100" data-matches>
                    {matches.map((l) => (
                      <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                        <span className="flex min-w-0 items-center gap-2.5">
                          {l.thumb ? <img src={l.thumb} alt="" className="h-10 w-12 shrink-0 rounded-lg object-cover" /> : (() => { const I = CATEGORY_ICON[l.category] ?? Building; return <span className={`flex h-10 w-12 shrink-0 items-center justify-center rounded-lg text-white ${l.deal === "sale" ? "bg-ink-950" : "bg-saudi-500"}`}><I className="h-5 w-5" strokeWidth={1.6} /></span>; })()}
                          <span>{l.category} في {l.district} · <Money h={l.price} />{l.deal === "rent" && <span className="text-slate-400"> سنوياً</span>}</span>
                        </span>
                        <SendLink lead={lead} listing={l} />
                      </li>
                    ))}
                  </ul>
                )}
              </article>
            );
          })}
        </div>
      )}
      {edit && <LeadForm lead={edit === "new" ? null : edit} prefill={edit === "new" ? prefill : undefined} onSaved={prefill ? (id) => setAdded([id]) : undefined} onClose={() => { setEdit(null); setPrefill(undefined); }} />}
      {booking && <BookViewing lead={booking} listings={listings} onClose={() => setBooking(null)} />}
      {linking && (() => { const cur = leads.find((x) => x.id === linking.id) ?? linking; return <ClientLinkModal lead={cur} link={links[cur.id]} fits={listings.filter((l) => l.published && matchesLead(l, cur, ov)).length} listings={listings} onClose={() => setLinking(null)} />; })()}
      {tagging && leads.some((x) => x.id === tagging) && <ListPicker lead={leads.find((x) => x.id === tagging)!} lists={lists} onClose={() => setTagging(null)} />}
      {losing && <LostModal lead={losing} onClose={() => setLosing(null)} />}
      {fromText && <LeadTextImport leads={leads} onAdded={(ids) => { setFromText(false); setAdded(ids); }} onClose={() => setFromText(false)} onUse={(p) => { setFromText(false); setPrefill(p); setEdit("new"); }} />}
    </>
  );
}

type LeadFormState = { name: string; phone: string; deal: ListingDeal; city: string; categories: string[]; districts: string; zones: string[]; grade: string; budgetMin: string; budgetMax: string; notes: string; status: LeadStatus };

function leadToForm(l: ParsedLead, text: string): Partial<LeadFormState> {
  return {
    deal: l.deal, categories: l.categories, districts: l.districts.join("، "), ...(l.city ? { city: l.city } : {}),
    zones: l.zones ?? [], grade: l.grade ?? "",
    ...(l.name ? { name: l.name } : {}), ...(l.phone ? { phone: l.phone } : {}),
    budgetMin: l.budgetMin ? String(l.budgetMin / 100) : "", budgetMax: l.budgetMax ? String(l.budgetMax / 100) : "",
    notes: text.trim().replace(/\s+/g, " ").slice(0, 300),
  };
}
const budgetLabel = (l: Pick<ParsedLead, "budgetMin" | "budgetMax">) =>
  l.budgetMin && l.budgetMax ? `${riyalText(l.budgetMin)} – ${riyalText(l.budgetMax)} ريال` : l.budgetMax ? `حتى ${riyalText(l.budgetMax)} ريال` : "";

function LeadTextImport({ leads, onClose, onUse, onAdded }: { leads: Lead[]; onClose: () => void; onUse: (p: Partial<LeadFormState>) => void; onAdded: (ids: string[]) => void }) {
  const [text, setText] = useState("");
  const many = useMemo(() => findRequests(text), [text]);
  const l = useMemo(() => parseLeadText(text), [text]);
  const chips: [string, string | undefined][] = [
    ["يبحث عن", dealLabel(l.deal)], ["النوع", l.categories.join(" أو ") || undefined], ["الأحياء", l.districts.join("، ") || undefined], ["الجهة", l.zones?.join(" أو ") || undefined], ["الفئة", l.grade ? `فئة ${l.grade}` : undefined],
    ["المدينة", l.city], ["الميزانية", budgetLabel(l) || undefined], ["الجوال", l.phone],
  ];
  const useful = l.categories.length || l.districts.length || l.budgetMax;
  return (
    <Modal open title="عميل من نص طلب" onClose={onClose} wide>
      <p className="text-sm text-slate-500">الصق رسالة طلب مثل «أبغى شقة للإيجار في النرجس حدود 50 ألف»، أو ارفع محادثة قروب مصدّرة، ونستخرج نوع العقار والأحياء والميزانية والجوال. العروض في المحادثة تُتجاهل هنا.</p>
      <TextSource text={text} setText={setText} placeholder={"مثال:\nأبغى شقة للإيجار في النرجس أو الياسمين بالرياض\nحدود 50 ألف، جوالي 0551234567"} />
      {many.length >= 2 ? <BulkLeads found={many} leads={leads} onDone={onAdded} /> : <>
        {text.trim() && (
          <div className="mt-4 flex flex-wrap gap-1.5" data-lead-found>
            {chips.map(([k, v]) => (
              <span key={k} className={`rounded px-2.5 py-1 text-xs ${v ? "bg-brand-50 font-semibold text-brand-800 ring-1 ring-brand-200" : "bg-slate-100 text-slate-400"}`}>{k}{v && <>: {k === "الجوال" ? <span className="num">{v}</span> : v}</>}</span>
            ))}
          </div>
        )}
        <button className="btn-primary mt-5 w-full" disabled={!useful} onClick={() => onUse(leadToForm(l, text))}>متابعة لتعبئة العميل</button>
      </>}
    </Modal>
  );
}

function BulkLeads({ found, leads, onDone }: { found: FoundLead[]; leads: Lead[]; onDone: (ids: string[]) => void }) {
  const { cid, user } = useSession();
  const [city, setCity] = useState("");
  const [off, setOff] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const rows = useMemo(() => {
    const seen = new Set(leads.map((x) => `${x.phone}|${x.deal}`));
    return found.map((r) => {
      const lead = { ...r.lead, city: r.lead.city ?? (city.trim() || undefined) };
      const phone = lead.phone ? normalizePhone(lead.phone) : null;
      const missing = [...(phone ? [] : ["الجوال"]), ...(lead.city ? [] : ["المدينة"])];
      const key = phone ? `${phone}|${lead.deal}` : "";
      const dup = !!key && seen.has(key);
      if (key) seen.add(key);
      return { lead, phone, missing, dup, text: r.text };
    });
  }, [found, leads, city]);
  const chosen = rows.filter((r, i) => !r.missing.length && !r.dup && !off.has(i));
  async function add() {
    setBusy(true);
    setErr(null);
    try {
      const b = writeBatch(db);
      const now = Date.now();
      const ids: string[] = [];
      for (const r of chosen.slice(0, 400)) {
        const l = r.lead;
        const ref = doc(collection(db, "companies", cid!, "leads"));
        ids.push(ref.id);
        b.set(ref, {
          name: l.name || "عميل من واتساب", phone: r.phone, deal: l.deal, city: l.city, categories: l.categories, districts: l.districts, ...(l.zones?.length ? { zones: l.zones } : {}), ...(l.grade ? { grade: l.grade } : {}),
          budgetMin: l.budgetMin, budgetMax: l.budgetMax, notes: r.text.replace(/\s+/g, " ").slice(0, 300), status: "new", createdAt: now, createdBy: user!.uid,
        });
      }
      await b.commit();
      onDone(ids);
    } catch (e) {
      setErr(errorText(e));
      setBusy(false);
    }
  }
  return (
    <div className="mt-4" data-bulk>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="text-sm font-semibold">وجدنا <span className="num">{found.length}</span> طلبات عملاء</div>
        {found.some((r) => !r.lead.city) && (
          <label className="text-xs text-slate-500">
            مدينة الطلبات التي لا تذكرها
            <input className="input mt-1 w-44 py-1.5" list="sa-cities-bulk" value={city} onChange={(e) => setCity(e.target.value)} placeholder="مثل: الرياض" data-bulk-city />
            <datalist id="sa-cities-bulk">{SAUDI_CITIES.map((c) => <option key={c} value={c} />)}</datalist>
          </label>
        )}
      </div>
      <ul className="mt-3 max-h-[320px] divide-y divide-slate-100 overflow-y-auto rounded-xl ring-1 ring-slate-200">
        {rows.map((r, i) => {
          const ready = !r.missing.length && !r.dup;
          return (
            <li key={i} className={`flex items-start gap-3 p-3 text-sm ${ready ? "" : "bg-slate-50"}`} data-bulk-row={ready ? "ready" : r.dup ? "dup" : "missing"}>
              <input type="checkbox" className="mt-1 h-4 w-4 accent-brand-600" disabled={!ready} checked={ready && !off.has(i)} onChange={(e) => { const n = new Set(off); e.target.checked ? n.delete(i) : n.add(i); setOff(n); }} aria-label="إضافة هذا العميل" />
              <div className="min-w-0 flex-1">
                <div className="font-semibold">{r.lead.name || "عميل"} · {r.lead.categories.join(" أو ") || "عقار"} {dealLabel(r.lead.deal)}{r.lead.districts.length ? ` في ${r.lead.districts.join("، ")}` : ""}{r.lead.city ? ` · ${r.lead.city}` : ""}</div>
                <div className="mt-0.5 text-xs text-slate-500">{budgetLabel(r.lead)}{budgetLabel(r.lead) && r.phone && " · "}{r.phone && <span className="num">{phoneText(r.phone)}</span>}</div>
                <div className="mt-0.5 truncate text-xs text-slate-400">{r.text.replace(/\s+/g, " ").slice(0, 110)}</div>
                {r.dup && <div className="mt-1 text-xs font-semibold text-slate-500">موجود مسبقاً</div>}
                {!r.dup && r.missing.length > 0 && <div className="mt-1 text-xs font-semibold text-amber-700">ناقص: {r.missing.join("، ")}</div>}
              </div>
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-xs text-slate-400">الطلب بلا جوال لا يُضاف دفعة؛ الصق نصه وحده وأكمل الجوال في النموذج.</p>
      <ErrorNote text={err} />
      <button className="btn-primary mt-4 w-full" disabled={busy || !chosen.length} onClick={add} data-bulk-add>{busy ? "جارٍ الإضافة…" : `إضافة ${chosen.length} ${chosen.length === 1 ? "عميل" : "عملاء"}`}</button>
    </div>
  );
}

function LeadForm({ lead, prefill, onClose, onSaved }: { lead: WithId<LeadDoc> | null; prefill?: Partial<LeadFormState>; onClose: () => void; onSaved?: (id: string) => void }) {
  const { cid, user } = useSession();
  const unitKinds = useUnitKinds();
  const [f, setF] = useState(() => ({
    name: lead?.name ?? "", phone: phoneText(lead?.phone), deal: lead?.deal ?? ("sale" as ListingDeal), city: lead?.city ?? "الرياض",
    categories: lead?.categories ?? ([] as string[]), districts: lead?.districts.join("، ") ?? "",
    zones: lead?.zones ?? ([] as string[]), grade: lead?.grade ?? "",
    budgetMin: lead?.budgetMin ? String(lead.budgetMin / 100) : "", budgetMax: lead?.budgetMax ? String(lead.budgetMax / 100) : "",
    notes: lead?.notes ?? "", status: lead?.status ?? ("new" as LeadStatus),
    ...(lead ? {} : prefill),
  }));
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const toggle = (c: string) => setF({ ...f, categories: f.categories.includes(c) ? f.categories.filter((x) => x !== c) : [...f.categories, c] });
  async function save(e: React.FormEvent) {
    e.preventDefault();
    const phone = normalizePhone(f.phone);
    if (!phone) return setErr("رقم الجوال غير صحيح");
    const budgetMin = f.budgetMin.trim() ? toHalalas(f.budgetMin) : 0;
    const budgetMax = f.budgetMax.trim() ? toHalalas(f.budgetMax) : 0;
    if (budgetMin < 0 || budgetMax < 0 || (budgetMax && budgetMin > budgetMax)) return setErr("الميزانية غير صحيحة");
    const data = { name: f.name.trim(), phone, deal: f.deal, city: f.city.trim(), categories: f.categories, districts: parseDistricts(f.districts), zones: f.zones, grade: f.grade, budgetMin, budgetMax, notes: f.notes.trim(), status: f.status };
    setBusy(true);
    setErr(null);
    try {
      if (lead) await updateDoc(doc(db, "companies", cid!, "leads", lead.id), data);
      else { const ref = await addDoc(collection(db, "companies", cid!, "leads"), { ...data, createdAt: Date.now(), createdBy: user!.uid }); onSaved?.(ref.id); }
      onClose();
    } catch (e) {
      setErr(errorText(e));
      setBusy(false);
    }
  }
  return (
    <Modal open title={lead ? "تعديل العميل" : "عميل جديد"} onClose={onClose} wide>
      <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
        <Field label="الاسم"><input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required maxLength={80} /></Field>
        <Field label="الجوال"><input className="input num" inputMode="tel" placeholder="05XXXXXXXX" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} required /></Field>
        <Field label="يبحث عن">
          <div className="flex rounded-xl bg-slate-100 p-1 text-sm font-semibold">
            {(["sale", "rent"] as const).map((d) => <button type="button" key={d} onClick={() => setF({ ...f, deal: d })} className={`flex-1 rounded-lg py-2 ${f.deal === d ? "bg-white text-ink-900 shadow-sm" : "text-slate-500"}`}>{d === "sale" ? "شراء" : "استئجار"}</button>)}
          </div>
        </Field>
        <Field label="المدينة"><input className="input" list="sa-cities-l" value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} required /></Field>
        <div className="sm:col-span-2">
          <span className="label">نوع العقار <span className="font-normal text-slate-400">(بدون اختيار = أي نوع)</span></span>
          <div className="flex flex-wrap gap-2">
            {categoryOptions(unitKinds.custom, ...f.categories).map((c) => <button type="button" key={c} onClick={() => toggle(c)} className={`rounded px-3 py-1 text-sm ring-1 ${f.categories.includes(c) ? "bg-ink-900 text-white ring-ink-900" : "bg-white text-slate-600 ring-slate-200"}`}>{c}</button>)}
          </div>
        </div>
        <div className="sm:col-span-2">
          <Field label="الأحياء المطلوبة" hint="افصل بينها بفاصلة. فارغ = أي حي في المدينة"><input className="input" value={f.districts} onChange={(e) => setF({ ...f, districts: e.target.value })} placeholder="النرجس، الملقا" /></Field>
        </div>
        <div>
          <span className="label">الجهة <span className="font-normal text-slate-400">(بدون = أي جهة)</span></span>
          <div className="flex flex-wrap gap-1.5" data-lead-zones>
            {ZONES.map((z) => <button type="button" key={z} data-zone={z} aria-pressed={f.zones.includes(z)} onClick={() => setF({ ...f, zones: f.zones.includes(z) ? f.zones.filter((x) => x !== z) : [...f.zones, z] })} className={`rounded px-3 py-1 text-sm ring-1 ${f.zones.includes(z) ? "bg-ink-900 text-white ring-ink-900" : "bg-white text-slate-600 ring-slate-200"}`}>{z}</button>)}
          </div>
        </div>
        <div>
          <span className="label">الفئة</span>
          <div className="flex rounded-xl bg-slate-100 p-1 text-sm font-semibold" data-lead-grade>
            {["", ...GRADES].map((g) => <button type="button" key={g || "any"} data-grade={g || "any"} onClick={() => setF({ ...f, grade: g })} className={`flex-1 rounded-lg py-1.5 ${f.grade === g ? "bg-white text-ink-900 shadow-sm" : "text-slate-500"}`}>{g || "أي فئة"}</button>)}
          </div>
        </div>
        <Field label={f.deal === "sale" ? "الميزانية من (ريال)" : "الإيجار السنوي من (ريال)"}><input className="input num" inputMode="decimal" value={f.budgetMin} onChange={(e) => setF({ ...f, budgetMin: e.target.value })} /></Field>
        <Field label="إلى (ريال)" hint="نقترح ما يزيد عليها حتى 10% للتفاوض"><input className="input num" inputMode="decimal" value={f.budgetMax} onChange={(e) => setF({ ...f, budgetMax: e.target.value })} /></Field>
        <div className="sm:col-span-2"><Field label="ملاحظات"><textarea className="input min-h-[70px]" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field></div>
        {lead && (
          <Field label="الحالة">
            <select className="input" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value as LeadStatus })}>{(Object.keys(LEAD_STAGE) as LeadStatus[]).map((k) => <option key={k} value={k}>{LEAD_STAGE[k].label}</option>)}</select>
          </Field>
        )}
        <div className="space-y-3 sm:col-span-2">
          <ErrorNote text={err} />
          <button className="btn-primary w-full" disabled={busy}>{busy ? "جارٍ الحفظ…" : "حفظ العميل"}</button>
        </div>
      </form>
      <datalist id="sa-cities-l">{SAUDI_CITIES.map((c) => <option key={c} value={c} />)}</datalist>
    </Modal>
  );
}

/* ───────── Ads ───────── */

const PLATFORMS: { key: AdPlatform; label: string; brand: Brand }[] = [
  { key: "whatsapp", label: "واتساب (قروبات وقنوات)", brand: "WhatsApp" },
  { key: "instagram", label: "إنستقرام", brand: "Instagram" },
  { key: "x", label: "X (تويتر)", brand: "X" },
];

function Ads({ listings, pick, onPick }: { listings: WithId<Listing>[]; pick: string; onPick: (id: string) => void }) {
  const { company, cid } = useSession();
  const active = listings.filter((l) => l.status === "active");
  const listing = listings.find((l) => l.id === pick) || active[0] || listings[0];
  const [texts, setTexts] = useState<Record<AdPlatform, string>>({ whatsapp: "", instagram: "", x: "" });
  const [copied, setCopied] = useState<string | null>(null);
  const [image, setImage] = useState<Blob | null>(null);
  const [ai, setAi] = useState<"busy" | "done" | null>(null);
  const [aiErr, setAiErr] = useState<string | null>(null);
  const link = listing?.published ? publicUrl(cid!, listing.id) : "";
  // The WhatsApp text's link says it came from WhatsApp, so the card's statistics can tell.
  // The card page has the map, and WhatsApp previews the first link: keep the card's link the only one.
  const withLink = (t: string, wa = false) => (link && !t.includes(link) ? `${withoutMapLine(t)}\n\nالصور والتفاصيل: ${wa ? tagged(link, "wa") : link}` : t);
  const build = (l: Listing) => ({ whatsapp: withLink(adText(l, "whatsapp", company?.displayName, company?.districtZones), true), instagram: adText(l, "instagram", company?.displayName, company?.districtZones), x: withLink(adText(l, "x", company?.displayName, company?.districtZones)) });
  const templates = () => listing && setTexts(build(listing));
  async function improve() {
    setAi("busy");
    setAiErr(null);
    try {
      const r = await call<{ listingId: string }, Record<AdPlatform, string>>("improveAd")({ listingId: listing!.id });
      setTexts({ ...r, whatsapp: withLink(r.whatsapp, true), x: withLink(r.x) });
      setAi("done");
    } catch (e) {
      setAiErr(errorText(e));
      setAi(null);
    }
  }
  useEffect(() => {
    if (!listing) return;
    setAi(null);
    setTexts(build(listing));
  }, [listing?.id, listing && JSON.stringify(listing), company?.displayName]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!listing) return <Empty>أضف عرضاً أولاً من تبويب «العروض»، ثم ارجع هنا لتجهيز إعلانه.</Empty>;
  async function copy(k: string, t: string) {
    await navigator.clipboard.writeText(t);
    setCopied(k);
    setTimeout(() => setCopied(null), 1800);
  }
  const file = () => (image ? new File([image], `homen-ad.png`, { type: "image/png" }) : null);
  const canShareFiles = typeof navigator !== "undefined" && !!navigator.canShare && !!image && navigator.canShare({ files: [file()!] });
  async function share(t: string) {
    try {
      await navigator.share(canShareFiles ? { files: [file()!], text: t } : { text: t });
    } catch { /* closed by the user */ }
  }
  function download() {
    if (!image) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(image);
    a.download = `اعلان-${listing!.category}-${listing!.district}.png`;
    a.click();
    URL.revokeObjectURL(a.href);
  }
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end gap-3">
        <Field label="العرض">
          <select className="input min-w-[260px]" value={listing.id} onChange={(e) => onPick(e.target.value)}>
            {listings.map((l) => <option key={l.id} value={l.id}>{adTitle(l)}{l.status === "closed" ? " (مغلق)" : ""}</option>)}
          </select>
        </Field>
        <button className="btn-brand" onClick={improve} disabled={ai === "busy"}>
          {ai === "busy" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wand2 className="h-4 w-4" />} حسّن بالذكاء الاصطناعي
        </button>
        {ai === "done" && <button className="btn-ghost" onClick={() => { templates(); setAi(null); }}>استعادة القالب</button>}
      </div>
      <ErrorNote text={aiErr} />
      <PublicLinkCard listing={listing} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-4">
          {PLATFORMS.map((p) => {
            const t = texts[p.key];
            const over = p.key === "x" && [...t].length > 280;
            return (
              <section key={p.key} className="card">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <h3 className="flex items-center gap-2 font-bold"><AppBadge name={p.brand} className="h-7 w-7" />{p.label}</h3>
                  {p.key === "x" && <span className={`num text-xs ${over ? "text-red-600" : "text-slate-400"}`}>{[...t].length}/280</span>}
                </div>
                <textarea className="input min-h-[150px] leading-7" value={t} onChange={(e) => setTexts({ ...texts, [p.key]: e.target.value })} aria-label={`نص إعلان ${p.label}`} />
                <div className="mt-3 flex flex-wrap gap-2">
                  <button className="btn-ghost" onClick={() => copy(p.key, t)}><Copy className="h-4 w-4" /> {copied === p.key ? "تم النسخ" : "نسخ النص"}</button>
                  {p.key === "whatsapp" && <a className="btn bg-[#25D366] text-white hover:bg-[#1EBE5A]" href={shareUrl("whatsapp", t)} target="_blank" rel="noreferrer" data-ad-wa><WaIcon className="h-4 w-4" /> فتح واتساب واختيار القروب</a>}
                  {p.key === "x" && <a className={`btn bg-black text-white hover:bg-black/85 dark:bg-white dark:text-black ${over ? "pointer-events-none opacity-50" : ""}`} href={shareUrl("x", t)} target="_blank" rel="noreferrer" data-ad-x><BrandIcon name="X" color="currentColor" className="h-4 w-4" /> نشر على X</a>}
                  {p.key === "instagram" && <button className="btn bg-gradient-to-tr from-[#F58529] via-[#DD2A7B] to-[#8134AF] text-white hover:opacity-90" onClick={download} disabled={!image} data-ad-ig><BrandIcon name="Instagram" color="currentColor" className="h-4 w-4" /> تنزيل الصورة لإنستقرام</button>}
                  {typeof navigator !== "undefined" && "share" in navigator && <button className="btn-ghost" onClick={() => share(t)}><Share2 className="h-4 w-4" /> مشاركة{canShareFiles ? " مع الصورة" : ""}</button>}
                </div>
              </section>
            );
          })}
          <p className="text-xs leading-6 text-slate-400">
            واتساب لا يسمح بالنشر الآلي في القروبات والقنوات، فزر واتساب يفتح التطبيق بالنص جاهزاً وتختار القروب أو القناة. في إنستقرام: نزّل الصورة وانسخ النص، أو اضغط «مشاركة» من الجوال لاختيار إنستقرام مباشرة.
          </p>
        </div>
        <AdImage listing={listing} listingId={listing.id} company={company?.displayName || ""} onImage={setImage} onDownload={download} />
      </div>
    </div>
  );
}

const loadImage = (src: string) => new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = src; });

/** A square 1080×1080 ad card drawn in the browser (optionally over a photo from the device; nothing is uploaded). */
function AdImage({ listing, listingId, company, onImage, onDownload }: { listing: Listing; listingId: string; company: string; onImage: (b: Blob | null) => void; onDownload: () => void }) {
  const ov = useZoneOverrides();
  const { cid } = useSession();
  const canvas = useRef<HTMLCanvasElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [local, setLocal] = useState<string | null>(null);
  // The listing's saved photo, used until another one is picked on this device.
  const [saved, setSaved] = useState<string | null>(null);
  const [useSaved, setUseSaved] = useState(true);
  useEffect(() => {
    setSaved(null); setUseSaved(true);
    if (!listing.thumb || !cid) return;
    let stop = false;
    getDoc(doc(db, "companies", cid, "listingPhotos", listingId)).then((d) => { if (!stop) setSaved((d.data()?.data as string) || listing.thumb || null); }).catch(() => !stop && setSaved(listing.thumb || null));
    return () => { stop = true; };
  }, [cid, listingId, listing.thumb]);
  const photo = local ?? (useSaved ? saved : null);
  const setPhoto = (v: string | null) => { if (v === null) { setLocal(null); setUseSaved(false); } else setLocal(v); };
  useEffect(() => () => { if (local) URL.revokeObjectURL(local); }, [local]);
  useEffect(() => {
    let stop = false;
    (async () => {
      const c = canvas.current;
      if (!c) return;
      await Promise.all([...["700 80px", "600 40px", "500 32px"].map((w) => `${w} "Alexandria"`), '700 84px "Masmak"'].map((f) => document.fonts?.load(f).catch(() => null)));
      const img = photo ? await loadImage(photo).catch(() => null) : null;
      if (stop) return;
      const W = 1080, P = 72, ctx = c.getContext("2d")!;
      // The headline and price take the brand display face (Masmak); everything else stays Alexandria.
      const font = (w: number, s: number) => (w >= 700 && s >= 80 ? `700 ${s}px "Masmak", "Alexandria", system-ui, sans-serif` : `${w} ${s}px "Alexandria", system-ui, sans-serif`);
      ctx.clearRect(0, 0, W, W);
      if (img) {
        const k = Math.max(W / img.width, W / img.height);
        ctx.drawImage(img, (W - img.width * k) / 2, (W - img.height * k) / 2, img.width * k, img.height * k);
        const g = ctx.createLinearGradient(0, W * 0.3, 0, W);
        g.addColorStop(0, "rgba(10,31,31,0)");
        g.addColorStop(0.55, "rgba(10,31,31,0.8)");
        g.addColorStop(1, "rgba(10,31,31,0.97)");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, W);
      } else {
        const g = ctx.createLinearGradient(0, 0, W, W);
        g.addColorStop(0, "#07130D");
        g.addColorStop(1, "#134530");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, W);
        ctx.strokeStyle = "rgba(48,164,108,0.10)";
        ctx.lineWidth = 2;
        for (let y = 0; y < W + 60; y += 60) for (let x = 0; x < W + 100; x += 100) { ctx.beginPath(); ctx.moveTo(x, y + 60); ctx.lineTo(x + 50, y); ctx.lineTo(x + 100, y + 60); ctx.stroke(); }
      }
      ctx.direction = "rtl";
      ctx.textAlign = "right";
      ctx.textBaseline = "alphabetic";
      // Deal badge
      const badge = dealLabel(listing.deal);
      ctx.font = font(700, 40);
      const bw = ctx.measureText(badge).width + 64;
      ctx.fillStyle = listing.deal === "sale" ? "#258A59" : "#0B1A12";
      ctx.beginPath(); ctx.roundRect(W - P - bw, P, bw, 76, 38); ctx.fill();
      ctx.fillStyle = "#fff"; ctx.fillText(badge, W - P - 32, P + 52);
      // Title, place, price, specs
      let y = img ? 640 : 430;
      ctx.fillStyle = "#fff"; ctx.font = font(700, 84);
      ctx.fillText(`${listing.category} في ${listing.district}`, W - P, y, W - 2 * P);
      y += 66; ctx.font = font(500, 40); ctx.fillStyle = "#9FE5E1";
      { const z = zoneOf(listing, ov); ctx.fillText([z ? `${z} ${listing.city}` : listing.city, gradeOf(listing, ov) && `فئة ${gradeOf(listing, ov)}`].filter(Boolean).join("  ·  "), W - P, y, W - 2 * P); }
      y += 110; ctx.font = font(700, 92); ctx.fillStyle = "#fff";
      ctx.fillText(`${riyalText(listing.price)} ريال${listing.deal === "rent" ? " / سنوياً" : ""}`, W - P, y, W - 2 * P);
      if (isReduced(listing)) {
        // «سعر مخفّض» tag and the old price struck through, under the new price.
        y += 62; ctx.font = font(700, 38);
        const tag = "سعر مخفّض", tw = ctx.measureText(tag).width + 40;
        ctx.fillStyle = "#E5484D"; ctx.beginPath(); ctx.roundRect(W - P - tw, y - 44, tw, 60, 30); ctx.fill();
        ctx.fillStyle = "#fff"; ctx.fillText(tag, W - P - 20, y - 2);
        const old = `${riyalText(listing.previousPrice!)} ريال`;
        ctx.font = font(500, 40); ctx.fillStyle = "rgba(255,255,255,0.7)";
        const ox = W - P - tw - 24, ow = ctx.measureText(old).width;
        ctx.fillText(old, ox, y - 2);
        ctx.fillRect(ox - ow, y - 16, ow, 3);
      }
      const sp = [listing.areaSqm && `${listing.areaSqm} م²`, listing.rooms && `${listing.rooms} غرف`, listing.baths && `${listing.baths} دورات مياه`].filter(Boolean).join("   ·   ");
      if (sp) { y += 70; ctx.font = font(500, 40); ctx.fillStyle = "rgba(255,255,255,0.85)"; ctx.fillText(sp, W - P, y, W - 2 * P); }
      // Footer
      ctx.fillStyle = "rgba(255,255,255,0.18)"; ctx.fillRect(P, W - 150, W - 2 * P, 2);
      ctx.font = font(600, 40); ctx.fillStyle = "#fff";
      ctx.fillText(company, W - P, W - 82, (W - 2 * P) * 0.55);
      if (listing.contactPhone) { ctx.textAlign = "left"; ctx.direction = "ltr"; ctx.fillText(listing.contactPhone, P, W - 82); }
      if (listing.adLicense) { ctx.direction = "rtl"; ctx.textAlign = "right"; ctx.font = font(500, 26); ctx.fillStyle = "rgba(255,255,255,0.6)"; ctx.fillText(`ترخيص الإعلان ${listing.adLicense}`, W - P, W - 40); }
      c.toBlob((b) => !stop && onImage(b), "image/png");
    })();
    return () => { stop = true; };
  }, [listing, company, photo]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <section className="card h-fit lg:sticky lg:top-6">
      <h3 className="mb-3 font-bold">صورة الإعلان</h3>
      <canvas ref={canvas} width={1080} height={1080} className="aspect-square w-full rounded-xl ring-1 ring-slate-200" aria-label="معاينة صورة الإعلان" />
      <div className="mt-3 flex flex-wrap gap-2 [&>*]:flex-1">
        <button className="btn-ghost" onClick={() => input.current?.click()}><ImagePlus className="h-4 w-4" /> {photo ? "تغيير الصورة" : "إضافة صورة العقار"}</button>
        <button className="btn-primary" onClick={onDownload}><Download className="h-4 w-4" /> تنزيل</button>
      </div>
      {photo && <button className="mt-2 w-full text-xs text-slate-400 hover:text-red-600" onClick={() => setPhoto(null)}>إزالة الصورة</button>}
      <input ref={input} type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) setPhoto(URL.createObjectURL(f)); e.target.value = ""; }} />
      <p className="mt-2 text-[11px] text-slate-400">{local ? "هذه الصورة من جهازك لهذا الإعلان فقط؛ لحفظها مع العرض أضفها من «تعديل العرض»." : saved && useSaved ? "صورة العرض المحفوظة. " : "أضف صورة للعرض من «تعديل العرض» لتظهر هنا دائماً. "}مقاس 1080×1080 مناسب لإنستقرام وواتساب وX.</p>
    </section>
  );
}

/* ───────── Prices (AI estimate) ───────── */

const TREND = {
  up: { label: "صاعد", icon: TrendingUp, tone: "text-saudi-300" },
  flat: { label: "مستقر", icon: Minus, tone: "text-slate-200" },
  down: { label: "هابط", icon: TrendingDown, tone: "text-red-300" },
  unknown: { label: "غير واضح", icon: Minus, tone: "text-slate-300" },
} as const;
const CONFIDENCE = { low: { label: "ثقة منخفضة", tone: "bg-amber-100 text-amber-800" }, medium: { label: "ثقة متوسطة", tone: "bg-brand-100 text-brand-800" }, high: { label: "ثقة عالية", tone: "bg-saudi-100 text-saudi-700" } } as const;

function useAnalyze() {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [report, setReport] = useState<MarketReport | null>(null);
  async function run(q: { city: string; district: string; category: string; deal: ListingDeal; fresh?: boolean }) {
    setBusy(true);
    setErr(null);
    try {
      setReport(await call<typeof q, MarketReport>("analyzeMarket")(q));
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  return { busy, err, report, setReport, run };
}

function QueryForm({ withDistrict, busy, onRun, initial }: { withDistrict: boolean; busy: boolean; onRun: (q: { city: string; district: string; category: string; deal: ListingDeal }) => void; initial?: { city: string; district: string; category: string; deal: ListingDeal } }) {
  const [q, setQ] = useState(initial ?? { city: "الرياض", district: "", category: "شقة", deal: "sale" as ListingDeal });
  return (
    <form className={`card grid gap-3 sm:grid-cols-2 ${withDistrict ? "lg:grid-cols-5" : "lg:grid-cols-4"} lg:items-end`} onSubmit={(e) => { e.preventDefault(); onRun(q); }}>
      <Field label="الصفقة">
        <select className="input" value={q.deal} onChange={(e) => setQ({ ...q, deal: e.target.value as ListingDeal })}><option value="sale">بيع</option><option value="rent">إيجار</option></select>
      </Field>
      <Field label="نوع العقار"><select className="input" value={q.category} onChange={(e) => setQ({ ...q, category: e.target.value })}>{LISTING_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></Field>
      <Field label="المدينة"><input className="input" list="sa-cities-q" value={q.city} onChange={(e) => setQ({ ...q, city: e.target.value })} required /></Field>
      {withDistrict && <Field label="الحي"><input className="input" value={q.district} onChange={(e) => setQ({ ...q, district: e.target.value })} placeholder="مثل: النرجس" required /></Field>}
      <button className="btn-primary h-[42px]" disabled={busy}>{busy ? <><Loader2 className="h-4 w-4 animate-spin" /> يحلّل…</> : <><Wand2 className="h-4 w-4" /> حلّل</>}</button>
      <datalist id="sa-cities-q">{SAUDI_CITIES.map((c) => <option key={c} value={c} />)}</datalist>
    </form>
  );
}

function Prices({ initial, listings }: { initial?: { city: string; district: string; category: string; deal: ListingDeal }; listings: WithId<Listing>[] }) {
  const a = useAnalyze();
  const top = useRef<HTMLDivElement>(null);
  const { rows: history } = useCompanyCollection<MarketReport & { askedAt: number }>("marketReports", [orderBy("askedAt", "desc"), limit(8)]);
  return (
    <div className="space-y-6">
      <Suspense fallback={<div className="card h-[min(70vh,620px)] animate-pulse" />}>
        <PriceMap listings={listings} onAnalyze={(q) => { a.run(q); top.current?.scrollIntoView({ behavior: "smooth", block: "start" }); }} />
      </Suspense>
      <div ref={top} className="scroll-mt-4" />
      <QueryForm withDistrict busy={a.busy} onRun={a.run} initial={initial} />
      {a.busy && <Researching />}
      <ErrorNote text={a.err} />
      {a.report && !a.busy && <ReportView r={a.report} onRefresh={() => a.run({ ...a.report!, fresh: true })} />}
      {history.length > 0 && (
        <section className="card">
          <h3 className="mb-3 font-bold">تحليلات سابقة</h3>
          <ul className="divide-y divide-slate-100 text-sm">
            {history.map((h) => (
              <li key={h.id}>
                <button className="flex w-full items-center justify-between gap-3 py-2.5 text-start hover:text-brand-700" onClick={() => a.setReport(h)}>
                  <span>{h.category} {h.deal === "sale" ? "للبيع" : "للإيجار"} · {h.district ? `${h.district}، ` : ""}{h.city}</span>
                  <span className="num shrink-0 text-xs text-slate-400">{new Date(h.askedAt).toLocaleDateString("en-CA")}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function Researching() {
  return (
    <div className="card flex items-center gap-4">
      <Loader2 className="h-6 w-6 shrink-0 animate-spin text-brand-500" />
      <div>
        <div className="font-semibold">نبحث في مصادر السوق…</div>
        <div className="text-sm text-slate-500">مؤشرات الصفقات ومنصات الإعلانات والأخبار العقارية. قد يستغرق دقيقة.</div>
      </div>
    </div>
  );
}

function ReportView({ r, onRefresh }: { r: MarketReport; onRefresh: () => void }) {
  const t = TREND[r.trend];
  const unit = r.priceUnit === "sqm" ? "ريال / م²" : "ريال سنوياً";
  return (
    <section className="space-y-4">
      <div className="rounded-3xl bg-ink-900 p-6 text-white sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-sm text-slate-400">{r.category} {r.deal === "sale" ? "للبيع" : "للإيجار"} · {r.district ? `حي ${r.district}، ` : ""}{r.city}</div>
            <div className="mt-1 text-xs text-slate-500">تقدير بالذكاء الاصطناعي من مصادر الويب · <span className="num">{new Date(r.createdAt).toLocaleDateString("en-CA")}</span></div>
          </div>
          <span className="flex items-center gap-2"><Badge tone={CONFIDENCE[r.confidence].tone}>{CONFIDENCE[r.confidence].label}</Badge>
            <button className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white" onClick={onRefresh} title="تحليل جديد" aria-label="تحليل جديد"><RefreshCw className="h-4 w-4" /></button>
          </span>
        </div>
        {r.range ? (
          <div className="mt-6 grid grid-cols-3 gap-4 text-center">
            {([["الأدنى", r.range.low], ["المعتاد", r.range.typical], ["الأعلى", r.range.high]] as const).map(([l, v], i) => (
              <div key={l} className={i === 1 ? "rounded-2xl bg-white/5 py-3 ring-1 ring-white/10" : "py-3"}>
                <div className="text-xs text-slate-400">{l}</div>
                <div className={`num mt-1 font-bold ${i === 1 ? "text-3xl text-brand-300" : "text-xl"}`}>{v.toLocaleString("en-US")}</div>
                <div className="text-[11px] text-slate-500">{unit}</div>
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-6 text-sm text-amber-300">لم نجد بيانات كافية لنطاق سعري موثوق لهذا الحي.</p>
        )}
        <div className={`mt-5 flex items-center gap-2 text-sm font-semibold ${t.tone}`}><t.icon className="h-4 w-4" /> الاتجاه: {t.label} <span className="font-normal text-slate-400">— {r.trendNote}</span></div>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card space-y-3">
          <h3 className="font-bold">الخلاصة</h3>
          <p className="text-sm leading-7 text-slate-600">{r.summary}</p>
          {r.tips.length > 0 && <ul className="space-y-1.5 text-sm text-slate-600">{r.tips.map((x) => <li key={x} className="flex gap-2"><CheckCircle2 className="mt-1 h-4 w-4 shrink-0 text-brand-500" />{x}</li>)}</ul>}
        </div>
        <TopDistricts r={r} />
      </div>
      {r.sources.length > 0 && (
        <div className="card">
          <h3 className="mb-2 font-bold">المصادر</h3>
          <ul className="space-y-1 text-sm">{r.sources.filter((s) => safeHref(s.url)).map((s) => <li key={s.url}><a className="text-brand-700 hover:underline" href={safeHref(s.url)} target="_blank" rel="noreferrer noopener">{s.title}</a></li>)}</ul>
        </div>
      )}
      <p className="text-xs text-slate-400">الأرقام تقديرية للاسترشاد في التسعير، وليست تقييماً معتمداً.</p>
    </section>
  );
}

function TopDistricts({ r }: { r: MarketReport }) {
  return (
    <div className="card">
      <h3 className="mb-3 font-bold">الأحياء الأكثر نشاطاً في {r.city}</h3>
      {r.topDistricts.length === 0 ? <p className="text-sm text-slate-400">لا بيانات كافية.</p> : (
        <ol className="space-y-2.5 text-sm">
          {r.topDistricts.map((d, i) => (
            <li key={d.name} className="flex gap-3">
              <span className="num flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-50 text-xs font-bold text-brand-800">{i + 1}</span>
              <span><span className="font-semibold">{d.name}</span> <span className="text-slate-500">— {d.note}</span></span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

/* ───────── Areas ───────── */

function Areas({ listings, leads }: { listings: WithId<Listing>[]; leads: WithId<Lead>[] }) {
  const a = useAnalyze();
  const [deal, setDeal] = useState<ListingDeal>("sale");
  const tally = useMemo(() => districtTally(listings, deal), [listings, deal]);
  return (
    <div className="space-y-6">
      <Suspense fallback={<div className="card h-[min(70vh,620px)] animate-pulse" />}>
        <DemandMap listings={listings} leads={leads} />
      </Suspense>
      <section className="card">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="font-bold">من صفقاتك</h3>
            <p className="text-xs text-slate-400">العروض التي ضغطت عليها «تمت الصفقة»، حسب الحي</p>
          </div>
          <div className="flex rounded-xl bg-white p-1 text-sm font-semibold ring-1 ring-slate-200">
            {(["sale", "rent"] as const).map((d) => <button key={d} onClick={() => setDeal(d)} className={`rounded-lg px-3 py-1.5 ${deal === d ? "bg-ink-900 text-white" : "text-slate-500"}`}>{d === "sale" ? "بيع" : "إيجار"}</button>)}
          </div>
        </div>
        {tally.length === 0 ? <p className="text-sm text-slate-400">لا صفقات مغلقة بعد.</p> : (
          <div className="grid gap-6 lg:grid-cols-2">
            <BarList rows={tally.slice(0, 8).map((t) => ({ key: `${t.city}|${t.district}`, label: `${t.district}، ${t.city}`, value: t.deals }))} format={(v) => `${v} صفقة`} />
            <table className="stack w-full">
              <thead><tr><th className="th">الحي</th><th className="th">الصفقات</th><th className="th">الإجمالي</th>{deal === "sale" && <th className="th">متوسط المتر</th>}</tr></thead>
              <tbody>
                {tally.slice(0, 8).map((t) => (
                  <tr key={`${t.city}|${t.district}`}>
                    <td className="td font-semibold">{t.district} <span className="font-normal text-slate-400">· {t.city}</span></td>
                    <td className="td" data-label="الصفقات"><span className="num">{t.deals}</span></td>
                    <td className="td" data-label="الإجمالي"><Money h={t.value} /></td>
                    {deal === "sale" && <td className="td" data-label="متوسط المتر">{t.perSqm ? <Money h={t.perSqm} /> : "—"}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <div>
        <h3 className="mb-1 font-bold">السوق في المدينة</h3>
        <p className="mb-3 text-xs text-slate-400">أكثر الأحياء نشاطاً في الصفقات حسب مصادر الويب (تقدير بالذكاء الاصطناعي)</p>
        <QueryForm withDistrict={false} busy={a.busy} onRun={a.run} />
      </div>
      {a.busy && <Researching />}
      <ErrorNote text={a.err} />
      {a.report && !a.busy && <ReportView r={a.report} onRefresh={() => a.run({ ...a.report!, fresh: true })} />}
    </div>
  );
}
