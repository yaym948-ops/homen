import { useEffect, useState } from "react";
import { dealLabel, type ListingMediaKind } from "../../../functions/src/core/broker";
import type { InvestFigures } from "../../../functions/src/core/invest";
import { licenceNumber } from "../../../functions/src/core/booking";
import { cardFigures } from "../../../functions/src/core/cardfigures";
import { CARD, coverBox, drawLogo, loadLogo } from "./cardDraw";

/**
 * The share pictures of a listing, drawn in the browser (nothing is uploaded), in the one listing design:
 * the photo across the top, then the title, place, price and a row of figures split by warm stone hairlines,
 * and the office on a dark band at the foot.
 *  - "post": 1080×1350 (4:5), sent with the link so WhatsApp, X and Instagram show the property itself.
 *  - "story": 1080×1920 (9:16) for Instagram / Snapchat stories; the text keeps clear of the top
 *    ~250px and bottom ~280px that the apps cover, leaving room for a link sticker.
 */

export type ShareFormat = "post" | "story";
/** Height of the dark office band at the foot of a story (picture and video). */
export const STORY_BAND = 420;
const LAYOUT: Record<ShareFormat, { H: number; PH: number; tagY: number; FY: number }> = {
  post: { H: 1350, PH: 720, tagY: 64, FY: 1350 - 112 },
  // The office band starts 420 px from the bottom, so its name and licence stay above the ~250 px that the
  // story's reply bar covers (Instagram, WhatsApp, Snapchat).
  story: { H: 1920, PH: 870, tagY: 250, FY: 1920 - STORY_BAND },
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
  /** Office logo (data URL), drawn beside the name on the office band. */
  companyLogo?: string;
  media?: ListingMediaKind;
  /** Investor figures of a sale: they lead the figures row. */
  invest?: InvestFigures;
  /** The ad licence (ترخيص الإعلان), drawn as a badge on the office band. */
  adLicense?: string;
}

const W = 1080;
const P = 64;

const loadImage = (src: string) => new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = src; });
/** IBM Plex Sans Arabic, as on the site: bold (700) for headings and figures, regular (400) for the rest. `display` is kept for callers. */
export const font = (w: number, s: number, _display = false) => `${w >= 600 ? 700 : 400} ${s}px "IBM Plex Sans Arabic", system-ui, sans-serif`;
/** Waits for both weights of the brand face, its Arabic and its Latin files, so a canvas never draws in a fallback font. */
export const loadFonts = () =>
  Promise.all(['700 40px "IBM Plex Sans Arabic"', '400 32px "IBM Plex Sans Arabic"'].flatMap((f) => ["ع", "N1"].map((t) => Promise.resolve(document.fonts?.load(f, t)).catch(() => null))));
const num = (n: number) => n.toLocaleString("en-US");
export const titleOf = (l: ShareCardData) => `${l.category} في حي ${l.district}`;
export const priceOf = (l: ShareCardData) => (l.price > 0 ? `${num(Math.round(l.price / 100))} ريال` : "السعر عند التواصل");
export const placeOf = (l: ShareCardData) => [l.zone ? `${l.zone} ${l.city}` : l.city, l.grade && `فئة ${l.grade}`].filter(Boolean).join("  ·  ");

/**
 * The ad-licence badge: a shield and «مرخّص · 7200123456» in a pill, on the dark band. It says the ad is
 * licensed and gives the number; it does not say verified (nothing here checks the number with the Authority).
 * `edge` is the pill's left edge (align "left") or right edge (align "right"); returns its width, 0 when no number.
 */
export function drawLicence(ctx: CanvasRenderingContext2D, raw: string | undefined, edge: number, cy: number, fs: number, align: "left" | "right" = "left"): number {
  const n = licenceNumber(raw);
  if (!n) return 0;
  ctx.save();
  ctx.direction = "rtl"; ctx.textAlign = "right"; ctx.textBaseline = "middle";
  const text = `مرخّص · ${n}`;
  ctx.font = font(600, fs);
  const tw = ctx.measureText(text).width;
  const pad = fs * 0.75, icon = fs * 1.05, gap = fs * 0.45, h = fs * 2;
  const w = pad + tw + gap + icon + pad;
  const x = align === "left" ? edge : edge - w, y = cy - h / 2;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, h / 2);
  ctx.fillStyle = "rgba(255,255,255,0.08)"; ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = CARD.panelMuted; ctx.globalAlpha = 0.55; ctx.stroke(); ctx.globalAlpha = 1;
  // Shield with a tick, at the start (right) of the pill.
  const sx = x + w - pad - icon, sy = cy - icon / 2, k = icon;
  ctx.beginPath();
  ctx.moveTo(sx + k / 2, sy); ctx.lineTo(sx + k, sy + k * 0.18); ctx.lineTo(sx + k, sy + k * 0.5);
  ctx.quadraticCurveTo(sx + k, sy + k * 0.86, sx + k / 2, sy + k); ctx.quadraticCurveTo(sx, sy + k * 0.86, sx, sy + k * 0.5);
  ctx.lineTo(sx, sy + k * 0.18); ctx.closePath();
  ctx.fillStyle = CARD.panelText; ctx.fill();
  ctx.beginPath(); ctx.moveTo(sx + k * 0.3, sy + k * 0.53); ctx.lineTo(sx + k * 0.45, sy + k * 0.68); ctx.lineTo(sx + k * 0.72, sy + k * 0.38);
  ctx.lineWidth = k * 0.12; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.strokeStyle = CARD.panel; ctx.stroke();
  ctx.fillStyle = CARD.panelText; ctx.fillText(text, sx - gap, cy + fs * 0.06);
  ctx.restore();
  return w;
}

/** The photo, or a dark panel with the property type when there is none. */
export function drawPhoto(ctx: CanvasRenderingContext2D, img: CanvasImageSource & { width: number; height: number } | null, b: { x: number; y: number; w: number; h: number }, l: ShareCardData, zoom = 1, dx = 0) {
  if (img) return coverBox(ctx, img, b, 0, zoom, dx);
  ctx.fillStyle = CARD.panel; ctx.fillRect(b.x, b.y, b.w, b.h);
  ctx.fillStyle = CARD.gold; ctx.fillRect(b.x, b.y + b.h - 10, b.w, 10);
  ctx.save();
  ctx.direction = "rtl"; ctx.textAlign = "right"; ctx.fillStyle = "#FFFFFF";
  ctx.font = font(700, 150, true); ctx.fillText(l.category, b.x + b.w - P, b.y + b.h - 150, b.w - 2 * P);
  ctx.font = font(500, 44); ctx.fillStyle = "rgba(255,255,255,0.7)"; ctx.fillText(`حي ${l.district}`, b.x + b.w - P, b.y + b.h - 64, b.w - 2 * P);
  ctx.restore();
}

/** The deal in a white pill with a warm stone edge (top right), and the 360° / animated note in a dark one (top left). */
export function drawTags(ctx: CanvasRenderingContext2D, l: ShareCardData, y: number, fs = 36) {
  ctx.save();
  ctx.direction = "rtl"; ctx.textAlign = "right"; ctx.textBaseline = "middle";
  const h = fs * 1.9;
  const tag = dealLabel(l.deal);
  ctx.font = font(700, fs);
  const tw = ctx.measureText(tag).width + fs * 1.5;
  ctx.beginPath(); ctx.roundRect(W - P - tw, y, tw, h, h / 2);
  ctx.fillStyle = "#FFFFFF"; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = CARD.gold; ctx.stroke();
  ctx.fillStyle = CARD.ink; ctx.fillText(tag, W - P - fs * 0.75, y + h / 2 + 2);
  if (l.media) {
    const m = l.media === "spin" ? "جولة ⁦360°⁩ في الرابط" : "صورة متحركة في الرابط";
    ctx.font = font(600, fs * 0.84);
    const mw = ctx.measureText(m).width + fs * 1.4;
    ctx.beginPath(); ctx.roundRect(P, y, mw, h, h / 2);
    ctx.fillStyle = "rgba(20,22,25,0.72)"; ctx.fill();
    ctx.fillStyle = "#FFFFFF"; ctx.fillText(m, P + mw - fs * 0.7, y + h / 2 + 2);
  }
  ctx.restore();
}

/**
 * Title, place, price and the figures row, from `top` down; returns where it ended.
 * The row is split by warm stone hairlines (as on the listing page), the return in the identity green.
 */
export function drawBody(ctx: CanvasRenderingContext2D, l: ShareCardData, top: number, big = false): number {
  ctx.save();
  ctx.direction = "rtl"; ctx.textAlign = "right"; ctx.textBaseline = "alphabetic";
  let y = top + (big ? 110 : 92);
  ctx.fillStyle = CARD.ink; ctx.font = font(700, big ? 74 : 66, true); ctx.fillText(titleOf(l), W - P, y, W - 2 * P);
  y += big ? 58 : 54; ctx.font = font(500, big ? 36 : 32); ctx.fillStyle = CARD.muted; ctx.fillText(placeOf(l), W - P, y, W - 2 * P);
  y += 34; ctx.fillStyle = CARD.rule; ctx.fillRect(P, y, W - 2 * P, 2);
  y += big ? 58 : 54; ctx.font = font(500, big ? 30 : 28); ctx.fillStyle = CARD.muted; ctx.fillText(l.deal === "rent" ? "الإيجار السنوي" : "السعر", W - P, y);
  y += big ? 90 : 82; ctx.font = font(700, big ? 92 : 84, true); ctx.fillStyle = CARD.ink; ctx.fillText(priceOf(l), W - P, y, W - 2 * P);
  // The figures, first on the right; a hairline above the row and between its cells.
  const figs = cardFigures(l);
  y += 40;
  const rowH = 118, col = (W - 2 * P) / figs.length;
  ctx.fillStyle = CARD.rule; ctx.fillRect(P, y, W - 2 * P, 2);
  figs.forEach((f, i) => {
    const right = W - P - col * i;
    if (i) { ctx.fillStyle = CARD.rule; ctx.fillRect(right - 1, y + 22, 2, rowH - 30); }
    const x = right - (i ? 26 : 0);
    ctx.fillStyle = CARD.muted; ctx.font = font(500, 24); ctx.fillText(f.label, x, y + 52, col - 34);
    ctx.fillStyle = f.accent ? CARD.accent : CARD.ink; ctx.font = font(700, f.accent ? 46 : 40, !!f.accent); ctx.fillText(f.value, x, y + 102, col - 34);
  });
  ctx.restore();
  return y + rowH;
}

/** The office band: logo, name and the licence badge on the dark panel, a green line on top. */
export function drawBand(ctx: CanvasRenderingContext2D, l: ShareCardData, logo: HTMLImageElement | null, FY: number, H: number, big: boolean) {
  ctx.save();
  ctx.direction = "rtl"; ctx.textAlign = "right"; ctx.textBaseline = "alphabetic";
  ctx.fillStyle = CARD.panel; ctx.fillRect(0, FY, W, H - FY);
  ctx.fillStyle = CARD.gold; ctx.fillRect(0, FY, W, 6);
  const ls = big ? 112 : 64, ly = big ? FY + 44 : FY + 24, cy = ly + ls / 2;
  const lw = drawLicence(ctx, l.adLicense, P, cy, big ? 30 : 24);
  const lx = logo ? ls + (big ? 28 : 20) : 0;
  if (logo) drawLogo(ctx, logo, W - P - ls, ly, ls);
  ctx.fillStyle = CARD.panelText; ctx.font = font(700, big ? 44 : 36);
  ctx.textBaseline = "middle";
  ctx.fillText(l.companyName || "", W - P - lx, cy + 2, W - 2 * P - lx - (lw ? lw + 24 : 0));
  ctx.restore();
}

export async function drawShareCard(l: ShareCardData, photo: string | null, url: string, format: ShareFormat = "post"): Promise<Blob> {
  const { H, PH, tagY, FY } = LAYOUT[format];
  const story = format === "story";
  await loadFonts();
  const img = photo ? await loadImage(photo).catch(() => null) : null;
  const logo = await loadLogo(l.companyLogo);
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = CARD.bg;
  ctx.fillRect(0, 0, W, H);
  drawPhoto(ctx, img, { x: 0, y: 0, w: W, h: PH }, l);
  drawTags(ctx, l, tagY, story ? 38 : 36);
  drawBody(ctx, l, PH, story);
  if (story) {
    // What the link sticker holds, just above the band.
    ctx.direction = "rtl"; ctx.textAlign = "right"; ctx.font = font(600, 30); ctx.fillStyle = CARD.muted;
    ctx.fillText(l.media ? "الصور والجولة والتواصل في الرابط ↓" : "الصور والتفاصيل والتواصل في الرابط ↓", W - P, FY - 46, W - 2 * P);
  }
  drawBand(ctx, l, logo, FY, H, story);
  void url;
  return new Promise<Blob>((ok, bad) => c.toBlob((b) => (b ? ok(b) : bad(new Error("تعذّر تجهيز الصورة"))), "image/jpeg", 0.9));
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
export function useShareImage(data: ShareCardData | null, photo: string | null | undefined, url: string, format: ShareFormat = "post"): Blob | null {
  const [blob, setBlob] = useState<Blob | null>(null);
  const key = data ? JSON.stringify(data) : "";
  useEffect(() => {
    if (!data || photo === undefined) return;
    let stop = false;
    drawShareCard(data, photo, url, format).then((b) => { if (!stop) setBlob(b); }).catch(() => null);
    return () => { stop = true; };
  }, [key, photo, url, format]); // eslint-disable-line react-hooks/exhaustive-deps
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
