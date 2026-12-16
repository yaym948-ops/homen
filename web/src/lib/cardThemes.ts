import { DEFAULT_BRAND_COLOR, cardThemeOf, isHexColor, type CardTheme } from "../../../functions/src/core/broker";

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
  /** Arrangement: "inset" = photo inside a rounded frame; "priceTop" = a dark band with the price above the photo;
   *  "titleTop" = a magazine-style title above the photo. Missing = photo on top, then title and price. */
  layout?: "inset" | "priceTop" | "titleTop";
}

const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const hex = (c: number[]) => "#" + c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("");
/** a → b by t (0..1). */
export const mixColor = (a: string, b: string, t: number) => { const x = rgb(a), y = rgb(b); return hex(x.map((v, i) => v + (y[i] - v) * t)); };
/** Relative luminance (WCAG), 0 = black, 1 = white. */
export function luminance(h: string) {
  const [r, g, b] = rgb(h).map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** The «office colour» template, built from any colour: dark text on light colours, white on dark ones. */
function brandPalette(c: string): Palette {
  const light = luminance(c) > 0.42;
  const ink = light ? "#111113" : "#FFFFFF";
  return {
    bg: c, ink, muted: light ? "rgba(0,0,0,0.6)" : "rgba(255,255,255,0.75)", rule: light ? "rgba(0,0,0,0.16)" : "rgba(255,255,255,0.25)",
    tile: light ? "rgba(0,0,0,0.07)" : "rgba(255,255,255,0.14)", price: ink,
    tagBg: () => ink, tagText: light ? c : mixColor(c, "#000000", 0.25),
    footBg: mixColor(c, "#000000", 0.5), footText: "#FFFFFF", footMuted: "rgba(255,255,255,0.7)",
    accent: mixColor(c, "#FFFFFF", 0.45), plainBg: mixColor(c, "#000000", 0.25),
  };
}

const PALETTES: Record<CardTheme, Palette> = {
  brand: brandPalette(DEFAULT_BRAND_COLOR),
  inset: {
    bg: "#F6F3EE", ink: "#1D1D1F", muted: "#77736B", rule: "#E2DDD3", tile: "#FFFFFF", price: "#0A615F",
    tagBg: () => "#FFFFFF", tagText: "#1D1D1F",
    footBg: "#1D1D1F", footText: "#FFFFFF", footMuted: "rgba(255,255,255,0.68)", accent: "#19B3AE", plainBg: "#2C2C2E", layout: "inset",
  },
  pricefirst: {
    bg: "#FFFFFF", ink: "#111113", muted: "#6B6B70", rule: "#E5E5EA", tile: "#F2F2F7", price: "#111113",
    tagBg: () => "#F2C94C", tagText: "#111113",
    footBg: "#111113", footText: "#FFFFFF", footMuted: "rgba(255,255,255,0.68)", accent: "#F2C94C", plainBg: "#111113", layout: "priceTop",
  },
  magazine: {
    bg: "#FFFFFF", ink: "#111111", muted: "#707070", rule: "#111111", tile: null, price: "#111111",
    tagBg: () => "#111111", tagText: "#FFFFFF",
    footBg: "#111111", footText: "#FFFFFF", footMuted: "rgba(255,255,255,0.68)", accent: "#C8102E", plainBg: "#1C1C1E", layout: "titleTop",
  },
  marine: {
    bg: "#0E2A47", ink: "#FFFFFF", muted: "rgba(255,255,255,0.7)", rule: "rgba(255,255,255,0.18)", tile: "rgba(255,255,255,0.08)", price: "#7CC7F2",
    tagBg: () => "#7CC7F2", tagText: "#0E2A47",
    footBg: "#081A2E", footText: "#FFFFFF", footMuted: "rgba(255,255,255,0.65)", accent: "#7CC7F2", plainBg: "#12365C",
  },
  palm: {
    bg: "#EAF0E6", ink: "#1E3B2C", muted: "#5E7565", rule: "#CBD8C3", tile: "#DCE6D4", price: "#2F6B47",
    tagBg: () => "#2F6B47", tagText: "#FFFFFF",
    footBg: "#1E3B2C", footText: "#EAF0E6", footMuted: "rgba(234,240,230,0.72)", accent: "#B8963E", plainBg: "#2F6B47",
  },
  rose: {
    bg: "#F8ECE8", ink: "#4A1F1A", muted: "#8C5E56", rule: "#E6CFC8", tile: "#F0DCD5", price: "#B4473A",
    tagBg: () => "#B4473A", tagText: "#FFFFFF",
    footBg: "#4A1F1A", footText: "#F8ECE8", footMuted: "rgba(248,236,232,0.72)", accent: "#E0907F", plainBg: "#B4473A",
  },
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

export const paletteOf = (t: unknown, brand?: string): Palette => {
  const id = cardThemeOf(t);
  return id === "brand" && isHexColor(brand) ? brandPalette(brand) : PALETTES[id];
};

/** CSS variables for the on-page «brand» card (ListingCard.tsx reads them). */
export function brandVars(brand?: string): Record<string, string> {
  const p = paletteOf("brand", brand);
  return { "--k-bg": p.bg, "--k-ink": p.ink, "--k-muted": p.muted, "--k-rule": p.rule, "--k-tile": p.tile ?? "transparent", "--k-tag": p.tagBg("sale"), "--k-tag-ink": p.tagText, "--k-plain": p.plainBg, "--k-accent": p.accent };
}

/** The main colour of a logo (data URL): the average of its strongly coloured pixels, or null for a black/white/grey logo. */
export async function logoColor(src: string): Promise<string | null> {
  const img = await loadLogo(src);
  if (!img) return null;
  const n = 48, c = document.createElement("canvas");
  c.width = n; c.height = n;
  const g = c.getContext("2d")!;
  g.drawImage(img, 0, 0, n, n);
  const d = g.getImageData(0, 0, n, n).data;
  let r = 0, gg = 0, b = 0, k = 0;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 200) continue;
    const mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]);
    if (mx - mn < 40 || mx < 40) continue; // grey, white or black
    r += d[i]; gg += d[i + 1]; b += d[i + 2]; k++;
  }
  return k < 20 ? null : hex([r / k, gg / k, b / k]);
}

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
