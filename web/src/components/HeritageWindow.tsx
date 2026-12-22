import type { ReactNode } from "react";

export type WindowKind = "najdi" | "roshan";

/**
 * The photo seen through a heritage window, for the «Najdi» and «Hijazi» templates (the drawn pictures use
 * drawWindowFrame in lib/cardThemes.ts): a mud-wall opening whose top steps up to a central block, framed in plaster,
 * with triangular vents (الطاقات) above it; or a Hijazi roshan, painted green, with latticed shutters either side,
 * a carved crown and a sill. `size` "sm" is the template picker's thumbnail.
 */
export function HeritageWindow({ kind, size = "md", className = "", children }: { kind: WindowKind; size?: "sm" | "md" | "lg"; className?: string; children: ReactNode }) {
  const sm = size === "sm", lg = size === "lg";
  if (kind === "najdi") {
    return (
      <div className={`relative ${sm ? "pt-2.5 [--s:2px]" : lg ? "pt-7 [--s:12px]" : "pt-5 [--s:7px]"} ${className}`} data-card-window="najdi">
        <svg viewBox="0 0 96 16" className={`absolute left-1/2 top-0 -translate-x-1/2 text-[#3A2414] ${sm ? "h-1.5 w-8" : lg ? "h-4 w-24" : "h-3 w-[72px]"}`} aria-hidden="true">
          <path fill="currentColor" d="M2 16 8 2l6 14ZM22 16l6-14 6 14ZM42 16l6-14 6 14ZM62 16l6-14 6 14ZM82 16l6-14 6 14Z" />
        </svg>
        <div className={`win-najdi bg-[#D5BC93] pb-0 ${sm ? "p-[2px]" : lg ? "p-2.5" : "p-2"}`}>
          <div className={`win-najdi bg-[#8A4B22] pb-0 ${sm ? "p-[1.5px]" : "p-1"}`}>
            <div className="win-najdi overflow-hidden">{children}</div>
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className={`relative ${className}`} data-card-window="roshan">
      <div className={`relative bg-[#1D3B33] ${sm ? "-mx-[2px] h-1.5" : lg ? "-mx-2 h-5" : "-mx-1.5 h-4"}`}>
        <span className={`win-scallops absolute inset-x-0 top-full ${sm ? "h-1 [--r:2px] [--g:6px]" : "h-2"}`} aria-hidden="true" />
        <span className="absolute inset-x-0 top-0 h-[3px] bg-white/25" aria-hidden="true" />
      </div>
      <div className="flex items-stretch">
        <span className={`win-lattice ${sm ? "mt-2 w-[13%] [--c:4px]" : lg ? "mt-10 w-[11%]" : "mt-7 w-[11%]"}`} aria-hidden="true" />
        <div className={`min-w-0 flex-1 bg-[#2F6B5C] pb-0 ${sm ? "p-[2px]" : "p-1.5"}`}>
          <div className="overflow-hidden">{children}</div>
        </div>
        <span className={`win-lattice ${sm ? "mt-2 w-[13%] [--c:4px]" : lg ? "mt-10 w-[11%]" : "mt-7 w-[11%]"}`} aria-hidden="true" />
      </div>
      <div className={`bg-[#1D3B33] ${sm ? "-mx-[2px] h-1" : lg ? "-mx-2 h-3" : "-mx-1.5 h-2.5"}`} aria-hidden="true" />
    </div>
  );
}

/** The small mark between a heritage card's title and price: three vents (Najdi) or three scallops (roshan), between two rules. */
export function WindowGlyph({ kind, className = "" }: { kind: WindowKind; className?: string }) {
  return (
    <div className={`flex items-center justify-center gap-2 ${kind === "najdi" ? "text-[#8A4B22]" : "text-[#2F6B5C]"} ${className}`} aria-hidden="true">
      <span className="h-px w-14 bg-current" />
      <svg viewBox="0 0 40 12" className="h-3 w-10" fill="currentColor">
        {kind === "najdi"
          ? <path d="M2 12 7 1l5 11ZM15 12l5-11 5 11ZM28 12l5-11 5 11Z" />
          : <path d="M1 2a6 6 0 0 0 12 0ZM14 2a6 6 0 0 0 12 0ZM27 2a6 6 0 0 0 12 0Z" />}
      </svg>
      <span className="h-px w-14 bg-current" />
    </div>
  );
}
