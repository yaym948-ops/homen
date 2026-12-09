/**
 * homen identity.
 * Mark: a turquoise rounded square holding a single-line roof and a Najdi doorway (frame + door).
 * Wordmark: "home" in turquoise + a drawn capital "N" in Saudi green, always LTR; optional Arabic name «هوم إن» under it.
 * `tone="light"` is for dark backgrounds; `tone="onBrand"` for turquoise surfaces (the badge turns white).
 * `variant="line"` drops the square (large faint watermarks).
 */
type Tone = "color" | "light" | "onBrand";

const C = {
  color: { bg: "#19B3AE", roof: "#FFFFFF", door: "#00391C", line: "#19B3AE", lineDoor: "#006C35", home: "text-brand-500", n: "text-saudi-500", ar: "text-ink-900" },
  light: { bg: "#19B3AE", roof: "#FFFFFF", door: "#00391C", line: "#3CC6C1", lineDoor: "#5DBB87", home: "text-brand-300", n: "text-saudi-300", ar: "text-white/85" },
  /** On the turquoise sidebar / header: a white badge, deep green N. */
  onBrand: { bg: "#FFFFFF", roof: "#19B3AE", door: "var(--logo-door, #006C35)", line: "#FFFFFF", lineDoor: "var(--logo-door, #00391C)", home: "text-white", n: "text-[color:var(--logo-door,#00391C)]", ar: "text-white/90" },
};

export function Mark({ className = "h-10 w-10", tone = "color", variant = "badge" }: { className?: string; tone?: Tone; variant?: "badge" | "line" }) {
  const c = C[tone];
  if (variant === "line")
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true" fill="none">
        <path d="M8 31 32 9l24 22" stroke={c.line} strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M20 58V36h24v22" stroke={c.lineDoor} strokeWidth="3.6" strokeLinejoin="round" />
        <path d="M28.5 58V46h7v12z" fill={c.lineDoor} />
      </svg>
    );
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true" fill="none">
      <rect width="64" height="64" rx="16" fill={c.bg} />
      <path d="M14 31 32 15l18 16" stroke={c.roof} strokeWidth="4.4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M22 50V35h20v15" stroke={c.door} strokeWidth="4.4" strokeLinejoin="round" />
      <path d="M28.5 50v-8.5h7V50z" fill={c.door} />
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
