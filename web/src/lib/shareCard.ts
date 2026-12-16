import { useEffect, useState } from "react";
import { dealLabel, type ListingMediaKind } from "../../../functions/src/core/broker";

/**
 * The share picture of a listing card: a 1080×1350 (4:5) image drawn in the browser, sent with the
 * link so WhatsApp, X and Instagram show the property itself instead of a bare link. Nothing is uploaded.
 */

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
  media?: ListingMediaKind;
}

const W = 1080;
const H = 1350;
const P = 64;
const INK = "#0A0A0B";
const PAPER = "#F2F1EE";
const MUTED = "#6B6B70";
const RULE = "#D9D8D3";

const loadImage = (src: string) => new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = src; });
const font = (w: number, s: number, display = false) => `${w} ${s}px ${display ? '"Masmak", ' : ""}"Alexandria", system-ui, sans-serif`;
const num = (n: number) => n.toLocaleString("en-US");

export async function drawShareCard(l: ShareCardData, photo: string | null, url: string): Promise<Blob> {
  await Promise.all(['700 84px "Masmak"', '700 40px "Alexandria"', '500 32px "Alexandria"'].map((f) => document.fonts?.load(f).catch(() => null)));
  const img = photo ? await loadImage(photo).catch(() => null) : null;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, W, H);

  // Photo (cover-cropped), or a plain ink panel with the property type.
  const PH = 720;
  if (img) {
    const k = Math.max(W / img.width, PH / img.height);
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, W, PH); ctx.clip();
    ctx.drawImage(img, (W - img.width * k) / 2, (PH - img.height * k) / 2, img.width * k, img.height * k);
    ctx.restore();
  } else {
    ctx.fillStyle = INK; ctx.fillRect(0, 0, W, PH);
    ctx.fillStyle = "#19B3AE"; ctx.fillRect(0, 0, W, 10);
    ctx.direction = "rtl"; ctx.textAlign = "right"; ctx.fillStyle = "#fff";
    ctx.font = font(700, 150, true); ctx.fillText(l.category, W - P, PH - 120, W - 2 * P);
    ctx.font = font(500, 44); ctx.fillStyle = "rgba(255,255,255,0.7)"; ctx.fillText(`حي ${l.district}`, W - P, PH - 50, W - 2 * P);
  }
  ctx.direction = "rtl";
  ctx.textAlign = "right";
  ctx.textBaseline = "alphabetic";

  // Deal tag, top right; the 360° / animated note, top left.
  const tag = dealLabel(l.deal);
  ctx.font = font(700, 38);
  const tw = ctx.measureText(tag).width + 48;
  ctx.fillStyle = l.deal === "sale" ? INK : "#1F8A52";
  ctx.fillRect(W - P - tw, P, tw, 70);
  ctx.fillStyle = "#fff"; ctx.fillText(tag, W - P - 24, P + 49);
  if (l.media) {
    const m = l.media === "spin" ? "جولة ⁦360°⁩ في الرابط" : "صورة متحركة في الرابط";
    ctx.font = font(600, 30);
    const mw = ctx.measureText(m).width + 40;
    ctx.fillStyle = "rgba(10,10,11,0.72)"; ctx.fillRect(P, P, mw, 60);
    ctx.fillStyle = "#fff"; ctx.fillText(m, P + mw - 20, P + 41);
  }

  // Title, place, price.
  let y = PH + 98;
  ctx.fillStyle = INK; ctx.font = font(700, 70, true);
  ctx.fillText(`${l.category} في حي ${l.district}`, W - P, y, W - 2 * P);
  y += 54; ctx.font = font(500, 34); ctx.fillStyle = MUTED;
  ctx.fillText([l.zone ? `${l.zone} ${l.city}` : l.city, l.grade && `فئة ${l.grade}`].filter(Boolean).join("  ·  "), W - P, y, W - 2 * P);
  y += 34; ctx.fillStyle = RULE; ctx.fillRect(P, y, W - 2 * P, 2);
  y += 52; ctx.font = font(500, 28); ctx.fillStyle = MUTED;
  ctx.fillText(l.deal === "rent" ? "الإيجار السنوي" : "السعر", W - P, y);
  y += 84; ctx.font = font(700, 88, true); ctx.fillStyle = INK;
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
    ctx.strokeStyle = RULE; ctx.lineWidth = 2; ctx.strokeRect(x, ty, tile, 120);
    ctx.textAlign = "center"; ctx.fillStyle = INK; ctx.font = font(700, 42);
    ctx.fillText(v, x + tile / 2, ty + 62, tile - 24);
    ctx.font = font(500, 24); ctx.fillStyle = MUTED; ctx.fillText(label, x + tile / 2, ty + 98, tile - 24);
  });
  ctx.textAlign = "right";

  // Footer: the office, and where to see the card.
  const FY = H - 104;
  ctx.fillStyle = INK; ctx.fillRect(0, FY, W, 104);
  ctx.fillStyle = "#19B3AE"; ctx.fillRect(0, FY, W, 6);
  ctx.fillStyle = "#fff"; ctx.font = font(700, 36);
  ctx.fillText(l.companyName || "homeN", W - P, FY + 66, (W - 2 * P) * 0.5);
  ctx.direction = "ltr"; ctx.textAlign = "left"; ctx.font = font(500, 26); ctx.fillStyle = "rgba(255,255,255,0.72)";
  ctx.fillText(url.replace(/^https?:\/\//, ""), P, FY + 64, (W - 2 * P) * 0.46);

  return new Promise((ok, bad) => c.toBlob((b) => (b ? ok(b) : bad(new Error("تعذّر تجهيز الصورة"))), "image/jpeg", 0.9));
}

/** Shares the picture with the link where the device can; else saves the picture and copies the link. */
export async function shareWithImage(blob: Blob, url: string, title: string): Promise<"shared" | "saved" | "cancelled"> {
  const file = new File([blob], "homen-card.jpg", { type: "image/jpeg" });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], text: `${title}\n${url}` }); return "shared"; }
    catch (e) { if ((e as Error).name === "AbortError") return "cancelled"; }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "homen-card.jpg";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  await navigator.clipboard?.writeText(url).catch(() => null);
  return "saved";
}

/** The share picture, drawn once the data and photo are known (photo undefined = still loading). */
export function useShareImage(data: ShareCardData | null, photo: string | null | undefined, url: string): Blob | null {
  const [blob, setBlob] = useState<Blob | null>(null);
  const key = data ? JSON.stringify(data) : "";
  useEffect(() => {
    if (!data || photo === undefined) return;
    let stop = false;
    drawShareCard(data, photo, url).then((b) => { if (!stop) setBlob(b); }).catch(() => null);
    return () => { stop = true; };
  }, [key, photo, url]); // eslint-disable-line react-hooks/exhaustive-deps
  return blob;
}

/** Whether this device can attach a picture when sharing (phones, mostly). */
export const canShareImage = () => {
  try { return !!navigator.canShare?.({ files: [new File([new Blob(["x"], { type: "image/jpeg" })], "x.jpg", { type: "image/jpeg" })] }); } catch { return false; }
};
