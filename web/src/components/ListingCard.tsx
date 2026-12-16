import { Award, Bath, BedDouble, Building2, Calculator, Check, ChevronLeft, ChevronRight, Compass, MapPin, Maximize2, Rotate3d } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { dealLabel, type PublicListing } from "../../../functions/src/core/broker";
import { Mark } from "./Logo";
import { MotionViewer, type MotionMedia } from "./Motion";
import { Money } from "./ui";

/**
 * The listing card: one swipeable gallery (photos, plus an animated photo or 360° turn) over every
 * spec the ad has. Shown on the public page (/l/:key) and as a live preview while pasting an ad.
 */

export type Slide = { kind: "photo"; src: string } | { kind: "media"; media: MotionMedia };
export type CardData = Pick<PublicListing, "deal" | "category" | "city" | "district" | "price"> &
  Partial<Pick<PublicListing, "zone" | "grade" | "previousPrice" | "areaSqm" | "rooms" | "baths" | "features" | "adLicense" | "status">>;

export const featureList = (f: unknown): string[] =>
  (Array.isArray(f) ? f.join("\n") : typeof f === "string" ? f : "").split(/[\n،,]+/).map((x) => x.trim()).filter(Boolean);

/** Swipe (or the arrows, or the keyboard) between the slides; tapping a photo opens it full size. */
export function Gallery({ slides, closed, onZoom, fallback }: { slides: Slide[]; closed?: boolean; onZoom?: (i: number) => void; fallback: ReactNode }) {
  const track = useRef<HTMLDivElement>(null);
  const [idx, setIdx] = useState(0);
  const n = slides.length;
  function go(i: number) {
    const el = track.current;
    if (!el || n < 2) return;
    const to = (i + n) % n;
    const rtl = getComputedStyle(el).direction === "rtl";
    el.scrollTo({ left: (rtl ? -1 : 1) * to * el.clientWidth, behavior: "smooth" });
  }
  if (!n) return <>{fallback}</>;
  return (
    <div className="relative bg-ink-950" data-card-gallery>
      <div
        ref={track}
        className="flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain outline-none [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        onScroll={(e) => { const el = e.currentTarget; setIdx(Math.round(Math.abs(el.scrollLeft) / el.clientWidth)); }}
        onKeyDown={(e) => { if (e.key === "ArrowLeft") { e.preventDefault(); go(idx + 1); } if (e.key === "ArrowRight") { e.preventDefault(); go(idx - 1); } }}
        tabIndex={0}
        aria-roledescription="معرض صور"
        data-card-track
      >
        {slides.map((s, i) => (
          <div key={i} className="aspect-[4/3] w-full shrink-0 snap-center snap-always" data-card-slide={s.kind}>
            {s.kind === "media" ? (
              <MotionViewer media={s.media} className="h-full w-full" />
            ) : (
              <button type="button" className="block h-full w-full" onClick={() => onZoom?.(i)} aria-label={`الصورة ${i + 1}`}>
                <img src={s.src} alt="" draggable={false} className={`h-full w-full object-cover ${closed ? "grayscale" : ""}`} />
              </button>
            )}
          </div>
        ))}
      </div>
      {n > 1 && (
        <>
          <button type="button" className="absolute start-3 top-1/2 hidden h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-ink-900 transition hover:bg-white [@media(pointer:fine)]:flex" onClick={() => go(idx - 1)} aria-label="السابقة" data-card-prev><ChevronRight className="h-5 w-5" /></button>
          <button type="button" className="absolute end-3 top-1/2 hidden h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-ink-900 transition hover:bg-white [@media(pointer:fine)]:flex" onClick={() => go(idx + 1)} aria-label="التالية" data-card-next><ChevronLeft className="h-5 w-5" /></button>
          <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center gap-1.5" data-card-dots>
            {slides.map((s, i) => s.kind === "media"
              ? <Rotate3d key={i} className={`h-3 w-3 ${i === idx ? "text-white" : "text-white/60"}`} />
              : <span key={i} className={`h-1.5 rounded-full transition-all ${i === idx ? "w-5 bg-white" : "w-1.5 bg-white/60"}`} />)}
          </div>
          <span className="pointer-events-none absolute end-3 top-3 rounded-full bg-black/45 px-2.5 py-1 text-xs font-semibold text-white" data-card-count><span className="num">{idx + 1} / {n}</span></span>
        </>
      )}
    </div>
  );
}

/** Every spec the listing has, as tiles. */
function specsOf(l: CardData): [typeof Maximize2, string, string][] {
  const out: [typeof Maximize2, string, string][] = [];
  if (l.areaSqm) out.push([Maximize2, `${l.areaSqm.toLocaleString("en-US")} م²`, "المساحة"]);
  if (l.rooms) out.push([BedDouble, String(l.rooms), l.rooms > 2 && l.rooms < 11 ? "غرف" : "غرفة"]);
  if (l.baths) out.push([Bath, String(l.baths), "دورات مياه"]);
  out.push([Building2, l.category, "النوع"]);
  if (l.zone) out.push([Compass, l.zone, "الجهة"]);
  if (l.grade) out.push([Award, `فئة ${l.grade}`, "التصنيف"]);
  if (l.deal === "sale" && l.areaSqm && l.price) out.push([Calculator, `${Math.round(l.price / 100 / l.areaSqm).toLocaleString("en-US")}`, "ريال للمتر"]);
  return out;
}

export function SpecCard({ l, slides, onZoom, compact = false, children }: { l: CardData; slides: Slide[]; onZoom?: (i: number) => void; compact?: boolean; children?: ReactNode }) {
  const closed = l.status === "closed";
  const feats = featureList(l.features);
  const specs = specsOf(l);
  const Title = compact ? "h3" : "h1";
  return (
    <article className="overflow-hidden rounded-[28px] border border-black/[0.05] bg-white shadow-md dark:border-white/10" data-spec-card>
      <Gallery
        slides={slides}
        closed={closed}
        onZoom={onZoom}
        fallback={
          <div className={`relative flex items-end justify-between overflow-hidden bg-ink-950 p-5 text-white ${compact ? "aspect-[2/1]" : "aspect-[16/9]"}`} data-card-plain>
            <span className="sadu absolute inset-x-0 top-0 h-1.5" aria-hidden="true" />
            <div>
              <div className="text-xs font-semibold text-white/60">{dealLabel(l.deal)}</div>
              <div className="font-display text-3xl leading-tight sm:text-4xl">{l.category}</div>
              <div className="text-sm text-white/70">حي {l.district}</div>
            </div>
            <Mark className="h-12 w-12 opacity-80" tone="light" />
          </div>
        }
      />
      <div className={compact ? "p-4" : "p-5 sm:p-6"}>
        <div className="flex items-center gap-2 text-xs font-semibold">
          <span className={`rounded-full px-2.5 py-0.5 ${closed ? "bg-slate-200 text-slate-600" : l.deal === "sale" ? "bg-ink-950 text-white dark:bg-[#F2F1EE] dark:text-ink-950" : "bg-saudi-500 text-white"}`} data-card-deal>{closed ? (l.deal === "sale" ? "تم البيع" : "تم التأجير") : dealLabel(l.deal)}</span>
          <span className="text-slate-500">{l.category}</span>
        </div>
        <Title className={`mt-2 font-display leading-tight ${compact ? "text-xl" : "text-2xl sm:text-3xl"}`} data-card-title>{l.category} في حي {l.district}</Title>
        <p className="mt-1 flex items-center gap-1 text-sm text-slate-500"><MapPin className="h-4 w-4 shrink-0" />{l.zone ? `${l.zone} ${l.city}` : l.city}</p>

        <div className="mt-4 flex flex-wrap items-end justify-between gap-x-4 gap-y-1 border-y border-slate-200 py-3 dark:border-white/10" data-card-price>
          <div>
            <div className="text-[11px] font-semibold text-slate-500">{l.deal === "rent" ? "الإيجار السنوي" : "السعر"}</div>
            <div className={`font-display leading-none tracking-tight text-ink-950 dark:text-white ${compact ? "text-2xl" : "text-3xl sm:text-4xl"}`}>{l.price > 0 ? <Money h={l.price} /> : <span className="text-xl">عند التواصل</span>}</div>
          </div>
          {l.previousPrice && l.previousPrice > l.price && !closed && (
            <div className="text-end text-xs" data-card-was>
              <span className="text-slate-400 line-through"><Money h={l.previousPrice} /></span>
              <div className="font-semibold text-saudi-700">خُفّض <span className="num">{Math.round((1 - l.price / l.previousPrice) * 100)}%</span></div>
            </div>
          )}
        </div>

        <dl className={`mt-4 grid gap-2 ${compact ? "grid-cols-3" : "grid-cols-3 sm:grid-cols-4"}`} data-card-specs>
          {specs.map(([I, v, label]) => (
            <div key={label} className="rounded-[16px] bg-black/[0.035] px-3 py-3 dark:bg-white/[0.06]" data-card-spec={label}>
              <I className="h-4 w-4 text-brand-600" />
              <dd className="num mt-1.5 truncate text-[15px] font-bold leading-tight">{v}</dd>
              <dt className="truncate text-[11px] text-slate-500">{label}</dt>
            </div>
          ))}
        </dl>

        {feats.length > 0 && (
          <ul className="mt-4 flex flex-wrap gap-1.5" data-card-features>
            {feats.slice(0, compact ? 6 : 30).map((f) => (
              <li key={f} className="inline-flex items-center gap-1 rounded-full bg-saudi-500/10 px-2.5 py-1 text-xs font-semibold text-saudi-700 dark:text-saudi-300"><Check className="h-3 w-3 text-saudi-600" />{f}</li>
            ))}
            {compact && feats.length > 6 && <li className="px-1 py-1 text-xs text-slate-400">+<span className="num">{feats.length - 6}</span></li>}
          </ul>
        )}
        {l.adLicense && <p className="mt-4 text-[11px] text-slate-400" data-card-license>رقم ترخيص الإعلان <span className="num">{l.adLicense}</span></p>}
        {children}
      </div>
    </article>
  );
}

/** A quiet invitation for brokers who land on a card: no pop-up, no banner, one line at the end. */
export function JoinNudge({ where }: { where: "card" | "office" }) {
  return (
    <a
      href={`/login?signup=1&from=${where}`}
      className="group flex items-center gap-3 rounded-2xl border border-dashed border-slate-300 px-4 py-3 text-sm text-slate-500 transition hover:border-slate-400 hover:text-ink-900 dark:border-white/15"
      data-join-nudge
    >
      <Mark className="h-7 w-7 shrink-0" />
      <span className="min-w-0 flex-1 leading-6">
        {where === "card" ? "وسيط أو مكتب عقاري؟ " : "تدير عقارات أو تسوّقها؟ "}
        <span className="font-semibold text-ink-900 dark:text-white">{where === "card" ? "الصق نص إعلانك واحصل على بطاقة مثل هذه مجاناً" : "اصنع صفحة عروض مثل هذه مجاناً"}</span>
      </span>
      <ChevronLeft className="h-4 w-4 shrink-0 transition group-hover:-translate-x-0.5" />
    </a>
  );
}
