import { useId } from "react";

/**
 * homeN identity (the bold architectural system).
 * Mark: a house outline in Diriyah Gold around a pointed arch in lavender, both open at the foot like a doorway,
 *   with a small dot low in the arch, like a keyhole and the dot of «ن».
 *   `variant="badge"` sets them in a Rock Black rounded square with a fine gold edge (app icon, small tiles);
 *   `variant="line"` is the outline alone (beside the wordmark, large faint watermarks).
 * Wordmark: "home" + a drawn capital "N" in gold edged in lavender, always LTR; `ar` adds the line «العقار، كما يجب أن يُدار.» under it.
 * `tone="light"` is for dark surfaces; `onBrand` is kept for callers on coloured surfaces.
 */
type Tone = "color" | "light" | "onBrand";

const C = {
  // text-brand-600 is a deep gold on ivory and the gold itself in dark mode (index.css).
  // lav: the inner arch and the N's edge; var(--icon) is the interface lavender, deeper on ivory, lighter in dark mode.
  color: { line: "text-brand-600", home: "text-ink-900", n: "text-brand-600", ar: "text-slate-500", lav: "var(--icon)" },
  light: { line: "text-[#CBB07E]", home: "text-[#F4ECE1]", n: "text-[#CBB07E]", ar: "text-[#F4ECE1]/70", lav: "#C4B5F4" },
  onBrand: { line: "text-white", home: "text-white", n: "text-white", ar: "text-white/85", lav: "currentColor" },
};

/** On a 64-unit grid: the house outline, the pointed arch (same line weight) and the small dot inside it. */
const OUTER = "M10 54V27L32 11 54 27V54";
const INNER = "M21.5 54V40A15 15 0 0 1 32 25.7A15 15 0 0 1 42.5 40V54";
const KEY = "M29.7 41a2.3 2.3 0 1 0 4.6 0a2.3 2.3 0 1 0-4.6 0z";

export function Mark({ className = "h-10 w-10", tone = "color", variant = "badge" }: { className?: string; tone?: Tone; variant?: "badge" | "line" }) {
  const id = useId().replace(/:/g, "");
  if (variant === "line")
    return (
      <svg viewBox="0 0 64 64" className={`${C[tone].line} ${className}`} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="3.4">
        <path d={OUTER} /><path d={INNER} stroke={C[tone].lav} /><path d={KEY} fill={C[tone].lav} stroke="none" />
      </svg>
    );
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`hn-g${id}`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#E6D3A6" /><stop offset=".5" stopColor="#CBB07E" /><stop offset="1" stopColor="#9C8150" /></linearGradient>
        <linearGradient id={`hn-l${id}`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#E4DBFB" /><stop offset="1" stopColor="#A893E8" /></linearGradient>
      </defs>
      <rect width="64" height="64" rx="14" fill="#0B0D0C" />
      <rect x=".5" y=".5" width="63" height="63" rx="13.5" fill="none" stroke="#CBB07E" strokeOpacity=".35" />
      <g fill="none" stroke={`url(#hn-g${id})`} strokeWidth="3.4" transform="translate(32 32) scale(.82) translate(-32 -31)">
        <path d={OUTER} /><path d={INNER} stroke={`url(#hn-l${id})`} /><path d={KEY} fill={`url(#hn-l${id})`} stroke="none" />
      </g>
    </svg>
  );
}

export function Wordmark({ size = "text-2xl", tone = "color" }: { size?: string; tone?: Tone }) {
  const c = C[tone];
  return (
    <span dir="ltr" className={`font-logo font-bold leading-none tracking-[-0.02em] ${size}`} aria-label="homeN">
      <span className={c.home}>home</span>
      <LetterN className={c.n} edge={c.lav} />
    </span>
  );
}

/** The wordmark's "N": a drawn cap-height letter in the text colour, edged in lavender (the edge sits inside the letter's outline, so its size is unchanged). */
function LetterN({ className, edge }: { className: string; edge: string }) {
  const id = useId().replace(/:/g, "");
  const d = "M0 48V15h7l22 21V15h7v33h-7L7 27v21z";
  return (
    <svg viewBox="0 15 36 33" className={`ms-[0.03em] inline-block h-[0.7em] w-[0.76em] align-baseline ${className}`} fill="currentColor" aria-hidden="true">
      <clipPath id={`hn-n${id}`}><path d={d} /></clipPath>
      <path d={d} />
      <path d={d} fill="none" stroke={edge} strokeWidth="2.6" strokeLinejoin="round" strokeOpacity=".85" clipPath={`url(#hn-n${id})`} />
    </svg>
  );
}

/** Outline mark + wordmark lockup; `ar` adds the line under the wordmark. */
export function Logo({ size = "text-2xl", tone = "color", mark = true, ar = false }: { size?: string; tone?: Tone; mark?: boolean; ar?: boolean }) {
  return (
    <span dir="ltr" className={`inline-flex items-center gap-[0.35em] ${size}`}>
      {mark && <Mark variant="line" className={ar ? "h-[1.7em] w-[1.7em]" : "h-[1.2em] w-[1.2em]"} tone={tone} />}
      {ar ? (
        <span className="inline-flex flex-col items-start gap-[0.18em]">
          <Wordmark size="text-[1em]" tone={tone} />
          <span dir="rtl" className={`font-sans text-[0.36em] font-normal leading-none ${C[tone].ar}`}>العقار، كما يجب أن يُدار.</span>
        </span>
      ) : (
        <Wordmark size="text-[1em]" tone={tone} />
      )}
    </span>
  );
}
