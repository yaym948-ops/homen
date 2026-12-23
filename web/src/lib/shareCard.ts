import { useEffect, useState } from "react";
import { dealLabel, type CardTheme, type ListingMediaKind } from "../../../functions/src/core/broker";
import { investSpecs, type InvestFigures } from "../../../functions/src/core/invest";
import { licenceNumber } from "../../../functions/src/core/booking";
import { collageBoxes, drawWindowFrame, drawWindowGlyph, drawWindowSill, windowHeadroom, windowPath, cornerMarks, coverBox, dimLine, drawGrid, drawLogo, drawTile, loadLogo, paletteOf, tintBox, type Palette } from "./cardThemes";

/**
 * The share pictures of a listing card, drawn in the browser (nothing is uploaded):
 *  - "post": 1080×1350 (4:5), sent with the link so WhatsApp, X and Instagram show the property itself.
 *  - "story": 1080×1920 (9:16) for Instagram / Snapchat stories; the text keeps clear of the top
 *    ~250px and bottom ~280px that the apps cover, leaving room for a link sticker.
 */

export type ShareFormat = "post" | "story";
const LAYOUT: Record<ShareFormat, { H: number; PH: number; tagY: number; FY: number }> = {
  post: { H: 1350, PH: 720, tagY: 64, FY: 1350 - 104 },
  story: { H: 1920, PH: 1010, tagY: 250, FY: 1640 },
};

export interface ShareCardData {
  deal: "sale" | "rent";
  category: string;
  city: string;
  district: string;
  zone?: string;
  grade?: string;
  price: number;
  areaSqm?: number;
  rooms?: number;
  baths?: number;
  companyName: string;
  /** Office logo (data URL), drawn beside the name in the footer. */
  companyLogo?: string;
  media?: ListingMediaKind;
  cardTheme?: CardTheme;
  /** Office colour for the «brand» template. */
  brandColor?: string;
  /** Investor figures of a sale, drawn by the «investor» template in place of the specs. */
  invest?: InvestFigures;
  /** The ad licence (ترخيص الإعلان), drawn as a badge in the footer. */
  adLicense?: string;
}

/**
 * The ad-licence badge: a shield and «مرخّص · 7200123456» in a pill, in the footer's own ink. It says the ad is
 * licensed and gives the number; it does not say verified (nothing here checks the number with the Authority).
 * `edge` is the pill's left edge (align "left") or right edge (align "right"); returns its width, 0 when no number.
 */
export function drawLicence(ctx: CanvasRenderingContext2D, pal: Palette, raw: string | undefined, edge: number, cy: number, fs: number, align: "left" | "right" = "left"): number {
  const num = licenceNumber(raw);
  if (!num) return 0;
  ctx.save();
  ctx.direction = "rtl"; ctx.textAlign = "right"; ctx.textBaseline = "middle";
  const text = `مرخّص · ${num}`;
  ctx.font = font(600, fs);
  const tw = ctx.measureText(text).width;
  const pad = fs * 0.75, icon = fs * 1.05, gap = fs * 0.45, h = fs * 2;
  const w = pad + tw + gap + icon + pad;
  const x = align === "left" ? edge : edge - w, y = cy - h / 2;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, h / 2);
  ctx.fillStyle = "rgba(255,255,255,0.08)"; ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = pal.footMuted; ctx.globalAlpha = 0.55; ctx.stroke(); ctx.globalAlpha = 1;
  // Shield with a tick, at the start (right) of the pill.
  const sx = x + w - pad - icon, sy = cy - icon / 2, k = icon;
  ctx.beginPath();
  ctx.moveTo(sx + k / 2, sy); ctx.lineTo(sx + k, sy + k * 0.18); ctx.lineTo(sx + k, sy + k * 0.5);
  ctx.quadraticCurveTo(sx + k, sy + k * 0.86, sx + k / 2, sy + k); ctx.quadraticCurveTo(sx, sy + k * 0.86, sx, sy + k * 0.5);
  ctx.lineTo(sx, sy + k * 0.18); ctx.closePath();
  ctx.fillStyle = pal.footText; ctx.fill();
  ctx.beginPath(); ctx.moveTo(sx + k * 0.3, sy + k * 0.53); ctx.lineTo(sx + k * 0.45, sy + k * 0.68); ctx.lineTo(sx + k * 0.72, sy + k * 0.38);
  ctx.lineWidth = k * 0.12; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.strokeStyle = pal.footBg; ctx.stroke();
  ctx.fillStyle = pal.footText; ctx.fillText(text, sx - gap, cy + fs * 0.06);
  ctx.restore();
  return w;
}

/** The «investor» template's figures (return, occupancy, income), or none: it then draws the specs like «classic». */
export const investTiles = (l: ShareCardData, layout?: string): [string, string][] =>
  layout === "investor" && l.deal === "sale" ? investSpecs(l.price, l.invest) : [];

const W = 1080;
const P = 64;

const loadImage = (src: string) => new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = src; });
const font = (w: number, s: number, display = false) => `${w} ${s}px ${display ? '"Masmak", ' : ""}"Alexandria", system-ui, sans-serif`;
const num = (n: number) => n.toLocaleString("en-US");

/** Up to three specs for the drawn pictures: value, label. */
export function shareSpecs(l: ShareCardData): [string, string][] {
  const specs: [string, string][] = [];
  if (l.areaSqm) specs.push([`${num(l.areaSqm)} م²`, "المساحة"]);
  if (l.rooms) specs.push([String(l.rooms), "غرف"]);
  if (l.baths) specs.push([String(l.baths), "دورات مياه"]);
  if (specs.length < 3 && l.zone) specs.push([l.zone, "الجهة"]);
  if (specs.length < 3) specs.push([l.category, "النوع"]);
  return specs.slice(0, 3);
}

const priceOf = (l: ShareCardData) => (l.price > 0 ? `${num(Math.round(l.price / 100))} ريال` : "السعر عند التواصل");
const placeOf = (l: ShareCardData) => [l.zone ? `${l.zone} ${l.city}` : l.city, l.grade && `فئة ${l.grade}`].filter(Boolean).join("  ·  ");

/** The photo, or the plain panel with the property type when there is none, inside the current clip. */
function photoOrPlain(ctx: CanvasRenderingContext2D, img: HTMLImageElement | null, b: { x: number; y: number; w: number; h: number }, l: ShareCardData, pal: Palette) {
  if (img) return coverBox(ctx, img, b);
  ctx.fillStyle = pal.plainBg; ctx.fillRect(b.x, b.y, b.w, b.h);
  ctx.direction = "rtl"; ctx.textAlign = "center"; ctx.fillStyle = "rgba(255,255,255,0.92)";
  ctx.font = font(700, Math.min(150, b.w / 4), true); ctx.fillText(l.category, b.x + b.w / 2, b.y + b.h * 0.62, b.w - 2 * P);
  ctx.textAlign = "right";
}

/** A pill with the deal, its right edge at x (or centred on x). */
function dealPill(ctx: CanvasRenderingContext2D, l: ShareCardData, pal: Palette, x: number, y: number, centre = false) {
  const tag = dealLabel(l.deal);
  ctx.font = font(700, 36); ctx.direction = "rtl"; ctx.textAlign = "right";
  const tw = ctx.measureText(tag).width + 56;
  const left = centre ? x - tw / 2 : x - tw;
  ctx.fillStyle = pal.tagBg(l.deal);
  ctx.beginPath(); if (typeof ctx.roundRect === "function") ctx.roundRect(left, y, tw, 66, 33); else ctx.rect(left, y, tw, 66); ctx.fill();
  ctx.fillStyle = pal.tagText; ctx.fillText(tag, left + tw - 28, y + 46);
}

/** Footer band: the office (with its logo) only — the picture shows the listing, not the platform or its link
 *  (the link travels with the picture as text); on a story, what the link sticker holds just above it. */
function drawFooter(ctx: CanvasRenderingContext2D, l: ShareCardData, pal: Palette, logo: HTMLImageElement | null, url: string, FY: number, H: number, story: boolean) {
  ctx.direction = "rtl"; ctx.textAlign = "right";
  ctx.fillStyle = pal.footBg; ctx.fillRect(0, FY, W, H - FY);
  ctx.fillStyle = pal.accent; ctx.fillRect(0, FY, W, 6);
  void url;
  if (story) {
    ctx.font = font(600, 30); ctx.fillStyle = pal.layout === "poster" ? "#FFFFFF" : pal.ink;
    ctx.fillText(l.media ? "الصور والجولة والتواصل في الرابط ↓" : "الصور والتفاصيل والتواصل في الرابط ↓", W - P, FY - 46, W - 2 * P);
    const lw = drawLicence(ctx, pal, l.adLicense, P, FY + 100, 30);
    const lx = logo ? 112 + 28 : 0;
    if (logo) drawLogo(ctx, logo, W - P - 112, FY + 44, 112);
    ctx.fillStyle = pal.footText; ctx.font = font(700, 44);
    ctx.fillText(l.companyName || "", W - P - lx, FY + 106, W - 2 * P - lx - (lw ? lw + 28 : 0));
  } else {
    const lw = drawLicence(ctx, pal, l.adLicense, P, FY + 56, 24);
    const lx = logo ? 64 + 20 : 0;
    if (logo) drawLogo(ctx, logo, W - P - 64, FY + 24, 64);
    ctx.fillStyle = pal.footText; ctx.font = font(700, 36);
    ctx.fillText(l.companyName || "", W - P - lx, FY + 66, W - 2 * P - lx - (lw ? lw + 24 : 0));
  }
}

/** «Najdi» and «Hijazi»: the photo seen through a heritage window, everything centred under it, specs as large figures. */
function drawArch(ctx: CanvasRenderingContext2D, l: ShareCardData, pal: Palette, img: HTMLImageElement | null, story: boolean, FY: number) {
  // Leave room above the opening for the window's crown or vents (the post has no spare height, so the photo gives it).
  const extra = story ? 0 : windowHeadroom(pal) - 36;
  const top = story ? 320 : 70 + extra, ah = story ? 760 : 690 - extra, aw = 740, ax = (W - aw) / 2;
  drawWindowFrame(ctx, pal, ax, top, aw, ah);
  ctx.save(); windowPath(ctx, pal.window, ax, top, aw, ah); ctx.clip();
  photoOrPlain(ctx, img, { x: ax, y: top, w: aw, h: ah }, l, pal);
  ctx.restore();
  drawWindowSill(ctx, pal, ax, top, aw, ah);
  dealPill(ctx, l, pal, W / 2, top + ah - 33, true);
  ctx.direction = "rtl"; ctx.textAlign = "center";
  let y = top + ah + 110;
  ctx.fillStyle = pal.ink; ctx.font = font(700, 66, true);
  ctx.fillText(`${l.category} في حي ${l.district}`, W / 2, y, W - 2 * P);
  y += 60; ctx.font = font(500, 32); ctx.fillStyle = pal.muted; ctx.fillText(placeOf(l), W / 2, y, W - 2 * P);
  // The window's small mark between two rules.
  y += 34; drawWindowGlyph(ctx, pal, W / 2, y);
  y += 96; ctx.fillStyle = pal.price; ctx.font = font(700, 84, true); ctx.fillText(priceOf(l), W / 2, y, W - 2 * P);
  // Specs as figures, divided by thin rules.
  const specs = shareSpecs(l), col = (W - 2 * P) / specs.length;
  y += 92;
  specs.forEach(([v, label], i) => {
    const cx = W - P - col * (i + 0.5);
    ctx.fillStyle = pal.ink; ctx.font = font(700, 52, true); ctx.fillText(v, cx, y, col - 24);
    ctx.fillStyle = pal.muted; ctx.font = font(500, 24); ctx.fillText(label, cx, y + 40, col - 24);
    if (i) { ctx.fillStyle = pal.rule; ctx.fillRect(W - P - col * i - 1, y - 50, 2, 96); }
  });
  ctx.textAlign = "right";
  void FY;
}

/** «Poster»: the photo tinted in the office colour; a huge price riding over its lower edge. */
function drawPoster(ctx: CanvasRenderingContext2D, l: ShareCardData, pal: Palette, img: HTMLImageElement | null, story: boolean) {
  const ph = story ? 1150 : 820;
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, ph); ctx.clip();
  photoOrPlain(ctx, img, { x: 0, y: 0, w: W, h: ph }, l, pal);
  if (img) tintBox(ctx, 0, 0, W, ph, pal.tint ?? pal.plainBg);
  const g = ctx.createLinearGradient(0, ph * 0.5, 0, ph);
  g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, pal.bg);
  ctx.fillStyle = g; ctx.fillRect(0, ph * 0.5, W, ph * 0.5);
  ctx.restore();
  dealPill(ctx, l, pal, W - P, story ? 250 : 64);
  ctx.direction = "rtl"; ctx.textAlign = "right";
  // The price: the figure huge, «ريال» small beside it.
  let y = ph + 60;
  ctx.font = font(600, 30); ctx.fillStyle = pal.accent;
  ctx.fillText(l.deal === "rent" ? "الإيجار السنوي" : "السعر", W - P, y - 165);
  if (l.price > 0) {
    const n = num(Math.round(l.price / 100));
    let size = 190; ctx.font = font(700, size, true);
    while (size > 90 && ctx.measureText(n).width > W - 2 * P - 130) { size -= 8; ctx.font = font(700, size, true); }
    const nw = ctx.measureText(n).width;
    ctx.fillStyle = "#FFFFFF"; ctx.fillText(n, W - P, y);
    ctx.font = font(600, 46); ctx.fillStyle = pal.accent; ctx.fillText("ريال", W - P - nw - 20, y);
  } else { ctx.font = font(700, 110, true); ctx.fillStyle = "#FFFFFF"; ctx.fillText("عند التواصل", W - P, y, W - 2 * P); }
  y += 90; ctx.fillStyle = "#FFFFFF"; ctx.font = font(700, 56, true);
  ctx.fillText(`${l.category} في حي ${l.district}`, W - P, y, W - 2 * P);
  y += 56; ctx.font = font(500, 32); ctx.fillStyle = pal.muted; ctx.fillText(placeOf(l), W - P, y, W - 2 * P);
  y += 70; ctx.fillStyle = pal.accent; ctx.fillRect(W - P - 8, y - 34, 8, 44);
  ctx.font = font(700, 40); ctx.fillStyle = "#FFFFFF";
  ctx.fillText(shareSpecs(l).map(([v, k]) => (/^\d/.test(v) && k !== "المساحة" ? `${v} ${k}` : v)).join("   ·   "), W - P - 28, y, W - 2 * P - 28);
}

/** «Blueprint»: drawing paper, the photo as a framed plate, the area and rooms as measuring lines. */
function drawBlueprint(ctx: CanvasRenderingContext2D, l: ShareCardData, pal: Palette, img: HTMLImageElement | null, story: boolean, H: number) {
  drawGrid(ctx, 0, 0, W, H);
  const y0 = story ? 250 : 0;
  ctx.direction = "rtl"; ctx.textAlign = "right";
  ctx.font = font(700, 30); ctx.fillStyle = pal.accent;
  ctx.fillText(`${dealLabel(l.deal)}  ·  ${l.category}`, W - P, y0 + 56);
  ctx.direction = "ltr"; ctx.textAlign = "left"; ctx.font = font(500, 26); ctx.fillStyle = pal.muted;
  ctx.fillText(`PLAN · ${l.district}`.slice(0, 40), P, y0 + 56);
  const box = { x: P + 40, y: y0 + 90, w: W - 2 * P - 80, h: story ? 660 : 530 };
  ctx.fillStyle = "#FFFFFF"; ctx.fillRect(box.x - 8, box.y - 8, box.w + 16, box.h + 16);
  ctx.save(); ctx.beginPath(); ctx.rect(box.x, box.y, box.w, box.h); ctx.clip();
  photoOrPlain(ctx, img, box, l, pal);
  ctx.restore();
  cornerMarks(ctx, box.x - 8, box.y - 8, box.w + 16, box.h + 16, pal.accent);
  if (l.areaSqm) dimLine(ctx, box.x - 8, box.x + box.w + 8, box.y + box.h + 50, `المساحة ${num(l.areaSqm)} م²`, "#FFFFFF", pal.bg, 30);
  if (l.rooms) dimLine(ctx, box.y - 8, box.y + box.h + 8, box.x - 34, `${l.rooms} غرف`, "#FFFFFF", pal.bg, 24, 1, true);
  ctx.direction = "rtl"; ctx.textAlign = "right";
  let y = box.y + box.h + 150;
  ctx.fillStyle = pal.ink; ctx.font = font(700, 64, true); ctx.fillText(`${l.category} في حي ${l.district}`, W - P, y, W - 2 * P);
  y += 58; ctx.font = font(500, 32); ctx.fillStyle = pal.muted; ctx.fillText(placeOf(l), W - P, y, W - 2 * P);
  // The price in a dashed box, the specs in dashed cells beside it.
  y += 40;
  const pw = (W - 2 * P) * 0.5, bh = 128;
  ctx.setLineDash([10, 8]); ctx.strokeStyle = pal.rule; ctx.lineWidth = 2;
  ctx.strokeRect(W - P - pw, y, pw, bh);
  ctx.font = font(500, 24); ctx.fillStyle = pal.accent; ctx.fillText(l.deal === "rent" ? "الإيجار السنوي" : "السعر", W - P - 22, y + 38);
  ctx.font = font(700, 58, true); ctx.fillStyle = "#FFFFFF"; ctx.fillText(priceOf(l), W - P - 22, y + 104, pw - 44);
  const specs = shareSpecs(l).slice(0, 2), sw = (W - 2 * P - pw - 16 - 16 * (specs.length - 1)) / specs.length;
  ctx.textAlign = "center";
  specs.forEach(([v, label], i) => {
    const x = W - P - pw - 16 - (i + 1) * sw - i * 16;
    ctx.strokeRect(x, y, sw, bh);
    ctx.font = font(700, 40); ctx.fillStyle = "#FFFFFF"; ctx.fillText(v, x + sw / 2, y + 64, sw - 20);
    ctx.font = font(500, 22); ctx.fillStyle = pal.muted; ctx.fillText(label, x + sw / 2, y + 100, sw - 20);
  });
  ctx.setLineDash([]); ctx.textAlign = "right";
}

export async function drawShareCard(l: ShareCardData, photo: string | null, url: string, format: ShareFormat = "post", more: string[] = []): Promise<Blob> {
  const { H, PH, tagY, FY } = LAYOUT[format];
  const story = format === "story";
  await Promise.all(['700 84px "Masmak"', '700 40px "Alexandria"', '500 32px "Alexandria"'].map((f) => document.fonts?.load(f).catch(() => null)));
  const img = photo ? await loadImage(photo).catch(() => null) : null;
  const logo = await loadLogo(l.companyLogo);
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d")!;
  const pal = paletteOf(l.cardTheme, l.brandColor);
  ctx.fillStyle = pal.bg;
  ctx.fillRect(0, 0, W, H);
  const done = () => new Promise<Blob>((ok, bad) => c.toBlob((b) => (b ? ok(b) : bad(new Error("تعذّر تجهيز الصورة"))), "image/jpeg", 0.9));
  if (pal.layout === "arch" || pal.layout === "poster" || pal.layout === "blueprint") {
    if (pal.layout === "arch") drawArch(ctx, l, pal, img, story, FY);
    else if (pal.layout === "poster") drawPoster(ctx, l, pal, img, story);
    else drawBlueprint(ctx, l, pal, img, story, H);
    drawFooter(ctx, l, pal, logo, url, FY, H, story);
    return done();
  }
  const extra = pal.layout === "collage" && img ? (await Promise.all(more.slice(0, 2).map((m) => loadImage(m).catch(() => null)))).filter((x): x is HTMLImageElement => !!x) : [];

  // Where things go, by the template's arrangement.
  const y0 = story ? 250 : 0; // the top of a story is covered by the app's bar
  const band = pal.layout === "priceTop" ? y0 + 220 : pal.layout === "titleTop" ? y0 + 230 : 0;
  const bodyTop = pal.layout === "priceTop" ? PH + 130 : pal.layout === "titleTop" ? PH + 90 : PH;
  const box = pal.layout === "inset" ? { x: 40, y: 40, w: W - 80, h: PH - 40, r: 40 }
    : pal.layout === "titleTop" ? { x: P, y: band, w: W - 2 * P, h: bodyTop - band - 24, r: 0 }
    : { x: 0, y: band, w: W, h: (pal.full ? H : bodyTop) - band, r: 0 };
  const tagTop = band ? band + 40 : pal.layout === "inset" ? tagY + 16 : tagY;

  // Photo (cover-cropped), or a plain panel with the property type. «Full photo» fills the picture
  // and fades to near black under the text.
  ctx.save();
  ctx.beginPath();
  if (box.r && typeof ctx.roundRect === "function") ctx.roundRect(box.x, box.y, box.w, box.h, box.r); else ctx.rect(box.x, box.y, box.w, box.h);
  ctx.clip();
  if (img && extra.length === 2) {
    // «Collage»: the cover large on the right, two more photos stacked on the left.
    ctx.restore(); ctx.save();
    collageBoxes(24, 24, W - 48, bodyTop - 36, 12).forEach((b, i) => coverBox(ctx, i ? extra[i - 1] : img, b, 26));
  } else if (img) {
    const k = Math.max(box.w / img.width, box.h / img.height);
    ctx.drawImage(img, box.x + (box.w - img.width * k) / 2, box.y + (box.h - img.height * k) / 2, img.width * k, img.height * k);
  } else {
    ctx.fillStyle = pal.plainBg; ctx.fillRect(box.x, box.y, box.w, box.h);
    ctx.fillStyle = pal.accent; ctx.fillRect(box.x, box.y, box.w, 10);
    ctx.direction = "rtl"; ctx.textAlign = "right"; ctx.fillStyle = "#fff";
    // «Full photo» stretches the panel under the text, so its words stay in the top part.
    const bx = box.x + box.w - P, by = pal.full ? PH * 0.62 : box.y + box.h;
    ctx.font = font(700, 150, true); ctx.fillText(l.category, bx, by - 150, box.w - 2 * P);
    ctx.font = font(500, 44); ctx.fillStyle = "rgba(255,255,255,0.7)"; ctx.fillText(`حي ${l.district}`, bx, by - 52, box.w - 2 * P);
  }
  ctx.restore();
  if (pal.full) {
    const g = ctx.createLinearGradient(0, PH * 0.55, 0, PH + 120);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(1, "rgba(0,0,0,0.88)");
    ctx.fillStyle = g; ctx.fillRect(0, PH * 0.55, W, PH * 0.45 + 120);
    ctx.fillStyle = "rgba(0,0,0,0.88)"; ctx.fillRect(0, PH + 120, W, H - PH - 120);
  }
  ctx.direction = "rtl";
  ctx.textAlign = "right";
  ctx.textBaseline = "alphabetic";
  const priceText = l.price > 0 ? `${num(Math.round(l.price / 100))} ريال` : "السعر عند التواصل";
  const placeText = [l.zone ? `${l.zone} ${l.city}` : l.city, l.grade && `فئة ${l.grade}`].filter(Boolean).join("  ·  ");

  // «Price first»: a dark band with the price above the photo.
  if (pal.layout === "priceTop") {
    ctx.fillStyle = pal.plainBg; ctx.fillRect(0, 0, W, band);
    ctx.fillStyle = pal.accent; ctx.fillRect(W - P - 120, band - 34, 120, 8);
    ctx.font = font(500, 30); ctx.fillStyle = "rgba(255,255,255,0.62)";
    ctx.fillText(l.deal === "rent" ? "الإيجار السنوي" : "السعر", W - P, y0 + 70);
    ctx.font = font(700, 104, true); ctx.fillStyle = "#FFFFFF";
    ctx.fillText(priceText, W - P, y0 + 168, W - 2 * P);
  }
  // «Magazine»: deal and type over a large title, above the photo.
  if (pal.layout === "titleTop") {
    ctx.font = font(700, 32); ctx.fillStyle = pal.accent;
    const kicker = dealLabel(l.deal);
    ctx.fillText(kicker, W - P, y0 + 76);
    const kw = ctx.measureText(kicker).width;
    ctx.fillStyle = pal.muted; ctx.font = font(500, 32);
    ctx.fillText(`  ·  ${l.category}`, W - P - kw, y0 + 76);
    ctx.fillStyle = pal.ink; ctx.font = font(700, 84, true);
    ctx.fillText(`${l.category} في حي ${l.district}`, W - P, y0 + 176, W - 2 * P);
    ctx.fillStyle = pal.rule; ctx.fillRect(P, band - 6, W - 2 * P, 4);
  }

  // Deal tag, top right; the 360° / animated note, top left. (The magazine shows the deal in its heading.)
  const tag = dealLabel(l.deal);
  ctx.font = font(700, 38);
  const tw = ctx.measureText(tag).width + 48;
  const tagX = pal.layout === "inset" ? W - P - 16 : W - P;
  if (pal.layout !== "titleTop") {
    ctx.fillStyle = pal.tagBg(l.deal);
    ctx.fillRect(tagX - tw, tagTop, tw, 70);
    ctx.fillStyle = pal.tagText; ctx.fillText(tag, tagX - 24, tagTop + 49);
  }
  if (l.media) {
    const m = l.media === "spin" ? "جولة ⁦360°⁩ في الرابط" : "صورة متحركة في الرابط";
    ctx.font = font(600, 30);
    const mw = ctx.measureText(m).width + 40;
    const mx = pal.layout === "inset" ? P + 16 : pal.layout === "titleTop" ? P + 24 : P;
    const my = pal.layout === "titleTop" ? band + 24 : tagTop + 5;
    ctx.fillStyle = "rgba(10,10,11,0.72)"; ctx.fillRect(mx, my, mw, 60);
    ctx.fillStyle = "#fff"; ctx.fillText(m, mx + mw - 20, my + 41);
  }

  // Title, place, price (each arrangement leaves out what it already showed above the photo).
  let y = bodyTop;
  if (pal.layout === "titleTop") {
    y += 64; ctx.font = font(500, 34); ctx.fillStyle = pal.muted;
    ctx.fillText(placeText, W - P, y, W - 2 * P);
  } else {
    y += 98;
    ctx.fillStyle = pal.ink; ctx.font = font(700, 70, true);
    ctx.fillText(`${l.category} في حي ${l.district}`, W - P, y, W - 2 * P);
    y += 54; ctx.font = font(500, 34); ctx.fillStyle = pal.muted;
    ctx.fillText(placeText, W - P, y, W - 2 * P);
  }
  y += 34; ctx.fillStyle = pal.rule; ctx.fillRect(P, y, W - 2 * P, 2);
  if (pal.layout !== "priceTop") {
    y += 52; ctx.font = font(500, 28); ctx.fillStyle = pal.muted;
    ctx.fillText(l.deal === "rent" ? "الإيجار السنوي" : "السعر", W - P, y);
    y += 84; ctx.font = font(700, 88, true); ctx.fillStyle = pal.price;
    ctx.fillText(priceText, W - P, y, W - 2 * P);
  }

  // Up to three spec tiles in a row under the price, first on the right; «investor» shows its figures larger, the return in green.
  const inv = investTiles(l, pal.layout);
  const tiles = inv.length ? inv : shareSpecs(l);
  const gap = 16, tile = (W - 2 * P - gap * 2) / 3, ty = y + 40;
  tiles.forEach(([v, label], i) => {
    const x = W - P - (i + 1) * tile - i * gap;
    drawTile(ctx, pal, x, ty, tile, 120);
    ctx.textAlign = "center"; ctx.fillStyle = inv.length && i === 0 ? pal.accent : pal.ink; ctx.font = inv.length ? font(700, 50, true) : font(700, 42);
    ctx.fillText(v, x + tile / 2, ty + 62, tile - 24);
    ctx.font = font(500, 24); ctx.fillStyle = pal.muted; ctx.fillText(label, x + tile / 2, ty + 98, tile - 24);
  });
  ctx.textAlign = "right";

  drawFooter(ctx, l, pal, logo, url, FY, H, story);
  return done();
}

/** Shares the picture (or video) with the link where the device can; else saves the picture and copies the link. */
export async function shareWithImage(blob: Blob, url: string, title: string, name = "listing-card.jpg"): Promise<"shared" | "saved" | "cancelled"> {
  const file = new File([blob], name, { type: blob.type || "image/jpeg" });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], text: `${title}\n${url}` }); return "shared"; }
    catch (e) { if ((e as Error).name === "AbortError") return "cancelled"; }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  await navigator.clipboard?.writeText(url).catch(() => null);
  return "saved";
}

/** The share picture, drawn once the data and photo are known (photo undefined = still loading). */
export function useShareImage(data: ShareCardData | null, photo: string | null | undefined, url: string, format: ShareFormat = "post", more: string[] = []): Blob | null {
  const [blob, setBlob] = useState<Blob | null>(null);
  const key = data ? JSON.stringify(data) : "";
  const moreKey = more.map((m) => m.length + m.slice(-24)).join("|");
  useEffect(() => {
    if (!data || photo === undefined) return;
    let stop = false;
    drawShareCard(data, photo, url, format, more).then((b) => { if (!stop) setBlob(b); }).catch(() => null);
    return () => { stop = true; };
  }, [key, photo, url, format, moreKey]); // eslint-disable-line react-hooks/exhaustive-deps
  return blob;
}

/** Whether this device can attach a picture when sharing (phones, mostly). */
export const canShareImage = () => {
  try { return !!navigator.canShare?.({ files: [new File([new Blob(["x"], { type: "image/jpeg" })], "x.jpg", { type: "image/jpeg" })] }); } catch { return false; }
};

/** Whether this device can attach a file of this type when sharing. */
export const canShareType = (type: string) => {
  try { return !!navigator.canShare?.({ files: [new File([new Blob(["x"], { type })], "x", { type })] }); } catch { return false; }
};
