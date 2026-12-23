import { addDoc, collection, deleteDoc, deleteField, doc, getDoc, getDocs, onSnapshot, query, setDoc, updateDoc, where, writeBatch } from "firebase/firestore";
import { Check, CheckCircle2, ChevronLeft, Clapperboard, Copy, Smartphone, ExternalLink, Eye, FileSignature, Globe, Loader2, Phone, Share2, ShieldCheck, X } from "lucide-react";
import { AppBadge, BrandIcon, WaIcon, type Brand } from "../components/BrandIcons";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { addMonths } from "../../../functions/src/core/dates";
import { adTitle, cardThemeOf, shareUrl, isHexColor, publicKey, type CardTheme, type Listing, type PublicListing } from "../../../functions/src/core/broker";
import { licenceNumber } from "../../../functions/src/core/booking";
import { gradeOf, zoneOf } from "../../../functions/src/core/zones";
import { ErrorNote, Field, Modal } from "../components/ui";
import { JoinNudge, SpecCard, ThemePicker, type Slide } from "../components/ListingCard";
import type { MotionMedia } from "../components/Motion";
import { deleteMedia, loadMedia, privateMedia, publicMedia, saveMedia } from "../lib/mediaStore";
import { canShareImage, canShareType, shareWithImage, useShareImage, type ShareCardData } from "../lib/shareCard";
import { makeStoryVideo, videoType } from "../lib/storyVideo";
import { countTap, countView, takeSource, tagged } from "../lib/cardStats";
import { CardStatsPanel, type Totals } from "../components/CardStats";
import { Mark } from "../components/Logo";
import { BookViewing } from "../components/BookViewing";
import { db, errorText } from "../lib/firebase";
import { FREQUENCY_LABEL, addDays, canAddUnits, normalizePhone, phoneText, toHalalas, todayRiyadh, type Company, type Property } from "../lib/format";
import { useCompanyCollection, type WithId } from "../lib/hooks";
import { useSession } from "../lib/session";

/**
 * Broker extras: the public page of a listing (a copy anyone with the link can read, with its
 * photos and a view counter) and turning a closed rental into a management contract.
 */

export const publicUrl = (cid: string, id: string) => `${location.origin}/l/${publicKey(cid, id)}`;
const MAX_PHOTOS = 8;

/** Writes (or refreshes) the public copy of a listing and its photos. */
export async function syncPublic(cid: string, id: string, l: Listing, company: Company | null) {
  const key = publicKey(cid, id);
  const ref = doc(db, "publicListings", key);
  const photoIds = [...(l.thumb ? [id] : []), ...(l.gallery || [])].slice(0, MAX_PHOTOS);
  const photos = (await Promise.all(photoIds.map(async (pid) => (await getDoc(doc(db, "companies", cid, "listingPhotos", pid))).data()?.data as string | undefined))).filter((d): d is string => !!d);
  const logo = company?.logoUrl && company.logoUrl.length < 120_000 ? company.logoUrl : undefined;
  const data: Omit<PublicListing, "views"> = JSON.parse(JSON.stringify({
    cid, listingId: id, deal: l.deal, category: l.category, city: l.city, district: l.district, price: l.price,
    zone: zoneOf(l, company?.districtZones), grade: gradeOf(l, company?.districtZones),
    previousPrice: l.previousPrice && l.previousPrice > l.price ? l.previousPrice : undefined,
    repricedAt: l.previousPrice && l.previousPrice > l.price ? l.repricedAt : undefined,
    areaSqm: l.areaSqm, rooms: l.rooms, baths: l.baths, features: l.features || undefined, mapUrl: l.mapUrl && /^https:\/\//.test(l.mapUrl) ? l.mapUrl : undefined,
    contactPhone: l.contactPhone ? normalizePhone(l.contactPhone) || undefined : undefined, adLicense: l.adLicense || undefined,
    status: l.status, companyName: company?.displayName || company?.name || "", companyLogo: logo, photoCount: photos.length, updatedAt: Date.now(),
    cardTheme: l.cardTheme && l.cardTheme !== "classic" ? l.cardTheme : undefined,
    brandColor: isHexColor(company?.brokerBrandColor) ? company!.brokerBrandColor : undefined,
    invest: l.deal === "sale" && l.invest ? l.invest : undefined,
  }));
  const media = l.media ? await loadMedia(privateMedia(db, cid, id)) : null;
  if (media) data.media = media.kind;
  const exists = (await getDoc(ref)).exists();
  if (exists) await setDoc(ref, { ...data, ...(data.media ? {} : { media: deleteField() }), ...(data.cardTheme ? {} : { cardTheme: deleteField() }), ...(data.mapUrl ? {} : { mapUrl: deleteField() }), ...(data.previousPrice ? {} : { previousPrice: deleteField() }), ...(data.repricedAt ? {} : { repricedAt: deleteField() }), ...(data.brandColor ? {} : { brandColor: deleteField() }), ...(data.invest ? {} : { invest: deleteField() }) }, { merge: true });
  // A merge would keep a figure the office cleared (say the expenses): the figures are replaced whole.
  if (exists && data.invest) await updateDoc(ref, { invest: data.invest });
  else await setDoc(ref, { ...data, views: 0 });
  if (media) await saveMedia(publicMedia(db, key), media);
  else await deleteMedia(publicMedia(db, key));
  // Photos after the page doc: the photo rules look the company up on it.
  for (let i = 0; i < MAX_PHOTOS; i++) {
    const p = doc(db, "publicListings", key, "photos", String(i));
    if (i < photos.length) await setDoc(p, { data: photos[i] });
    else await deleteDoc(p).catch(() => null);
  }
}

export async function unpublish(cid: string, id: string) {
  const key = publicKey(cid, id);
  const b = writeBatch(db);
  for (let i = 0; i < MAX_PHOTOS; i++) b.delete(doc(db, "publicListings", key, "photos", String(i)));
  await b.commit();
  await deleteMedia(publicMedia(db, key));
  await deleteDoc(doc(db, "publicListings", key));
}

/** Keeps the public page in step after an edit; never blocks the edit itself. */
export async function resyncIfPublished(cid: string, id: string, company: Company | null) {
  const snap = await getDoc(doc(db, "companies", cid, "listings", id));
  const l = snap.data() as Listing | undefined;
  if (l?.published) await syncPublic(cid, id, l, company).catch((e) => console.warn("public listing sync failed", e));
}

/** In the ads tab: publish the page, copy or share its link, see how many opened it. */
export function PublicLinkCard({ listing }: { listing: WithId<Listing> }) {
  const { cid, company } = useSession();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [totals, setTotals] = useState<Totals | undefined>(undefined);
  const views = totals?.views ?? null;
  const url = publicUrl(cid!, listing.id);
  useEffect(() => {
    if (!listing.published) return setTotals(undefined);
    return onSnapshot(doc(db, "publicListings", publicKey(cid!, listing.id)), (s) => {
      const x = s.data();
      setTotals(x ? { views: x.views || 0, waTaps: x.waTaps || 0, callTaps: x.callTaps || 0, shares: x.shares || 0 } : undefined);
    }, () => setTotals(undefined));
  }, [listing.published, listing.id, cid]);
  async function toggle(on: boolean) {
    if (!on && !confirm("إيقاف صفحة العرض؟ الرابط لن يعمل بعد ذلك، ويمكنك نشرها من جديد في أي وقت.")) return;
    setBusy(true); setErr(null);
    try {
      if (on) { await syncPublic(cid!, listing.id, listing, company); await updateDoc(doc(db, "companies", cid!, "listings", listing.id), { published: true }); }
      else { await unpublish(cid!, listing.id); await updateDoc(doc(db, "companies", cid!, "listings", listing.id), { published: false }); }
    } catch (e) { setErr(errorText(e)); } finally { setBusy(false); }
  }
  async function copy() { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1800); }
  return (
    <div className={`card ${listing.published ? "ring-1 ring-brand-200" : ""}`} data-public-card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${listing.published ? "bg-brand-500 text-white" : "bg-slate-100 text-slate-400"}`}><Globe className="h-5 w-5" /></span>
          <div>
            <div className="font-bold">بطاقة العرض</div>
            <p className="text-sm text-slate-500">{listing.published ? "رابط فيه الصور والمواصفات وزر واتساب. ضعه في إعلانك بدل النص الطويل." : "انشر صفحة للعرض فيها الصور والمواصفات وزر تواصل، وشارك رابطها في الإعلان."}</p>
          </div>
        </div>
        {listing.published && views !== null && <span className="inline-flex items-center gap-1.5 rounded bg-slate-50 px-3 py-1 text-sm text-slate-600 ring-1 ring-slate-200" data-public-views><Eye className="h-4 w-4 text-brand-600" /><span className="num font-semibold">{views}</span> مشاهدة</span>}
      </div>
      {listing.published ? (
        <div className="mt-4 space-y-3">
          <div className="max-w-md"><CardStatsPanel cid={cid!} id={listing.id} t={totals} /></div>
          <div className="max-w-sm"><ShareImages id={listing.id} listing={listing} /></div>
          <div className="flex gap-2"><input className="input num text-start text-sm" readOnly value={url} data-public-url onFocus={(e) => e.target.select()} /><button type="button" className="btn-ghost shrink-0 border border-slate-200" onClick={copy}>{copied ? <Check className="h-4 w-4 text-saudi-600" /> : <Copy className="h-4 w-4" />} {copied ? "نُسخ" : "نسخ"}</button></div>
          <div className="flex flex-wrap gap-2">
            <a className="btn-ghost border border-slate-200" href={url} target="_blank" rel="noreferrer"><ExternalLink className="h-4 w-4" /> فتح الصفحة</a>
            {"share" in navigator && <button type="button" className="btn-ghost border border-slate-200" onClick={() => navigator.share({ url, title: adTitle(listing) }).catch(() => null)}><Share2 className="h-4 w-4" /> مشاركة</button>}
            <button type="button" className="btn-ghost text-slate-500" disabled={busy} onClick={() => toggle(false)}>إيقاف الصفحة</button>
          </div>
        </div>
      ) : (
        <button type="button" className="btn-primary mt-4" disabled={busy} onClick={() => toggle(true)} data-publish>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Globe className="h-4 w-4" />} نشر صفحة العرض</button>
      )}
      <ErrorNote text={err} />
    </div>
  );
}

/* ───────── Share pictures (post 4:5 and story 9:16) ───────── */

/** Both share pictures of a published card, each one tap away from WhatsApp, Instagram or Snapchat. */
export function ShareImages({ id, listing }: { id: string; listing: Listing | null }) {
  const { cid, company } = useSession();
  const url = publicUrl(cid!, id);
  const [photo, setPhoto] = useState<string | null | undefined>(undefined);
  const [note, setNote] = useState<string | null>(null);
  // The template shows in the previews at once; it is saved on the listing and its public card.
  const [theme, setTheme] = useState<CardTheme>(cardThemeOf(listing?.cardTheme));
  const [savingTheme, setSavingTheme] = useState(false);
  useEffect(() => { setTheme(cardThemeOf(listing?.cardTheme)); }, [listing?.cardTheme]);
  // The ad licence: saved here when missing, so the badge shows without leaving the share window.
  const [licSaved, setLicSaved] = useState<string | null>(null);
  const [licDraft, setLicDraft] = useState("");
  const [licBusy, setLicBusy] = useState(false);
  const licence = licSaved ?? listing?.adLicense;
  async function saveLicence() {
    const n = licenceNumber(licDraft);
    if (!n || !listing) return;
    setLicBusy(true);
    try {
      await updateDoc(doc(db, "companies", cid!, "listings", id), { adLicense: n });
      if (listing.published) await updateDoc(doc(db, "publicListings", publicKey(cid!, id)), { adLicense: n });
      setLicSaved(n);
    } catch (e) { setNote(errorText(e)); }
    setLicBusy(false);
  }
  async function pickTheme(t: CardTheme) {
    if (t === theme || !listing) return;
    setTheme(t);
    setSavingTheme(true);
    try {
      const v = t === "classic" ? deleteField() : t;
      await updateDoc(doc(db, "companies", cid!, "listings", id), { cardTheme: v });
      if (listing.published) await updateDoc(doc(db, "publicListings", publicKey(cid!, id)), { cardTheme: v });
    } catch (e) { setNote(errorText(e)); }
    setSavingTheme(false);
  }
  useEffect(() => {
    if (!listing) return;
    if (!listing.thumb) return setPhoto(null);
    getDoc(doc(db, "companies", cid!, "listingPhotos", id)).then((d) => setPhoto((d.data()?.data as string) || listing.thumb || null)).catch(() => setPhoto(listing.thumb || null));
  }, [cid, id, listing?.thumb]); // eslint-disable-line react-hooks/exhaustive-deps
  // «Collage» draws two more photos beside the cover.
  const [more, setMore] = useState<string[]>([]);
  const galleryKey = (listing?.gallery || []).slice(0, 2).join(",");
  useEffect(() => {
    if (theme !== "collage" || !galleryKey) return setMore([]);
    let stop = false;
    Promise.all(galleryKey.split(",").map(async (pid) => (await getDoc(doc(db, "companies", cid!, "listingPhotos", pid))).data()?.data as string | undefined))
      .then((xs) => { if (!stop) setMore(xs.filter((x): x is string => !!x)); }).catch(() => null);
    return () => { stop = true; };
  }, [cid, theme, galleryKey]);
  const data = useMemo(() => (listing ? {
    deal: listing.deal, category: listing.category, city: listing.city, district: listing.district, zone: listing.zone, grade: listing.grade,
    price: listing.price, areaSqm: listing.areaSqm, rooms: listing.rooms, baths: listing.baths, media: listing.media, invest: listing.invest,
    companyName: company?.displayName || company?.name || "", companyLogo: company?.logoUrl || undefined, cardTheme: theme, brandColor: company?.brokerBrandColor,
    adLicense: licence || undefined,
  } : null), [listing, company?.displayName, company?.name, company?.logoUrl, company?.brokerBrandColor, theme, licence]);
  const post = useShareImage(data, photo, url, "post", more);
  const story = useShareImage(data, photo, url, "story", more);
  const postSrc = useObjectUrl(post);
  const storySrc = useObjectUrl(story);
  const phone = canShareImage();
  async function share(kind: "post" | "story") {
    const b = kind === "post" ? post : story;
    if (!b || !listing) return;
    const r = await shareWithImage(b, tagged(url, kind), adTitle(listing), kind === "post" ? "listing-card.jpg" : "listing-story.jpg");
    setNote(r !== "saved" ? null : kind === "post"
      ? "حُفظت الصورة على جهازك ونُسخ الرابط: أرفق الصورة والصق الرابط في إعلانك."
      : "حُفظت صورة القصة ونُسخ الرابط: انشرها في القصة وأضف ملصق «رابط» والصقه فيه.");
  }
  const thumb = (src: string | null, kind: "post" | "story", label: string) => (
    <button type="button" className="group flex flex-col items-center gap-1.5" disabled={!src} onClick={() => share(kind)} data-share-thumb={kind}>
      {src
        ? <img src={src} alt={label} className={`w-full rounded-lg border border-slate-200 transition group-hover:border-slate-400 dark:border-white/10 ${kind === "post" ? "aspect-[4/5]" : "aspect-[9/16]"}`} data-share-preview={kind === "post" ? "" : undefined} data-story-preview={kind === "story" ? "" : undefined} />
        : <span className={`flex w-full items-center justify-center rounded-lg bg-slate-100 ${kind === "post" ? "aspect-[4/5]" : "aspect-[9/16]"}`}><Loader2 className="h-5 w-5 animate-spin text-slate-400" /></span>}
      <span className="text-[11px] font-semibold text-slate-500">{label}</span>
    </button>
  );
  return (
    <div className="space-y-3" data-share-images>
      {listing && !licenceNumber(licence) && (
        <div className="rounded-2xl bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200 dark:bg-amber-500/10 dark:text-amber-200 dark:ring-amber-500/20" data-licence-missing>
          <p className="flex items-start gap-1.5"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" /> أضف رقم ترخيص الإعلان، النظام يشترطه في كل إعلان، ويظهر كشارة «مرخّص» في الصور والرابط.</p>
          <div className="mt-2 flex gap-2">
            <input className="input num min-w-0 flex-1 py-2 text-sm" dir="ltr" inputMode="numeric" maxLength={20} placeholder="رقم ترخيص الإعلان" value={licDraft} onChange={(e) => setLicDraft(e.target.value)} data-licence-input />
            <button type="button" className="btn-primary px-4 py-2 text-sm" disabled={!licenceNumber(licDraft) || licBusy} onClick={saveLicence} data-licence-save>{licBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : "احفظ"}</button>
          </div>
        </div>
      )}
      <div>
        <div className="mb-1.5 text-xs font-semibold text-slate-500">اختر قالبك <span className="font-normal">· يتغيّر في الرابط والصور والفيديو</span></div>
        <ThemePicker value={theme} onChange={pickTheme} busy={savingTheme} brand={company?.brokerBrandColor} />
      </div>
      <div className="grid grid-cols-[1fr_0.72fr] items-end gap-3">
        {thumb(postSrc, "post", "للمحادثات والمنشورات")}
        {thumb(storySrc, "story", "للقصص")}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className="btn-primary justify-center" disabled={!post} onClick={() => share("post")} data-card-share-image><Share2 className="h-4 w-4" /> {phone ? "مشاركة مع الصورة" : "تنزيل الصورة"}</button>
        <button type="button" className="btn-ghost justify-center" disabled={!story} onClick={() => share("story")} data-card-share-story><Smartphone className="h-4 w-4" /> {phone ? "نشر في القصة" : "صورة القصة"}</button>
      </div>
      <div data-share-apps>
        <div className="mb-1.5 text-xs font-semibold text-slate-500">شارك على</div>
        <div className="grid grid-cols-6 gap-1">
          {([
            // Phones share the card picture (pick the app from the list); elsewhere WhatsApp opens with the text and link.
            ["WhatsApp", "واتساب", () => (phone ? share("post") : window.open(shareUrl("whatsapp", `${adTitle(listing!)}\n${tagged(url, "wa")}`), "_blank", "noopener"))],
            ["Instagram", "إنستقرام", () => share("story")],
            ["Snapchat", "سناب", () => share("story")],
            ["TikTok", "تيك توك", () => share("story")],
            ["X", "X", () => window.open(shareUrl("x", `${adTitle(listing!)}\n${tagged(url, "share")}`), "_blank", "noopener")],
            ["Telegram", "تيليجرام", () => window.open(`https://t.me/share/url?url=${encodeURIComponent(tagged(url, "share"))}&text=${encodeURIComponent(adTitle(listing!))}`, "_blank", "noopener")],
          ] as [Brand, string, () => void][]).map(([b, label, go]) => (
            <button key={b} type="button" className="group flex flex-col items-center gap-1 rounded-xl py-1.5 transition hover:bg-slate-100 disabled:opacity-40 dark:hover:bg-white/10" disabled={!post || !listing} onClick={go} data-share-app={b}>
              <AppBadge name={b} className="h-10 w-10 shadow-sm transition group-active:scale-95" />
              <span className="text-[10.5px] font-semibold text-slate-500">{label}</span>
            </button>
          ))}
        </div>
      </div>
      {note && <p className="rounded-xl bg-saudi-50 p-3 text-sm text-saudi-800" data-share-note>{note}</p>}
      <StoryVideo id={id} listing={listing} data={data} url={url} />
    </div>
  );
}

/** «قصة متحركة»: a short 9:16 video of the card, recorded in the browser, to share or save. */
function StoryVideo({ id, listing, data, url }: { id: string; listing: Listing | null; data: ShareCardData | null; url: string }) {
  const { cid } = useSession();
  const [state, setState] = useState<{ step: "idle" } | { step: "making"; p: number } | { step: "ready"; blob: Blob; ext: string } | { step: "error"; msg: string }>({ step: "idle" });
  const [note, setNote] = useState<string | null>(null);
  const src = useObjectUrl(state.step === "ready" ? state.blob : null);
  // A video made in another template (or office colour) is out of date: make it again.
  const look = `${data?.cardTheme ?? ""}|${data?.brandColor ?? ""}`;
  useEffect(() => { setState((s) => (s.step === "ready" || s.step === "error" ? { step: "idle" } : s)); setNote(null); }, [look]);
  const supported = typeof window !== "undefined" && !!videoType();
  async function make() {
    if (!listing || !data) return;
    setNote(null);
    setState({ step: "making", p: 0 });
    try {
      const ids = [...(listing.thumb ? [id] : []), ...(listing.gallery || [])].slice(0, 4);
      const photos = (await Promise.all(ids.map(async (pid) => (await getDoc(doc(db, "companies", cid!, "listingPhotos", pid))).data()?.data as string | undefined))).filter((x): x is string => !!x);
      const media = listing.media ? await loadMedia(privateMedia(db, cid!, id)) : null;
      const r = await makeStoryVideo(data, photos, media, url, (p) => setState({ step: "making", p }));
      setState({ step: "ready", ...r });
    } catch (e) {
      setState({ step: "error", msg: e instanceof Error ? e.message : "تعذّر تجهيز الفيديو." });
    }
  }
  async function share() {
    if (state.step !== "ready" || !listing) return;
    const r = await shareWithImage(state.blob, tagged(url, "video"), adTitle(listing), `listing-story.${state.ext}`);
    setNote(r === "saved" ? "حُفظ الفيديو على جهازك ونُسخ الرابط: انشره في القصة وأضف ملصق «رابط» والصقه فيه." : null);
  }
  if (!supported) return null;
  return (
    <div className="rounded-2xl border border-slate-200 p-3 dark:border-white/10" data-story-video>
      {state.step === "ready" && src ? (
        <div className="flex items-start gap-3">
          <video src={src} className="aspect-[9/16] w-24 shrink-0 rounded-lg bg-ink-950" autoPlay muted loop playsInline data-story-video-preview />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="text-sm font-semibold">قصة متحركة جاهزة</div>
            <p className="text-xs leading-5 text-slate-500">الصور والجولة والسعر في مقطع قصير. انشره في القصة وأضف ملصق الرابط.</p>
            <button type="button" className="btn-primary w-full justify-center" onClick={share} data-story-video-share><Share2 className="h-4 w-4" /> {canShareType(state.blob.type) ? "نشر في القصة" : "تنزيل الفيديو"}</button>
            <button type="button" className="text-xs text-slate-400 hover:text-ink-900" onClick={make}>إعادة التجهيز</button>
          </div>
        </div>
      ) : state.step === "making" ? (
        <div className="space-y-2" data-story-video-making>
          <div className="flex items-center justify-between text-sm font-semibold"><span className="inline-flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" /> جارٍ تصوير القصة…</span><span className="num text-slate-500">{Math.round(state.p * 100)}%</span></div>
          <div className="h-1.5 overflow-hidden rounded bg-slate-100"><div className="h-full bg-ink-950 transition-all dark:bg-white" style={{ width: `${state.p * 100}%` }} /></div>
          <p className="text-xs text-slate-400">أبقِ هذه الصفحة مفتوحة حتى ينتهي (بضع ثوانٍ).</p>
        </div>
      ) : (
        <button type="button" className="flex w-full items-center gap-3 text-start" disabled={!listing} onClick={make} data-story-video-make>
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-ink-950 text-white dark:bg-[#F2F1EE] dark:text-ink-950"><Clapperboard className="h-5 w-5" /></span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold">قصة متحركة (فيديو)</span>
            <span className="block text-xs text-slate-500">{state.step === "error" ? <span className="text-red-600" data-story-video-error>{state.msg}</span> : "مقطع 9:16 من الصور والجولة والسعر، للقصص والريلز"}</span>
          </span>
        </button>
      )}
      {note && <p className="mt-2 rounded-xl bg-saudi-50 p-3 text-sm text-saudi-800" data-story-video-note>{note}</p>}
    </div>
  );
}

function useObjectUrl(b: Blob | null): string | null {
  const src = useMemo(() => (b ? URL.createObjectURL(b) : null), [b]);
  useEffect(() => () => { if (src) URL.revokeObjectURL(src); }, [src]);
  return src;
}

/* ───────── The public page ───────── */

export function PublicListingPage() {
  const { key = "" } = useParams();
  const [l, setL] = useState<PublicListing | null | undefined>(undefined);
  const [photos, setPhotos] = useState<string[]>([]);
  const [media, setMedia] = useState<MotionMedia | null>(null);
  const [others, setOthers] = useState<number | null>(null);
  const [zoom, setZoom] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const [photosReady, setPhotosReady] = useState(false);
  useEffect(() => {
    const ref = doc(db, "publicListings", key);
    getDoc(ref).then(async (s) => {
      if (!s.exists()) return setL(null);
      const d = s.data() as PublicListing;
      setL(d);
      document.title = `${adTitle(d)} | ${d.companyName || "عرض عقاري"}`;
      if (d.media) loadMedia(publicMedia(db, key)).then((m) => m && setMedia(m)).catch(() => null);
      getDocs(query(collection(db, "publicListings"), where("cid", "==", d.cid), where("status", "==", "active"))).then((o) => setOthers(o.size)).catch(() => null);
      const ps = await getDocs(collection(db, "publicListings", key, "photos"));
      setPhotos(ps.docs.sort((a, b) => Number(a.id) - Number(b.id)).map((p) => p.data().data as string).slice(0, d.photoCount || 8));
      setPhotosReady(true);
    }).catch(() => setL(null));
  }, [key]);
  // One view per visit, with the channel the link was shared on; the office's own staff are not counted.
  const [src] = useState(takeSource);
  const { loading: sessionLoading, cid: myCid } = useSession();
  const mine = !!l && !!myCid && myCid === l.cid;
  const counts = !!l && !sessionLoading && !mine;
  useEffect(() => { if (counts) void countView(key, src); }, [counts, key, src]);
  const tap = (t: "wa" | "call" | "share") => { if (counts) countTap(key, t); };
  // The animated photo or 360° turn comes second, after the cover, so the card opens on a still.
  const slides = useMemo<Slide[]>(() => {
    const ph: Slide[] = photos.map((src) => ({ kind: "photo", src }));
    return media ? [...ph.slice(0, 1), { kind: "media", media }, ...ph.slice(1)] : ph;
  }, [photos, media]);
  const shareData = useMemo(() => (l ? { ...l, companyName: l.companyName } : null), [l]);
  const morePhotos = useMemo(() => (l?.cardTheme === "collage" ? photos.slice(1, 3) : []), [l?.cardTheme, photos]);
  const shareImg = useShareImage(shareData, photosReady ? photos[0] ?? null : undefined, typeof location === "undefined" ? "" : location.origin + location.pathname, "post", morePhotos);
  if (l === undefined) return <div className="flex min-h-screen items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-brand-500" /></div>;
  if (l === null) return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center" data-public-missing>
      <Mark className="h-12 w-12" />
      <h1 className="text-xl font-bold">العرض غير متاح</h1>
      <p className="text-sm text-slate-500">ربما أُوقفت صفحته أو تغيّر الرابط.</p>
    </div>
  );
  const closed = l.status === "closed";
  const title = adTitle(l);
  const wa = l.contactPhone && !closed ? `https://wa.me/${l.contactPhone}?text=${encodeURIComponent(`السلام عليكم، أستفسر عن: ${title}\n${location.origin + location.pathname}`)}` : "";
  const officeHref = `/o/${l.cid}`;
  async function share() {
    tap("share");
    const url = tagged(location.origin + location.pathname, "share");
    // Phones get the card's picture with the link, so the chat shows the property, not a bare link.
    if (shareImg && canShareImage()) return void (await shareWithImage(shareImg, url, title));
    if (typeof navigator.share === "function") return navigator.share({ url, title }).catch(() => null);
    await navigator.clipboard?.writeText(url).catch(() => null);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }
  const photoAt = (i: number) => { const s = slides[i]; return s?.kind === "photo" ? s.src : null; };
  const logo = l.companyLogo
    ? <img src={l.companyLogo} alt="" className="h-9 w-9 shrink-0 rounded-xl bg-white object-contain ring-1 ring-slate-200" />
    : <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-ink-950 font-bold text-white">{(l.companyName || "؟").slice(0, 1)}</span>;
  return (
    <div className="min-h-screen bg-sand-50 pb-28 lg:pb-14" data-public-page>
      <header className="sticky top-0 z-20 border-b border-slate-200/70 bg-[rgb(var(--sand-50)/0.92)] backdrop-blur">
        <div className="mx-auto flex max-w-xl items-center gap-3 px-4 py-2.5 lg:max-w-6xl lg:py-3">
          <Link to={officeHref} className="flex min-w-0 flex-1 items-center gap-2.5" data-public-office-head>
            {logo}
            <span className="min-w-0"><span className="block truncate font-bold leading-tight">{l.companyName}</span><span className="block text-[11px] text-slate-500">عروض المعلن</span></span>
          </Link>
          <Link to={officeHref} className="hidden rounded-full px-3 py-2 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-ink-900 lg:inline-flex dark:hover:bg-white/10" data-public-head-all>كل عروض {l.companyName || "المعلن"}</Link>
          <button type="button" className="btn-ghost px-3" onClick={share} data-public-share>{copied ? <Check className="h-4 w-4" /> : <Share2 className="h-4 w-4" />}<span className="text-sm">{copied ? "نُسخ" : "مشاركة"}</span></button>
        </div>
      </header>
      {/* Phones: one column. Large screens: the card on the right, and beside it a column that stays in view with the
          viewing booking, the contact buttons, the map and the office (the bottom bar is for phones only). */}
      <main className="mx-auto max-w-xl px-4 pt-4 lg:grid lg:max-w-6xl lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start lg:gap-8 lg:pt-8">
        <div className="space-y-4">
        {closed && <div className="flex items-center gap-2 rounded-xl bg-slate-100 p-3 text-sm text-slate-600" data-public-closed><CheckCircle2 className="h-4 w-4" />هذا العقار {l.deal === "sale" ? "بيع" : "أُجّر"}. تواصل مع {l.companyName || "المكتب"} لعروض مشابهة.</div>}
        <div data-public-photos={photos.length > 0 ? "" : undefined}>
          <SpecCard l={l} slides={slides} onZoom={(i) => photoAt(i) && setZoom(i)} wide />
        </div>
        </div>
        <aside className="mt-4 space-y-4 lg:sticky lg:top-24 lg:mt-0" data-public-side>
        {wa && <BookViewing phone={l.contactPhone!} title={title} office={l.companyName} url={location.origin + location.pathname} media={media} onSend={() => tap("wa")} />}
        {wa && (
          <div className="hidden gap-2 lg:flex" data-public-side-contact>
            <a className="btn-saudi flex-1 justify-center py-3" href={wa} target="_blank" rel="noreferrer" onClick={() => tap("wa")}><WaIcon className="h-5 w-5" /> تواصل واتساب</a>
            <a className="btn-ghost border border-slate-200 px-4 py-3 dark:border-white/10" href={`tel:${phoneText(l.contactPhone)}`} onClick={() => tap("call")}><Phone className="h-5 w-5" /> <span className="num" dir="ltr">{phoneText(l.contactPhone)}</span></a>
          </div>
        )}
        {l.mapUrl && /^https:\/\//.test(l.mapUrl) && (
          <a href={l.mapUrl} target="_blank" rel="noopener noreferrer nofollow" className="flex items-center gap-3 rounded-2xl border border-[#1A56C4]/20 bg-white p-4 transition hover:border-[#1A56C4]/50 hover:bg-[#F5F8FF] dark:border-white/10 dark:bg-white/5" data-public-map>
            <AppBadge name="GoogleMaps" className="h-11 w-11" />
            <span className="min-w-0 flex-1">
              <span className="block font-bold">موقع العقار على الخريطة</span>
              <span className="block text-sm text-slate-500">{l.district}، {l.city} · يفتح في خرائط Google</span>
            </span>
            <ChevronLeft className="h-5 w-5 text-[#1A56C4]" />
          </a>
        )}
        <Link to={officeHref} className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 transition hover:border-slate-300 dark:border-white/10" data-public-office>
          {logo}
          <span className="min-w-0 flex-1">
            <span className="block font-bold">كل عروض {l.companyName || "المعلن"}</span>
            <span className="block text-sm text-slate-500">{others && others > 1 ? <><span className="num">{others}</span> عرضاً متاحاً الآن</> : "صفحة المعلن وعروضه"}</span>
          </span>
          <ChevronLeft className="h-5 w-5 text-slate-400" />
        </Link>
        <div className="pb-2"><JoinNudge where="card" /></div>
        </aside>
      </main>
      {wa && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-[rgb(var(--sand-50)/0.95)] px-4 pb-[max(env(safe-area-inset-bottom),12px)] pt-3 backdrop-blur lg:hidden" data-public-cta>
          <div className="mx-auto flex max-w-xl gap-2">
            <a className="btn-saudi flex-1 justify-center py-3" href={wa} target="_blank" rel="noreferrer" onClick={() => tap("wa")} data-public-wa><WaIcon className="h-5 w-5" /> تواصل واتساب</a>
            {l.mapUrl && /^https:\/\//.test(l.mapUrl) && <a className="btn-ghost border border-slate-200 px-4 py-3" href={l.mapUrl} target="_blank" rel="noopener noreferrer nofollow" aria-label="الموقع على الخريطة" data-public-map-btn><BrandIcon name="GoogleMaps" className="h-5 w-5" /></a>}
            <a className="btn-ghost border border-slate-200 px-4 py-3" href={`tel:${phoneText(l.contactPhone)}`} aria-label="اتصال" onClick={() => tap("call")} data-public-call><Phone className="h-5 w-5" /></a>
          </div>
        </div>
      )}
      {zoom !== null && photoAt(zoom) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-3" onClick={() => setZoom(null)} role="dialog" aria-label="الصورة">
          <img src={photoAt(zoom)!} alt="" className="max-h-full max-w-full rounded-xl object-contain" />
          <button type="button" className="absolute end-4 top-4 rounded-full bg-white/15 p-2 text-white" aria-label="إغلاق"><X className="h-5 w-5" /></button>
        </div>
      )}
    </div>
  );
}

/* ───────── Closed rental → management contract ───────── */

export function ToContract({ listing, leads, onClose }: { listing: WithId<Listing>; leads: { name: string; phone: string; deal: string }[]; onClose: () => void }) {
  const { cid, company, user } = useSession();
  const navigate = useNavigate();
  const properties = useCompanyCollection<Property>("properties");
  const units = useCompanyCollection<{ propertyId: string; name: string }>("units");
  const contracts = useCompanyCollection<{ unitId: string; endDate: string; status: string }>("contracts");
  /** Listed from a managed unit: the contract goes on that unit, starting when the current one ends. */
  const linked = listing.unitId ? units.rows.find((u) => u.id === listing.unitId) : undefined;
  const today = todayRiyadh();
  const [f, setF] = useState({
    propertyId: "", propertyName: `${listing.category} ${listing.district}`, unitName: listing.category,
    tenantName: "", tenantPhone: "", start: today, months: "12", frequency: "12", total: String((listing.closedPrice ?? listing.price) / 100),
  });
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const rentLeads = useMemo(() => leads.filter((x) => x.deal === "rent"), [leads]);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const months = Math.max(1, Math.round(Number(f.months) || 12));
  const end = addDays(addMonths(f.start, months), -1);
  const unitsNow = company?.unitCount ?? units.rows.length ?? 0;
  const over = !linked && !canAddUnits(company?.subscription, unitsNow, 1);
  const lastEnd = linked ? contracts.rows.filter((c) => c.unitId === linked.id && c.status === "active").map((c) => c.endDate).sort().pop() : undefined;
  useEffect(() => { if (lastEnd && lastEnd >= today) setF((x) => ({ ...x, start: addDays(lastEnd, 1) })); }, [lastEnd]); // eslint-disable-line react-hooks/exhaustive-deps
  async function save(e: React.FormEvent) {
    e.preventDefault();
    const phone = normalizePhone(f.tenantPhone);
    const total = toHalalas(f.total);
    if (!f.tenantName.trim()) return setErr("أدخل اسم المستأجر");
    if (!phone) return setErr("جوال المستأجر غير صحيح");
    if (!(total > 0)) return setErr("أدخل قيمة العقد");
    if (!linked && !f.propertyId && !f.propertyName.trim()) return setErr("أدخل اسم العقار");
    if (!linked && !f.unitName.trim()) return setErr("أدخل اسم الوحدة");
    if (over) return setErr("وصلت إلى حد الوحدات في باقتك. رقِّ الباقة لإضافة وحدة.");
    setBusy(true); setErr(null);
    try {
      const col = (n: string) => collection(db, "companies", cid!, n);
      const unit = linked ?? await (async () => {
      const propertyId = f.propertyId || (await addDoc(col("properties"), { name: f.propertyName.trim(), city: listing.city, district: listing.district })).id;
      return addDoc(col("units"), { propertyId, name: f.unitName.trim(), code: newCode(), mode: "long", status: "vacant", ...(listing.areaSqm ? { areaSqm: listing.areaSqm } : {}), ...(listing.rooms ? { bedrooms: listing.rooms } : {}) });
      })();
      const unitName = linked ? linked.name : f.unitName.trim();
      const tenant = await addDoc(col("tenants"), { name: f.tenantName.trim(), phone });
      const contract = await addDoc(col("contracts"), {
        unitId: unit.id, unitName, tenantId: tenant.id, tenantName: f.tenantName.trim(), tenantPhone: phone,
        startDate: f.start, endDate: end, totalAmount: total, frequency: Number(f.frequency), status: "active", createdAt: Date.now(), createdBy: user!.uid,
      });
      await updateDoc(doc(db, "companies", cid!, "listings", listing.id), { contractId: contract.id });
      navigate(`/contracts/${contract.id}`);
    } catch (e2) { setErr(errorText(e2)); setBusy(false); }
  }
  return (
    <Modal open title="إنشاء عقد إدارة من الصفقة" onClose={onClose} wide>
      <form onSubmit={save} className="space-y-4" data-to-contract>
        <p className="rounded-xl bg-brand-50 p-3 text-sm text-brand-900">ينشئ العقار والوحدة والمستأجر والعقد في إدارة الأملاك، فتُجدول الدفعات وتبدأ تذكيرات الواتساب تلقائياً.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {linked ? <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900 sm:col-span-2" data-linked-unit>العقد على الوحدة <span className="font-semibold">{linked.name}</span> التي عرضتها{lastEnd && lastEnd >= today ? `، ويبدأ بعد انتهاء عقدها الحالي (${lastEnd})` : ""}.</p> : <>
          <Field label="العقار">
            <select className="input" value={f.propertyId} onChange={set("propertyId")}>
              <option value="">عقار جديد</option>
              {properties.rows.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </Field>
          {!f.propertyId ? <Field label="اسم العقار الجديد"><input className="input" value={f.propertyName} onChange={set("propertyName")} /></Field> : <div className="hidden sm:block" />}
          <Field label="اسم الوحدة" hint="مثل: شقة 3"><input className="input" value={f.unitName} onChange={set("unitName")} /></Field>
          <div />
          </>}
          {rentLeads.length > 0 && (
            <div className="sm:col-span-2">
              <Field label="المستأجر من العملاء المهتمين (اختياري)">
                <select className="input" value="" onChange={(e) => { const x = rentLeads[Number(e.target.value)]; if (x) setF({ ...f, tenantName: x.name, tenantPhone: phoneText(x.phone) }); }} data-pick-lead>
                  <option value="">اختر عميلاً لتعبئة الاسم والجوال</option>
                  {rentLeads.map((x, i) => <option key={i} value={i}>{x.name} · {phoneText(x.phone)}</option>)}
                </select>
              </Field>
            </div>
          )}
          <Field label="اسم المستأجر"><input className="input" value={f.tenantName} onChange={set("tenantName")} required /></Field>
          <Field label="جوال المستأجر"><input className="input num" inputMode="tel" placeholder="05XXXXXXXX" value={f.tenantPhone} onChange={set("tenantPhone")} required /></Field>
          <Field label="بداية العقد"><input className="input num" type="date" value={f.start} onChange={set("start")} required /></Field>
          <Field label="المدة (شهر)" hint={`ينتهي ${end}`}><input className="input num" inputMode="numeric" value={f.months} onChange={set("months")} /></Field>
          <Field label="قيمة العقد كاملة (ريال)"><input className="input num" inputMode="decimal" value={f.total} onChange={set("total")} /></Field>
          <Field label="دورية الدفع">
            <select className="input" value={f.frequency} onChange={set("frequency")}>{[1, 3, 6, 12].map((n) => <option key={n} value={n}>{FREQUENCY_LABEL[n]}</option>)}</select>
          </Field>
        </div>
        {over && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">وصلت إلى حد الوحدات في باقتك، فلا يمكن إضافة وحدة جديدة. رقِّ باقتك من صفحة الاشتراك.</p>}
        <ErrorNote text={err} />
        <button className="btn-primary w-full" disabled={busy || over}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileSignature className="h-4 w-4" />} إنشاء العقد</button>
      </form>
    </Modal>
  );
}

/** Same short public code as units added by hand (see Units.tsx). */
function newCode(): string {
  const a = "abcdefghjkmnpqrstuvwxyz23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return Array.from(bytes, (b) => a[b % a.length]).join("");
}
