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
  /** A heritage band across the top of the text panel and the footer (see drawMotif):
   *  "roshan" = Hijazi wooden lattice; "najdi" = mud-wall crenellations and triangular vents;
   *  "qatt" = Asiri painted stripes and triangles (القط العسيري); "sadu" = Bedouin Sadu weave. */
  motif?: "roshan" | "najdi" | "qatt" | "sadu";
  /** Arrangement: "inset" = photo inside a rounded frame; "priceTop" = a dark band with the price above the photo;
   *  "titleTop" = a magazine-style title above the photo. Missing = photo on top, then title and price. */
  layout?: "inset" | "priceTop" | "titleTop" | "arch" | "poster" | "collage" | "blueprint";
  /** «Poster»: the colour the photo is tinted with (the office colour). */
  tint?: string;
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

/** «Poster»: the photo tinted in the office colour, on a deep shade of it, with white type. */
function posterPalette(c: string): Palette {
  const deep = mixColor(c, "#000000", 0.62);
  return {
    bg: deep, ink: "#FFFFFF", muted: "rgba(255,255,255,0.7)", rule: "rgba(255,255,255,0.2)", tile: "rgba(255,255,255,0.1)", price: "#FFFFFF",
    tagBg: () => "#FFFFFF", tagText: deep,
    footBg: mixColor(c, "#000000", 0.8), footText: "#FFFFFF", footMuted: "rgba(255,255,255,0.65)",
    accent: luminance(c) > 0.42 ? c : mixColor(c, "#FFFFFF", 0.55), plainBg: c, layout: "poster", tint: c,
  };
}

const PALETTES: Record<CardTheme, Palette> = {
  arch: {
    bg: "#EFE4D2", ink: "#3A2A1C", muted: "#8A7560", rule: "#DCCDB5", tile: null, price: "#9C4A2A",
    tagBg: () => "#3A2A1C", tagText: "#EFE4D2",
    footBg: "#3A2A1C", footText: "#EFE4D2", footMuted: "rgba(239,228,210,0.72)", accent: "#C98B4E", plainBg: "#9C4A2A", layout: "arch",
  },
  poster: posterPalette(DEFAULT_BRAND_COLOR),
  collage: {
    bg: "#FAF8F3", ink: "#141414", muted: "#75716A", rule: "#E6E1D6", tile: "#F0ECE3", price: "#141414",
    tagBg: () => "#E4572E", tagText: "#FFFFFF",
    footBg: "#141414", footText: "#FFFFFF", footMuted: "rgba(255,255,255,0.68)", accent: "#E4572E", plainBg: "#141414", layout: "collage",
  },
  blueprint: {
    bg: "#123A6B", ink: "#FFFFFF", muted: "rgba(255,255,255,0.7)", rule: "rgba(255,255,255,0.35)", tile: null, price: "#FFFFFF",
    tagBg: () => "#FFFFFF", tagText: "#123A6B",
    footBg: "#0B2649", footText: "#FFFFFF", footMuted: "rgba(255,255,255,0.65)", accent: "#9FD3FF", plainBg: "#0E3160", layout: "blueprint",
  },
  brand: brandPalette(DEFAULT_BRAND_COLOR),
  inset: {
    bg: "#F6F3EE", ink: "#1D1D1F", muted: "#77736B", rule: "#E2DDD3", tile: "#FFFFFF", price: "#0A615F",
    tagBg: () => "#FFFFFF", tagText: "#1D1D1F",
    footBg: "#1D1D1F", footText: "#FFFFFF", footMuted: "rgba(255,255,255,0.68)", accent: "#22C55E", plainBg: "#2C2C2E", layout: "inset",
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
    footBg: "#0A0A0B", footText: "#fff", footMuted: "rgba(255,255,255,0.72)", accent: "#3DDC6B", plainBg: "#0A0A0B",
  },
  night: {
    bg: "#0B0B0C", ink: "#FFFFFF", muted: "rgba(255,255,255,0.6)", rule: "rgba(255,255,255,0.16)", tile: "rgba(255,255,255,0.07)", price: "#E9C873",
    tagBg: () => "#E9C873", tagText: "#1D1405",
    footBg: "#000000", footText: "#FFFFFF", footMuted: "rgba(255,255,255,0.6)", accent: "#E9C873", plainBg: "#141416",
  },
  najdi: {
    bg: "#EBDCC2", ink: "#3E2614", muted: "#86664A", rule: "#D6C09E", tile: "#E0CDAE", price: "#8A4B22",
    tagBg: () => "#8A4B22", tagText: "#FFFFFF",
    footBg: "#6B4426", footText: "#F6EBD8", footMuted: "rgba(246,235,216,0.75)", accent: "#F6EBD8", plainBg: "#A0703F", motif: "najdi",
  },
  hijazi: {
    bg: "#F4EFE6", ink: "#2B1D14", muted: "#7A6A5A", rule: "#E0D6C6", tile: "#EAE1D2", price: "#6B3F22",
    tagBg: () => "#2F7D6D", tagText: "#FFFFFF",
    footBg: "#3B2616", footText: "#F4EFE6", footMuted: "rgba(244,239,230,0.72)", accent: "#C49A6C", plainBg: "#6B3F22", motif: "roshan",
  },
  asiri: {
    bg: "#FFFDF7", ink: "#1A1A1A", muted: "#6B6B6B", rule: "#E8E2D5", tile: "#F4EFE3", price: "#C62828",
    tagBg: () => "#1E5AA8", tagText: "#FFFFFF",
    footBg: "#1A1A1A", footText: "#FFFFFF", footMuted: "rgba(255,255,255,0.7)", accent: "#F2B705", plainBg: "#1E5AA8", motif: "qatt",
  },
  sadu: {
    bg: "#F3E9D8", ink: "#3E2614", muted: "#8A6A4E", rule: "#D9C4A3", tile: "#E9DBC2", price: "#7A3E1D",
    tagBg: () => "#7A3E1D", tagText: "#FFFFFF",
    footBg: "#3E2614", footText: "#F3E9D8", footMuted: "rgba(243,233,216,0.72)", accent: "#C9A227", plainBg: "#7A3E1D", motif: "sadu",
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
  if (!isHexColor(brand)) return PALETTES[id];
  return id === "brand" ? brandPalette(brand) : id === "poster" ? posterPalette(brand) : PALETTES[id];
};

/** CSS variables for the on-page cards drawn in the office colour («brand», «poster»; ListingCard.tsx reads them). */
export function brandVars(brand?: string, theme: CardTheme = "brand"): Record<string, string> {
  const p = paletteOf(theme, brand);
  return { "--k-bg": p.bg, "--k-ink": p.ink, "--k-muted": p.muted, "--k-rule": p.rule, "--k-tile": p.tile ?? "transparent", "--k-tag": p.tagBg("sale"), "--k-tag-ink": p.tagText, "--k-plain": p.plainBg, "--k-accent": p.accent, "--k-tint": p.tint ?? p.plainBg };
}

/* ───────── Signature templates: shapes shared by the share pictures and the story video ───────── */

/** A window with a round top (a Najdi arch): straight sides, a half circle across the top. */
export function archPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  const r = w / 2;
  ctx.beginPath();
  ctx.moveTo(x, y + h);
  ctx.lineTo(x, y + r);
  ctx.arc(x + r, y + r, r, Math.PI, 0);
  ctx.lineTo(x + w, y + h);
  ctx.closePath();
}

/** Tints what is already drawn in the box with one colour, keeping its light and shade (a duotone look). */
export function tintBox(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string) {
  ctx.save();
  ctx.globalCompositeOperation = "color";
  ctx.fillStyle = color; ctx.fillRect(x, y, w, h);
  ctx.globalCompositeOperation = "multiply";
  ctx.fillStyle = mixColor(color, "#FFFFFF", 0.55); ctx.fillRect(x, y, w, h);
  ctx.restore();
}

/** Blueprint paper: fine lines every `step`, stronger ones every five. */
export function drawGrid(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, step = 40, alpha = 1) {
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  for (let i = 0, gx = x; gx <= x + w; i++, gx += step) { ctx.fillStyle = `rgba(255,255,255,${(i % 5 ? 0.07 : 0.16) * alpha})`; ctx.fillRect(gx, y, i % 5 ? 1 : 2, h); }
  for (let i = 0, gy = y; gy <= y + h; i++, gy += step) { ctx.fillStyle = `rgba(255,255,255,${(i % 5 ? 0.07 : 0.16) * alpha})`; ctx.fillRect(x, gy, w, i % 5 ? 1 : 2); }
  ctx.restore();
}

/** A measuring line (as on a drawing) from x1 to x2 at y, with end ticks and arrows, and its label in a gap in the middle.
 *  `p` (0..1) draws it growing out from the middle. Vertical when `vertical` (x1..x2 are then y values, y is the x). */
export function dimLine(ctx: CanvasRenderingContext2D, x1: number, x2: number, y: number, label: string, color: string, bg: string, size = 30, p = 1, vertical = false) {
  if (p <= 0) return;
  ctx.save();
  if (vertical) { ctx.translate(y, (x1 + x2) / 2); ctx.rotate(-Math.PI / 2); const half = (x2 - x1) / 2; x1 = -half; x2 = half; y = 0; }
  const mid = (x1 + x2) / 2, half = ((x2 - x1) / 2) * p;
  const a = mid - half, b = mid + half;
  ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(a, y); ctx.lineTo(b, y); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(a, y - 16); ctx.lineTo(a, y + 16); ctx.moveTo(b, y - 16); ctx.lineTo(b, y + 16); ctx.stroke();
  const arrow = (x: number, d: number) => { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + d * 14, y - 7); ctx.lineTo(x + d * 14, y + 7); ctx.closePath(); ctx.fill(); };
  arrow(a, 1); arrow(b, -1);
  if (label && p > 0.6) {
    ctx.globalAlpha *= Math.min(1, (p - 0.6) / 0.4);
    ctx.font = `600 ${size}px "Alexandria", system-ui, sans-serif`;
    ctx.direction = "rtl"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    const tw = ctx.measureText(label).width + 28;
    ctx.fillStyle = bg; ctx.fillRect(mid - tw / 2, y - size * 0.75, tw, size * 1.5);
    ctx.fillStyle = color; ctx.fillText(label, mid, y + 1);
  }
  ctx.restore();
}

/** Registration corners around a box (blueprint). */
export function cornerMarks(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string, len = 28, gap = 12) {
  ctx.save();
  ctx.strokeStyle = color; ctx.lineWidth = 3;
  for (const [cx, cy, dx, dy] of [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]]) {
    ctx.beginPath();
    ctx.moveTo(cx - dx * gap, cy - dy * gap + dy * len); ctx.lineTo(cx - dx * gap, cy - dy * gap); ctx.lineTo(cx - dx * gap + dx * len, cy - dy * gap);
    ctx.stroke();
  }
  ctx.restore();
}

/** «Collage»: a large photo on the right and two stacked on the left, inside the box. */
export function collageBoxes(x: number, y: number, w: number, h: number, gap: number) {
  const big = Math.round((w - gap) * 0.62), small = w - gap - big, half = (h - gap) / 2;
  return [
    { x: x + small + gap, y, w: big, h },
    { x, y, w: small, h: half },
    { x, y: y + half + gap, w: small, h: half },
  ];
}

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

/** How tall each heritage band is (px at 1080 wide): under the photo, and on top of the footer. */
export const MOTIF_H: Record<NonNullable<Palette["motif"]>, { top: number; foot: number }> = {
  roshan: { top: 46, foot: 22 }, najdi: { top: 48, foot: 26 }, qatt: { top: 44, foot: 26 }, sadu: { top: 26, foot: 20 },
};

/**
 * The template's heritage band, full width. "top": y is the bottom edge of the photo and the band sits just above it,
 * over the photo (the Najdi crenellations stand on it like a wall top against the sky); "foot": the band runs down
 * from y along the top of the footer.
 */
export function drawMotif(ctx: CanvasRenderingContext2D, pal: Palette, where: "top" | "foot", edge: number, w: number) {
  const m = pal.motif;
  if (!m) return;
  const h = MOTIF_H[m][where];
  const y = where === "top" ? edge - h : edge;
  ctx.save();
  if (m === "sadu") {
    drawSadu(ctx, y, w, h, where === "top" ? pal.plainBg : pal.footBg, pal.accent);
  } else if (m === "roshan") {
    // Rails of dark wood around a diagonal lattice (المشربية); under the photo, a row of small hanging arches.
    const wood = "#5B3A21", dark = "#3B2616", light = "#C49A6C";
    ctx.fillStyle = wood; ctx.fillRect(0, y, w, h);
    ctx.beginPath(); ctx.rect(0, y, w, h); ctx.clip();
    ctx.strokeStyle = light; ctx.lineWidth = 2.5;
    const s = 16;
    ctx.beginPath();
    for (let x = -h; x < w + h; x += s) { ctx.moveTo(x, y); ctx.lineTo(x + h, y + h); ctx.moveTo(x + h, y); ctx.lineTo(x, y + h); }
    ctx.stroke();
    ctx.restore(); ctx.save();
    ctx.fillStyle = dark; ctx.fillRect(0, y, w, 6); ctx.fillRect(0, y + h - 6, w, 6);
    if (where === "top") {
      ctx.fillStyle = dark;
      for (let x = 12; x < w; x += 36) { ctx.beginPath(); ctx.arc(x + 6, y + h, 7, 0, Math.PI); ctx.fill(); }
    }
  } else if (m === "najdi") {
    if (where === "top") {
      // Stepped crenellations (الشُّرافات) in the wall colour, standing on a mud moulding at the photo's edge.
      const base = edge - 12, step = (h - 12) / 4, t = 84;
      ctx.fillStyle = pal.bg;
      ctx.beginPath(); ctx.moveTo(0, base + 1);
      for (let x = 0; x < w + t; x += t) {
        ctx.lineTo(x + 10, base + 1);
        for (let k = 1; k <= 4; k++) { ctx.lineTo(x + 10 + (k - 1) * 8, base - k * step); ctx.lineTo(x + 10 + k * 8, base - k * step); }
        for (let k = 4; k >= 1; k--) { ctx.lineTo(x + 10 + 32 + (4 - k) * 8 + 8, base - k * step); ctx.lineTo(x + 10 + 32 + (4 - k) * 8 + 8, base - (k - 1) * step); }
        ctx.lineTo(x + t, base + 1);
      }
      ctx.lineTo(w, base + 1); ctx.closePath(); ctx.fill();
      // A small triangular opening in each merlon.
      ctx.fillStyle = pal.plainBg;
      for (let x = 0; x < w + t; x += t) { const cx = x + 42; ctx.beginPath(); ctx.moveTo(cx - 7, base - step * 0.6); ctx.lineTo(cx, base - step * 2.4); ctx.lineTo(cx + 7, base - step * 0.6); ctx.closePath(); ctx.fill(); }
      ctx.fillStyle = pal.plainBg; ctx.fillRect(0, base, w, 12);
    } else {
      ctx.fillStyle = pal.footBg; ctx.fillRect(0, y, w, h);
      ctx.fillStyle = pal.accent;
      for (let x = 10; x < w; x += 30) { ctx.beginPath(); ctx.moveTo(x, y + h - 5); ctx.lineTo(x + 10, y + 5); ctx.lineTo(x + 20, y + h - 5); ctx.closePath(); ctx.fill(); }
    }
  } else if (m === "qatt") {
    // Al-Qatt Al-Asiri: bold stripes over a row of outlined triangles in red, yellow, green and blue.
    const K = "#1A1A1A", cols = ["#2E7D32", "#F2B705", "#1E5AA8", "#C62828"];
    const sh = where === "top" ? 6 : 4;
    ctx.fillStyle = K; ctx.fillRect(0, y, w, h);
    ctx.fillStyle = "#C62828"; ctx.fillRect(0, y + sh * 0.5, w, sh);
    ctx.fillStyle = "#F2B705"; ctx.fillRect(0, y + sh * 1.5 + 1, w, sh);
    const ty = y + sh * 2.5 + 3, th = h - (sh * 2.5 + 3) - 3, tw = th * 1.2;
    for (let i = 0, x = -tw / 2; x < w + tw; i++, x += tw / 2) {
      const up = i % 2 === 0;
      ctx.beginPath();
      if (up) { ctx.moveTo(x, ty + th); ctx.lineTo(x + tw / 2, ty); ctx.lineTo(x + tw, ty + th); }
      else { ctx.moveTo(x, ty); ctx.lineTo(x + tw / 2, ty + th); ctx.lineTo(x + tw, ty); }
      ctx.closePath();
      ctx.fillStyle = cols[i % cols.length]; ctx.fill();
      ctx.strokeStyle = K; ctx.lineWidth = 2; ctx.stroke();
    }
  }
  ctx.restore();
}
