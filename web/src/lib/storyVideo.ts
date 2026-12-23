import { dealLabel } from "../../../functions/src/core/broker";
import type { MotionMedia } from "../components/Motion";
import { drawLicence, investTiles, shareSpecs, type ShareCardData } from "./shareCard";
import { collageBoxes, drawWindowFrame, drawWindowGlyph, drawWindowSill, windowPath, cornerMarks, coverBox, dimLine, drawGrid, drawLogo, drawTile, loadLogo, paletteOf, tintBox, type Palette } from "./cardThemes";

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
  | { kind: "collage"; imgs: HTMLImageElement[]; dur: number }
  | { kind: "plain"; dur: number };

/** Where the photo shows in the «arch» and «blueprint» videos. */
const ARCH = { x: 140, y: 330, w: 800, h: 770 };
const PLATE = { x: P + 40, y: 340, w: W - 2 * P - 80, h: 680 };
/** «Price first»: the dark price band above the photo (its text clears the story's top bar). */
const BAND = 480;

/** Where the photos play, by the template's arrangement, as in its share picture. */
type Area = { x: number; y: number; w: number; h: number; r: number };
function photoArea(pal: Palette): Area {
  if (pal.full) return { x: 0, y: 0, w: W, h: H, r: 0 };
  if (pal.layout === "inset") return { x: 40, y: 40, w: W - 80, h: PH - 64, r: 48 };
  if (pal.layout === "priceTop") return { x: 0, y: BAND, w: W, h: PH - BAND, r: 0 };
  return { x: 0, y: 0, w: W, h: PH, r: 0 };
}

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
  // «Full photo» shows the darkened photo behind the text, so its panel has no ground of its own.
  if (!pal.full) { ctx.fillStyle = pal.bg; ctx.fillRect(0, 0, W, c.height); }
  ctx.direction = "rtl"; ctx.textAlign = "right";
  const title = `${l.category} في حي ${l.district}`;
  const place = [l.zone ? `${l.zone} ${l.city}` : l.city, l.grade && `فئة ${l.grade}`].filter(Boolean).join("  ·  ");
  const price = l.price > 0 ? `${num(Math.round(l.price / 100))} ريال` : "السعر عند التواصل";
  if (pal.layout === "arch") {
    // Centred under the window: title, place, a diamond, the price, the specs as figures.
    ctx.textAlign = "center";
    ctx.fillStyle = pal.ink; ctx.font = font(700, 70, true); ctx.fillText(title, W / 2, 110, W - 2 * P);
    ctx.font = font(500, 34); ctx.fillStyle = pal.muted; ctx.fillText(place, W / 2, 174, W - 2 * P);
    drawWindowGlyph(ctx, pal, W / 2, 204);
    ctx.fillStyle = pal.price; ctx.font = font(700, 90, true); ctx.fillText(price, W / 2, 310, W - 2 * P);
    const specs = shareSpecs(l), col = (W - 2 * P) / specs.length;
    specs.forEach(([v, label], i) => {
      const cx = W - P - col * (i + 0.5);
      ctx.fillStyle = pal.ink; ctx.font = font(700, 54, true); ctx.fillText(v, cx, 412, col - 24);
      ctx.fillStyle = pal.muted; ctx.font = font(500, 26); ctx.fillText(label, cx, 454, col - 24);
      if (i) { ctx.fillStyle = pal.rule; ctx.fillRect(W - P - col * i - 1, 362, 2, 100); }
    });
    ctx.textAlign = "right";
  } else if (pal.layout === "poster") {
    // The price is drawn by the frame (it grows in); here the title, place and specs under it.
    ctx.fillStyle = "#FFFFFF"; ctx.font = font(700, 60, true); ctx.fillText(title, W - P, 240, W - 2 * P);
    ctx.font = font(500, 34); ctx.fillStyle = pal.muted; ctx.fillText(place, W - P, 302, W - 2 * P);
    ctx.fillStyle = pal.accent; ctx.fillRect(W - P - 8, 344, 8, 46);
    ctx.font = font(700, 42); ctx.fillStyle = "#FFFFFF";
    ctx.fillText(shareSpecs(l).map(([v, k]) => (/^\d/.test(v) && k !== "المساحة" ? `${v} ${k}` : v)).join("   ·   "), W - P - 28, 382, W - 2 * P - 28);
  } else if (pal.layout === "blueprint") {
    drawGrid(ctx, 0, 0, W, c.height);
    ctx.fillStyle = pal.ink; ctx.font = font(700, 66, true); ctx.fillText(title, W - P, 120, W - 2 * P);
    ctx.font = font(500, 34); ctx.fillStyle = pal.muted; ctx.fillText(place, W - P, 182, W - 2 * P);
    const pw = (W - 2 * P) * 0.5, y = 220, bh = 140;
    ctx.setLineDash([10, 8]); ctx.strokeStyle = pal.rule; ctx.lineWidth = 2;
    ctx.strokeRect(W - P - pw, y, pw, bh);
    ctx.font = font(500, 26); ctx.fillStyle = pal.accent; ctx.fillText(l.deal === "rent" ? "الإيجار السنوي" : "السعر", W - P - 22, y + 42);
    ctx.font = font(700, 62, true); ctx.fillStyle = "#FFFFFF"; ctx.fillText(price, W - P - 22, y + 114, pw - 44);
    const specs = shareSpecs(l).slice(0, 2), sw = (W - 2 * P - pw - 16 - 16 * (specs.length - 1)) / specs.length;
    ctx.textAlign = "center";
    specs.forEach(([v, label], i) => {
      const x = W - P - pw - 16 - (i + 1) * sw - i * 16;
      ctx.strokeRect(x, y, sw, bh);
      ctx.font = font(700, 42); ctx.fillStyle = "#FFFFFF"; ctx.fillText(v, x + sw / 2, y + 70, sw - 20);
      ctx.font = font(500, 24); ctx.fillStyle = pal.muted; ctx.fillText(label, x + sw / 2, y + 108, sw - 20);
    });
    ctx.setLineDash([]); ctx.textAlign = "right";
  } else {
    let y = 100;
    ctx.fillStyle = pal.ink; ctx.font = font(700, 74, true);
    ctx.fillText(`${l.category} في حي ${l.district}`, W - P, y, W - 2 * P);
    y += 56; ctx.font = font(500, 36); ctx.fillStyle = pal.muted;
    ctx.fillText([l.zone ? `${l.zone} ${l.city}` : l.city, l.grade && `فئة ${l.grade}`].filter(Boolean).join("  ·  "), W - P, y, W - 2 * P);
    y += 36; ctx.fillStyle = pal.rule; ctx.fillRect(P, y, W - 2 * P, 2);
    // «Price first» already shows the price in its band above the photo.
    if (pal.layout !== "priceTop") {
      y += 54; ctx.font = font(500, 30); ctx.fillStyle = pal.muted;
      ctx.fillText(l.deal === "rent" ? "الإيجار السنوي" : "السعر", W - P, y);
      y += 88; ctx.font = font(700, 92, true); ctx.fillStyle = pal.price;
      ctx.fillText(l.price > 0 ? `${num(Math.round(l.price / 100))} ريال` : "السعر عند التواصل", W - P, y, W - 2 * P);
    }
    // «Investor» shows its return, occupancy and income in place of the specs, the return in green.
    const inv = investTiles(l, pal.layout);
    const specs = inv.length ? inv : shareSpecs(l);
    const gap = 16, tile = (W - 2 * P - gap * 2) / 3, ty = y + 40;
    specs.slice(0, 3).forEach(([v, label], i) => {
      const x = W - P - (i + 1) * tile - i * gap;
      drawTile(ctx, pal, x, ty, tile, 120);
      ctx.textAlign = "center"; ctx.fillStyle = inv.length && i === 0 ? pal.accent : pal.ink; ctx.font = inv.length ? font(700, 50, true) : font(700, 42);
      ctx.fillText(v, x + tile / 2, ty + 62, tile - 24);
      ctx.font = font(500, 24); ctx.fillStyle = pal.muted; ctx.fillText(label, x + tile / 2, ty + 98, tile - 24);
    });
    ctx.textAlign = "right";
  }
  // Office band at the bottom, above where the story's reply bar sits.
  const FY = c.height - 280;
  ctx.fillStyle = pal.footBg; ctx.fillRect(0, FY, W, 280);
  ctx.fillStyle = pal.accent; ctx.fillRect(0, FY, W, 6);
  const lw = drawLicence(ctx, pal, l.adLicense, P, FY + 100, 30);
  const lx = logo ? 112 + 28 : 0;
  if (logo) drawLogo(ctx, logo, W - P - 112, FY + 44, 112);
  ctx.fillStyle = pal.footText; ctx.font = font(700, 44);
  ctx.fillText(l.companyName || "", W - P - lx, FY + 106, W - 2 * P - lx - (lw ? lw + 28 : 0));
  return c;
}

/** The last scene: the office, and where the full card is. */
function endCard(l: ShareCardData, url: string, pal: Palette, logo: HTMLImageElement | null): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = pal.footBg; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = pal.accent; ctx.fillRect(0, 0, W, 12);
  ctx.direction = "rtl"; ctx.textAlign = "right";
  if (logo) drawLogo(ctx, logo, W - P - 200, 470, 200);
  ctx.fillStyle = "rgba(255,255,255,0.6)"; ctx.font = font(600, 40);
  ctx.fillText(`${dealLabel(l.deal)} · ${l.category} في حي ${l.district}`, W - P, 760, W - 2 * P);
  ctx.fillStyle = "#fff"; ctx.font = font(700, 110, true);
  ctx.fillText(l.companyName || "", W - P, 900, W - 2 * P);
  ctx.fillStyle = pal.accent; ctx.fillRect(W - P - 160, 950, 160, 8);
  ctx.fillStyle = "#fff"; ctx.font = font(600, 46);
  ctx.fillText(l.media === "spin" ? "تجوّل في العقار وشاهد الصور في الرابط" : "شاهد الصور والتفاصيل في الرابط", W - P, 1070, W - 2 * P);
  drawLicence(ctx, pal, l.adLicense, W - P, 1170, 34, "right");
  void url;
  return c;
}

function drawSeg(ctx: CanvasRenderingContext2D, s: Seg, t: number, l: ShareCardData, pal: Palette) {
  const p = t / s.dur;
  const A = photoArea(pal), AW = A.w, AH = A.h;
  ctx.save();
  ctx.translate(A.x, A.y);
  ctx.beginPath();
  if (A.r && typeof ctx.roundRect === "function") ctx.roundRect(0, 0, AW, AH, A.r); else ctx.rect(0, 0, AW, AH);
  ctx.clip();
  if (s.kind === "collage") {
    // Three photos fly in one after the other: the large one from the right, the small ones from above and below.
    ctx.fillStyle = pal.bg; ctx.fillRect(0, 0, AW, AH);
    collageBoxes(24, 24, AW - 48, AH - 36, 14).forEach((b, k) => {
      const q = ease((t - k * 0.28) / 0.7);
      if (q <= 0) return;
      const off = (1 - q) * 320;
      ctx.globalAlpha = q;
      coverBox(ctx, s.imgs[k], { ...b, x: b.x + (k === 0 ? off : 0), y: b.y + (k === 1 ? -off : k === 2 ? off : 0) }, 28, 1.04 + 0.05 * p);
      ctx.globalAlpha = 1;
    });
  } else if (s.kind === "photo") cover(ctx, s.img, AW, AH, 1.02 + 0.12 * p, s.pan * 40 * (p - 0.5));
  else if (s.kind === "frames") {
    const n = s.imgs.length;
    const k = Math.floor(t * (s.spin ? 12 : MOTION_FPS));
    const i = s.spin ? k % n : (() => { const m = k % (2 * n - 2); return m < n ? m : 2 * n - 2 - m; })();
    cover(ctx, s.imgs[i], AW, AH);
  } else {
    ctx.fillStyle = pal.plainBg; ctx.fillRect(0, 0, AW, AH);
    ctx.fillStyle = pal.accent; ctx.fillRect(0, 0, AW, 10);
    // «Najdi» shows the panel through its window, so the words sit centred inside it.
    const arch = pal.layout === "arch";
    // «Full photo» runs the panel down the whole video, so its words stay above the card.
    const x = arch ? W / 2 : AW - P, maxW = arch ? ARCH.w - 2 * P : AW - 2 * P;
    const y = arch ? ARCH.y + ARCH.h * 0.55 : (pal.full ? PH : AH) - 210;
    ctx.direction = "rtl"; ctx.textAlign = arch ? "center" : "right"; ctx.fillStyle = "#fff";
    ctx.globalAlpha = ease(p * 2);
    ctx.font = font(700, 170, true); ctx.fillText(l.category, x, y, maxW);
    ctx.font = font(500, 50); ctx.fillStyle = "rgba(255,255,255,0.7)"; ctx.fillText(`حي ${l.district}، ${l.city}`, x, y + 110, maxW);
  }
  ctx.restore();
}

/** An animated photo plays at the speed it was shot (a frame every 140 ms). */
const MOTION_FPS = 7;

export async function makeStoryVideo(
  l: ShareCardData, photos: string[], media: MotionMedia | null, url: string, onProgress: (p: number) => void,
): Promise<{ blob: Blob; ext: "mp4" | "webm" }> {
  const type = videoType();
  if (!type) throw new Error("هذا المتصفح لا يستطيع تجهيز الفيديو. جرّب كروم أو سفاري بإصدار حديث.");
  await Promise.all(['700 92px "Masmak"', '700 44px "Alexandria"', '500 30px "Alexandria"'].map((f) => document.fonts?.load(f).catch(() => null)));
  const imgs = (await Promise.all(photos.slice(0, MAX_PHOTOS).map((p) => loadImage(p).catch(() => null)))).filter((x): x is HTMLImageElement => !!x);
  const frames = media ? (await Promise.all(media.frames.map((f) => loadImage(f).catch(() => null)))).filter((x): x is HTMLImageElement => !!x) : [];

  // Cover first, then the 360° turn or animated photo, then the other photos.
  const pal = paletteOf(l.cardTheme, l.brandColor);
  const segs: Seg[] = [];
  if (pal.layout === "collage" && imgs.length >= 3) segs.push({ kind: "collage", imgs: imgs.slice(0, 3), dur: 3.2 });
  imgs.forEach((img, i) => {
    segs.push({ kind: "photo", img, dur: i === 0 ? 2.6 : 2.2, pan: i % 2 ? -1 : 1 });
    if (i === 0 && frames.length > 1) segs.push({ kind: "frames", imgs: frames, spin: media!.kind === "spin", dur: media!.kind === "spin" ? Math.max(2.4, frames.length / 12 * 1.5) : Math.max(2.4, frames.length / MOTION_FPS) });
  });
  if (!imgs.length && frames.length > 1) segs.push({ kind: "frames", imgs: frames, spin: media!.kind === "spin", dur: media!.kind === "spin" ? 3 : Math.max(3, frames.length / MOTION_FPS) });
  if (!segs.length) segs.push({ kind: "plain", dur: 3.4 });
  const starts: number[] = [];
  let acc = 0;
  for (const s of segs) { starts.push(acc); acc += s.dur; }
  const body = acc;
  const total = body + END;

  const logo = await loadLogo(l.companyLogo);
  const pane = panel(l, url, pal, logo);
  const end = endCard(l, url, pal, logo);
  const c = document.createElement("canvas");
  c.width = OUT_W; c.height = OUT_H;
  const ctx = c.getContext("2d")!;
  ctx.setTransform(OUT_W / W, 0, 0, OUT_H / H, 0, 0);

  const tag = dealLabel(l.deal);
  const mediaNote = l.media === "spin" ? "جولة ⁦360°⁩ في الرابط" : l.media === "motion" ? "صورة متحركة في الرابط" : "";
  const lay = pal.layout;
  function frame(t: number) {
    ctx.fillStyle = pal.bg; ctx.fillRect(0, 0, W, H);
    const a = ease(t / INTRO);
    // Behind the photo: drawing paper that fades in («blueprint»), or the arch's halo and wooden frame («arch»).
    if (lay === "blueprint") {
      drawGrid(ctx, 0, 0, W, PH, 40, ease(t / 1.2));
      ctx.fillStyle = "#FFFFFF"; ctx.fillRect(PLATE.x - 8, PLATE.y - 8, PLATE.w + 16, PLATE.h + 16);
    }
    if (lay === "arch") drawWindowFrame(ctx, pal, ARCH.x, ARCH.y, ARCH.w, ARCH.h);
    ctx.save();
    if (lay === "arch") {
      // The window opens from the sill up.
      const r = ease(t / 1.4), top = ARCH.y + ARCH.h - (ARCH.h + 4) * r;
      windowPath(ctx, pal.window, ARCH.x, ARCH.y, ARCH.w, ARCH.h); ctx.clip();
      ctx.beginPath(); ctx.rect(0, top, W, H); ctx.clip();
    } else if (lay === "blueprint") { ctx.beginPath(); ctx.rect(PLATE.x, PLATE.y, PLATE.w, PLATE.h); ctx.clip(); }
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
    ctx.restore();
    if (lay === "arch") drawWindowSill(ctx, pal, ARCH.x, ARCH.y, ARCH.w, ARCH.h);
    if (pal.full) {
      // «Full photo»: the photo fades to near black under the card, as in its picture.
      const g = ctx.createLinearGradient(0, PH * 0.55, 0, PH + 120);
      g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,0.88)");
      ctx.fillStyle = g; ctx.fillRect(0, PH * 0.55, W, PH * 0.45 + 120);
      ctx.fillStyle = "rgba(0,0,0,0.88)"; ctx.fillRect(0, PH + 120, W, H - PH - 120);
    }
    if (lay === "priceTop") {
      // «Price first»: the band is there from the start; the price drops in and its gold rule draws out.
      ctx.fillStyle = pal.plainBg; ctx.fillRect(0, 0, W, BAND);
      const q = ease((t - 0.2) / 0.8), u = ease((t - 0.6) / 0.6);
      ctx.fillStyle = pal.accent; ctx.fillRect(W - P - 120 * u, BAND - 40, 120 * u, 8);
      ctx.globalAlpha = q;
      ctx.direction = "rtl"; ctx.textAlign = "right";
      ctx.font = font(500, 32); ctx.fillStyle = "rgba(255,255,255,0.62)";
      ctx.fillText(l.deal === "rent" ? "الإيجار السنوي" : "السعر", W - P, 320 - (1 - q) * 30);
      ctx.font = font(700, 110, true); ctx.fillStyle = "#FFFFFF";
      ctx.fillText(l.price > 0 ? `${num(Math.round(l.price / 100))} ريال` : "السعر عند التواصل", W - P, 422 - (1 - q) * 30, W - 2 * P);
      ctx.globalAlpha = 1;
    }
    if (lay === "poster" && segs[i].kind !== "plain") {
      tintBox(ctx, 0, 0, W, PH, pal.tint ?? pal.plainBg);
      const g = ctx.createLinearGradient(0, PH * 0.55, 0, PH);
      g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, pal.bg);
      ctx.fillStyle = g; ctx.fillRect(0, PH * 0.55, W, PH * 0.45);
    }
    if (lay === "blueprint") {
      cornerMarks(ctx, PLATE.x - 8, PLATE.y - 8, PLATE.w + 16, PLATE.h + 16, pal.accent);
      if (l.areaSqm) dimLine(ctx, PLATE.x - 8, PLATE.x + PLATE.w + 8, PLATE.y + PLATE.h + 46, `المساحة ${num(l.areaSqm)} م²`, "#FFFFFF", pal.bg, 30, ease((t - 0.4) / 1.1));
      if (l.rooms) dimLine(ctx, PLATE.y - 8, PLATE.y + PLATE.h + 8, PLATE.x - 34, `${l.rooms} غرف`, "#FFFFFF", pal.bg, 24, ease((t - 0.7) / 1.1), true);
    }
    // The card panel slides up.
    ctx.globalAlpha = a;
    ctx.drawImage(pane, 0, PH + (1 - a) * 140);
    if (lay === "poster") {
      // The price grows in over the photo's lower edge: the figure huge, «ريال» small beside it.
      const q = ease((t - 0.35) / 0.9), k = 1.3 - 0.3 * q, by = PH + 100 + (1 - a) * 140;
      ctx.globalAlpha = q;
      ctx.save(); ctx.translate(W - P, by); ctx.scale(k, k);
      ctx.direction = "rtl"; ctx.textAlign = "right";
      ctx.font = font(600, 32); ctx.fillStyle = pal.accent; ctx.fillText(l.deal === "rent" ? "الإيجار السنوي" : "السعر", 0, -170);
      if (l.price > 0) {
        const n = num(Math.round(l.price / 100));
        let size = 200; ctx.font = font(700, size, true);
        while (size > 90 && ctx.measureText(n).width > W - 2 * P - 140) { size -= 8; ctx.font = font(700, size, true); }
        const nw = ctx.measureText(n).width;
        ctx.fillStyle = "#FFFFFF"; ctx.fillText(n, 0, 0);
        ctx.font = font(600, 50); ctx.fillStyle = pal.accent; ctx.fillText("ريال", -nw - 20, 0);
      } else { ctx.font = font(700, 120, true); ctx.fillStyle = "#FFFFFF"; ctx.fillText("عند التواصل", 0, 0, W - 2 * P); }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    // Tags in the story safe area (on the «arch», the deal sits on the window sill).
    ctx.globalAlpha = a;
    ctx.direction = "rtl"; ctx.textAlign = "right"; ctx.font = font(700, 40);
    const tw = ctx.measureText(tag).width + 52;
    const tx = lay === "arch" ? W / 2 + tw / 2 : lay === "inset" ? W - P - 16 : W - P;
    const ty = lay === "arch" ? ARCH.y + ARCH.h - 38 : lay === "priceTop" ? BAND + 40 : 250;
    ctx.fillStyle = pal.tagBg(l.deal);
    ctx.fillRect(tx - tw, ty, tw, 76);
    ctx.fillStyle = pal.tagText; ctx.fillText(tag, tx - 26, ty + 53);
    if (mediaNote) {
      ctx.font = font(600, 32);
      const mw = ctx.measureText(mediaNote).width + 44;
      const nx = lay === "inset" ? P + 16 : P, ny = lay === "priceTop" ? BAND + 46 : 256;
      ctx.fillStyle = "rgba(10,10,11,0.72)"; ctx.fillRect(nx, ny, mw, 64);
      ctx.fillStyle = "#fff"; ctx.fillText(mediaNote, nx + mw - 22, ny + 43);
    }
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
