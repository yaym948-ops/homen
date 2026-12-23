import { dealLabel } from "../../../functions/src/core/broker";
import type { MotionMedia } from "../components/Motion";
import { drawBand, drawBody, drawLicence, drawPhoto, drawTags, font, STORY_BAND, type ShareCardData } from "./shareCard";
import { CARD, drawLogo, loadLogo } from "./cardDraw";

/**
 * A short 9:16 story video of a listing, in the one listing design, recorded in the browser (canvas +
 * MediaRecorder): the photos with a slow zoom, the 360° turn or animated photo, the card's title, price and
 * figures sliding up under them, and an end card with the office. Nothing is uploaded. Recording runs in
 * real time, so a 12-second video takes about 12 seconds; the page must stay open meanwhile.
 */

const W = 1080;
const H = 1920;
const OUT_W = 720;
const OUT_H = 1280;
const P = 64;
const PH = 940;
const FADE = 0.4;
const INTRO = 0.8;
const END = 2.4;
const MAX_PHOTOS = 4;
/** An animated photo plays at the speed it was shot (a frame every 140 ms). */
const MOTION_FPS = 7;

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

/** The card's lower part (title, price, figures, office band), drawn once and slid in. */
function panel(l: ShareCardData, logo: HTMLImageElement | null): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = W; c.height = H - PH;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = CARD.bg; ctx.fillRect(0, 0, W, c.height);
  drawBody(ctx, l, 0, true);
  // The office band: its name and licence sit above the part of the frame the story's reply bar covers.
  drawBand(ctx, l, logo, c.height - STORY_BAND, c.height, true);
  return c;
}

/** The last scene: the office, and where the full card is. */
function endCard(l: ShareCardData, logo: HTMLImageElement | null): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = CARD.panel; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = CARD.accent; ctx.fillRect(0, 0, W, 12);
  ctx.direction = "rtl"; ctx.textAlign = "right";
  if (logo) drawLogo(ctx, logo, W - P - 200, 470, 200);
  ctx.fillStyle = CARD.panelMuted; ctx.font = font(600, 40);
  ctx.fillText(`${dealLabel(l.deal)} · ${l.category} في حي ${l.district}`, W - P, 760, W - 2 * P);
  ctx.fillStyle = CARD.panelText; ctx.font = font(700, 110, true);
  ctx.fillText(l.companyName || "", W - P, 900, W - 2 * P);
  ctx.fillStyle = CARD.rule; ctx.fillRect(W - P - 160, 950, 160, 8);
  ctx.fillStyle = CARD.panelText; ctx.font = font(600, 46);
  ctx.fillText(l.media === "spin" ? "تجوّل في العقار وشاهد الصور في الرابط" : "شاهد الصور والتفاصيل في الرابط", W - P, 1070, W - 2 * P);
  drawLicence(ctx, l.adLicense, W - P, 1170, 34, "right");
  return c;
}

/** One scene in the photo area: a photo with a slow zoom and pan, the turn or animated photo, or the plain panel. */
function drawSeg(ctx: CanvasRenderingContext2D, s: Seg, t: number, l: ShareCardData) {
  const p = t / s.dur, box = { x: 0, y: 0, w: W, h: PH };
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, W, PH); ctx.clip();
  if (s.kind === "photo") drawPhoto(ctx, s.img, box, l, 1.02 + 0.12 * p, s.pan * 40 * (p - 0.5));
  else if (s.kind === "frames") {
    const n = s.imgs.length;
    const k = Math.floor(t * (s.spin ? 12 : MOTION_FPS));
    const i = s.spin ? k % n : (() => { const m = k % (2 * n - 2); return m < n ? m : 2 * n - 2 - m; })();
    drawPhoto(ctx, s.imgs[i], box, l);
  } else {
    ctx.globalAlpha = ease(p * 2);
    drawPhoto(ctx, null, box, l);
    ctx.globalAlpha = 1;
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
  void url;

  // Cover first, then the 360° turn or animated photo, then the other photos.
  const segs: Seg[] = [];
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
  const pane = panel(l, logo);
  const end = endCard(l, logo);
  const c = document.createElement("canvas");
  c.width = OUT_W; c.height = OUT_H;
  const ctx = c.getContext("2d")!;
  ctx.setTransform(OUT_W / W, 0, 0, OUT_H / H, 0, 0);

  function frame(t: number) {
    ctx.fillStyle = CARD.bg; ctx.fillRect(0, 0, W, H);
    const a = ease(t / INTRO);
    // Photo area: the current scene, cross-faded from the one before.
    let i = 0;
    while (i < segs.length - 1 && t >= starts[i + 1]) i++;
    const local = Math.min(t, body) - starts[i];
    if (i > 0 && local < FADE) {
      drawSeg(ctx, segs[i - 1], segs[i - 1].dur, l);
      ctx.globalAlpha = ease(local / FADE);
      drawSeg(ctx, segs[i], local, l);
      ctx.globalAlpha = 1;
    } else drawSeg(ctx, segs[i], local, l);
    // The card slides up under the photo; the tags fade in within the story's safe area.
    ctx.globalAlpha = a;
    ctx.drawImage(pane, 0, PH + (1 - a) * 140);
    drawTags(ctx, l, 250, 40);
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
