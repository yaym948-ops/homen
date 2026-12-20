import { addDoc, arrayUnion, collection, deleteDoc, doc, orderBy, updateDoc, writeBatch } from "firebase/firestore";
import { useClientLinkAttach } from "../lib/clientLink";
import { MapIcon, MapText } from "../components/MapLink";
import { Bookmark, Check, ClipboardPaste, PlusCircle, Send, Smartphone, Copy, ExternalLink, Loader2, Radar, Wand2, Trash2, Users, X as XIcon } from "lucide-react";
import { WaIcon } from "../components/BrandIcons";
import { useEffect, useMemo, useRef, useState } from "react";
import { dealLabel, isOpenLead, LISTING_CATEGORIES, matchesLead, SAUDI_CITIES, type Lead, type ListingDeal } from "../../../functions/src/core/broker";
import { clipBookmarklet, findMarketAds, marketAsListing, marketClientMessage, marketToListing, readClip, SOURCE_LABEL, type MarketAd, type MarketAdStatus, type MarketAdVia, type MarketFound } from "../../../functions/src/core/marketads";
import { GRADES, ZONES, gradeOf, zoneOf } from "../../../functions/src/core/zones";
import { Empty, ErrorNote, Field, Modal, Money } from "../components/ui";
import { call, db, errorText } from "../lib/firebase";
import { normalizePhone } from "../lib/format";
import { useCompanyCollection, type WithId } from "../lib/hooks";
import { useSession } from "../lib/session";
import { useZoneOverrides } from "./BrokerZones";

type Draft = MarketFound["ad"];
const SOURCE_TONE: Record<string, string> = {
  aqar: "bg-emerald-50 text-emerald-700 ring-emerald-200", haraj: "bg-orange-50 text-orange-700 ring-orange-200", deal: "bg-sky-50 text-sky-700 ring-sky-200",
  bayut: "bg-teal-50 text-teal-700 ring-teal-200", wasalt: "bg-violet-50 text-violet-700 ring-violet-200", whatsapp: "bg-green-50 text-green-700 ring-green-200", other: "bg-slate-50 text-slate-600 ring-slate-200",
};
const titleOf = (a: Pick<MarketAd, "category" | "deal" | "district" | "city">) => `${a.category ?? "عقار"}${a.deal ? ` ${dealLabel(a.deal)}` : ""}${a.district ? ` في ${a.district}` : ""}${a.city ? ` · ${a.city}` : ""}`;

function SourceChip({ s }: { s: string }) {
  return <span className={`rounded px-2 py-0.5 text-[11px] font-bold ring-1 ${SOURCE_TONE[s] ?? SOURCE_TONE.other}`} data-market-source={s}>{SOURCE_LABEL[s as keyof typeof SOURCE_LABEL] ?? "أخرى"}</span>;
}

/** The phone's share menu (installed app) sends ?title&text&url here; hand it to the market tab as a clip. */
export function ShareTarget() {
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    const t = [q.get("text") ?? "", q.get("url") ?? ""].filter(Boolean).join("\n");
    const clip = encodeURIComponent(JSON.stringify({ t, u: q.get("url") ?? (t.match(/https?:\/\/\S+/)?.[0] ?? ""), h: q.get("title") ?? "" }));
    location.replace(`/broker?tab=market#clip=${clip}`);
  }, []);
  return <div className="flex min-h-screen items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-brand-500" /></div>;
}

/** Text the broker copied (an ad's words or just its link) → a clip like the browser button's. */
async function clipboardClip(): Promise<{ text: string; url?: string } | null> {
  try {
    const t = (await navigator.clipboard.readText()).trim();
    if (!t) return null;
    return { text: t.slice(0, 3200), url: t.match(/https?:\/\/\S+/)?.[0] };
  } catch {
    return null;
  }
}

/** Other advertisers' offers brought in from listing sites, matched with the office's clients. */
export function Market({ leads, initialMatched = false, onListings }: { leads: WithId<Lead>[]; initialMatched?: boolean; onListings?: () => void }) {
  const { cid, user } = useSession();
  const ov = useZoneOverrides();
  const { rows: ads, loading } = useCompanyCollection<MarketAd>("marketAds", [orderBy("createdAt", "desc")]);
  const [panel, setPanel] = useState<"" | "paste" | "button" | "ai">("");
  const [clip, setClip] = useState<{ text: string; url?: string } | null>(null);
  const [show, setShow] = useState<MarketAdStatus>("new");
  const [city, setCity] = useState("");
  const [zone, setZone] = useState("");
  const [grade, setGrade] = useState("");
  const [deal, setDeal] = useState<"" | ListingDeal>("");
  const [onlyMatched, setOnlyMatched] = useState(initialMatched);

  // The browser button opens /broker?tab=market#clip=… with the page the broker was viewing.
  useEffect(() => {
    const c = readClip(location.hash);
    if (c) { setClip(c); history.replaceState(null, "", location.pathname + location.search); }
  }, []);

  const keys = useMemo(() => new Set(ads.map((a) => a.key)), [ads]);
  const open = leads.filter((l) => isOpenLead(l.status));
  const matchesOf = (a: MarketAd) => { const l = marketAsListing(a); return l ? open.filter((x) => matchesLead(l, x, ov)) : []; };

  async function save(list: Draft[], via: MarketAdVia) {
    if (!cid || !user) return 0;
    const fresh = list.filter((a) => !keys.has(a.key));
    const b = writeBatch(db);
    const now = Date.now();
    fresh.forEach((a, i) => b.set(doc(collection(db, "companies", cid, "marketAds")), JSON.parse(JSON.stringify({ ...a, via, status: "new", createdAt: now + i, createdBy: user.uid }))));
    await b.commit();
    return fresh.length;
  }

  const cities = [...new Set(ads.map((a) => a.city).filter(Boolean))] as string[];
  const inShow = ads.filter((a) => a.status === show);
  const rows = inShow.filter((a) => {
    const l = { ...a, city: a.city ?? "", district: a.district ?? "" };
    return (!city || a.city === city) && (!deal || a.deal === deal) && (!zone || zoneOf(l, ov) === zone) && (!grade || gradeOf(l, ov) === grade) && (!onlyMatched || matchesOf(a).length > 0);
  });
  const matchedCount = ads.filter((a) => a.status === "new" && matchesOf(a).length > 0).length;
  const pill = (on: boolean) => `rounded px-3 py-1 text-sm font-semibold ring-1 transition ${on ? "tab-active ring-transparent" : "bg-white text-slate-600 ring-slate-200 hover:ring-slate-300"}`;

  return (
    <div data-market>
      <div className="hero-dusk relative mb-5 overflow-hidden rounded-2xl p-6 text-white shadow-lg sm:p-8" data-hero>
        <div className="najdi-light pointer-events-none absolute inset-0 opacity-60" />
        <RadarArt ads={ads} />
        <div className="relative max-w-xl">
          <p className="flex items-center gap-1.5 text-sm font-semibold text-[#F1D78C]"><Radar className="h-4 w-4" /> عروض السوق</p>
          <h2 className="mt-1 text-2xl font-bold leading-snug !text-white sm:text-3xl">كل إعلان تراه في السوق،<br /><span className="gold-text">مفروز ومطابق لعملائك</span></h2>
          <p className="mt-2 text-sm text-white/75">انسخ أو شارك أي إعلان من عقار وحراج وبيوت، ويتولى homeN الباقي: المدينة والحي والجهة والسعر والعملاء المناسبون. تبقى لك وحدك ولا تُنشر.</p>
          <div className="mt-5 flex flex-wrap gap-2">
            <button className="btn-gold" onClick={async () => { const c = await clipboardClip(); if (c) setClip(c); else setPanel("paste"); }} data-market-clipboard><ClipboardPaste className="h-4 w-4" /> الصق من الحافظة</button>
            {matchedCount > 0 && <button className="inline-flex items-center gap-2 rounded-xl bg-white/10 px-4 py-2 text-sm font-semibold text-white ring-1 ring-white/25 hover:bg-white/20" onClick={() => { setShow("new"); setOnlyMatched(true); }} data-market-matched><Users className="h-4 w-4" /> <span className="num">{matchedCount}</span> تناسب عملاءك</button>}
          </div>
          <div className="mt-5 flex flex-wrap gap-x-5 gap-y-1 text-xs text-white/70" data-market-stats>
            <span><span className="num text-base font-bold text-white">{ads.filter((a) => a.status === "new").length}</span> جديد</span>
            <span><span className="num text-base font-bold text-white">{ads.filter((a) => a.status === "contacted").length}</span> تواصلت</span>
            <span><span className="num text-base font-bold text-white">{new Set(ads.map((a) => a.source)).size}</span> مصادر</span>
          </div>
        </div>
      </div>

      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        {([
          ["button", Smartphone, "شارك من الجوال أو المتصفح", "ثبّت homeN مرة، ثم «مشاركة ← homeN» من أي إعلان", "١"],
          ["paste", ClipboardPaste, "الصق إعلانات", "إعلان أو عشرات دفعة واحدة، ويُفرز كل واحد", "٢"],
          ["ai", Wand2, "ابحث بالذكاء الاصطناعي", "يقترح إعلانات منشورة تناسب طلبك", "٣"],
        ] as const).map(([k, Icon, t, d, n]) => (
          <button key={k} onClick={() => setPanel(panel === k ? "" : k)} className={`card card-hover group relative flex items-start gap-3 overflow-hidden p-4 text-start ${panel === k ? "ring-2 ring-[#D9B45A]" : ""}`} data-market-panel={k}>
            <span className="pointer-events-none absolute -bottom-4 -start-1 text-6xl font-black text-slate-900/[.04]">{n}</span>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E9C873] text-ink-900 transition group-hover:rotate-6"><Icon className="h-5 w-5" /></span>
            <span><span className="block font-bold">{t}</span><span className="block text-xs text-slate-500">{d}</span></span>
          </button>
        ))}
      </div>

      {clip && <ClipReview clip={clip} keys={keys} onSave={async (a) => { await save([a], "clip"); setClip(null); }} onClose={() => setClip(null)} />}
      {panel === "paste" && <PastePanel keys={keys} onSave={(list) => save(list, "paste")} />}
      {panel === "button" && <ButtonPanel />}
      {panel === "ai" && <AiPanel keys={keys} onSave={(list) => save(list, "ai")} />}

      <div className="card mb-4 space-y-3 p-4" data-market-filters>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-xl bg-sand-100 p-1 text-sm font-semibold">
            {(["new", "contacted", "dismissed"] as const).map((s) => (
              <button key={s} onClick={() => setShow(s)} className={`rounded-lg px-3 py-1.5 transition ${show === s ? "bg-ink-900 text-white" : "text-slate-500 hover:text-ink-900"}`} data-market-show={s}>
                {s === "new" ? "جديدة" : s === "contacted" ? "تواصلت" : "مستبعدة"} <span className="num">({ads.filter((a) => a.status === s).length})</span>
              </button>
            ))}
          </div>
          {cities.length > 1 && <select className="input w-auto" value={city} onChange={(e) => { setCity(e.target.value); setZone(""); }} aria-label="المدينة" data-market-city><option value="">كل المدن</option>{cities.map((c) => <option key={c}>{c}</option>)}</select>}
          <label className="ms-auto flex items-center gap-2 text-sm font-semibold text-slate-600"><input type="checkbox" checked={onlyMatched} onChange={(e) => setOnlyMatched(e.target.checked)} data-market-only-matched /> تناسب عملائي فقط</label>
        </div>
        <div className="chips items-center">
          {(["", "rent", "sale"] as const).map((d) => <button key={d || "all"} className={pill(deal === d)} onClick={() => setDeal(d)} data-market-deal={d || "all"}>{d ? dealLabel(d) : "الكل"}</button>)}
          <span className="mx-1 h-5 w-px bg-slate-200" aria-hidden="true" />
          {ZONES.map((z) => <button key={z} className={pill(zone === z)} onClick={() => setZone(zone === z ? "" : z)} data-market-zone={z}>{z}</button>)}
          <span className="mx-1 h-5 w-px bg-slate-200" aria-hidden="true" />
          {GRADES.map((g) => <button key={g} className={pill(grade === g)} onClick={() => setGrade(grade === g ? "" : g)} data-market-grade={g}>فئة {g}</button>)}
        </div>
      </div>

      {loading ? <div className="py-10 text-center"><Loader2 className="mx-auto h-5 w-5 animate-spin text-brand-500" /></div> : rows.length === 0 ? (
        <Empty>{ads.length === 0 ? "لا عروض سوق بعد. الصق إعلانات من عقار أو حراج، أو استخدم زر المتصفح." : "لا عروض بهذا الفرز."}</Empty>
      ) : (
        <ul className="grid gap-4 lg:grid-cols-2" data-market-list>
          {rows.map((a) => <MarketCard key={a.id} a={a} matches={matchesOf(a)} onListings={onListings} />)}
        </ul>
      )}
    </div>
  );
}

function MarketCard({ a, matches, onListings }: { a: WithId<MarketAd & { sentTo?: string[]; listingId?: string }>; matches: WithId<Lead>[]; onListings?: () => void }) {
  const { cid, company } = useSession();
  const page = useClientLinkAttach();
  const [converting, setConverting] = useState(false);
  const ov = useZoneOverrides();
  const [more, setMore] = useState(false);
  const l = { ...a, city: a.city ?? "", district: a.district ?? "" };
  const z = zoneOf(l, ov);
  const g = gradeOf(l, ov);
  const ref = doc(db, "companies", cid!, "marketAds", a.id);
  const set = (status: MarketAdStatus) => updateDoc(ref, { status });
  const phone = a.contactPhone ? normalizePhone(a.contactPhone) : null;
  const ask = phone ? `https://wa.me/${phone}?text=${encodeURIComponent(`السلام عليكم، بخصوص إعلانكم: ${titleOf(a)}${a.price ? ` بسعر ${(a.price / 100).toLocaleString("en-US")} ريال` : ""}.\nهل ما زال متاحاً؟ لدي عميل مهتم.${a.url ? `\n${a.url}` : ""}`)}` : "";
  return (
    <li className="card p-4" data-market-ad={a.id}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <SourceChip s={a.source} />
            {a.via === "ai" && <span className="rounded bg-[#F1D78C]/50 px-2 py-0.5 text-[11px] font-bold text-ink-900">بحث ذكي</span>}
            {z && <span className="rounded bg-brand-50 px-2 py-0.5 text-[11px] font-bold text-brand-700">{z}</span>}
            {g && <span className="rounded bg-[#F1D78C] px-2 py-0.5 text-[11px] font-bold text-ink-900">فئة {g}</span>}
          </div>
          <h3 className="mt-1.5 font-bold">{titleOf(a)}</h3>
          <div className="mt-0.5 flex flex-wrap gap-x-3 text-sm text-slate-500">
            {a.price ? <span className="font-bold text-brand-700"><Money h={a.price} /></span> : <span>بلا سعر</span>}
            {a.areaSqm ? <span><span className="num">{a.areaSqm}</span> م²</span> : null}
            {a.rooms ? <span><span className="num">{a.rooms}</span> غرف</span> : null}
          </div>
        </div>
        {matches.length > 0 && <span className="shrink-0 rounded-xl bg-emerald-50 px-2.5 py-1 text-center text-xs font-bold text-emerald-700 ring-1 ring-emerald-200" title={matches.map((m) => m.name).join("، ")} data-market-match-count><span className="num block text-base">{matches.length}</span>عميل</span>}
      </div>
      {matches.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs" data-market-match-names>
          <span className="text-emerald-700">يناسب:</span>
          {matches.slice(0, 6).map((m) => {
            const sent = a.sentTo?.includes(m.id);
            const href = `https://wa.me/${m.phone.replace(/\D/g, "")}?text=${encodeURIComponent(page.attach(m, marketClientMessage(a, m, company?.displayName || company?.name, ov)))}`;
            return (
              <a key={m.id} href={href} target="_blank" rel="noreferrer" className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-semibold ring-1 ${sent ? "bg-slate-50 text-slate-500 ring-slate-200" : "bg-emerald-50 text-emerald-800 ring-emerald-200 hover:bg-emerald-100"}`}
                onClick={() => {
                  page.ensure(m);
                  void updateDoc(ref, { sentTo: arrayUnion(m.id) });
                  void updateDoc(doc(db, "companies", cid!, "leads", m.id), { contactedAt: Date.now(), ...(m.status === "new" ? { status: "contacted" } : {}) });
                }} title="أرسل له العرض بدون رابط المعلن" data-market-send={m.id}>
                {sent ? <Check className="h-3 w-3" /> : <Send className="h-3 w-3" />}{m.name.split(/\s+/)[0]}
              </a>
            );
          })}
          {matches.length > 6 && <span className="text-slate-400">+{matches.length - 6}</span>}
        </div>
      )}
      <p className={`mt-2 whitespace-pre-line text-sm text-slate-600 ${more ? "" : "line-clamp-2"}`} data-market-text><MapText text={a.text} /></p>
      {a.text.length > 120 && <button className="text-xs font-semibold text-brand-700" onClick={() => setMore(!more)}>{more ? "أقل" : "النص كاملاً"}</button>}
      <div className="mt-3 flex flex-wrap gap-2">
        {ask && a.status !== "dismissed" && <a className="btn-primary px-3 py-1.5 text-xs" href={ask} target="_blank" rel="noreferrer" onClick={() => { if (a.status === "new") void set("contacted"); }} data-market-ask><WaIcon className="h-3.5 w-3.5" /> اسأل المعلن</a>}
        {a.mapUrl && <MapIcon url={a.mapUrl} className="!rounded-lg px-3 py-1.5" />}
        {a.url && <a className="btn-ghost px-3 py-1.5 text-xs" href={a.url} target="_blank" rel="noopener noreferrer nofollow" data-market-open><ExternalLink className="h-3.5 w-3.5" /> الإعلان</a>}
        {a.listingId ? <button className="btn-ghost px-3 py-1.5 text-xs text-emerald-700" onClick={onListings} data-market-converted><Check className="h-3.5 w-3.5" /> صار من عروضك</button>
          : a.status !== "dismissed" && marketAsListing(a) && <button className="btn-ghost px-3 py-1.5 text-xs" onClick={() => setConverting(true)} data-market-convert><PlusCircle className="h-3.5 w-3.5" /> أضف لعروضي</button>}
        {a.status === "new" && !ask && <button className="btn-ghost px-3 py-1.5 text-xs" onClick={() => set("contacted")} data-market-contacted>تواصلت</button>}
        {a.status !== "dismissed" ? <button className="btn-ghost px-3 py-1.5 text-xs" onClick={() => set("dismissed")} data-market-dismiss><XIcon className="h-3.5 w-3.5" /> استبعاد</button> : <button className="btn-ghost px-3 py-1.5 text-xs" onClick={() => set("new")} data-market-restore>إرجاع</button>}
        <button className="btn-ghost ms-auto px-2 py-1.5 text-xs text-slate-400 hover:text-red-600" onClick={() => { if (confirm("حذف هذا العرض من القائمة؟")) void deleteDoc(ref); }} aria-label="حذف" data-market-delete><Trash2 className="h-3.5 w-3.5" /></button>
      </div>
      {converting && <ConvertModal a={a} onClose={() => setConverting(false)} onDone={() => { setConverting(false); onListings?.(); }} />}
    </li>
  );
}

/** Market ad → own listing, once the owner agreed: a brokerage mandate is required by REGA before advertising. */
function ConvertModal({ a, onClose, onDone }: { a: WithId<MarketAd>; onClose: () => void; onDone: () => void }) {
  const { cid, user } = useSession();
  const [mandate, setMandate] = useState(false);
  const [license, setLicense] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function go() {
    if (!cid || !user) return;
    const lic = license.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632)).replace(/\D/g, "");
    const l = marketToListing(a, user.uid, lic || undefined);
    if (!l) return setError("ينقص العرض نوع الصفقة أو النوع أو المدينة أو السعر.");
    setBusy(true);
    try {
      const r = await addDoc(collection(db, "companies", cid, "listings"), JSON.parse(JSON.stringify(l)));
      await updateDoc(doc(db, "companies", cid, "marketAds", a.id), { status: "contacted", listingId: r.id });
      onDone();
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  }
  return (
    <Modal open title="أضف لعروضي" onClose={onClose}>
      <div className="space-y-4" data-convert-form>
        <div className="rounded-xl bg-sand-50 p-3 text-sm">
          <div className="font-bold">{titleOf(a)}</div>
          <div className="text-slate-500">{a.price ? <Money h={a.price} /> : null}{a.areaSqm ? <> · <span className="num">{a.areaSqm}</span> م²</> : null}</div>
          <p className="mt-1 text-xs text-slate-400">يُنقل الوصف والسعر والمكان. لا يُنقل جوال المعلن ولا رابطه؛ أضف الصور ورقم التواصل من تعديل العرض.</p>
        </div>
        <label className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">
          <input type="checkbox" className="mt-1" checked={mandate} onChange={(e) => setMandate(e.target.checked)} data-convert-mandate />
          <span>لدي <b>تفويض وساطة</b> أو اتفاق مكتوب مع المالك لتسويق هذا العقار. نظام الوساطة العقارية لا يسمح بالإعلان عن عقار بدون تفويض من مالكه.</span>
        </label>
        <Field label="رقم ترخيص الإعلان (من الهيئة العامة للعقار)" hint="مطلوب قبل نشر الإعلان، ويمكنك إضافته لاحقاً.">
          <input className="input num" dir="ltr" inputMode="numeric" value={license} onChange={(e) => setLicense(e.target.value)} data-convert-license />
        </Field>
        {error && <ErrorNote text={error} />}
        <div className="flex justify-end gap-2">
          <button className="btn-ghost" onClick={onClose}>إلغاء</button>
          <button className="btn-gold" disabled={!mandate || busy} onClick={go} data-convert-save>{busy && <Loader2 className="h-4 w-4 animate-spin" />} أضف إلى عروضي</button>
        </div>
      </div>
    </Modal>
  );
}

function DraftRow({ a, dup }: { a: Draft; dup: boolean }) {
  return (
    <li className={`flex items-start gap-2 rounded-xl p-2.5 ring-1 ${dup ? "bg-slate-50 opacity-60 ring-slate-200" : "bg-white ring-slate-200"}`} data-draft data-draft-dup={dup ? "1" : "0"}>
      <SourceChip s={a.source} />
      <div className="min-w-0 flex-1">
        <div className="text-sm font-semibold">{titleOf(a)} {a.price ? <span className="text-brand-700">· <Money h={a.price} /></span> : null}</div>
        <div className="truncate text-xs text-slate-500">{a.zone ? `${a.zone} · ` : ""}{a.contactPhone ? `جوال ${a.contactPhone} · ` : ""}{a.text.slice(0, 90)}</div>
      </div>
      {dup && <span className="shrink-0 text-[11px] font-bold text-slate-500">مكرر</span>}
    </li>
  );
}

function PastePanel({ keys, onSave }: { keys: Set<string>; onSave: (list: Draft[]) => Promise<number> }) {
  const [text, setText] = useState("");
  const [saved, setSaved] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const found = useMemo(() => (text.trim() ? findMarketAds(text, keys) : []), [text, keys]);
  const fresh = found.filter((f) => !f.duplicate);
  return (
    <div className="card mb-5 space-y-3 p-4" data-market-paste>
      <Field label="الصق إعلاناً أو عدة إعلانات" hint="افصل بين الإعلانات بسطر فارغ. يُعرف الموقع من الرابط إن وُجد، ويُتجاهل المكرر.">
        <textarea className="input min-h-[8rem]" value={text} onChange={(e) => { setText(e.target.value); setSaved(null); }} placeholder={"للإيجار شقة في حي الملقا شمال الرياض ٣ غرف ٦٠ ألف 05XXXXXXXX\nhttps://sa.aqar.fm/...\n\nللبيع فيلا في النرجس…"} data-market-paste-input />
      </Field>
      {found.length > 0 && (
        <>
          <p className="text-sm text-slate-600" data-market-paste-summary>وجدنا <span className="num font-bold">{found.length}</span> {found.length === 1 ? "إعلان" : "إعلانات"}{found.length - fresh.length ? <>، منها <span className="num">{found.length - fresh.length}</span> مكرر</> : null}</p>
          <ul className="max-h-72 space-y-2 overflow-auto">{found.map((f, i) => <DraftRow key={i} a={f.ad} dup={f.duplicate} />)}</ul>
        </>
      )}
      {error && <ErrorNote text={error} />}
      <div className="flex items-center justify-end gap-2">
        {saved !== null && <span className="text-sm font-semibold text-emerald-700" data-market-saved>أُضيف {saved}</span>}
        <button className="btn-gold" disabled={busy || !fresh.length} onClick={async () => { setBusy(true); setError(""); try { setSaved(await onSave(fresh.map((f) => f.ad))); setText(""); } catch (e) { setError(errorText(e)); } finally { setBusy(false); } }} data-market-paste-save>
          {busy && <Loader2 className="h-4 w-4 animate-spin" />} أضف {fresh.length ? <span className="num">{fresh.length}</span> : ""} إلى عروض السوق
        </button>
      </div>
    </div>
  );
}

/** A radar sweeping over the city; each saved ad is a blip in its source colour. */
function RadarArt({ ads }: { ads: MarketAd[] }) {
  const COLORS: Record<string, string> = { aqar: "#34d399", haraj: "#fb923c", deal: "#38bdf8", bayut: "#2dd4bf", wasalt: "#a78bfa", whatsapp: "#4ade80", other: "#e2e8f0" };
  const blips = ads.slice(0, 24).map((a, i) => {
    let h = 0; for (const ch of a.key) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    const ang = (h % 360) * (Math.PI / 180), r = 18 + ((h >> 9) % 70);
    return { x: 100 + r * Math.cos(ang), y: 100 + r * Math.sin(ang), c: COLORS[a.source] ?? COLORS.other, d: (i % 6) * 0.5 };
  });
  return (
    <div className="pointer-events-none absolute -end-10 top-1/2 hidden h-72 w-72 -translate-y-1/2 opacity-90 sm:block" aria-hidden="true" data-radar>
      <svg viewBox="0 0 200 200" className="h-full w-full">
        {[90, 66, 42, 18].map((r) => <circle key={r} cx="100" cy="100" r={r} fill="none" stroke="#F1D78C" strokeOpacity=".22" strokeDasharray={r === 90 ? "2 4" : undefined} />)}
        <path d="M100 8V192M8 100H192" stroke="#F1D78C" strokeOpacity=".14" />
        {blips.map((b, i) => <circle key={i} cx={b.x} cy={b.y} r="3.2" fill={b.c} className="radar-blip" style={{ animationDelay: `${b.d}s` }} />)}
      </svg>
      <div className="radar-sweep absolute inset-[5%] rounded-full" />
    </div>
  );
}

type Device = "android" | "iphone" | "desktop";
const guessDevice = (): Device => /android/i.test(navigator.userAgent) ? "android" : /iphone|ipad/i.test(navigator.userAgent) ? "iphone" : "desktop";

function ButtonPanel() {
  const ref = useRef<HTMLAnchorElement>(null);
  const code = clipBookmarklet(location.origin);
  const [copied, setCopied] = useState(false);
  const [device, setDevice] = useState<Device>(guessDevice);
  const [installed, setInstalled] = useState(() => matchMedia("(display-mode: standalone)").matches);
  // React warns on javascript: links in JSX; set it on the element directly.
  useEffect(() => { ref.current?.setAttribute("href", code); }, [code, device]);
  const prompt = (window as unknown as { installPrompt?: { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> } }).installPrompt;
  const step = (n: string, body: React.ReactNode) => (
    <li className="flex gap-3"><span className="num flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-ink-900 text-xs font-bold text-[#F1D78C]">{n}</span><span className="pt-0.5">{body}</span></li>
  );
  return (
    <div className="card mb-5 overflow-hidden p-0" data-market-button>
      <div className="flex gap-1 border-b border-slate-100 bg-sand-50 p-1.5 text-sm font-semibold">
        {([["android", "أندرويد"], ["iphone", "آيفون"], ["desktop", "الكمبيوتر"]] as const).map(([k, t]) => (
          <button key={k} onClick={() => setDevice(k)} className={`flex-1 rounded-xl px-3 py-2 transition ${device === k ? "bg-white text-ink-900 shadow-sm" : "text-slate-500 hover:text-ink-900"}`} data-device={k}>{t}</button>
        ))}
      </div>
      <div className="grid gap-5 p-5 sm:grid-cols-[1fr,auto]">
        <ol className="space-y-3 text-sm text-slate-600">
          {device === "android" && <>
            {step("١", <>ثبّت homeN على جوالك {installed ? <b className="text-emerald-700">· مثبّت ✓</b> : prompt ? <button className="btn-gold ms-1 px-3 py-1 text-xs" onClick={async () => { await prompt.prompt(); const r = await prompt.userChoice; if (r.outcome === "accepted") setInstalled(true); }} data-install>تثبيت الآن</button> : <>من قائمة Chrome ⋮ ← <b>تثبيت التطبيق</b>.</>}</>)}
            {step("٢", <>افتح أي إعلان في تطبيق عقار أو حراج أو بيوت، واضغط <b>مشاركة</b>.</>)}
            {step("٣", <>اختر <b>homeN</b> من قائمة المشاركة: يفتح الإعلان هنا مفروزاً لتحفظه.</>)}
          </>}
          {device === "iphone" && <>
            {step("١", <>في تطبيق عقار أو حراج اضغط <b>مشاركة ← نسخ</b> (أو انسخ نص الإعلان).</>)}
            {step("٢", <>افتح homeN واضغط <b>«الصق من الحافظة»</b> في الأعلى. يكفي الرابط أو النص.</>)}
            {step("٣", <>لأسرع وصول: من Safari اضغط مشاركة ← <b>إضافة إلى الشاشة الرئيسية</b>.</>)}
          </>}
          {device === "desktop" && <>
            {step("١", <>أظهر شريط المفضلة: <span className="num rounded bg-slate-100 px-1.5 font-mono text-xs" dir="ltr">Ctrl + Shift + B</span> (ماك: <span className="num rounded bg-slate-100 px-1.5 font-mono text-xs" dir="ltr">⌘ + Shift + B</span>).</>)}
            {step("٢", <>اسحب الزر الذهبي وأفلته في شريط المفضلة. مرة واحدة فقط.</>)}
            {step("٣", <>في أي إعلان اضغط «أرسل إلى homeN» من الشريط، أو حدّد نص الإعلان أولاً.</>)}
          </>}
          <li className="text-xs text-slate-400">يُرسل فقط ما تفتحه أنت، ولا يدخل homeN المواقع وحده.</li>
        </ol>
        {device === "desktop" ? (
          <div className="flex flex-col items-center justify-center gap-2 rounded-2xl bg-sand-50 p-4 ring-1 ring-slate-200/70">
            <div className="flex w-44 items-center gap-1.5 rounded-lg bg-white px-2 py-1 text-[10px] text-slate-400 ring-1 ring-slate-200"><Bookmark className="h-3 w-3" /> شريط المفضلة <span className="bookmark-drop ms-auto h-3 w-12 rounded bg-[#F1D78C]" /></div>
            <span className="drag-hint text-lg text-slate-300">↑</span>
            <a ref={ref} className="btn-gold cursor-grab select-none active:cursor-grabbing" onClick={(e) => e.preventDefault()} draggable data-market-bookmarklet><Bookmark className="h-4 w-4" /> أرسل إلى homeN</a>
            <button className="text-[11px] font-semibold text-brand-700 underline" onClick={() => navigator.clipboard?.writeText(code).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); })} data-market-copy-code><Copy className="inline h-3 w-3" /> {copied ? "نُسخ" : "أو انسخ الكود"}</button>
          </div>
        ) : (
          <div className="flex items-center justify-center">
            <div className="phone-mock relative h-44 w-24 rounded-2xl bg-ink-900 p-1.5 shadow-xl">
              <div className="h-full w-full overflow-hidden rounded-[17px] bg-white">
                <div className="h-8 bg-emerald-500" />
                <div className="space-y-1 p-1.5"><div className="h-1.5 w-14 rounded bg-slate-200" /><div className="h-1.5 w-10 rounded bg-slate-200" /></div>
                <div className="share-sheet absolute inset-x-1.5 bottom-1.5 rounded-b-[17px] rounded-t-xl bg-sand-50 p-1.5 shadow-lg">
                  <div className="flex justify-around"><span className="h-5 w-5 rounded-lg bg-green-400" /><span className="flex h-5 w-5 items-center justify-center rounded-lg bg-[#E9C873] text-[7px] font-black">hN</span><span className="h-5 w-5 rounded-lg bg-sky-400" /></div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function ClipReview({ clip, keys, onSave, onClose }: { clip: { text: string; url?: string }; keys: Set<string>; onSave: (a: Draft) => Promise<void>; onClose: () => void }) {
  const f = useMemo(() => findMarketAds(clip.text, keys, clip.url), [clip, keys]);
  const best = f.find((x) => !x.duplicate) ?? f[0];
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!best) return null;
  return (
    <div className="card mb-5 space-y-3 p-4 ring-2 ring-[#D9B45A]" data-market-clip>
      <div className="flex items-center justify-between"><div className="font-bold">إعلان من المتصفح</div><button onClick={onClose} aria-label="إغلاق"><XIcon className="h-4 w-4 text-slate-400" /></button></div>
      <ul className="space-y-2"><DraftRow a={best.ad} dup={best.duplicate} /></ul>
      {error && <ErrorNote text={error} />}
      <div className="flex justify-end gap-2">
        <button className="btn-ghost" onClick={onClose}>تجاهل</button>
        <button className="btn-gold" disabled={busy || best.duplicate} onClick={async () => { setBusy(true); try { await onSave(best.ad); } catch (e) { setError(errorText(e)); setBusy(false); } }} data-market-clip-save>{best.duplicate ? "محفوظ من قبل" : "احفظ في عروض السوق"}</button>
      </div>
    </div>
  );
}

function AiPanel({ keys, onSave }: { keys: Set<string>; onSave: (list: Draft[]) => Promise<number> }) {
  const [q, setQ] = useState({ city: "الرياض", district: "", zone: "", category: "شقة", deal: "rent" as ListingDeal, budget: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [found, setFound] = useState<Draft[] | null>(null);
  const [pick, setPick] = useState<Set<number>>(new Set());
  const [saved, setSaved] = useState<number | null>(null);
  async function run() {
    setBusy(true); setError(""); setFound(null); setSaved(null);
    try {
      const r = await call<object, { ads: Draft[] }>("searchMarketAds")({ city: q.city, district: q.district, zone: q.zone, category: q.category, deal: q.deal, budgetMax: Number(q.budget) || 0 });
      setFound(r.ads);
      setPick(new Set(r.ads.map((a, i) => (keys.has(a.key) ? -1 : i)).filter((i) => i >= 0)));
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="card mb-5 space-y-3 p-4" data-market-ai>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="المدينة"><select className="input" value={q.city} onChange={(e) => setQ({ ...q, city: e.target.value })} data-ai-city>{SAUDI_CITIES.map((c) => <option key={c}>{c}</option>)}</select></Field>
        <Field label="نوع العقار"><select className="input" value={q.category} onChange={(e) => setQ({ ...q, category: e.target.value })} data-ai-category>{LISTING_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></Field>
        <Field label="الحي (اختياري)"><input className="input" value={q.district} onChange={(e) => setQ({ ...q, district: e.target.value })} data-ai-district /></Field>
      </div>
      <div className="chips items-center">
        {(["rent", "sale"] as const).map((d) => <button key={d} type="button" className={`rounded px-3 py-1 text-sm font-semibold ring-1 ${q.deal === d ? "tab-active ring-transparent" : "bg-white text-slate-600 ring-slate-200"}`} onClick={() => setQ({ ...q, deal: d })}>{dealLabel(d)}</button>)}
        <span className="mx-1 h-5 w-px bg-slate-200" />
        {ZONES.map((z) => <button key={z} type="button" className={`rounded px-3 py-1 text-sm font-semibold ring-1 ${q.zone === z ? "tab-active ring-transparent" : "bg-white text-slate-600 ring-slate-200"}`} onClick={() => setQ({ ...q, zone: q.zone === z ? "" : z })}>{z}</button>)}
        <input className="input ms-auto w-40 num" inputMode="numeric" placeholder="أقصى سعر (ريال)" value={q.budget} onChange={(e) => setQ({ ...q, budget: e.target.value.replace(/\D/g, "") })} data-ai-budget />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-400">يبحث في نتائج البحث العامة فقط، وقد لا يجد كل الإعلانات. راجع كل إعلان قبل التواصل.</p>
        <button className="btn-primary" disabled={busy} onClick={run} data-ai-run>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wand2 className="h-4 w-4" />} {busy ? "يبحث… (حتى دقيقة)" : "ابحث"}</button>
      </div>
      {error && <ErrorNote text={error} />}
      {found && (found.length === 0 ? <p className="text-sm text-slate-500">لم يجد إعلانات مناسبة الآن. جرّب حياً آخر أو وسّع السعر.</p> : (
        <>
          <ul className="space-y-2">{found.map((a, i) => (
            <label key={i} className="flex items-start gap-2"><input type="checkbox" className="mt-3" disabled={keys.has(a.key)} checked={pick.has(i)} onChange={() => { const s = new Set(pick); if (s.has(i)) s.delete(i); else s.add(i); setPick(s); }} /><span className="flex-1"><DraftRow a={a} dup={keys.has(a.key)} /></span></label>
          ))}</ul>
          <div className="flex items-center justify-end gap-2">
            {saved !== null && <span className="text-sm font-semibold text-emerald-700">أُضيف {saved}</span>}
            <button className="btn-gold" disabled={!pick.size} onClick={async () => { try { setSaved(await onSave(found.filter((_, i) => pick.has(i)))); setPick(new Set()); } catch (e) { setError(errorText(e)); } }} data-ai-save>أضف المحدد <span className="num">({pick.size})</span></button>
          </div>
        </>
      ))}
    </div>
  );
}

