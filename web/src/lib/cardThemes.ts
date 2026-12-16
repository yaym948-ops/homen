import { cardThemeOf, type CardTheme } from "../../../functions/src/core/broker";

/**
 * Colours of each card template for the drawn pictures (share post, story, story video).
 * The on-page card uses the matching Tailwind classes in ListingCard.tsx.
 */
export interface Palette {
  bg: string;
  ink: string;
  muted: string;
  rule: string;
  /** Spec tiles: filled when set, else outlined with `rule`. */
  tile: string | null;
  price: string;
  tagBg: (deal: "sale" | "rent") => string;
  tagText: string;
  footBg: string;
  footText: string;
  footMuted: string;
  accent: string;
  /** The panel shown when a listing has no photo. */
  plainBg: string;
  /** The photo fills the whole picture and the text sits on a dark fade over it. */
  full?: boolean;
  /** A Sadu weave across the top of the text panel and the footer. */
  sadu?: boolean;
}

const PALETTES: Record<CardTheme, Palette> = {
  classic: {
    bg: "#F2F1EE", ink: "#0A0A0B", muted: "#6B6B70", rule: "#D9D8D3", tile: null, price: "#0A0A0B",
    tagBg: (d) => (d === "sale" ? "#0A0A0B" : "#1F8A52"), tagText: "#fff",
    footBg: "#0A0A0B", footText: "#fff", footMuted: "rgba(255,255,255,0.72)", accent: "#19B3AE", plainBg: "#0A0A0B",
  },
  night: {
    bg: "#0B0B0C", ink: "#FFFFFF", muted: "rgba(255,255,255,0.6)", rule: "rgba(255,255,255,0.16)", tile: "rgba(255,255,255,0.07)", price: "#E9C873",
    tagBg: () => "#E9C873", tagText: "#1D1405",
    footBg: "#000000", footText: "#FFFFFF", footMuted: "rgba(255,255,255,0.6)", accent: "#E9C873", plainBg: "#141416",
  },
  najdi: {
    bg: "#F3E9D8", ink: "#3E2614", muted: "#8A6A4E", rule: "#D9C4A3", tile: "#E9DBC2", price: "#7A3E1D",
    tagBg: () => "#7A3E1D", tagText: "#FFFFFF",
    footBg: "#3E2614", footText: "#F3E9D8", footMuted: "rgba(243,233,216,0.72)", accent: "#C9A227", plainBg: "#7A3E1D", sadu: true,
  },
  bold: {
    bg: "#0B7B78", ink: "#FFFFFF", muted: "rgba(255,255,255,0.75)", rule: "rgba(255,255,255,0.25)", tile: "rgba(255,255,255,0.14)", price: "#FFFFFF",
    tagBg: () => "#FFFFFF", tagText: "#0A615F",
    footBg: "#084B4A", footText: "#FFFFFF", footMuted: "rgba(255,255,255,0.7)", accent: "#6DD6D1", plainBg: "#0A615F",
  },
  frame: {
    bg: "#0B0B0C", ink: "#FFFFFF", muted: "rgba(255,255,255,0.72)", rule: "rgba(255,255,255,0.22)", tile: "rgba(255,255,255,0.12)", price: "#FFFFFF",
    tagBg: () => "#FFFFFF", tagText: "#0A0A0B",
    footBg: "#000000", footText: "#FFFFFF", footMuted: "rgba(255,255,255,0.65)", accent: "#FFFFFF", plainBg: "#141416", full: true,
  },
};

export const paletteOf = (t: unknown): Palette => PALETTES[cardThemeOf(t)];

/** A woven Sadu band: zigzag rows over a solid strip, across the full width at y. */
export function drawSadu(ctx: CanvasRenderingContext2D, y: number, w: number, h: number, band: string, thread: string) {
  ctx.save();
  ctx.fillStyle = band;
  ctx.fillRect(0, y, w, h);
  ctx.strokeStyle = thread;
  ctx.lineWidth = 3;
  ctx.lineJoin = "miter";
  const step = h * 1.4;
  ctx.beginPath();
  for (let x = 0, up = true; x <= w + step; x += step / 2, up = !up) {
    const yy = up ? y + h * 0.25 : y + h * 0.75;
    if (x === 0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
  }
  ctx.stroke();
  ctx.fillStyle = thread;
  for (let x = step / 2; x < w; x += step) ctx.fillRect(x - 3, y + h / 2 - 3, 6, 6);
  ctx.restore();
}

/** Spec tile background: filled or outlined, by the palette. */
export function drawTile(ctx: CanvasRenderingContext2D, pal: Palette, x: number, y: number, w: number, h: number) {
  if (pal.tile) {
    ctx.fillStyle = pal.tile;
    ctx.beginPath();
    if (typeof ctx.roundRect === "function") ctx.roundRect(x, y, w, h, 22); else ctx.rect(x, y, w, h);
    ctx.fill();
  } else {
    ctx.strokeStyle = pal.rule; ctx.lineWidth = 2; ctx.strokeRect(x, y, w, h);
  }
}

/** The office logo (a data URL) as an image, or null when there is none or it fails to load. */
export const loadLogo = (src?: string) =>
  src ? new Promise<HTMLImageElement | null>((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; }) : Promise.resolve(null);

/** The logo on a white rounded square (so any logo reads on any template), fitted inside with a margin. */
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
