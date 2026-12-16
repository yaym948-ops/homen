import { useEffect, useState } from "react";
import { dealLabel, type CardTheme, type ListingMediaKind } from "../../../functions/src/core/broker";
import { drawLogo, drawSadu, drawTile, loadLogo, paletteOf } from "./cardThemes";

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
}

const W = 1080;
const P = 64;

const loadImage = (src: string) => new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = src; });
const font = (w: number, s: number, display = false) => `${w} ${s}px ${display ? '"Masmak", ' : ""}"Alexandria", system-ui, sans-serif`;
const num = (n: number) => n.toLocaleString("en-US");

export async function drawShareCard(l: ShareCardData, photo: string | null, url: string, format: ShareFormat = "post"): Promise<Blob> {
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

  // Photo (cover-cropped), or a plain panel with the property type. «Full photo» fills the picture
  // and fades to near black under the text.
  const photoH = pal.full ? H : PH;
  if (img) {
    const k = Math.max(W / img.width, photoH / img.height);
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, W, photoH); ctx.clip();
    ctx.drawImage(img, (W - img.width * k) / 2, (photoH - img.height * k) / 2, img.width * k, img.height * k);
    ctx.restore();
  } else {
    ctx.fillStyle = pal.plainBg; ctx.fillRect(0, 0, W, photoH);
    ctx.fillStyle = pal.accent; ctx.fillRect(0, 0, W, 10);
    ctx.direction = "rtl"; ctx.textAlign = "right"; ctx.fillStyle = "#fff";
    ctx.font = font(700, 150, true); ctx.fillText(l.category, W - P, PH - 120, W - 2 * P);
    ctx.font = font(500, 44); ctx.fillStyle = "rgba(255,255,255,0.7)"; ctx.fillText(`حي ${l.district}`, W - P, PH - 50, W - 2 * P);
  }
  if (pal.full) {
    const g = ctx.createLinearGradient(0, PH * 0.55, 0, PH + 120);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(1, "rgba(0,0,0,0.88)");
    ctx.fillStyle = g; ctx.fillRect(0, PH * 0.55, W, PH * 0.45 + 120);
    ctx.fillStyle = "rgba(0,0,0,0.88)"; ctx.fillRect(0, PH + 120, W, H - PH - 120);
  }
  if (pal.sadu) drawSadu(ctx, PH, W, 26, pal.plainBg, pal.accent);
  ctx.direction = "rtl";
  ctx.textAlign = "right";
  ctx.textBaseline = "alphabetic";

  // Deal tag, top right; the 360° / animated note, top left.
  const tag = dealLabel(l.deal);
  ctx.font = font(700, 38);
  const tw = ctx.measureText(tag).width + 48;
  ctx.fillStyle = pal.tagBg(l.deal);
  ctx.fillRect(W - P - tw, tagY, tw, 70);
  ctx.fillStyle = pal.tagText; ctx.fillText(tag, W - P - 24, tagY + 49);
  if (l.media) {
    const m = l.media === "spin" ? "جولة ⁦360°⁩ في الرابط" : "صورة متحركة في الرابط";
    ctx.font = font(600, 30);
    const mw = ctx.measureText(m).width + 40;
    ctx.fillStyle = "rgba(10,10,11,0.72)"; ctx.fillRect(P, tagY + 5, mw, 60);
    ctx.fillStyle = "#fff"; ctx.fillText(m, P + mw - 20, tagY + 46);
  }

  // Title, place, price.
  let y = PH + 98;
  ctx.fillStyle = pal.ink; ctx.font = font(700, 70, true);
  ctx.fillText(`${l.category} في حي ${l.district}`, W - P, y, W - 2 * P);
  y += 54; ctx.font = font(500, 34); ctx.fillStyle = pal.muted;
  ctx.fillText([l.zone ? `${l.zone} ${l.city}` : l.city, l.grade && `فئة ${l.grade}`].filter(Boolean).join("  ·  "), W - P, y, W - 2 * P);
  y += 34; ctx.fillStyle = pal.rule; ctx.fillRect(P, y, W - 2 * P, 2);
  y += 52; ctx.font = font(500, 28); ctx.fillStyle = pal.muted;
  ctx.fillText(l.deal === "rent" ? "الإيجار السنوي" : "السعر", W - P, y);
  y += 84; ctx.font = font(700, 88, true); ctx.fillStyle = pal.price;
  ctx.fillText(l.price > 0 ? `${num(Math.round(l.price / 100))} ريال` : "السعر عند التواصل", W - P, y, W - 2 * P);

  // Up to three spec tiles in a row under the price, first on the right.
  const specs: [string, string][] = [];
  if (l.areaSqm) specs.push([`${num(l.areaSqm)} م²`, "المساحة"]);
  if (l.rooms) specs.push([String(l.rooms), "غرف"]);
  if (l.baths) specs.push([String(l.baths), "دورات مياه"]);
  if (specs.length < 3 && l.zone) specs.push([l.zone, "الجهة"]);
  if (specs.length < 3) specs.push([l.category, "النوع"]);
  const tiles = specs.slice(0, 3);
  const gap = 16, tile = (W - 2 * P - gap * 2) / 3, ty = y + 40;
  tiles.forEach(([v, label], i) => {
    const x = W - P - (i + 1) * tile - i * gap;
    drawTile(ctx, pal, x, ty, tile, 120);
    ctx.textAlign = "center"; ctx.fillStyle = pal.ink; ctx.font = font(700, 42);
    ctx.fillText(v, x + tile / 2, ty + 62, tile - 24);
    ctx.font = font(500, 24); ctx.fillStyle = pal.muted; ctx.fillText(label, x + tile / 2, ty + 98, tile - 24);
  });
  ctx.textAlign = "right";

  // Footer: the office, and where to see the card.
  ctx.fillStyle = pal.footBg; ctx.fillRect(0, FY, W, H - FY);
  if (pal.sadu) drawSadu(ctx, FY, W, 20, pal.footBg, pal.accent);
  else { ctx.fillStyle = pal.accent; ctx.fillRect(0, FY, W, 6); }
  const link = url.replace(/^https?:\/\//, "");
  if (story) {
    // Under the tiles: what the link holds. In the footer band: office, then the link, above the reply bar.
    ctx.font = font(600, 30); ctx.fillStyle = pal.ink;
    ctx.fillText(l.media ? "الصور والجولة والتواصل في الرابط ↓" : "الصور والتفاصيل والتواصل في الرابط ↓", W - P, FY - 46, W - 2 * P);
    const lx = logo ? 112 + 28 : 0;
    if (logo) drawLogo(ctx, logo, W - P - 112, FY + 44, 112);
    ctx.fillStyle = pal.footText; ctx.font = font(700, 44);
    ctx.fillText(l.companyName || "homeN", W - P - lx, FY + 86, W - 2 * P - lx);
    ctx.font = font(500, 28); ctx.fillStyle = pal.footMuted;
    ctx.fillText(link, W - P - lx, FY + 136, W - 2 * P - lx);
  } else {
    const lx = logo ? 64 + 20 : 0;
    if (logo) drawLogo(ctx, logo, W - P - 64, FY + 24, 64);
    ctx.fillStyle = pal.footText; ctx.font = font(700, 36);
    ctx.fillText(l.companyName || "homeN", W - P - lx, FY + 66, (W - 2 * P) * 0.5 - lx);
    ctx.direction = "ltr"; ctx.textAlign = "left"; ctx.font = font(500, 26); ctx.fillStyle = pal.footMuted;
    ctx.fillText(link, P, FY + 64, (W - 2 * P) * 0.46);
  }

  return new Promise((ok, bad) => c.toBlob((b) => (b ? ok(b) : bad(new Error("تعذّر تجهيز الصورة"))), "image/jpeg", 0.9));
}

/** Shares the picture (or video) with the link where the device can; else saves the picture and copies the link. */
export async function shareWithImage(blob: Blob, url: string, title: string, name = "homen-card.jpg"): Promise<"shared" | "saved" | "cancelled"> {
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
