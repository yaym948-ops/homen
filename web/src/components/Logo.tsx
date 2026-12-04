/**
 * homen identity.
 * Mark: the "n" is an arched doorway (Najdi arch) in Saudi green under a turquoise double roof
 * line, the second line echoing the layered rooflines of Najdi buildings. Wordmark: "home" in turquoise + capital "N" in Saudi green, always LTR.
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
      <path d="M23 59V40a9 9 0 0 1 18 0v19" stroke={c.door} strokeWidth="7" />
    </svg>
  );
}

export function Wordmark({ size = "text-2xl", tone = "color" }: { size?: string; tone?: Tone }) {
  const c = C[tone];
  return (
    <span dir="ltr" className={`font-logo font-semibold leading-none tracking-[-0.03em] ${size}`} aria-label="homeN">
      <span className={c.home}>home</span>
      <span className={c.n}>N</span>
    </span>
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
