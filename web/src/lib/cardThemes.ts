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
  /** Arrangement: "inset" = photo inside a rounded frame; "priceTop" = a dark band with the price above the photo;
   *  "titleTop" = a magazine-style title above the photo. Missing = photo on top, then title and price. */
  layout?: "inset" | "priceTop" | "titleTop" | "arch" | "poster" | "collage" | "blueprint";
  /** «Poster»: the colour the photo is tinted with (the office colour). */
  tint?: string;
  /** The window the photo is seen through in the "arch" layout: "najdi" = a mud-wall opening with a stepped
   *  parapet top and triangular vents (الطاقات); "roshan" = a Hijazi wooden bay window with latticed shutters and a
   *  carved crown. Missing = a round-topped arch. */
  window?: "najdi" | "roshan";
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
    footBg: "#1D1D1F", footText: "#FFFFFF", footMuted: "rgba(255,255,255,0.68)", accent: "#30A46C", plainBg: "#2C2C2E", layout: "inset",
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
    footBg: "#0A0A0B", footText: "#fff", footMuted: "rgba(255,255,255,0.72)", accent: "#30A46C", plainBg: "#0A0A0B",
  },
  night: {
    bg: "#0B0B0C", ink: "#FFFFFF", muted: "rgba(255,255,255,0.6)", rule: "rgba(255,255,255,0.16)", tile: "rgba(255,255,255,0.07)", price: "#E9C873",
    tagBg: () => "#E9C873", tagText: "#1D1405",
    footBg: "#000000", footText: "#FFFFFF", footMuted: "rgba(255,255,255,0.6)", accent: "#E9C873", plainBg: "#141416",
  },
  // Mud plaster and palm-wood: the photo seen through a Najdi wall opening.
  najdi: {
    bg: "#EAD9BC", ink: "#3A2414", muted: "#86664A", rule: "#D5BC93", tile: null, price: "#8A4B22",
    tagBg: () => "#3A2414", tagText: "#EAD9BC",
    footBg: "#5A3820", footText: "#F3E7D2", footMuted: "rgba(243,231,210,0.72)", accent: "#8A4B22", plainBg: "#A0703F",
    layout: "arch", window: "najdi",
  },
  // Coral-stone white and a roshan painted in the old Jeddah green.
  hijazi: {
    bg: "#F2EEE6", ink: "#22201B", muted: "#6F6A60", rule: "#DDD5C6", tile: null, price: "#245246",
    tagBg: () => "#245246", tagText: "#F2EEE6",
    footBg: "#1D3B33", footText: "#F2EEE6", footMuted: "rgba(242,238,230,0.72)", accent: "#2F6B5C", plainBg: "#2F6B5C",
    layout: "arch", window: "roshan",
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

/** How far above the opening each window's frame reaches (vents, crown or halo), so callers leave room for it. */
export const WINDOW_HEADROOM = { najdi: 76, roshan: 46, arch: 36 } as const;
export const windowHeadroom = (pal: Palette) => WINDOW_HEADROOM[pal.window ?? "arch"];

/** How tall each step of the Najdi window's parapet is, as a share of the window's width. */
const NAJDI_STEP = 0.045;

/** The window opening the photo is clipped to (see Palette.window). */
export function windowPath(ctx: CanvasRenderingContext2D, kind: Palette["window"], x: number, y: number, w: number, h: number) {
  if (kind === "najdi") {
    // A flat top in three steps rising to a central block, like the parapet over a Najdi doorway.
    const s = w * NAJDI_STEP, xs = [0.2, 0.28, 0.36];
    ctx.beginPath();
    ctx.moveTo(x, y + h); ctx.lineTo(x, y + 3 * s);
    xs.forEach((f, i) => { ctx.lineTo(x + w * f, y + (3 - i) * s); ctx.lineTo(x + w * f, y + (2 - i) * s); });
    [...xs].reverse().forEach((f, i) => { ctx.lineTo(x + w * (1 - f), y + i * s); ctx.lineTo(x + w * (1 - f), y + (i + 1) * s); });
    ctx.lineTo(x + w, y + 3 * s); ctx.lineTo(x + w, y + h); ctx.closePath();
  } else if (kind === "roshan") {
    ctx.beginPath(); ctx.rect(x, y, w, h);
  } else archPath(ctx, x, y, w, h);
}

/** Diagonal lattice (the mashrabiya of a roshan's shutters) inside a box. */
function lattice(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, wood: string, slat: string) {
  ctx.save();
  ctx.fillStyle = wood; ctx.fillRect(x, y, w, h);
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.strokeStyle = slat; ctx.lineWidth = 3;
  const g = 18;
  ctx.beginPath();
  for (let k = -h; k < w + h; k += g) { ctx.moveTo(x + k, y); ctx.lineTo(x + k + h, y + h); ctx.moveTo(x + k + h, y); ctx.lineTo(x + k, y + h); }
  ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = wood; ctx.lineWidth = 6; ctx.strokeRect(x + 3, y + 3, w - 6, h - 6);
}

/**
 * Everything drawn around the window before the photo goes in: the arch's halo and frame; the Najdi wall's plaster
 * frame with a row of triangular vents above it; or the roshan's latticed shutters, wooden frame and carved crown.
 */
export function drawWindowFrame(ctx: CanvasRenderingContext2D, pal: Palette, x: number, y: number, w: number, h: number) {
  const kind = pal.window;
  ctx.save();
  if (kind === "najdi") {
    windowPath(ctx, kind, x - 34, y - 34, w + 68, h + 34); ctx.fillStyle = pal.rule; ctx.fill();
    windowPath(ctx, kind, x - 12, y - 12, w + 24, h + 12); ctx.fillStyle = pal.accent; ctx.fill();
    // The vents (الطاقات): small triangles cut into the wall above the window's top step.
    const n = 5, gap = 34, tw = 20, th = 24, vy = y - WINDOW_HEADROOM.najdi + 4;
    ctx.fillStyle = pal.ink;
    for (let i = 0; i < n; i++) {
      const cx = x + w / 2 + (i - (n - 1) / 2) * gap;
      ctx.beginPath(); ctx.moveTo(cx - tw / 2, vy + th); ctx.lineTo(cx, vy); ctx.lineTo(cx + tw / 2, vy + th); ctx.closePath(); ctx.fill();
    }
  } else if (kind === "roshan") {
    const f = 16, sw = Math.round(w * 0.11), wood = pal.accent, dark = pal.footBg, slat = mixColor(pal.accent, "#FFFFFF", 0.55);
    const crown = 30, top = y - f - crown;
    // Latticed shutters either side, then the frame around the opening.
    lattice(ctx, x - f - sw, y + 40, sw, h - 40, wood, slat);
    lattice(ctx, x + w + f, y + 40, sw, h - 40, wood, slat);
    ctx.fillStyle = wood; ctx.fillRect(x - f, y - f, w + 2 * f, h + f);
    // The crown: a cornice with a row of carved scallops hanging under it.
    ctx.fillStyle = dark; ctx.fillRect(x - f - sw - 12, top, w + 2 * (f + sw + 12), crown);
    for (let cx = x - f - sw; cx <= x + w + f + sw; cx += 28) { ctx.beginPath(); ctx.arc(cx + 14, top + crown, 10, 0, Math.PI); ctx.fill(); }
    ctx.fillStyle = mixColor(dark, "#FFFFFF", 0.25); ctx.fillRect(x - f - sw - 12, top, w + 2 * (f + sw + 12), 6);
  } else {
    ctx.fillStyle = pal.rule; archPath(ctx, x - 36, y - 36, w + 72, h + 36); ctx.fill();
    ctx.fillStyle = pal.accent; archPath(ctx, x - 14, y - 14, w + 28, h + 14); ctx.fill();
  }
  ctx.restore();
}

/** The roshan's sill, drawn over the photo's lower edge (other windows have none). */
export function drawWindowSill(ctx: CanvasRenderingContext2D, pal: Palette, x: number, y: number, w: number, h: number) {
  if (pal.window !== "roshan") return;
  const sw = Math.round(w * 0.11) + 16 + 12;
  ctx.fillStyle = pal.footBg; ctx.fillRect(x - sw, y + h - 4, w + 2 * sw, 18);
}

/** The small mark between the title and the price: a diamond, three vents (Najdi) or three scallops (roshan). */
export function drawWindowGlyph(ctx: CanvasRenderingContext2D, pal: Palette, cx: number, y: number) {
  ctx.save();
  ctx.fillStyle = pal.accent;
  ctx.fillRect(cx - 150, y, 110, 2); ctx.fillRect(cx + 40, y, 110, 2);
  if (pal.window === "najdi") {
    for (const dx of [-22, 0, 22]) { ctx.beginPath(); ctx.moveTo(cx + dx - 8, y + 9); ctx.lineTo(cx + dx, y - 9); ctx.lineTo(cx + dx + 8, y + 9); ctx.closePath(); ctx.fill(); }
  } else if (pal.window === "roshan") {
    for (const dx of [-22, 0, 22]) { ctx.beginPath(); ctx.arc(cx + dx, y - 4, 9, 0, Math.PI); ctx.fill(); }
  } else {
    ctx.beginPath(); ctx.moveTo(cx, y - 12); ctx.lineTo(cx + 12, y + 1); ctx.lineTo(cx, y + 14); ctx.lineTo(cx - 12, y + 1); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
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
