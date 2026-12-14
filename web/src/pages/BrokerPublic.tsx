import { addDoc, collection, deleteDoc, doc, getDoc, getDocs, setDoc, updateDoc, writeBatch } from "firebase/firestore";
import { BedDouble, Bath, Check, CheckCircle2, Copy, ExternalLink, Eye, FileSignature, Globe, Loader2, MapPin, Maximize2, MessageCircle, Phone, Share2, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { addMonths } from "../../../functions/src/core/dates";
import { adTitle, dealLabel, publicKey, type Listing, type PublicListing } from "../../../functions/src/core/broker";
import { gradeOf, zoneOf } from "../../../functions/src/core/zones";
import { ErrorNote, Field, Modal, Money } from "../components/ui";
import { Mark } from "../components/Logo";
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
    areaSqm: l.areaSqm, rooms: l.rooms, baths: l.baths, features: l.features || undefined,
    contactPhone: l.contactPhone ? normalizePhone(l.contactPhone) || undefined : undefined, adLicense: l.adLicense || undefined,
    status: l.status, companyName: company?.displayName || company?.name || "", companyLogo: logo, photoCount: photos.length, updatedAt: Date.now(),
  }));
  const exists = (await getDoc(ref)).exists();
  if (exists) await setDoc(ref, data, { merge: true });
  else await setDoc(ref, { ...data, views: 0 });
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
  const [views, setViews] = useState<number | null>(null);
  const url = publicUrl(cid!, listing.id);
  useEffect(() => {
    if (!listing.published) return setViews(null);
    getDoc(doc(db, "publicListings", publicKey(cid!, listing.id))).then((s) => setViews((s.data()?.views as number) ?? 0)).catch(() => setViews(null));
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
            <div className="font-bold">صفحة العرض</div>
            <p className="text-sm text-slate-500">{listing.published ? "رابط فيه الصور والمواصفات وزر واتساب. ضعه في إعلانك بدل النص الطويل." : "انشر صفحة للعرض فيها الصور والمواصفات وزر تواصل، وشارك رابطها في الإعلان."}</p>
          </div>
        </div>
        {listing.published && views !== null && <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-50 px-3 py-1 text-sm text-slate-600 ring-1 ring-slate-200" data-public-views><Eye className="h-4 w-4 text-brand-600" /><span className="num font-semibold">{views}</span> مشاهدة</span>}
      </div>
      {listing.published ? (
        <div className="mt-4 space-y-3">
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

/* ───────── The public page ───────── */

export function PublicListingPage() {
  const { key = "" } = useParams();
  const [l, setL] = useState<PublicListing | null | undefined>(undefined);
  const [photos, setPhotos] = useState<string[]>([]);
  const [idx, setIdx] = useState(0);
  const [zoom, setZoom] = useState<number | null>(null);
  useEffect(() => {
    const ref = doc(db, "publicListings", key);
    getDoc(ref).then(async (s) => {
      if (!s.exists()) return setL(null);
      const d = s.data() as PublicListing;
      setL(d);
      document.title = `${adTitle(d)} | ${d.companyName || "homeN"}`;
      const ps = await getDocs(collection(db, "publicListings", key, "photos"));
      setPhotos(ps.docs.sort((a, b) => Number(a.id) - Number(b.id)).map((p) => p.data().data as string).slice(0, d.photoCount || 8));
      const seen = `homen.viewed.${key}`;
      try { if (!sessionStorage.getItem(seen)) { sessionStorage.setItem(seen, "1"); await updateDoc(ref, { views: (d.views || 0) + 1 }); } } catch { /* counted once at most */ }
    }).catch(() => setL(null));
  }, [key]);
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
  const wa = l.contactPhone && !closed ? `https://wa.me/${l.contactPhone}?text=${encodeURIComponent(`السلام عليكم، أستفسر عن: ${title}\n${location.href}`)}` : "";
  const feats = (Array.isArray(l.features) ? (l.features as string[]).join("\n") : typeof l.features === "string" ? l.features : "").split(/[\n،,]+/).map((x) => x.trim()).filter(Boolean);
  const specs: [typeof Maximize2, string][] = [
    ...(l.areaSqm ? [[Maximize2, `${l.areaSqm} م²`] as [typeof Maximize2, string]] : []),
    ...(l.rooms ? [[BedDouble, `${l.rooms} غرف`] as [typeof Maximize2, string]] : []),
    ...(l.baths ? [[Bath, `${l.baths} دورات مياه`] as [typeof Maximize2, string]] : []),
  ];
  return (
    <div className="min-h-screen bg-slate-50 pb-28" data-public-page>
      <header className="sticky top-0 z-20 border-b border-slate-200/70 bg-[rgb(var(--slate-50)/0.9)] backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-3">
          {l.companyLogo ? <img src={l.companyLogo} alt="" className="h-9 w-9 rounded-xl bg-white object-contain ring-1 ring-slate-200" /> : <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-brand-400 to-brand-600 font-bold text-white">{(l.companyName || "؟").charAt(0)}</span>}
          <div className="min-w-0 flex-1 truncate font-bold">{l.companyName}</div>
          <span className={`rounded-full px-3 py-1 text-xs font-semibold ${closed ? "bg-slate-200 text-slate-600" : l.deal === "sale" ? "bg-brand-50 text-brand-700" : "bg-saudi-50 text-saudi-700"}`}>{closed ? (l.deal === "sale" ? "تم البيع" : "تم التأجير") : dealLabel(l.deal)}</span>
        </div>
      </header>
      <main className="mx-auto max-w-3xl space-y-4 px-4 pt-4">
        {photos.length > 0 ? (
          <div className="relative overflow-hidden rounded-3xl bg-slate-200" data-public-photos>
            <div className="flex snap-x snap-mandatory overflow-x-auto [scrollbar-width:none]" onScroll={(e) => { const el = e.currentTarget; setIdx(Math.round(Math.abs(el.scrollLeft) / el.clientWidth)); }}>
              {photos.map((p, i) => (
                <button key={i} type="button" className="aspect-[4/3] w-full shrink-0 snap-center" onClick={() => setZoom(i)} aria-label={`الصورة ${i + 1}`}>
                  <img src={p} alt="" className={`h-full w-full object-cover ${closed ? "grayscale" : ""}`} />
                </button>
              ))}
            </div>
            {photos.length > 1 && <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center gap-1.5">{photos.map((_, i) => <span key={i} className={`h-1.5 rounded-full transition-all ${i === idx ? "w-5 bg-white" : "w-1.5 bg-white/60"}`} />)}</div>}
            {photos.length > 1 && <span className="num absolute end-3 top-3 rounded-full bg-black/50 px-2.5 py-1 text-xs text-white">{idx + 1} / {photos.length}</span>}
          </div>
        ) : (
          <div className="flex aspect-[2/1] items-center justify-center rounded-3xl bg-gradient-to-br from-brand-400 to-brand-700 text-white"><Mark className="h-14 w-14 opacity-80" /></div>
        )}
        <section className="card">
          {closed && <div className="mb-3 flex items-center gap-2 rounded-xl bg-slate-100 p-3 text-sm text-slate-600" data-public-closed><CheckCircle2 className="h-4 w-4" />هذا العقار {l.deal === "sale" ? "بيع" : "أُجّر"}. تواصل مع {l.companyName || "المكتب"} لعروض مشابهة.</div>}
          <h1 className="text-xl font-bold leading-snug sm:text-2xl">{title}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-sm text-slate-500"><MapPin className="h-4 w-4" />حي {l.district}، {l.city}
            {l.zone && <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800" data-public-zone>{l.zone} {l.city}</span>}
            {l.grade && <span className="rounded-full bg-saudi-50 px-2 py-0.5 text-xs font-semibold text-saudi-700" data-public-grade>فئة {l.grade}</span>}
          </div>
          <div className="mt-4 flex flex-wrap items-baseline gap-2">
            <span className="text-3xl font-bold tracking-tight text-brand-700"><Money h={l.price} /></span>
            {l.deal === "rent" && <span className="text-sm text-slate-400">سنوياً</span>}
            {l.previousPrice && !closed && <span className="text-sm text-slate-400 line-through" data-public-was><Money h={l.previousPrice} /></span>}
          </div>
          {specs.length > 0 && <div className="mt-4 flex flex-wrap gap-2">{specs.map(([I, t]) => <span key={t} className="inline-flex items-center gap-1.5 rounded-xl bg-slate-50 px-3 py-2 text-sm font-semibold ring-1 ring-slate-200"><I className="h-4 w-4 text-brand-600" /><span className="num">{t}</span></span>)}</div>}
        </section>
        {feats.length > 0 && (
          <section className="card">
            <h2 className="mb-3 font-bold">المميزات</h2>
            <ul className="grid gap-2 sm:grid-cols-2">{feats.map((f) => <li key={f} className="flex items-center gap-2 text-sm"><span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-saudi-50 text-saudi-600"><Check className="h-3 w-3" strokeWidth={3} /></span>{f}</li>)}</ul>
          </section>
        )}
        <p className="text-center text-xs text-slate-400">
          {l.adLicense && <>رقم ترخيص الإعلان <span className="num">{l.adLicense}</span> · </>}
          صفحة عرض عبر <a href="/" className="font-semibold text-brand-700">homeN</a>
        </p>
      </main>
      {wa && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-[rgb(var(--slate-50)/0.95)] px-4 pb-[max(env(safe-area-inset-bottom),12px)] pt-3 backdrop-blur" data-public-cta>
          <div className="mx-auto flex max-w-3xl gap-2">
            <a className="btn-saudi flex-1 justify-center py-3" href={wa} target="_blank" rel="noreferrer"><MessageCircle className="h-5 w-5" /> تواصل واتساب</a>
            <a className="btn-ghost border border-slate-200 px-4 py-3" href={`tel:${phoneText(l.contactPhone)}`} aria-label="اتصال"><Phone className="h-5 w-5" /></a>
          </div>
        </div>
      )}
      {zoom !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-3" onClick={() => setZoom(null)} role="dialog" aria-label="الصورة">
          <img src={photos[zoom]} alt="" className="max-h-full max-w-full rounded-xl object-contain" />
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
