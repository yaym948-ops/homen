import { MapPin } from "lucide-react";
import { Fragment } from "react";
import { splitMapLinks } from "../../../functions/src/core/maplink";

const safe = (url?: string) => (url && /^https:\/\//.test(url) ? url : undefined);

/** A Google Maps link shown as a small pin icon (with an optional word) instead of the long address. */
export function MapIcon({ url, label = "الموقع", className = "", showLabel = true, inLink = false }: { url?: string; label?: string; className?: string; showLabel?: boolean; inLink?: boolean }) {
  const href = safe(url);
  if (!href) return null;
  const look = `inline-flex items-center gap-1 rounded-full bg-[#E8F0FE] px-2 py-0.5 align-middle text-xs font-semibold text-[#1A56C4] ring-1 ring-inset ring-[#1A56C4]/15 transition hover:bg-[#D6E4FD] dark:bg-[#1A56C4]/20 dark:text-[#A8C7FA] ${showLabel ? "" : "h-7 w-7 justify-center px-0"} ${className}`;
  // Inside a card that is itself a link, a link can't be nested: a button opens the map without opening the card.
  if (inLink) {
    const open = (e: React.SyntheticEvent) => { e.preventDefault(); e.stopPropagation(); window.open(href, "_blank", "noopener,noreferrer"); };
    return (
      <span role="link" tabIndex={0} title="افتح الموقع على الخريطة" aria-label="افتح الموقع على الخريطة" className={`cursor-pointer ${look}`}
        onClick={open} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") open(e); }} data-map-icon data-map-url={href}>
        <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />{showLabel && label}
      </span>
    );
  }
  return (
    <a href={href} target="_blank" rel="noopener noreferrer nofollow" title="افتح الموقع على الخريطة" aria-label="افتح الموقع على الخريطة"
      onClick={(e) => e.stopPropagation()}
      className={look}
      data-map-icon>
      <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />{showLabel && label}
    </a>
  );
}

/** Text whose Google Maps links become pin icons; everything else is shown as written. */
export function MapText({ text }: { text: string }) {
  return <>{splitMapLinks(text).map((p, i) => ("map" in p ? <MapIcon key={i} url={p.map} /> : <Fragment key={i}>{p.text}</Fragment>))}</>;
}
