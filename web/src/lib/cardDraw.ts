/**
 * The one listing design's colours and the drawing helpers shared by the share pictures and the story video.
 * The on-page card (components/ListingCard.tsx) uses the same colours as Tailwind classes.
 */
export const CARD = {
  bg: "#FFFFFF",
  ink: "#0B0D0C",
  muted: "#6E685F",
  /** Hairlines between rows: ivory warmed towards the gold. */
  rule: "#E4D6BC",
  /** Diriyah Gold: the card's edge lines, the tag outline, the band's top line. */
  gold: "#CBB07E",
  /** Key figures (the return) in a deep gold that reads on white. */
  accent: "#7D6536",
  /** The dark panel (office band, end card), like the booking panel on the listing page. */
  panel: "#0B0D0C",
  panelText: "#F4ECE1",
  panelMuted: "rgba(244,236,225,0.7)",
} as const;

/** Draws an image cover-cropped into a box (optionally zoomed and shifted), clipped to it, with rounded corners. */
export function coverBox(ctx: CanvasRenderingContext2D, img: CanvasImageSource & { width: number; height: number }, b: { x: number; y: number; w: number; h: number }, r = 0, zoom = 1, dx = 0) {
  ctx.save();
  ctx.beginPath();
  if (r && typeof ctx.roundRect === "function") ctx.roundRect(b.x, b.y, b.w, b.h, r); else ctx.rect(b.x, b.y, b.w, b.h);
  ctx.clip();
  const k = Math.max(b.w / img.width, b.h / img.height) * zoom;
  ctx.drawImage(img, b.x + (b.w - img.width * k) / 2 + dx, b.y + (b.h - img.height * k) / 2, img.width * k, img.height * k);
  ctx.restore();
}

/** The office logo (a data URL) as an image, or null when there is none or it fails to load. */
export const loadLogo = (src?: string) =>
  src ? new Promise<HTMLImageElement | null>((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; }) : Promise.resolve(null);

/** The logo on a white rounded square (so any logo reads on the dark band), fitted inside with a margin. */
export function drawLogo(ctx: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, s: number) {
  ctx.save();
  ctx.fillStyle = "#FFFFFF";
  ctx.beginPath();
  if (typeof ctx.roundRect === "function") ctx.roundRect(x, y, s, s, s * 0.24); else ctx.rect(x, y, s, s);
  ctx.fill();
  ctx.clip();
  const pad = s * 0.12, k = Math.min((s - 2 * pad) / img.width, (s - 2 * pad) / img.height);
  const w = img.width * k, h = img.height * k;
  ctx.drawImage(img, x + (s - w) / 2, y + (s - h) / 2, w, h);
  ctx.restore();
}
