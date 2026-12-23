import { useId } from "react";

/**
 * A light lattice of eight-pointed stars (two squares turned on each other, joined edge to edge), drawn in lavender
 * hairlines: the quiet geometric touch in a corner of the menu. Fades out towards the content; purely decorative.
 */
export function StarLattice({ className = "" }: { className?: string }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg className={`pointer-events-none ${className}`} aria-hidden="true" data-star-lattice>
      <defs>
        <pattern id={`lat${id}`} width="56" height="56" patternUnits="userSpaceOnUse">
          <g fill="none" stroke="currentColor" strokeWidth="1" strokeLinejoin="round">
            <rect x="16" y="16" width="24" height="24" />
            <rect x="16" y="16" width="24" height="24" transform="rotate(45 28 28)" />
            <path d="M28 0v11M28 45v11M0 28h11M45 28h11" />
            <circle cx="28" cy="28" r="5" />
          </g>
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#lat${id})`} />
    </svg>
  );
}
