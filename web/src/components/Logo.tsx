/**
 * homen identity.
 * Mark: a geometric "N" in Saudi green standing as the house under a turquoise double roof line;
 * the tops of its stems follow the roof's slope, and the second roof line echoes the layered
 * rooflines of Najdi buildings. Wordmark: "home" in turquoise + a drawn capital "N" in Saudi green
 * crowned with a band of Najdi crenellations (شرفات), always LTR. No rounded arch: it is too close
 * to other brands' marks.
 * `tone="light"` is for dark backgrounds.
 */
type Tone = "color" | "light";

const C = {
  color: { roof: "#19B3AE", door: "#006C35", home: "text-brand-500", n: "text-saudi-500" },
  light: { roof: "#3CC6C1", door: "#5DBB87", home: "text-brand-300", n: "text-saudi-300" },
};

export function Mark({ className = "h-10 w-10", tone = "color" }: { className?: string; tone?: Tone }) {
  const c = C[tone];
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true" fill="none">
      <path d="M5 34 32 9l27 25" stroke={c.roof} strokeWidth="3.4" strokeLinejoin="miter" />
      <path d="M14 34 32 17.5 50 34" stroke={c.roof} strokeWidth="1.6" strokeLinejoin="miter" opacity=".55" />
      <path d="M21 59V35.6l7-6.4 8 11.8V29.2l7 6.4V59h-7l-8-11.8V59z" fill={c.door} />
    </svg>
  );
}

export function Wordmark({ size = "text-2xl", tone = "color" }: { size?: string; tone?: Tone }) {
  const c = C[tone];
  return (
    <span dir="ltr" className={`font-logo font-semibold leading-none tracking-[-0.03em] ${size}`} aria-label="homeN">
      <span className={c.home}>home</span>
      <NajdiN className={c.n} />
    </span>
  );
}

/** The wordmark's "N": cap-height letter under a band of Najdi crenellations, in the text colour. */
function NajdiN({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 36 48" className={`ms-[0.03em] inline-block h-[0.96em] w-[0.72em] align-baseline ${className}`} fill="currentColor" aria-hidden="true">
      <path d="M0 12V7l4.5-5L9 7l4.5-5L18 7l4.5-5L27 7l4.5-5L36 7v5z" />
      <path d="M0 48V15h7l22 21V15h7v33h-7L7 27v21z" />
    </svg>
  );
}

/** Mark + wordmark lockup. */
export function Logo({ size = "text-2xl", tone = "color", mark = true }: { size?: string; tone?: Tone; mark?: boolean }) {
  return (
    <span dir="ltr" className={`inline-flex items-center gap-[0.3em] ${size}`}>
      {mark && <Mark className="h-[1.25em] w-[1.25em] -translate-y-[0.06em]" tone={tone} />}
      <Wordmark size="text-[1em]" tone={tone} />
    </span>
  );
}
