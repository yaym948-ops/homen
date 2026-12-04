/** homen wordmark: "home" in turquoise, "n" in olive green. Always left-to-right. */
export function Logo({ size = "text-2xl" }: { size?: string }) {
  return (
    <span dir="ltr" className={`font-logo font-bold tracking-tight ${size}`} aria-label="homen">
      <span className="text-brand-500">home</span>
      <span className="text-olive-500">n</span>
    </span>
  );
}
