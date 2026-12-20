import { BrandIcon } from "./BrandIcons";
import { Fragment } from "react";
import { splitMapLinks } from "../../../functions/src/core/maplink";

const safe = (url?: string) => (url && /^https:\/\//.test(url) ? url : undefined);

/** A Google Maps link shown as a clear «الموقع على الخريطة» button with the Maps pin, instead of the long address. */
export function MapIcon({ url, label = "الموقع على الخريطة", className = "", showLabel = true, inLink = false }: { url?: string; label?: string; className?: string; showLabel?: boolean; inLink?: boolean }) {
  const href = safe(url);
  if (!href) return null;
  const look = `inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white align-middle text-[13px] font-bold text-[#1A56C4] shadow-sm ring-1 ring-inset ring-[#1A56C4]/25 transition hover:bg-[#EEF4FF] hover:ring-[#1A56C4]/50 active:scale-[0.97] dark:bg-[#1A2333] dark:text-[#A8C7FA] dark:ring-[#A8C7FA]/30 ${showLabel ? "h-8 px-3" : "h-8 w-8 justify-center"} ${className}`;
  // Inside a card that is itself a link, a link can't be nested: a button opens the map without opening the card.
  if (inLink) {
    const open = (e: React.SyntheticEvent) => { e.preventDefault(); e.stopPropagation(); window.open(href, "_blank", "noopener,noreferrer"); };
    return (
      <span role="link" tabIndex={0} title="افتح الموقع على الخريطة" aria-label="افتح الموقع على الخريطة" className={`cursor-pointer ${look}`}
        onClick={open} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") open(e); }} data-map-icon data-map-url={href}>
        <BrandIcon name="GoogleMaps" className="h-4 w-4 shrink-0" />{showLabel && label}
      </span>
    );
  }
  return (
    <a href={href} target="_blank" rel="noopener noreferrer nofollow" title="افتح الموقع على الخريطة" aria-label="افتح الموقع على الخريطة"
      onClick={(e) => e.stopPropagation()}
      className={look}
      data-map-icon>
      <BrandIcon name="GoogleMaps" className="h-4 w-4 shrink-0" />{showLabel && label}
    </a>
  );
}

/** Text whose Google Maps links become pin icons; everything else is shown as written. */
export function MapText({ text }: { text: string }) {
  return <>{splitMapLinks(text).map((p, i) => ("map" in p ? <MapIcon key={i} url={p.map} /> : <Fragment key={i}>{p.text}</Fragment>))}</>;
}
