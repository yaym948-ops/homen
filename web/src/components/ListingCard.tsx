import { Award, Bath, BedDouble, Building2, Calculator, Check, ChevronLeft, ChevronRight, Compass, MapPin, Maximize2, Rotate3d } from "lucide-react";
import { MapIcon } from "./MapLink";
import { stripMapLinks } from "../../../functions/src/core/maplink";
import { useRef, useState, type ReactNode } from "react";
import { CARD_THEMES, cardThemeOf, dealLabel, type CardTheme, type PublicListing } from "../../../functions/src/core/broker";
import { brandVars, paletteOf } from "../lib/cardThemes";
import { Mark } from "./Logo";
import { MotionViewer, type MotionMedia } from "./Motion";
import { Money } from "./ui";

/**
 * The listing card: one swipeable gallery (photos, plus an animated photo or 360° turn) over every
 * spec the ad has. Shown on the public page (/l/:key) and as a live preview while pasting an ad.
 */

export type Slide = { kind: "photo"; src: string } | { kind: "media"; media: MotionMedia };
export type CardData = Pick<PublicListing, "deal" | "category" | "city" | "district" | "price"> &
  Partial<Pick<PublicListing, "zone" | "grade" | "previousPrice" | "areaSqm" | "rooms" | "baths" | "features" | "mapUrl" | "adLicense" | "status" | "cardTheme" | "companyLogo" | "companyName" | "brandColor">>;

/** How each template dresses the card on the page (the drawn pictures use lib/cardThemes.ts). */
type Skin = { card: string; title: string; muted: string; price: string; rule: string; tile: string; icon: string; val: string; feat: string; featIcon: string; deal: (sale: boolean) => string; plain: string; stripe?: string; overlay?: boolean };
export const SKINS: Record<CardTheme, Skin> = {
  arch: {
    card: "border-[#DCCDB5] bg-[#EFE4D2] text-[#3A2A1C]", title: "!text-[#3A2A1C]", muted: "text-[#8A7560]", price: "text-[#9C4A2A]", rule: "border-[#DCCDB5]",
    tile: "", icon: "text-[#C98B4E]", val: "text-[#3A2A1C]", feat: "bg-[#C98B4E]/15 text-[#6B4A2A]", featIcon: "text-[#9C4A2A]",
    deal: () => "bg-[#3A2A1C] text-[#EFE4D2]", plain: "bg-[#9C4A2A]",
  },
  poster: {
    card: "border-transparent bg-[color:var(--k-bg)] text-white", title: "!text-white", muted: "text-white/70", price: "text-white", rule: "border-white/15",
    tile: "bg-white/[0.08]", icon: "text-[color:var(--k-accent)]", val: "text-white", feat: "bg-white/10 text-white", featIcon: "text-[color:var(--k-accent)]",
    deal: () => "bg-white text-[color:var(--k-bg)]", plain: "bg-[color:var(--k-plain)]",
  },
  collage: {
    card: "border-black/[0.06] bg-[#FAF8F3] text-[#141414]", title: "!text-[#141414]", muted: "text-[#75716A]", price: "text-[#141414]", rule: "border-[#E6E1D6]",
    tile: "bg-[#F0ECE3]", icon: "text-[#E4572E]", val: "text-[#141414]", feat: "bg-[#E4572E]/10 text-[#A33A1A]", featIcon: "text-[#E4572E]",
    deal: () => "bg-[#E4572E] text-white", plain: "bg-[#141414]",
  },
  blueprint: {
    card: "bp-grid border-transparent bg-[#123A6B] text-white", title: "!text-white", muted: "text-white/70", price: "text-white", rule: "border-dashed border-white/35",
    tile: "border border-dashed border-white/40", icon: "text-[#9FD3FF]", val: "text-white", feat: "border border-dashed border-white/40 text-white", featIcon: "text-[#9FD3FF]",
    deal: () => "bg-white text-[#123A6B]", plain: "bg-[#0E3160]",
  },
  classic: {
    card: "border-black/[0.05] bg-white dark:border-white/10", title: "", muted: "text-slate-500", price: "text-ink-950 dark:text-white", rule: "border-slate-200 dark:border-white/10",
    tile: "bg-black/[0.035] dark:bg-white/[0.06]", icon: "text-brand-600", val: "", feat: "bg-saudi-500/10 text-saudi-700 dark:text-saudi-300", featIcon: "text-saudi-600",
    deal: (sale) => (sale ? "bg-ink-950 text-white dark:bg-[#F2F1EE] dark:text-ink-950" : "bg-saudi-500 text-white"), plain: "bg-ink-950", stripe: "sadu",
  },
  night: {
    card: "border-white/10 bg-[#0B0B0C] text-white", title: "!text-white", muted: "text-white/55", price: "text-[#E9C873]", rule: "border-white/10",
    tile: "bg-white/[0.07]", icon: "text-[#E9C873]", val: "text-white", feat: "bg-[#E9C873]/[0.12] text-[#F1D78C]", featIcon: "text-[#E9C873]",
    deal: () => "bg-[#E9C873] text-[#1D1405]", plain: "bg-[#141416]",
  },
  najdi: {
    card: "border-[#DCC7A4] bg-[#EBDCC2] text-[#3E2614]", title: "!text-[#3E2614]", muted: "text-[#86664A]", price: "text-[#8A4B22]", rule: "border-[#D6C09E]",
    tile: "bg-[#E0CDAE]", icon: "text-[#8A4B22]", val: "text-[#3E2614]", feat: "bg-[#8A4B22]/10 text-[#6B3A1C]", featIcon: "text-[#8A4B22]",
    deal: () => "bg-[#8A4B22] text-white", plain: "bg-[#A0703F]",
  },
  hijazi: {
    card: "border-[#E3D9C8] bg-[#F4EFE6] text-[#2B1D14]", title: "!text-[#2B1D14]", muted: "text-[#7A6A5A]", price: "text-[#6B3F22]", rule: "border-[#E0D6C6]",
    tile: "bg-[#EAE1D2]", icon: "text-[#2F7D6D]", val: "text-[#2B1D14]", feat: "bg-[#2F7D6D]/10 text-[#24594F]", featIcon: "text-[#2F7D6D]",
    deal: () => "bg-[#2F7D6D] text-white", plain: "bg-[#6B3F22]",
  },
  asiri: {
    card: "border-[#EDE6D6] bg-[#FFFDF7] text-[#1A1A1A]", title: "!text-[#1A1A1A]", muted: "text-[#6B6B6B]", price: "text-[#C62828]", rule: "border-[#E8E2D5]",
    tile: "bg-[#F4EFE3]", icon: "text-[#1E5AA8]", val: "text-[#1A1A1A]", feat: "bg-[#F2B705]/20 text-[#5C4600]", featIcon: "text-[#2E7D32]",
    deal: () => "bg-[#1E5AA8] text-white", plain: "bg-[#1E5AA8]",
  },
  sadu: {
    card: "border-[#E2D2B6] bg-[#F3E9D8] text-[#3E2614]", title: "!text-[#3E2614]", muted: "text-[#8A6A4E]", price: "text-[#7A3E1D]", rule: "border-[#D9C4A3]",
    tile: "bg-[#E9DBC2]", icon: "text-[#A0522D]", val: "text-[#3E2614]", feat: "bg-[#7A3E1D]/10 text-[#6B3A1C]", featIcon: "text-[#7A3E1D]",
    deal: () => "bg-[#7A3E1D] text-white", plain: "bg-[#7A3E1D]", stripe: "sadu-najdi",
  },
  bold: {
    card: "border-transparent bg-brand-700 text-white", title: "!text-white", muted: "text-white/75", price: "text-white", rule: "border-white/20",
    tile: "bg-white/[0.14]", icon: "text-brand-100", val: "text-white", feat: "bg-white/15 text-white", featIcon: "text-brand-100",
    deal: () => "bg-white text-brand-800", plain: "bg-brand-800",
  },
  brand: {
    card: "border-transparent bg-[color:var(--k-bg)] text-[color:var(--k-ink)]", title: "!text-[color:var(--k-ink)]", muted: "text-[color:var(--k-muted)]", price: "text-[color:var(--k-ink)]", rule: "border-[color:var(--k-rule)]",
    tile: "bg-[color:var(--k-tile)]", icon: "text-[color:var(--k-ink)] opacity-80", val: "text-[color:var(--k-ink)]", feat: "bg-[color:var(--k-tile)] text-[color:var(--k-ink)]", featIcon: "text-[color:var(--k-ink)]",
    deal: () => "bg-[color:var(--k-tag)] text-[color:var(--k-tag-ink)]", plain: "bg-[color:var(--k-plain)]",
  },
  marine: {
    card: "border-transparent bg-[#0E2A47] text-white", title: "!text-white", muted: "text-white/65", price: "text-[#7CC7F2]", rule: "border-white/15",
    tile: "bg-white/[0.08]", icon: "text-[#7CC7F2]", val: "text-white", feat: "bg-[#7CC7F2]/15 text-[#BFE4F8]", featIcon: "text-[#7CC7F2]",
    deal: () => "bg-[#7CC7F2] text-[#0E2A47]", plain: "bg-[#12365C]",
  },
  palm: {
    card: "border-[#D3DFCB] bg-[#EAF0E6] text-[#1E3B2C]", title: "!text-[#1E3B2C]", muted: "text-[#5E7565]", price: "text-[#2F6B47]", rule: "border-[#CBD8C3]",
    tile: "bg-[#DCE6D4]", icon: "text-[#2F6B47]", val: "text-[#1E3B2C]", feat: "bg-[#2F6B47]/10 text-[#24533A]", featIcon: "text-[#B8963E]",
    deal: () => "bg-[#2F6B47] text-white", plain: "bg-[#2F6B47]",
  },
  rose: {
    card: "border-[#EBD6CF] bg-[#F8ECE8] text-[#4A1F1A]", title: "!text-[#4A1F1A]", muted: "text-[#8C5E56]", price: "text-[#B4473A]", rule: "border-[#E6CFC8]",
    tile: "bg-[#F0DCD5]", icon: "text-[#B4473A]", val: "text-[#4A1F1A]", feat: "bg-[#B4473A]/10 text-[#8E3328]", featIcon: "text-[#B4473A]",
    deal: () => "bg-[#B4473A] text-white", plain: "bg-[#B4473A]",
  },
  inset: {
    card: "border-[#E9E4DA] bg-[#F6F3EE] text-[#1D1D1F]", title: "!text-[#1D1D1F]", muted: "text-[#77736B]", price: "text-[#0A615F]", rule: "border-[#E2DDD3]",
    tile: "bg-white", icon: "text-[#0A615F]", val: "text-[#1D1D1F]", feat: "bg-white text-[#1D1D1F]", featIcon: "text-[#19B3AE]",
    deal: () => "bg-[#1D1D1F] text-white", plain: "bg-[#2C2C2E]",
  },
  pricefirst: {
    card: "border-black/[0.06] bg-white text-[#111113]", title: "!text-[#111113]", muted: "text-[#6B6B70]", price: "text-[#111113]", rule: "border-[#E5E5EA]",
    tile: "bg-[#F2F2F7]", icon: "text-[#111113]", val: "text-[#111113]", feat: "bg-[#F2C94C]/25 text-[#5C4600]", featIcon: "text-[#B08900]",
    deal: () => "bg-[#F2C94C] text-[#111113]", plain: "bg-[#111113]",
  },
  magazine: {
    card: "border-[#111111] bg-white text-[#111111]", title: "!text-[#111111]", muted: "text-[#707070]", price: "text-[#111111]", rule: "border-[#111111]",
    tile: "border border-[#111111]", icon: "text-[#C8102E]", val: "text-[#111111]", feat: "border border-[#111111] text-[#111111]", featIcon: "text-[#C8102E]",
    deal: () => "bg-[#111111] text-white", plain: "bg-[#1C1C1E]",
  },
  frame: {
    card: "border-white/10 bg-[#111113] text-white", title: "!text-white", muted: "text-white/65", price: "text-white", rule: "border-white/15",
    tile: "bg-white/[0.08]", icon: "text-white/80", val: "text-white", feat: "bg-white/10 text-white", featIcon: "text-white/80",
    deal: () => "bg-white text-ink-950", plain: "bg-[#141416]", overlay: true,
  },
};

/** Heritage bands on the page card: [under the photo, along the bottom of the card]. */
export const MOTIF: Record<NonNullable<ReturnType<typeof paletteOf>["motif"]>, [string, string]> = {
  roshan: ["motif-roshan h-5", "motif-roshan h-3"],
  najdi: ["motif-najdi h-[22px]", "motif-najdi-vents h-3"],
  qatt: ["motif-qatt h-[18px]", "motif-qatt h-[18px]"],
  sadu: ["sadu-najdi h-2", "sadu-najdi h-1.5"],
};

/** The template choice: a small drawing of each design, the chosen one ringed. */
export function ThemePicker({ value, onChange, busy, brand }: { value?: CardTheme; onChange: (t: CardTheme) => void; busy?: boolean; brand?: string }) {
  const cur = cardThemeOf(value);
  const mini = (id: CardTheme): { bg: string; photo: string; line: string; price: string; band?: string; layout?: string; motif?: string } => {
    const p = paletteOf(id, brand);
    if (p.layout === "arch" || p.layout === "poster" || p.layout === "collage" || p.layout === "blueprint") return { bg: p.bg, photo: p.tint ?? "#C9D6D5", line: p.ink, price: p.layout === "poster" ? "#FFFFFF" : p.price, band: p.accent, layout: p.layout };
    if (p.layout === "priceTop") return { bg: p.bg, photo: "#C9D6D5", line: p.ink, price: p.ink, band: p.plainBg, layout: p.layout };
    if (p.layout) return { bg: p.bg, photo: "#C9D6D5", line: p.ink, price: p.price, layout: p.layout };
    if (id === "classic") return { bg: "#FFFFFF", photo: "#C9D6D5", line: "#0A0A0B", price: "#0A0A0B" };
    if (id === "frame") return { bg: "#3A3A3C", photo: "#3A3A3C", line: "#FFFFFF", price: "#FFFFFF" };
    return { bg: p.bg, photo: p.plainBg, line: p.ink, price: p.price === p.ink ? p.accent : p.price, motif: p.motif };
  };
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(72px,1fr))] gap-1.5" role="radiogroup" aria-label="قالب البطاقة" data-theme-picker>
      {CARD_THEMES.map((t) => {
        const m = mini(t.id), on = cur === t.id;
        return (
          <button key={t.id} type="button" role="radio" aria-checked={on} disabled={busy} onClick={() => onChange(t.id)}
            title={t.hint} className={`flex min-w-0 flex-col items-center gap-1.5 rounded-2xl p-1.5 transition ${on ? "bg-brand-500/10 ring-2 ring-brand-500" : "hover:bg-black/[0.04] dark:hover:bg-white/[0.06]"}`} data-theme-option={t.id}>
            <span className="relative block h-[84px] w-full overflow-hidden rounded-xl shadow-sm ring-1 ring-black/10" style={{ background: m.bg }} aria-hidden="true">
              {m.layout === "arch" ? (
                <>
                  <span className="absolute left-1/2 top-2 block h-[50%] w-[56%] -translate-x-1/2 rounded-t-full border-[3px] border-b-0" style={{ background: m.photo, borderColor: m.band }} />
                  <span className="absolute bottom-[26%] left-1/2 block h-[5px] w-10 -translate-x-1/2 rounded-full" style={{ background: m.line, opacity: 0.85 }} />
                  <span className="absolute bottom-[12%] left-1/2 block h-[8px] w-12 -translate-x-1/2 rounded-full" style={{ background: m.price }} />
                </>
              ) : m.layout === "poster" ? (
                <>
                  <span className="absolute inset-x-0 top-0 block h-[62%]" style={{ background: `linear-gradient(${m.photo}, ${m.bg})` }} />
                  <span className="absolute end-2 top-[50%] block h-[13px] w-[70%] rounded-sm" style={{ background: m.price }} />
                  <span className="absolute bottom-[12%] end-2 block h-[5px] w-10 rounded-full" style={{ background: m.band }} />
                </>
              ) : m.layout === "collage" ? (
                <>
                  <span className="absolute end-1 top-1 block h-[50%] w-[58%] rounded-md" style={{ background: "#C9D6D5" }} />
                  <span className="absolute start-1 top-1 block h-[calc(25%-2px)] w-[calc(42%-10px)] rounded-md" style={{ background: "#A9BDBB" }} />
                  <span className="absolute start-1 top-[calc(25%+3px)] block h-[calc(25%-2px)] w-[calc(42%-10px)] rounded-md" style={{ background: "#8FA7A5" }} />
                  <span className="absolute bottom-[26%] end-2 block h-[5px] w-9 rounded-full" style={{ background: m.line, opacity: 0.85 }} />
                  <span className="absolute bottom-[12%] end-2 block h-[8px] w-12 rounded-full" style={{ background: m.band }} />
                </>
              ) : m.layout === "blueprint" ? (
                <>
                  <span className="bp-grid absolute inset-0 block [background-size:30px_30px,30px_30px,6px_6px,6px_6px]" />
                  <span className="absolute inset-x-3 top-3 block h-[40%] border-2 border-white" style={{ background: "#C9D6D5" }} />
                  <span className="absolute inset-x-3 top-[calc(40%+18px)] block border-t-2 border-dashed border-white/80" />
                  <span className="absolute bottom-[12%] end-3 block h-[8px] w-12 rounded-sm border border-dashed border-white" />
                </>
              ) : m.layout === "priceTop" ? (
                <>
                  <span className="absolute inset-x-0 top-0 block h-[24%]" style={{ background: m.band ?? "#111113" }} />
                  <span className="absolute end-2 top-[7%] block h-[8px] w-12 rounded-full bg-white" />
                  <span className="absolute inset-x-0 top-[24%] block h-[34%]" style={{ background: "#C9D6D5" }} />
                  <span className="absolute bottom-[22%] end-2 block h-[5px] w-10 rounded-full" style={{ background: m.line, opacity: 0.85 }} />
                  <span className="absolute bottom-[10%] end-2 flex gap-0.5">{[0, 1, 2].map((i) => <span key={i} className="block h-[7px] w-3 rounded-sm bg-black/10" />)}</span>
                </>
              ) : m.layout === "titleTop" ? (
                <>
                  <span className="absolute end-2 top-[8%] block h-[4px] w-5 rounded-full" style={{ background: "#C8102E" }} />
                  <span className="absolute end-2 top-[16%] block h-[9px] w-12 rounded-sm" style={{ background: m.line }} />
                  <span className="absolute inset-x-2 top-[33%] block h-[2px]" style={{ background: m.line }} />
                  <span className="absolute inset-x-2 top-[37%] block h-[34%]" style={{ background: "#C9D6D5" }} />
                  <span className="absolute bottom-[10%] end-2 block h-[8px] w-12 rounded-full" style={{ background: m.price }} />
                </>
              ) : (
                <>
                  <span className={`absolute block ${m.layout === "inset" ? "inset-x-1.5 top-1.5 h-[44%] rounded-lg" : "inset-x-0 top-0"}`} style={{ height: t.id === "frame" ? "100%" : m.layout === "inset" ? undefined : "48%", background: t.id === "frame" ? "linear-gradient(#6b7f7e, #111 85%)" : m.photo }} />
                  {m.motif === "sadu" && <span className="sadu-najdi absolute inset-x-0 top-[48%] block h-[5px] [background-size:10px_5px]" />}
                  {m.motif === "roshan" && <span className="motif-roshan absolute inset-x-0 top-[44%] block h-[9px]" />}
                  {m.motif === "najdi" && <span className="motif-najdi absolute inset-x-0 top-[calc(48%-11px)] block h-[12px] [background-size:23px_12px]" />}
                  {m.motif === "qatt" && <span className="motif-qatt absolute inset-x-0 top-[44%] block h-[9px] [background-size:12px_9px]" />}
                  <span className="absolute bottom-[30%] end-2 block h-[5px] w-9 rounded-full" style={{ background: m.line, opacity: 0.85 }} />
                  <span className="absolute bottom-[14%] end-2 block h-[8px] w-12 rounded-full" style={{ background: m.price }} />
                </>
              )}
            </span>
            <span className={`text-[11px] font-semibold leading-tight ${on ? "text-brand-800 dark:text-brand-300" : "text-slate-600"}`}>{t.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export const featureList = (f: unknown): string[] =>
  stripMapLinks(Array.isArray(f) ? f.join("\n") : typeof f === "string" ? f : "").split(/[\n،,]+/).map((x) => x.trim()).filter(Boolean);

/** Swipe (or the arrows, or the keyboard) between the slides; tapping a photo opens it full size. */
export function Gallery({ slides, closed, onZoom, fallback, overlay }: { slides: Slide[]; closed?: boolean; onZoom?: (i: number) => void; fallback: ReactNode; overlay?: ReactNode }) {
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

/** «Collage»: the cover large on the right and the next two photos stacked beside it; the last says how many more. */
function Mosaic({ slides, closed, onZoom }: { slides: Slide[]; closed?: boolean; onZoom?: (i: number) => void }) {
  const idx = slides.map((s, i) => (s.kind === "photo" ? i : -1)).filter((i) => i >= 0).slice(0, 3);
  const rest = slides.length - idx.length;
  return (
    <div className="grid aspect-[4/3] grid-cols-[1.6fr_1fr] grid-rows-2 gap-1.5" data-card-mosaic>
      {idx.map((i, k) => {
        const s = slides[i] as Extract<Slide, { kind: "photo" }>;
        return (
          <button key={i} type="button" onClick={() => onZoom?.(i)} aria-label={`الصورة ${i + 1}`}
            className={`relative overflow-hidden rounded-[18px] bg-ink-950 ${k === 0 ? "row-span-2" : ""}`} data-card-mosaic-tile>
            <img src={s.src} alt="" draggable={false} className={`h-full w-full object-cover transition duration-500 hover:scale-[1.04] ${closed ? "grayscale" : ""}`} />
            {k === 2 && rest > 0 && <span className="absolute inset-0 flex items-center justify-center bg-black/45 text-lg font-bold text-white" data-card-more>+<span className="num">{rest}</span></span>}
          </button>
        );
      })}
    </div>
  );
}

/** A measuring line under the «blueprint» photo: ticks at both ends and the label in the middle. */
export function DimLine({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-2 text-[#9FD3FF]" aria-hidden="true" data-card-dim>
      <span className="h-4 w-0.5 bg-current" /><span className="h-0.5 flex-1 bg-current" />
      <span className="num shrink-0 text-xs font-bold text-white">{label}</span>
      <span className="h-0.5 flex-1 bg-current" /><span className="h-4 w-0.5 bg-current" />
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
  const theme = cardThemeOf(l.cardTheme);
  const k = SKINS[theme];
  const { layout, motif } = paletteOf(theme);
  // «Full photo»: title and price sit on the picture itself, over a dark fade.
  const over = !!k.overlay && slides.length > 0;
  // «Collage» shows three photos at once when the ad has them.
  const mosaic = layout === "collage" && slides.filter((s) => s.kind === "photo").length >= 3;
  const priceText = l.price > 0 ? <Money h={l.price} /> : <span className="text-xl">عند التواصل</span>;
  const dealTag = <span className={`rounded-full px-2.5 py-0.5 ${closed ? "bg-slate-200 text-slate-600" : k.deal(l.deal === "sale")}`} data-card-deal>{closed ? (l.deal === "sale" ? "تم البيع" : "تم التأجير") : dealLabel(l.deal)}</span>;
  const priceBlock = (
    <>
      <div>
        <div className={`text-[11px] font-semibold ${layout === "priceTop" ? "text-white/60" : k.muted}`}>{l.deal === "rent" ? "الإيجار السنوي" : "السعر"}</div>
        <div className={`font-display leading-none tracking-tight ${layout === "priceTop" ? `text-white ${compact ? "text-3xl" : "text-4xl sm:text-5xl"}` : `${k.price} ${compact ? "text-2xl" : "text-3xl sm:text-4xl"}`}`}>{priceText}</div>
      </div>
      {l.previousPrice && l.previousPrice > l.price && !closed && (
        <div className="text-end text-xs" data-card-was>
          <span className={`line-through opacity-60 ${layout === "priceTop" ? "text-white" : k.muted}`}><Money h={l.previousPrice} /></span>
          <div className={`font-semibold ${theme === "classic" ? "text-saudi-700" : layout === "priceTop" ? "text-[#F2C94C]" : k.price}`}>خُفّض <span className="num">{Math.round((1 - l.price / l.previousPrice) * 100)}%</span></div>
        </div>
      )}
    </>
  );
  return (
    <article className={`overflow-hidden rounded-[28px] border shadow-md ${k.card}`} style={theme === "brand" || theme === "poster" ? (brandVars(l.brandColor, theme) as React.CSSProperties) : undefined} data-spec-card data-card-theme={theme} data-card-layout={layout}>
      {layout === "priceTop" && (
        <div className={`relative flex flex-wrap items-end justify-between gap-x-4 gap-y-1 bg-[#111113] ${compact ? "px-4 py-3.5" : "px-5 py-5 sm:px-6"}`} data-card-price data-card-price-top>
          {priceBlock}
          <span className="absolute bottom-0 start-5 h-1 w-12 rounded-t bg-[#F2C94C] sm:start-6" aria-hidden="true" />
        </div>
      )}
      {layout === "titleTop" && (
        <div className={compact ? "px-4 pb-3 pt-4" : "px-5 pb-4 pt-5 sm:px-6"} data-card-masthead>
          <div className="flex items-center gap-2 text-xs font-bold"><span className="text-[#C8102E]" data-card-deal>{closed ? (l.deal === "sale" ? "تم البيع" : "تم التأجير") : dealLabel(l.deal)}</span><span className={k.muted}>· {l.category}</span></div>
          <Title className={`mt-1.5 font-display leading-[1.15] ${k.title} ${compact ? "text-2xl" : "text-3xl sm:text-4xl"}`} data-card-title>{l.category} في حي {l.district}</Title>
          <div className="mt-3 h-1 bg-[#111111]" aria-hidden="true" />
        </div>
      )}
      {layout === "blueprint" && (
        <div className={`flex items-center justify-between gap-3 text-xs font-bold ${compact ? "px-4 pt-4" : "px-5 pt-5 sm:px-6"}`} data-card-masthead>
          <span className="text-[#9FD3FF]">{closed ? (l.deal === "sale" ? "تم البيع" : "تم التأجير") : dealLabel(l.deal)} · {l.category}</span>
          <span dir="ltr" className="font-mono text-[10px] tracking-[0.2em] text-white/60">PLAN</span>
        </div>
      )}
      <div className={`relative ${
        layout === "inset" ? "m-3 mb-0 overflow-hidden rounded-[22px]"
        : layout === "titleTop" ? (compact ? "mx-4" : "mx-5 sm:mx-6")
        : layout === "arch" ? `${compact ? "mx-8 mt-5" : "mx-8 mt-7 sm:mx-14"} rounded-t-full bg-[#C98B4E] p-[5px] pb-0 shadow-[0_0_0_14px_#E6D8C1] [&>*:first-child]:overflow-hidden [&>*:first-child]:rounded-t-full [&_[data-card-count]]:hidden`
        : layout === "blueprint" ? `${compact ? "mx-6 mt-3" : "mx-7 mt-3 sm:mx-9"} bg-white p-1.5`
        : layout === "poster" ? "[&_[data-card-dots]]:hidden"
        : layout === "collage" && mosaic ? "m-3 mb-0" : ""}`}>
        {layout === "blueprint" && ["-start-3 -top-3 border-s-2 border-t-2", "-end-3 -top-3 border-e-2 border-t-2", "-start-3 -bottom-3 border-s-2 border-b-2", "-end-3 -bottom-3 border-e-2 border-b-2"].map((c) => (
          <span key={c} className={`pointer-events-none absolute h-5 w-5 border-[#9FD3FF] ${c}`} aria-hidden="true" />
        ))}
        {mosaic ? <Mosaic slides={slides} closed={closed} onZoom={onZoom} /> : <Gallery
          overlay={layout === "poster" && (
            <>
              <span className="pointer-events-none absolute inset-0 bg-[color:var(--k-tint)] mix-blend-color" aria-hidden="true" data-card-tint />
              <span className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-[color:var(--k-bg)] to-transparent" aria-hidden="true" />
            </>
          )}
          slides={slides}
          closed={closed}
          onZoom={onZoom}
          fallback={
            <div className={`relative flex items-end justify-between overflow-hidden p-5 text-white ${k.plain} ${compact ? "aspect-[2/1]" : "aspect-[16/9]"}`} data-card-plain>
              {k.stripe && <span className={`${k.stripe} absolute inset-x-0 top-0 h-1.5`} aria-hidden="true" />}
              <div>
                <div className="text-xs font-semibold text-white/60">{dealLabel(l.deal)}</div>
                <div className="font-display text-3xl leading-tight sm:text-4xl">{l.category}</div>
                <div className="text-sm text-white/70">حي {l.district}</div>
              </div>
              {l.companyLogo
                ? <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white p-1.5 shadow-sm" data-card-logo><img src={l.companyLogo} alt={l.companyName || "شعار المكتب"} className="max-h-full max-w-full object-contain" /></span>
                : <Mark className="h-12 w-12 opacity-80" tone="light" />}
            </div>
          }
        />}
        {over && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/55 to-transparent px-5 pb-9 pt-20 text-white sm:px-6" data-card-overlay>
            <div className="flex items-center gap-2 text-xs font-semibold">{dealTag}<span className="text-white/75">{l.category}</span></div>
            <Title className={`mt-2 font-display leading-tight !text-white ${compact ? "text-xl" : "text-2xl sm:text-3xl"}`} data-card-title>{l.category} في حي {l.district}</Title>
            <div className={`mt-1 font-display leading-none tracking-tight ${compact ? "text-2xl" : "text-3xl sm:text-4xl"}`} data-card-price-over>{priceText}</div>
          </div>
        )}
        {l.companyLogo && slides.length > 0 && layout !== "arch" && (
          <span className="pointer-events-none absolute start-3 top-3 flex h-11 w-11 items-center justify-center rounded-xl bg-white/95 p-1 shadow-md ring-1 ring-black/5" data-card-logo>
            <img src={l.companyLogo} alt={l.companyName || "شعار المكتب"} className="max-h-full max-w-full object-contain" />
          </span>
        )}
        {motif && <span className={`pointer-events-none absolute inset-x-0 bottom-0 block ${MOTIF[motif][0]}`} aria-hidden="true" data-card-motif={motif} />}
      </div>
      {layout === "blueprint" && l.areaSqm ? <div className={compact ? "mx-6 mt-4" : "mx-7 mt-5 sm:mx-9"}><DimLine label={`المساحة ${l.areaSqm.toLocaleString("en-US")} م²`} /></div> : null}
      <div className={`${compact ? "p-4" : "p-5 sm:p-6"} ${layout === "arch" ? "text-center" : ""}`}>
        {layout === "poster" && (
          <div className={`relative z-10 ${slides.length ? (compact ? "-mt-12" : "-mt-16 sm:-mt-20") : ""}`} data-card-price data-card-price-big>
            <div className="text-[11px] font-semibold text-[color:var(--k-accent)]">{l.deal === "rent" ? "الإيجار السنوي" : "السعر"}</div>
            <div className={`whitespace-nowrap font-display leading-[0.95] tracking-tight text-white ${compact ? "text-[clamp(1.9rem,9vw,2.75rem)]" : "text-[clamp(2.2rem,10.5vw,4.25rem)]"}`}>{priceText}</div>
            {l.previousPrice && l.previousPrice > l.price && !closed && <div className="mt-1 text-xs text-white/70" data-card-was><span className="line-through"><Money h={l.previousPrice} /></span> · خُفّض <span className="num">{Math.round((1 - l.price / l.previousPrice) * 100)}%</span></div>}
          </div>
        )}
        {layout === "arch" && l.companyLogo && (
          <span className="mx-auto -mt-1 mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-white p-1 shadow-sm" data-card-logo>
            <img src={l.companyLogo} alt={l.companyName || "شعار المكتب"} className="max-h-full max-w-full object-contain" />
          </span>
        )}
        {!over && layout !== "titleTop" && (
          <>
            {layout !== "blueprint" && <div className={`flex items-center gap-2 text-xs font-semibold ${layout === "arch" ? "justify-center" : ""} ${layout === "poster" ? "mt-4" : ""}`}>{dealTag}<span className={k.muted}>{l.category}</span></div>}
            <Title className={`mt-2 font-display leading-tight ${k.title} ${compact ? "text-xl" : "text-2xl sm:text-3xl"}`} data-card-title>{l.category} في حي {l.district}</Title>
          </>
        )}
        <p className={`flex items-center gap-1 text-sm ${k.muted} ${over ? "" : "mt-1"} ${layout === "arch" ? "justify-center" : ""}`}><MapPin className="h-4 w-4 shrink-0" />{l.zone ? `${l.zone} ${l.city}` : l.city}{!compact && l.mapUrl && <MapIcon url={l.mapUrl} label="الخريطة" className="ms-1.5" />}</p>

        {layout === "arch" ? (
          <div className="mt-4" data-card-price>
            <div className="flex items-center justify-center gap-2 text-[#C98B4E]" aria-hidden="true"><span className="h-px w-16 bg-current" /><span className="h-2.5 w-2.5 rotate-45 bg-current" /><span className="h-px w-16 bg-current" /></div>
            <div className={`mt-1 text-[11px] font-semibold ${k.muted}`}>{l.deal === "rent" ? "الإيجار السنوي" : "السعر"}</div>
            <div className={`font-display leading-none tracking-tight ${k.price} ${compact ? "text-3xl" : "text-4xl sm:text-5xl"}`}>{priceText}</div>
            {l.previousPrice && l.previousPrice > l.price && !closed && <div className={`mt-1 text-xs ${k.muted}`} data-card-was><span className="line-through"><Money h={l.previousPrice} /></span> · خُفّض <span className="num">{Math.round((1 - l.price / l.previousPrice) * 100)}%</span></div>}
          </div>
        ) : layout === "poster" ? <div className={`mt-4 border-t ${k.rule}`} /> : layout !== "priceTop" ? (
          <div className={`mt-4 flex flex-wrap items-end justify-between gap-x-4 gap-y-1 border-y py-3 ${k.rule}`} data-card-price>{priceBlock}</div>
        ) : <div className={`mt-3 border-t ${k.rule}`} />}

        {layout === "arch" ? (
          <dl className="mt-5 grid grid-cols-3 gap-y-4 border-t border-[#DCCDB5] pt-4" data-card-specs>
            {specs.map(([I, v, label]) => (
              <div key={label} className="flex min-w-0 flex-col items-center px-1" data-card-spec={label}>
                <I className={`h-3.5 w-3.5 ${k.icon}`} />
                <dd className={`num mt-1 max-w-full truncate font-display text-2xl leading-tight ${k.val}`}>{v}</dd>
                <dt className={`truncate text-[11px] ${k.muted}`}>{label}</dt>
              </div>
            ))}
          </dl>
        ) : (
          <dl className={`mt-4 grid gap-2 ${compact ? "grid-cols-3" : "grid-cols-3 sm:grid-cols-4"}`} data-card-specs>
            {specs.map(([I, v, label]) => (
              <div key={label} className={`rounded-[16px] px-3 py-3 ${k.tile}`} data-card-spec={label}>
                <I className={`h-4 w-4 ${k.icon}`} />
                <dd className={`num mt-1.5 truncate text-[15px] font-bold leading-tight ${k.val}`}>{v}</dd>
                <dt className={`truncate text-[11px] ${k.muted}`}>{label}</dt>
              </div>
            ))}
          </dl>
        )}

        {feats.length > 0 && (
          <ul className={`mt-4 flex flex-wrap gap-1.5 ${layout === "arch" ? "justify-center" : ""}`} data-card-features>
            {feats.slice(0, compact ? 6 : 30).map((f) => (
              <li key={f} className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${k.feat}`}><Check className={`h-3 w-3 ${k.featIcon}`} />{f}</li>
            ))}
            {compact && feats.length > 6 && <li className={`px-1 py-1 text-xs ${k.muted}`}>+<span className="num">{feats.length - 6}</span></li>}
          </ul>
        )}
        {l.adLicense && <p className={`mt-4 text-[11px] opacity-80 ${k.muted}`} data-card-license>رقم ترخيص الإعلان <span className="num">{l.adLicense}</span></p>}
        {children}
      </div>
      {motif && <span className={`block ${MOTIF[motif][1]}`} aria-hidden="true" />}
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
