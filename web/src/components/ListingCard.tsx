import { Award, Bath, BedDouble, Building2, Calculator, Check, ChevronLeft, ChevronRight, Compass, MapPin, Maximize2, Rotate3d, ShieldCheck } from "lucide-react";
import { MapIcon } from "./MapLink";
import { stripMapLinks } from "../../../functions/src/core/maplink";
import { useRef, useState, type ReactNode } from "react";
import { dealLabel, type PublicListing } from "../../../functions/src/core/broker";
import { Mark } from "./Logo";
import { MotionViewer, type MotionMedia } from "./Motion";
import { Money } from "./ui";
import { investSummary } from "../../../functions/src/core/invest";
import { licenceNumber } from "../../../functions/src/core/booking";

/**
 * The listing card, in the one listing design: one swipeable gallery (photos, plus an animated photo or 360° turn)
 * over the details: deal and type, title, place, licence, price, then every spec in a row split by warm stone
 * hairlines, the investor summary of a sale and the features. Shown on the public page (/l/:key) and as a live
 * preview while pasting an ad. The share pictures and story video (lib/shareCard.ts) draw the same design.
 */

export type Slide = { kind: "photo"; src: string } | { kind: "media"; media: MotionMedia };
export type CardData = Pick<PublicListing, "deal" | "category" | "city" | "district" | "price"> &
  Partial<Pick<PublicListing, "zone" | "grade" | "previousPrice" | "areaSqm" | "rooms" | "baths" | "features" | "mapUrl" | "adLicense" | "status" | "companyLogo" | "companyName" | "invest">>;

/** The design's classes: white card with a thin Diriyah Gold edge, Rock Black text, deep gold for icons and key figures. */
const k = {
  card: "border-[#CBB07E] bg-white text-[#0B0D0C] dark:border-[#CBB07E]/40 dark:text-[#F4ECE1]",
  muted: "text-[#6E685F] dark:text-slate-400",
  price: "text-[#0B0D0C] dark:text-white",
  rule: "border-[#E4D6BC] dark:border-[#CBB07E]/20",
  tile: "bg-[#F4ECE1] dark:bg-white/[0.06]",
  icon: "text-[#7D6536] dark:text-[#CBB07E]",
  val: "dark:text-white",
  feat: "bg-[#F4ECE1] text-[#0B0D0C] dark:bg-white/10 dark:text-[#F4ECE1]",
  featIcon: "text-[#7D6536] dark:text-[#CBB07E]",
  deal: "bg-white/95 text-[#0B0D0C] ring-1 ring-[#CBB07E] dark:bg-black/40 dark:text-white dark:ring-[#CBB07E]/50",
};

export const featureList = (f: unknown): string[] =>
  stripMapLinks(Array.isArray(f) ? f.join("\n") : typeof f === "string" ? f : "").split(/[\n،,]+/).map((x) => x.trim()).filter(Boolean);

/** Swipe (or the arrows, or the keyboard) between the slides; tapping a photo opens it full size. */
export function Gallery({ slides, closed, onZoom, fallback, overlay, wide = false }: { slides: Slide[]; closed?: boolean; onZoom?: (i: number) => void; fallback: ReactNode; overlay?: ReactNode; wide?: boolean }) {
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
          <div key={i} className={`aspect-[4/3] w-full shrink-0 snap-center snap-always ${wide ? "lg:aspect-[16/9]" : ""}`} data-card-slide={s.kind}>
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
      {overlay}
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

/** «ملخص الاستثمار»: a sale's return, occupancy and income, then the sums behind them (totals only). */
function InvestBlock({ l, compact }: { l: CardData; compact: boolean }) {
  const s = investSummary(l.price, l.invest);
  if (!s || !l.invest) return null;
  const inv = l.invest;
  // The return first (in green), then occupancy and units when known, filled up with the net return.
  const tiles: [string, string, boolean][] = [[`${s.gross}%`, "العائد السنوي", true]];
  if (inv.occupancyPct != null) tiles.push([`${inv.occupancyPct}%`, "الإشغال", false]);
  if (inv.units) tiles.push([String(inv.units), "وحدة", false]);
  if (tiles.length < 3) tiles.push([`${s.net}%`, "العائد الصافي", false]);
  const rows: [string, ReactNode][] = [
    ["الدخل السنوي", <Money h={inv.income} />],
    ...(inv.expenses ? [["المصاريف السنوية", <Money h={inv.expenses} />] as [string, ReactNode]] : []),
    ["صافي الدخل", <Money h={s.netIncome} />],
    ["العائد الصافي", <span className="num">{s.net}%</span>],
  ];
  return (
    <section className={`mt-4 rounded-[20px] border p-4 ${k.rule}`} data-card-invest>
      <h2 className={`no-rule mb-3 text-xs font-bold ${k.muted}`}>ملخص الاستثمار</h2>
      <div className={`grid gap-2 ${tiles.length === 3 ? "grid-cols-3" : "grid-cols-2"}`}>
        {tiles.map(([v, label, accent]) => (
          <div key={label} className={`rounded-[14px] px-3 py-2.5 ${k.tile}`} data-invest-figure={label}>
            <div className={`num font-display leading-none ${compact ? "text-xl" : "text-2xl sm:text-3xl"} ${accent ? "text-[#7D6536] dark:text-[#CBB07E]" : k.val}`}>{v}</div>
            <div className={`mt-1 truncate text-[11px] ${k.muted}`}>{label}</div>
          </div>
        ))}
      </div>
      {!compact && (
        <dl className="mt-3 text-sm">
          {rows.map(([label, v]) => (
            <div key={label} className={`flex items-center justify-between gap-3 border-t py-2 first:border-t-0 ${k.rule}`} data-invest-row={label}>
              <dt className={k.muted}>{label}</dt>
              <dd className={`font-semibold ${k.val}`}>{v}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}

/** `wide`: on a large screen the photos take a wider 16:9 frame (the listing page's desktop layout). */
export function SpecCard({ l, slides, onZoom, compact = false, wide = false, children }: { l: CardData; slides: Slide[]; onZoom?: (i: number) => void; compact?: boolean; wide?: boolean; children?: ReactNode }) {
  const closed = l.status === "closed";
  const feats = featureList(l.features);
  const specs = specsOf(l);
  const Title = compact ? "h3" : "h1";
  const priceText = l.price > 0 ? <Money h={l.price} /> : <span className="text-xl">عند التواصل</span>;
  return (
    <article className={`overflow-hidden rounded-[28px] border shadow-md ${k.card}`} data-spec-card>
      <div className="relative">
        <Gallery
          slides={slides}
          closed={closed}
          onZoom={onZoom}
          wide={wide}
          fallback={
            <div className={`relative flex items-end justify-between overflow-hidden bg-[#0B0D0C] p-5 text-white ${compact ? "aspect-[2/1]" : "aspect-[16/9]"}`} data-card-plain>
              <span className="absolute inset-x-0 bottom-0 h-1.5 bg-[#CBB07E]" aria-hidden="true" />
              <div>
                <div className="text-xs font-semibold text-white/60">{dealLabel(l.deal)}</div>
                <div className="font-display text-3xl leading-tight sm:text-4xl">{l.category}</div>
                <div className="text-sm text-white/70">حي {l.district}</div>
              </div>
              {l.companyLogo
                ? <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#FFFFFF] p-1.5 shadow-sm" data-card-logo><img src={l.companyLogo} alt={l.companyName || "شعار المكتب"} className="max-h-full max-w-full object-contain" /></span>
                : <Mark className="h-12 w-12 opacity-80" tone="light" />}
            </div>
          }
        />
        {l.companyLogo && slides.length > 0 && (
          <span className="pointer-events-none absolute start-3 top-3 flex h-11 w-11 items-center justify-center rounded-xl bg-[#FFFFFF] p-1 shadow-md ring-1 ring-black/5" data-card-logo>
            <img src={l.companyLogo} alt={l.companyName || "شعار المكتب"} className="max-h-full max-w-full object-contain" />
          </span>
        )}
      </div>
      <div className={compact ? "p-4" : "p-5 sm:p-6"}>
        <div className="flex items-center gap-2 text-xs font-semibold">
          <span className={`rounded-full px-2.5 py-0.5 ${closed ? "bg-slate-200 text-slate-600" : k.deal}`} data-card-deal>{closed ? (l.deal === "sale" ? "تم البيع" : "تم التأجير") : dealLabel(l.deal)}</span>
          <span className={k.muted}>{l.category}</span>
        </div>
        <Title className={`mt-2 font-display leading-tight ${compact ? "text-xl" : "text-2xl sm:text-3xl"}`} data-card-title>{l.category} في حي {l.district}</Title>
        <p className={`mt-1 flex items-center gap-1 text-sm ${k.muted}`}><MapPin className="h-4 w-4 shrink-0" />{l.zone ? `${l.zone} ${l.city}` : l.city}{l.mapUrl && <MapIcon url={l.mapUrl} className="ms-1.5" />}</p>

        {licenceNumber(l.adLicense) && (
          <div className="mt-2.5 flex">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#1A3828] px-3 py-1 text-[11px] font-semibold text-white ring-1 ring-white/10" title="رقم ترخيص الإعلان من الهيئة العامة للعقار" data-card-license>
              <ShieldCheck className="h-3.5 w-3.5" /> مرخّص · ترخيص إعلان <span className="num">{licenceNumber(l.adLicense)}</span>
            </span>
          </div>
        )}

        <div className={`mt-4 flex flex-wrap items-end justify-between gap-x-4 gap-y-1 border-y py-3 ${k.rule}`} data-card-price>
          <div>
            <div className={`text-[11px] font-semibold ${k.muted}`}>{l.deal === "rent" ? "الإيجار السنوي" : "السعر"}</div>
            <div className={`font-display leading-none tracking-tight ${k.price} ${compact ? "text-2xl" : "text-3xl sm:text-4xl"}`}>{priceText}</div>
          </div>
          {l.previousPrice && l.previousPrice > l.price && !closed && (
            <div className="text-end text-xs" data-card-was>
              <span className={`line-through opacity-60 ${k.muted}`}><Money h={l.previousPrice} /></span>
              <div className="font-semibold text-[#7D6536] dark:text-[#CBB07E]">خُفّض <span className="num">{Math.round((1 - l.price / l.previousPrice) * 100)}%</span></div>
            </div>
          )}
        </div>

        {/* A row of specs split by hairlines: the label over the value, a thin icon at the end (each row starts without a line). */}
        <dl className={`mt-4 grid gap-y-4 ${compact ? "grid-cols-3 [&>*:nth-child(3n+1)]:border-s-0" : "grid-cols-3 sm:grid-cols-4 [&>*:nth-child(3n+1)]:border-s-0 sm:[&>*:nth-child(3n+1)]:border-s sm:[&>*:nth-child(4n+1)]:border-s-0"}`} data-card-specs>
          {specs.map(([I, v, label]) => (
            <div key={label} className={`flex min-w-0 items-center justify-between gap-2 border-s px-3 first:ps-0 ${k.rule} [&:nth-child(3n+1)]:ps-0 ${compact ? "" : "sm:[&:nth-child(3n+1)]:ps-3 sm:[&:nth-child(4n+1)]:ps-0"}`} data-card-spec={label}>
              <div className="min-w-0">
                <dt className={`truncate text-[11px] ${k.muted}`}>{label}</dt>
                <dd className={`num mt-0.5 truncate text-[15px] font-bold leading-tight ${k.val}`}>{v}</dd>
              </div>
              <I className={`h-5 w-5 shrink-0 opacity-80 ${k.icon}`} strokeWidth={1.5} />
            </div>
          ))}
        </dl>

        {l.deal === "sale" && <InvestBlock l={l} compact={compact} />}

        {feats.length > 0 && (
          <ul className="mt-4 flex flex-wrap gap-1.5" data-card-features>
            {feats.slice(0, compact ? 6 : 30).map((f) => (
              <li key={f} className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${k.feat}`}><Check className={`h-3 w-3 ${k.featIcon}`} />{f}</li>
            ))}
            {compact && feats.length > 6 && <li className={`px-1 py-1 text-xs ${k.muted}`}>+<span className="num">{feats.length - 6}</span></li>}
          </ul>
        )}
        {children}
      </div>
    </article>
  );
}

/** A quiet invitation for brokers who land on a card: no pop-up, no banner, one line at the end. */
/** The page's quiet footer: who made it, and a small link for visitors who want one of their own. */
export function JoinNudge({ where }: { where: "card" | "office" }) {
  return (
    <p className="text-center text-xs leading-6 text-slate-400" data-join-footer>
      {where === "card" ? "بطاقة عرض عبر" : "يعمل بواسطة"} <a href="/" className="font-semibold text-brand-700">homeN</a>
      <span className="mx-1.5" aria-hidden="true">·</span>
      <a href={`/login?signup=1&from=${where}`} className="underline-offset-4 transition hover:text-ink-900 hover:underline dark:hover:text-white" data-join-nudge>
        {where === "card" ? "اصنع بطاقتك مجاناً" : "اصنع صفحتك مجاناً"}
      </a>
    </p>
  );
}
