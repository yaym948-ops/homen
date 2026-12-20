/**
 * homen identity.
 * Mark: a deep green rounded square holding a cream "h" whose shoulder is a house, under a sage roof, with a doorway.
 * Wordmark: "home" + a drawn capital "N" in the brand green (#30A46C), always LTR; optional Arabic name «هوم إن» under it.
 * `tone="light"` is for dark backgrounds; `onBrand` is kept for callers on coloured surfaces.
 * `variant="line"` draws the same shapes as outlines (large faint watermarks).
 */
type Tone = "color" | "light" | "onBrand";

const C = {
  color: { line: "#30A46C", home: "text-[#0E4331]", n: "text-brand-500", ar: "text-ink-900" },
  light: { line: "#8DB87D", home: "text-[#EFE8D8]", n: "text-brand-400", ar: "text-white/85" },
  onBrand: { line: "#FFFFFF", home: "text-white", n: "text-[#EFE8D8]", ar: "text-white/90" },
};

/** The glyph inside the square, on a 64-unit grid (shared by the badge and the outline). */
const GLYPH = {
  roof: "M26 50V27.6L37.4 20 50.4 29.4V50Z",
  shoulder: "M17 50V36.2L31.8 26.4 44 35V50Z",
  roofSide: "M37.4 20 50.4 29.4V50H44V35L31.8 26.4Z",
  stem: "M13.6 21 26 12.4V50H13.6Z",
  doorway: "M21.4 50V39.4L31.9 32 41.6 39V50Z",
  door: "M27.8 50V41.8L31.7 38.6 35.6 41.8V50Z",
};

export function Mark({ className = "h-10 w-10", tone = "color", variant = "badge" }: { className?: string; tone?: Tone; variant?: "badge" | "line" }) {
  if (variant === "line")
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true" fill="none" stroke={C[tone].line} strokeWidth="1.6" strokeLinejoin="round">
        <path d={GLYPH.stem} /><path d="M26 27.6 37.4 20 50.4 29.4V50" /><path d="M26 36.2 31.8 26.4" /><path d={GLYPH.doorway} /><path d={GLYPH.door} />
      </svg>
    );
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <rect width="64" height="64" rx="14" fill="#0E4331" />
      <g transform="translate(32 32) scale(.92) translate(-32 -32)">
        <path d={GLYPH.roof} fill="#8DB87D" />
        <path d={GLYPH.shoulder} fill="#EFE8D8" />
        <path d={GLYPH.roofSide} fill="#8DB87D" />
        <path d={GLYPH.stem} fill="#EFE8D8" />
        <path d={GLYPH.doorway} fill="#0D3F2D" />
        <path d={GLYPH.door} fill="#EFE8D8" />
      </g>
    </svg>
  );
}

export function Wordmark({ size = "text-2xl", tone = "color" }: { size?: string; tone?: Tone }) {
  const c = C[tone];
  return (
    <span dir="ltr" className={`font-logo font-semibold leading-none tracking-[-0.03em] ${size}`} aria-label="homeN">
      <span className={c.home}>home</span>
      <LetterN className={c.n} />
    </span>
  );
}

/** The wordmark's "N": a drawn cap-height letter in the text colour. */
function LetterN({ className }: { className: string }) {
  return (
    <svg viewBox="0 15 36 33" className={`ms-[0.03em] inline-block h-[0.7em] w-[0.76em] align-baseline ${className}`} fill="currentColor" aria-hidden="true">
      <path d="M0 48V15h7l22 21V15h7v33h-7L7 27v21z" />
    </svg>
  );
}

/** Mark + wordmark lockup; `ar` adds «هوم إن» under the wordmark. */
export function Logo({ size = "text-2xl", tone = "color", mark = true, ar = false }: { size?: string; tone?: Tone; mark?: boolean; ar?: boolean }) {
  return (
    <span dir="ltr" className={`inline-flex items-center gap-[0.35em] ${size}`}>
      {mark && <Mark className={ar ? "h-[1.6em] w-[1.6em]" : "h-[1.2em] w-[1.2em]"} tone={tone} />}
      {ar ? (
        <span className="inline-flex flex-col items-start gap-[0.18em]">
          <Wordmark size="text-[1em]" tone={tone} />
          <span dir="rtl" className={`font-sans text-[0.4em] font-semibold leading-none ${C[tone].ar}`}>هوم إن</span>
        </span>
      ) : (
        <Wordmark size="text-[1em]" tone={tone} />
      )}
    </span>
  );
}
