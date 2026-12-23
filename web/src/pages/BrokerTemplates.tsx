import { useEffect, useMemo, useState } from "react";
import { doc, getDoc } from "firebase/firestore";
import { Check, Eye, Loader2, Palette, Play, Sparkles } from "lucide-react";
import { DEFAULT_BRAND_COLOR, TEMPLATE_GROUPS, cardThemeOf, isHexColor, themesInGroup, type CardTheme, type Listing, type TemplateGroup } from "../../../functions/src/core/broker";
import { useShareImage, type ShareCardData } from "../lib/shareCard";
import { makeStoryVideo, videoType } from "../lib/storyVideo";
import { logoColor } from "../lib/cardThemes";
import { applyThemeToListings, saveOfficeColor, saveOfficeTheme } from "../lib/officeLook";
import { db, errorText } from "../lib/firebase";
import { useSession } from "../lib/session";
import { ErrorNote, Modal } from "../components/ui";

/** Colours an office can pick in one tap; its own colour and the picker sit beside them. */
const SWATCHES = ["#005535", "#16211B", "#7A2E3B", "#C2562B", "#1F4E79", "#8A6A3B"];

/** A listing to draw the previews with when the office has none yet. */
/** Example figures for the «investor» preview when the office's listing has none (the card says so). */
const SAMPLE_INVEST = { income: 24_600_000, expenses: 3_000_000, occupancyPct: 96, units: 12 };
const SAMPLE = { deal: "sale" as const, category: "فيلا", city: "الرياض", district: "الملقا", zone: "شمال", price: 285_000_000, areaSqm: 420, rooms: 5, baths: 6, adLicense: "7200123456" };

function useObjectUrl(b: Blob | null): string | null {
  const [u, setU] = useState<string | null>(null);
  useEffect(() => {
    if (!b) return setU(null);
    const x = URL.createObjectURL(b);
    setU(x);
    return () => URL.revokeObjectURL(x);
  }, [b]);
  return u;
}

/** The office's latest active listing with a photo (else any), with its cover and two more photos for «collage». */
function useSampleListing(cid: string, listings: (Listing & { id: string })[]) {
  const pick = useMemo(() => {
    const active = listings.filter((l) => l.status === "active");
    return active.find((l) => l.thumb) ?? listings.find((l) => l.thumb) ?? active[0] ?? null;
  }, [listings]);
  const [photo, setPhoto] = useState<string | null | undefined>(undefined);
  const [more, setMore] = useState<string[]>([]);
  useEffect(() => {
    if (!pick?.thumb) { setPhoto(null); setMore([]); return; }
    let stop = false;
    setPhoto(undefined);
    const load = async (id: string) => ((await getDoc(doc(db, "companies", cid, "listingPhotos", id))).data()?.data as string | undefined) ?? null;
    load(pick.id).catch(() => null).then((p) => { if (!stop) setPhoto(p || pick.thumb || null); });
    Promise.all((pick.gallery || []).slice(0, 2).map((g) => load(g).catch(() => null)))
      .then((xs) => { if (!stop) setMore(xs.filter((x): x is string => !!x)); });
    return () => { stop = true; };
  }, [cid, pick?.id, pick?.thumb]); // eslint-disable-line react-hooks/exhaustive-deps
  return { pick, photo, more };
}

export function Templates({ listings }: { listings: (Listing & { id: string })[] }) {
  const { cid, company, profile } = useSession();
  const admin = profile?.role === "admin";
  const current = cardThemeOf(company?.brokerCardTheme);
  const savedColor = isHexColor(company?.brokerBrandColor) ? company!.brokerBrandColor! : DEFAULT_BRAND_COLOR;
  const [color, setColor] = useState(savedColor);
  useEffect(() => setColor(savedColor), [savedColor]);
  const [group, setGroup] = useState<TemplateGroup>("all");
  const [open, setOpen] = useState<CardTheme | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<{ theme: CardTheme; applied?: number } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const { pick, photo, more } = useSampleListing(cid, listings);

  const base = useMemo<Omit<ShareCardData, "cardTheme">>(() => ({
    ...(pick ? { deal: pick.deal, category: pick.category, city: pick.city, district: pick.district, zone: pick.zone, grade: pick.grade, price: pick.price, areaSqm: pick.areaSqm, rooms: pick.rooms, baths: pick.baths, invest: pick.deal === "sale" ? pick.invest : undefined, adLicense: pick.adLicense } : SAMPLE),
    companyName: company?.displayName || company?.name || "مكتبك العقاري", companyLogo: company?.logoUrl || undefined, brandColor: color,
  }), [pick, company?.displayName, company?.name, company?.logoUrl, color]);
  const url = typeof location === "undefined" ? "" : location.origin;
  const stale = listings.filter((l) => cardThemeOf(l.cardTheme) !== (note?.theme ?? current)).length;

  async function use(t: CardTheme) {
    setErr(null); setBusy(t);
    try { await saveOfficeTheme(cid, company?.officeSlug, t); setNote({ theme: t }); setOpen(null); }
    catch (e) { setErr(errorText(e)); }
    setBusy(null);
  }
  async function applyAll() {
    if (!note) return;
    setErr(null); setBusy("apply");
    try { setNote({ theme: note.theme, applied: await applyThemeToListings(cid, note.theme) }); }
    catch (e) { setErr(errorText(e)); }
    setBusy(null);
  }
  async function saveColor() {
    setErr(null); setBusy("color");
    try { await saveOfficeColor(cid, company?.officeSlug, color); }
    catch (e) { setErr(errorText(e)); }
    setBusy(null);
  }
  async function fromLogo() {
    const c = company?.logoUrl ? await logoColor(company.logoUrl) : null;
    if (c) setColor(c.toUpperCase()); else setErr("لم نجد لوناً واضحاً في الشعار؛ اختر اللون بنفسك.");
  }
  // «Investor» needs a sale with figures: without them its preview borrows example figures, and says so.
  const example = !(base.deal === "sale" && base.invest);
  const dataFor = (t: CardTheme): ShareCardData => (t === "investor" && example ? { ...base, deal: "sale", price: base.deal === "sale" ? base.price : 300_000_000, invest: SAMPLE_INVEST, cardTheme: t } : { ...base, cardTheme: t });
  const withExample = (t: CardTheme, hint: string) => (t === "investor" && example ? `${hint}، المعاينة بأرقام مثال` : hint);
  const label = (t: CardTheme) => themesInGroup("all").find((x) => x.id === t)?.label ?? "";

  return (
    <section data-templates>
      <div className="mb-5 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <h2 className="no-rule text-2xl font-bold tracking-tight sm:text-[28px]">قوالب التسويق، <span className="text-brand-700 dark:text-brand-300">اختر قالب العرض</span></h2>
          <p className="mt-1.5 text-sm text-slate-500">يبدأ به كل عرض جديد تلقائياً، وتخرج منه صورة المنشور والقصة والفيديو.</p>
        </div>
        <div className="shrink-0 rounded-3xl border border-lavender-200 bg-white p-3.5 shadow-sm dark:border-white/10 dark:bg-white/[0.04]" data-template-colors>
          <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-600"><Palette className="h-3.5 w-3.5 text-brand-700" /> لون المكتب</div>
          <div className="flex flex-wrap items-center gap-2">
            {[...new Set([savedColor, ...SWATCHES])].map((c) => (
              <button key={c} type="button" onClick={() => setColor(c)} aria-label={`اللون ${c}`} data-swatch={c}
                className={`h-7 w-7 rounded-full ring-offset-2 transition ${color.toLowerCase() === c.toLowerCase() ? "ring-2 ring-brand-700 dark:ring-offset-[#0F1F16]" : "ring-1 ring-black/10 hover:scale-110 dark:ring-white/25"}`} style={{ background: c }} />
            ))}
            <label className="relative flex h-7 w-7 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-dashed border-slate-300 text-xs text-slate-500" title="لون آخر">
              +<input type="color" className="absolute inset-0 cursor-pointer opacity-0" value={color} onChange={(e) => setColor(e.target.value.toUpperCase())} aria-label="لون آخر" data-color-input />
            </label>
            {company?.logoUrl && <button type="button" className="rounded-full px-2 py-1 text-xs font-semibold text-brand-700 hover:bg-brand-50" onClick={fromLogo}>من الشعار</button>}
          </div>
          {color.toLowerCase() !== savedColor.toLowerCase() && (
            admin
              ? <button className="btn-primary mt-2.5 w-full py-1.5 text-sm" onClick={saveColor} disabled={busy === "color"} data-save-color>{busy === "color" && <Loader2 className="h-4 w-4 animate-spin" />} احفظ اللون</button>
              : <p className="mt-2 text-xs text-slate-500">معاينة فقط؛ يحفظ اللونَ مدير الحساب.</p>
          )}
        </div>
      </div>

      <div className="mb-5 flex flex-wrap gap-2" role="tablist" aria-label="تصنيف القوالب" data-template-groups>
        {TEMPLATE_GROUPS.map((g) => (
          <button key={g.id} role="tab" aria-selected={group === g.id} onClick={() => setGroup(g.id)} data-group={g.id}
            className={`rounded-full px-4 py-1.5 text-sm font-semibold transition ${group === g.id ? "bg-ink-900 text-white dark:bg-white dark:text-ink-950" : "bg-white text-slate-600 shadow-[inset_0_0_0_1px_#D9CFF2] hover:bg-lavender-50 dark:bg-white/[0.07] dark:shadow-none"}`}>
            {g.label}
          </button>
        ))}
      </div>

      {note && (
        <div className="mb-5 flex flex-wrap items-center gap-3 rounded-2xl bg-brand-50 px-4 py-3 text-sm text-brand-800 ring-1 ring-brand-100 dark:bg-brand-500/10 dark:text-brand-200 dark:ring-brand-500/20" data-template-note>
          <Check className="h-4 w-4 shrink-0" />
          <span className="min-w-0 flex-1">
            {note.applied != null ? (note.applied ? `حُدّث ${note.applied} عرض على قالب «${label(note.theme)}».` : "كل عروضك على هذا القالب.") : `صار «${label(note.theme)}» قالب مكتبك، ويبدأ به كل عرض جديد.`}
          </span>
          {note.applied == null && stale > 0 && (
            <button className="btn-ghost px-3 py-1.5 text-sm" onClick={applyAll} disabled={busy === "apply"} data-apply-all>
              {busy === "apply" && <Loader2 className="h-4 w-4 animate-spin" />} طبّقه على عروضك الحالية ({stale})
            </button>
          )}
        </div>
      )}
      <ErrorNote text={err} />

      <div className="grid gap-5 md:grid-cols-2" data-template-grid>
        {themesInGroup(group).map((t) => (
          <TemplateCard key={t.id} id={t.id} label={t.label} hint={withExample(t.id, t.hint)} data={dataFor(t.id)} photo={photo} more={more} url={url}
            current={(note?.theme ?? current) === t.id} canUse={admin} busy={busy === t.id} onUse={() => use(t.id)} onPreview={() => setOpen(t.id)} />
        ))}
      </div>

      <p className="mt-6 text-center text-xs text-slate-500" data-template-source>
        {pick ? `المعاينات مرسومة بعرضك «${pick.category} في حي ${pick.district}»، كما ستخرج تماماً.` : "المعاينات ببيانات مثال؛ ستظهر بعرضك الأول بعد إضافته."}
        {!admin && " يغيّر القالبَ مدير الحساب."}
      </p>

      {open && (
        <Preview id={open} label={label(open)} data={dataFor(open)} photo={photo ?? null} more={more} url={url}
          current={(note?.theme ?? current) === open} canUse={admin} busy={busy === open} onUse={() => use(open)} onClose={() => setOpen(null)} />
      )}
    </section>
  );
}

function TemplateCard({ id, label, hint, data, photo, more, url, current, canUse, busy, onUse, onPreview }: {
  id: CardTheme; label: string; hint: string; data: ShareCardData; photo: string | null | undefined; more: string[]; url: string;
  current: boolean; canUse: boolean; busy: boolean; onUse: () => void; onPreview: () => void;
}) {
  const src = useObjectUrl(useShareImage(data, photo, url, "post", more));
  return (
    <article className={`overflow-hidden rounded-[28px] border bg-white transition dark:bg-white/[0.03] ${current ? "border-brand-700 ring-1 ring-brand-700 dark:border-brand-300 dark:ring-brand-300" : "border-lavender-200 hover:shadow-[0_18px_40px_-24px_rgba(0,56,34,0.35)] dark:border-white/10"}`} data-template={id}>
      <button type="button" onClick={onPreview} className="relative flex h-[300px] w-full items-center justify-center bg-[#F4F1EA] p-6 sm:h-[360px] dark:bg-black/30" aria-label={`معاينة قالب ${label}`}>
        {src
          ? <img src={src} alt={`قالب ${label}`} className="h-full w-auto rounded-xl object-contain shadow-[0_20px_40px_-18px_rgba(0,0,0,0.45)]" data-template-img />
          : <span className="h-full w-[75%] max-w-[230px] animate-pulse rounded-xl bg-black/[0.06]" />}
        {current && <span className="absolute end-4 top-4 inline-flex items-center gap-1 rounded-full bg-brand-700 px-2.5 py-1 text-xs font-semibold text-white" data-template-current><Check className="h-3.5 w-3.5" /> قالبك الحالي</span>}
      </button>
      <div className="flex flex-wrap items-end gap-3 border-t border-lavender-100 p-5 dark:border-white/10">
        <div className="min-w-0 flex-1">
          <h3 className="no-rule text-lg font-bold">{label}</h3>
          <p className="mt-0.5 text-sm text-slate-500">{hint}</p>
        </div>
        <div className="flex gap-2">
          <button type="button" className="btn-ghost px-3.5 py-2 text-sm" onClick={onPreview} data-template-preview><Eye className="h-4 w-4" /> معاينة</button>
          {canUse && (current
            ? <span className="inline-flex items-center gap-1 rounded-xl px-3.5 py-2 text-sm font-semibold text-brand-700 dark:text-brand-300"><Check className="h-4 w-4" /> مستخدم</span>
            : <button type="button" className="btn-primary px-3.5 py-2 text-sm" onClick={onUse} disabled={busy} data-template-use>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />} استخدم القالب</button>)}
        </div>
      </div>
    </article>
  );
}

function Preview({ id, label, data, photo, more, url, current, canUse, busy, onUse, onClose }: {
  id: CardTheme; label: string; data: ShareCardData; photo: string | null; more: string[]; url: string;
  current: boolean; canUse: boolean; busy: boolean; onUse: () => void; onClose: () => void;
}) {
  const post = useObjectUrl(useShareImage(data, photo, url, "post", more));
  const story = useObjectUrl(useShareImage(data, photo, url, "story", more));
  const [video, setVideo] = useState<{ p: number } | { src: string } | { err: string } | null>(null);
  useEffect(() => () => { if (video && "src" in video) URL.revokeObjectURL(video.src); }, [video]);
  async function makeVideo() {
    setVideo({ p: 0 });
    try {
      const r = await makeStoryVideo(data, [photo, ...more].filter((x): x is string => !!x), null, url, (p) => setVideo({ p }));
      setVideo({ src: URL.createObjectURL(r.blob) });
    } catch (e) { setVideo({ err: errorText(e) }); }
  }
  const canVideo = typeof window !== "undefined" && !!videoType();
  return (
    <Modal open title={`معاينة قالب «${label}»`} onClose={onClose} wide>
      <div className="grid gap-4 sm:grid-cols-[1.25fr_1fr]" data-template-sheet={id}>
        <figure className="flex flex-col items-center gap-2 rounded-2xl bg-[#F4F1EA] p-4 dark:bg-black/30">
          {post ? <img src={post} alt="صورة المنشور" className="max-h-[440px] w-auto rounded-lg shadow-lg" data-sheet-post /> : <span className="h-[360px] w-[288px] animate-pulse rounded-lg bg-black/[0.06]" />}
          <figcaption className="text-xs text-slate-500">صورة المنشور</figcaption>
        </figure>
        <figure className="flex flex-col items-center gap-2 rounded-2xl bg-[#F4F1EA] p-4 dark:bg-black/30">
          {video && "src" in video
            ? <video src={video.src} className="max-h-[440px] w-auto rounded-lg shadow-lg" autoPlay loop muted playsInline controls data-sheet-video />
            : story ? <img src={story} alt="صورة القصة" className="max-h-[440px] w-auto rounded-lg shadow-lg" data-sheet-story /> : <span className="h-[360px] w-[202px] animate-pulse rounded-lg bg-black/[0.06]" />}
          <figcaption className="text-xs text-slate-500">{video && "src" in video ? "فيديو القصة" : "صورة القصة"}</figcaption>
          {canVideo && !(video && "src" in video) && (
            video && "p" in video
              ? <div className="w-full max-w-[220px]"><div className="h-1.5 overflow-hidden rounded-full bg-lavender-200"><div className="h-full bg-brand-700 transition-[width]" style={{ width: `${Math.round(video.p * 100)}%` }} /></div><p className="mt-1 text-center text-xs text-slate-500">يُجهَّز الفيديو… أبقِ الصفحة مفتوحة</p></div>
              : <button type="button" className="btn-ghost px-3.5 py-1.5 text-sm" onClick={makeVideo} data-sheet-make-video><Play className="h-4 w-4" /> شاهد الفيديو</button>
          )}
          {video && "err" in video && <p className="text-xs text-red-700">{video.err}</p>}
        </figure>
      </div>
      {canUse && (
        <div className="mt-5 flex justify-end">
          {current
            ? <span className="inline-flex items-center gap-1 text-sm font-semibold text-brand-700"><Check className="h-4 w-4" /> هذا قالبك الحالي</span>
            : <button className="btn-primary" onClick={onUse} disabled={busy} data-sheet-use>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />} استخدم هذا القالب</button>}
        </div>
      )}
    </Modal>
  );
}
