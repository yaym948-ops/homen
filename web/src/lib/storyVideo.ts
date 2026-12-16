import { dealLabel } from "../../../functions/src/core/broker";
import type { MotionMedia } from "../components/Motion";
import type { ShareCardData } from "./shareCard";
import { drawLogo, drawSadu, drawTile, loadLogo, paletteOf, type Palette } from "./cardThemes";

/**
 * A short 9:16 story video of a listing card, recorded in the browser (canvas + MediaRecorder):
 * the photos with a slow zoom, the 360° turn or animated photo, the card's price and specs sliding
 * in, and an end card with the office and the link. Nothing is uploaded. Recording runs in real
 * time, so a 12-second video takes about 12 seconds; the page must stay open meanwhile.
 */

const W = 1080;
const H = 1920;
const OUT_W = 720;
const OUT_H = 1280;
const P = 64;
const PH = 1100;
const FADE = 0.4;
const INTRO = 0.8;
const END = 2.4;
const MAX_PHOTOS = 4;

const font = (w: number, s: number, display = false) => `${w} ${s}px ${display ? '"Masmak", ' : ""}"Alexandria", system-ui, sans-serif`;
const num = (n: number) => n.toLocaleString("en-US");
const ease = (x: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);
const loadImage = (src: string) => new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = src; });

type Seg =
  | { kind: "photo"; img: HTMLImageElement; dur: number; pan: number }
  | { kind: "frames"; imgs: HTMLImageElement[]; spin: boolean; dur: number }
  | { kind: "plain"; dur: number };

/** The first container type this browser can record; mp4 first, as Instagram and WhatsApp prefer it. */
export function videoType(): string | null {
  if (typeof MediaRecorder === "undefined" || typeof HTMLCanvasElement.prototype.captureStream !== "function") return null;
  for (const t of ["video/mp4;codecs=avc1.42E01E", "video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"]) {
    if (MediaRecorder.isTypeSupported(t)) return t;
  }
  return null;
}

function cover(ctx: CanvasRenderingContext2D, img: CanvasImageSource & { width: number; height: number }, w: number, h: number, zoom = 1, dx = 0) {
  const k = Math.max(w / img.width, h / img.height) * zoom;
  ctx.drawImage(img, (w - img.width * k) / 2 + dx, (h - img.height * k) / 2, img.width * k, img.height * k);
}

/** The card's lower panel (title, price, specs, office), drawn once and slid in. */
function panel(l: ShareCardData, url: string, pal: Palette, logo: HTMLImageElement | null): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = W; c.height = H - PH;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = pal.bg; ctx.fillRect(0, 0, W, c.height);
  if (pal.sadu) drawSadu(ctx, 0, W, 24, pal.plainBg, pal.accent);
  ctx.direction = "rtl"; ctx.textAlign = "right";
  let y = 100;
  ctx.fillStyle = pal.ink; ctx.font = font(700, 74, true);
  ctx.fillText(`${l.category} في حي ${l.district}`, W - P, y, W - 2 * P);
  y += 56; ctx.font = font(500, 36); ctx.fillStyle = pal.muted;
  ctx.fillText([l.zone ? `${l.zone} ${l.city}` : l.city, l.grade && `فئة ${l.grade}`].filter(Boolean).join("  ·  "), W - P, y, W - 2 * P);
  y += 36; ctx.fillStyle = pal.rule; ctx.fillRect(P, y, W - 2 * P, 2);
  y += 54; ctx.font = font(500, 30); ctx.fillStyle = pal.muted;
  ctx.fillText(l.deal === "rent" ? "الإيجار السنوي" : "السعر", W - P, y);
  y += 88; ctx.font = font(700, 92, true); ctx.fillStyle = pal.price;
  ctx.fillText(l.price > 0 ? `${num(Math.round(l.price / 100))} ريال` : "السعر عند التواصل", W - P, y, W - 2 * P);
  const specs: [string, string][] = [];
  if (l.areaSqm) specs.push([`${num(l.areaSqm)} م²`, "المساحة"]);
  if (l.rooms) specs.push([String(l.rooms), "غرف"]);
  if (l.baths) specs.push([String(l.baths), "دورات مياه"]);
  if (specs.length < 3 && l.zone) specs.push([l.zone, "الجهة"]);
  if (specs.length < 3) specs.push([l.category, "النوع"]);
  const gap = 16, tile = (W - 2 * P - gap * 2) / 3, ty = y + 40;
  specs.slice(0, 3).forEach(([v, label], i) => {
    const x = W - P - (i + 1) * tile - i * gap;
    drawTile(ctx, pal, x, ty, tile, 120);
    ctx.textAlign = "center"; ctx.fillStyle = pal.ink; ctx.font = font(700, 42);
    ctx.fillText(v, x + tile / 2, ty + 62, tile - 24);
    ctx.font = font(500, 24); ctx.fillStyle = pal.muted; ctx.fillText(label, x + tile / 2, ty + 98, tile - 24);
  });
  ctx.textAlign = "right";
  // Office band at the bottom, above where the story's reply bar sits.
  const FY = c.height - 280;
  ctx.fillStyle = pal.footBg; ctx.fillRect(0, FY, W, 280);
  if (pal.sadu) drawSadu(ctx, FY, W, 20, pal.footBg, pal.accent);
  else { ctx.fillStyle = pal.accent; ctx.fillRect(0, FY, W, 6); }
  const lx = logo ? 112 + 28 : 0;
  if (logo) drawLogo(ctx, logo, W - P - 112, FY + 44, 112);
  ctx.fillStyle = pal.footText; ctx.font = font(700, 44);
  ctx.fillText(l.companyName || "homeN", W - P - lx, FY + 86, W - 2 * P - lx);
  ctx.font = font(500, 28); ctx.fillStyle = pal.footMuted;
  ctx.fillText(url.replace(/^https?:\/\//, ""), W - P - lx, FY + 136, W - 2 * P - lx);
  return c;
}

/** The last scene: the office, and where the full card is. */
function endCard(l: ShareCardData, url: string, pal: Palette, logo: HTMLImageElement | null): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = pal.footBg; ctx.fillRect(0, 0, W, H);
  if (pal.sadu) drawSadu(ctx, 0, W, 28, pal.footBg, pal.accent);
  else { ctx.fillStyle = pal.accent; ctx.fillRect(0, 0, W, 12); }
  ctx.direction = "rtl"; ctx.textAlign = "right";
  if (logo) drawLogo(ctx, logo, W - P - 200, 470, 200);
  ctx.fillStyle = "rgba(255,255,255,0.6)"; ctx.font = font(600, 40);
  ctx.fillText(`${dealLabel(l.deal)} · ${l.category} في حي ${l.district}`, W - P, 760, W - 2 * P);
  ctx.fillStyle = "#fff"; ctx.font = font(700, 110, true);
  ctx.fillText(l.companyName || "homeN", W - P, 900, W - 2 * P);
  ctx.fillStyle = pal.accent; ctx.fillRect(W - P - 160, 950, 160, 8);
  ctx.fillStyle = "#fff"; ctx.font = font(600, 46);
  ctx.fillText(l.media === "spin" ? "تجوّل في العقار وشاهد الصور في الرابط" : "شاهد الصور والتفاصيل في الرابط", W - P, 1070, W - 2 * P);
  ctx.font = font(500, 34); ctx.fillStyle = "rgba(255,255,255,0.7)";
  ctx.fillText(url.replace(/^https?:\/\//, ""), W - P, 1140, W - 2 * P);
  ctx.font = font(500, 26); ctx.fillStyle = "rgba(255,255,255,0.4)";
  ctx.fillText("بطاقة عرض عبر homeN", W - P, H - 300);
  return c;
}

function drawSeg(ctx: CanvasRenderingContext2D, s: Seg, t: number, l: ShareCardData, pal: Palette) {
  const p = t / s.dur;
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, W, PH); ctx.clip();
  if (s.kind === "photo") cover(ctx, s.img, W, PH, 1.02 + 0.12 * p, s.pan * 40 * (p - 0.5));
  else if (s.kind === "frames") {
    const n = s.imgs.length;
    const k = Math.floor(t * (s.spin ? 12 : 10));
    const i = s.spin ? k % n : (() => { const m = k % (2 * n - 2); return m < n ? m : 2 * n - 2 - m; })();
    cover(ctx, s.imgs[i], W, PH);
  } else {
    ctx.fillStyle = pal.plainBg; ctx.fillRect(0, 0, W, PH);
    ctx.fillStyle = pal.accent; ctx.fillRect(0, 0, W, 10);
    ctx.direction = "rtl"; ctx.textAlign = "right"; ctx.fillStyle = "#fff";
    ctx.globalAlpha = ease(p * 2);
    ctx.font = font(700, 170, true); ctx.fillText(l.category, W - P, PH - 180, W - 2 * P);
    ctx.font = font(500, 50); ctx.fillStyle = "rgba(255,255,255,0.7)"; ctx.fillText(`حي ${l.district}، ${l.city}`, W - P, PH - 100, W - 2 * P);
  }
  ctx.restore();
}

export async function makeStoryVideo(
  l: ShareCardData, photos: string[], media: MotionMedia | null, url: string, onProgress: (p: number) => void,
): Promise<{ blob: Blob; ext: "mp4" | "webm" }> {
  const type = videoType();
  if (!type) throw new Error("هذا المتصفح لا يستطيع تجهيز الفيديو. جرّب كروم أو سفاري بإصدار حديث.");
  await Promise.all(['700 92px "Masmak"', '700 44px "Alexandria"', '500 30px "Alexandria"'].map((f) => document.fonts?.load(f).catch(() => null)));
  const imgs = (await Promise.all(photos.slice(0, MAX_PHOTOS).map((p) => loadImage(p).catch(() => null)))).filter((x): x is HTMLImageElement => !!x);
  const frames = media ? (await Promise.all(media.frames.map((f) => loadImage(f).catch(() => null)))).filter((x): x is HTMLImageElement => !!x) : [];

  // Cover first, then the 360° turn or animated photo, then the other photos.
  const segs: Seg[] = [];
  imgs.forEach((img, i) => {
    segs.push({ kind: "photo", img, dur: i === 0 ? 2.6 : 2.2, pan: i % 2 ? -1 : 1 });
    if (i === 0 && frames.length > 1) segs.push({ kind: "frames", imgs: frames, spin: media!.kind === "spin", dur: media!.kind === "spin" ? Math.max(2.4, frames.length / 12 * 1.5) : 2.4 });
  });
  if (!imgs.length && frames.length > 1) segs.push({ kind: "frames", imgs: frames, spin: media!.kind === "spin", dur: 3 });
  if (!segs.length) segs.push({ kind: "plain", dur: 3.4 });
  const starts: number[] = [];
  let acc = 0;
  for (const s of segs) { starts.push(acc); acc += s.dur; }
  const body = acc;
  const total = body + END;

  const pal = paletteOf(l.cardTheme, l.brandColor);
  const logo = await loadLogo(l.companyLogo);
  const pane = panel(l, url, pal, logo);
  const end = endCard(l, url, pal, logo);
  const c = document.createElement("canvas");
  c.width = OUT_W; c.height = OUT_H;
  const ctx = c.getContext("2d")!;
  ctx.setTransform(OUT_W / W, 0, 0, OUT_H / H, 0, 0);

  const tag = dealLabel(l.deal);
  const mediaNote = l.media === "spin" ? "جولة ⁦360°⁩ في الرابط" : l.media === "motion" ? "صورة متحركة في الرابط" : "";
  function frame(t: number) {
    ctx.fillStyle = pal.bg; ctx.fillRect(0, 0, W, H);
    // Photo area: current scene, cross-faded from the one before.
    let i = 0;
    while (i < segs.length - 1 && t >= starts[i + 1]) i++;
    const local = Math.min(t, body) - starts[i];
    if (i > 0 && local < FADE) {
      drawSeg(ctx, segs[i - 1], segs[i - 1].dur, l, pal);
      ctx.globalAlpha = ease(local / FADE);
      drawSeg(ctx, segs[i], local, l, pal);
      ctx.globalAlpha = 1;
    } else drawSeg(ctx, segs[i], local, l, pal);
    // Tags in the story safe area.
    const a = ease(t / INTRO);
    ctx.globalAlpha = a;
    ctx.direction = "rtl"; ctx.textAlign = "right"; ctx.font = font(700, 40);
    const tw = ctx.measureText(tag).width + 52;
    ctx.fillStyle = pal.tagBg(l.deal);
    ctx.fillRect(W - P - tw, 250, tw, 76);
    ctx.fillStyle = pal.tagText; ctx.fillText(tag, W - P - 26, 303);
    if (mediaNote) {
      ctx.font = font(600, 32);
      const mw = ctx.measureText(mediaNote).width + 44;
      ctx.fillStyle = "rgba(10,10,11,0.72)"; ctx.fillRect(P, 256, mw, 64);
      ctx.fillStyle = "#fff"; ctx.fillText(mediaNote, P + mw - 22, 299);
    }
    // The card panel slides up.
    ctx.globalAlpha = a;
    ctx.drawImage(pane, 0, PH + (1 - a) * 140);
    ctx.globalAlpha = 1;
    // End card.
    if (t > body) {
      ctx.globalAlpha = ease((t - body) / 0.5);
      ctx.drawImage(end, 0, 0);
      ctx.globalAlpha = 1;
    }
  }

  frame(0);
  const stream = c.captureStream(30);
  const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 4_000_000 });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  const stopped = new Promise<void>((ok) => { rec.onstop = () => ok(); });
  rec.start(250);
  const t0 = performance.now();
  await new Promise<void>((done) => {
    const tick = () => {
      const t = (performance.now() - t0) / 1000;
      frame(Math.min(t, total));
      onProgress(Math.min(1, t / total));
      if (t >= total) return done();
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  rec.stop();
  await stopped;
  stream.getTracks().forEach((tr) => tr.stop());
  const mime = type.split(";")[0];
  return { blob: new Blob(chunks, { type: mime }), ext: mime === "video/mp4" ? "mp4" : "webm" };
}
