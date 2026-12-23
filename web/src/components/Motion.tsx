import { Camera, CircleStop, Film, Loader2, Pause, Play, RefreshCw, Rotate3d, Video } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { ListingMediaKind } from "../../../functions/src/core/broker";
import { Modal } from "./ui";

/**
 * Animated photos and 360° turns shot on the phone. Both are a run of small JPEG frames
 * (4:3, like the card's photos) kept in Firestore docs (lib/mediaStore.ts), so they need no storage bucket:
 *  - "motion": about five seconds of a live scene, played back and forth like a live photo.
 *  - "spin": frames taken while turning around in place; the viewer drags to look around.
 */

export interface MotionMedia { kind: ListingMediaKind; frames: string[] }

const W = 560;
const H = 420;
const SPIN_FRAMES = 24;
const MOTION_FRAMES = 36;
const MOTION_MS = 140;
const SPIN_MS = 420;
const MIN_FRAMES = 6;
/** Total characters of all frames: a 360° turn fits one doc; an animated photo is split over up to three (lib/mediaStore.ts). */
const BUDGET: Record<ListingMediaKind, number> = { spin: 860_000, motion: 2_400_000 };

export const MEDIA_LABEL: Record<ListingMediaKind, string> = { spin: "جولة ⁦360°⁩", motion: "صورة متحركة" };

/** One frame: the centre of the source cropped to 4:3. */
function grab(src: CanvasImageSource, sw: number, sh: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const want = W / H;
  let cw = sw, ch = sh;
  if (sw / sh > want) cw = sh * want; else ch = sw / want;
  c.getContext("2d")!.drawImage(src, (sw - cw) / 2, (sh - ch) / 2, cw, ch, 0, 0, W, H);
  return c;
}

/** A smaller copy of a frame (the viewer scales it back up to fill the card). */
function shrink(c: HTMLCanvasElement, f: number): HTMLCanvasElement {
  const o = document.createElement("canvas");
  o.width = Math.round(c.width * f);
  o.height = Math.round(c.height * f);
  o.getContext("2d")!.drawImage(c, 0, 0, o.width, o.height);
  return o;
}

/** JPEG frames that fit the budget: lower quality first, then smaller frames, and only then fewer frames
 *  (dropping frames would make an animated photo shorter again). */
export function encodeFrames(canvases: HTMLCanvasElement[], kind: ListingMediaKind): string[] {
  let list = canvases;
  for (;;) {
    for (const scale of [1, 0.8, 0.64]) {
      const src = scale === 1 ? list : list.map((c) => shrink(c, scale));
      for (const q of [0.62, 0.52, 0.43, 0.35]) {
        const out = src.map((c) => c.toDataURL("image/jpeg", q));
        if (out.reduce((n, f) => n + f.length, 0) <= BUDGET[kind]) return out;
      }
    }
    if (list.length <= MIN_FRAMES) return list.map((c) => shrink(c, 0.64).toDataURL("image/jpeg", 0.3));
    list = list.filter((_, i) => i % 2 === 0);
  }
}

/** Evenly spaced frames from a video file (any phone camera clip). */
async function framesFromVideo(file: File, kind: ListingMediaKind): Promise<HTMLCanvasElement[]> {
  const url = URL.createObjectURL(file);
  const v = document.createElement("video");
  v.muted = true;
  v.playsInline = true;
  v.preload = "auto";
  v.src = url;
  try {
    await new Promise<void>((ok, no) => { v.onloadeddata = () => ok(); v.onerror = () => no(new Error("تعذّرت قراءة الفيديو. جرّب مقطعاً آخر.")); });
    let dur = v.duration;
    if (!isFinite(dur)) { v.currentTime = 1e7; await new Promise((ok) => { v.onseeked = ok; }); dur = v.duration; }
    if (!isFinite(dur) || dur <= 0) throw new Error("تعذّرت قراءة مدة الفيديو.");
    const n = kind === "spin" ? SPIN_FRAMES : MOTION_FRAMES;
    const span = kind === "spin" ? dur : Math.min(dur, (MOTION_FRAMES * MOTION_MS) / 1000);
    const out: HTMLCanvasElement[] = [];
    for (let i = 0; i < n; i++) {
      v.currentTime = Math.min(dur - 0.01, (span * (i + 0.5)) / n);
      await new Promise((ok) => { v.onseeked = ok; });
      out.push(grab(v, v.videoWidth, v.videoHeight));
    }
    return out;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/* ───────── Viewer ───────── */

/** Plays an animated photo, or lets the visitor drag around a 360° turn. */
export function MotionViewer({ media, className = "", compact = false }: { media: MotionMedia; className?: string; compact?: boolean }) {
  const n = media.frames.length;
  const spin = media.kind === "spin";
  const [k, setK] = useState(0);
  const [paused, setPaused] = useState(false);
  const [held, setHeld] = useState(false);
  const drag = useRef<{ x: number; k: number; moved: boolean } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  // Motion plays forwards then back; a spin turns slowly until someone takes hold of it.
  useEffect(() => {
    if (paused || held || n < 2) return;
    const t = setInterval(() => setK((x) => x + 1), spin ? 180 : MOTION_MS);
    return () => clearInterval(t);
  }, [paused, held, spin, n]);
  const idx = spin ? ((k % n) + n) % n : (() => { const m = k % (2 * n - 2); return m < n ? m : 2 * n - 2 - m; })();
  function down(e: React.PointerEvent) {
    e.stopPropagation();
    if (!spin) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, k: idx, moved: false };
    setHeld(true);
  }
  function move(e: React.PointerEvent) {
    const d = drag.current;
    if (!d) return;
    e.stopPropagation();
    const step = Math.max(6, (box.current?.clientWidth ?? 300) / (n * 1.1));
    const dx = e.clientX - d.x;
    if (Math.abs(dx) > 3) d.moved = true;
    setK(d.k - Math.round(dx / step));
  }
  function up(e: React.PointerEvent) {
    e.stopPropagation();
    if (!spin) return setPaused((p) => !p);
    drag.current = null;
  }
  return (
    <div
      ref={box}
      className={`relative select-none overflow-hidden bg-ink-950 ${spin ? "cursor-grab active:cursor-grabbing" : "cursor-pointer"} ${className}`}
      style={{ touchAction: spin ? "pan-y" : "auto" }}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={() => { drag.current = null; }}
      onClick={(e) => e.stopPropagation()}
      data-motion-viewer={media.kind}
      data-frame={idx}
      data-frames={n}
      role="img"
      aria-label={MEDIA_LABEL[media.kind]}
    >
      {media.frames.map((f, i) => (
        <img key={i} src={f} alt="" draggable={false} className="absolute inset-0 h-full w-full object-cover" style={{ visibility: i === idx ? "visible" : "hidden" }} />
      ))}
      <span className={`pointer-events-none absolute start-3 top-3 inline-flex items-center gap-1.5 rounded bg-black/55 font-semibold text-white backdrop-blur ${compact ? "px-1.5 py-0.5 text-[10px]" : "px-2.5 py-1 text-xs"}`} data-motion-badge>
        {spin ? <Rotate3d className="h-3.5 w-3.5" /> : paused ? <Pause className="h-3.5 w-3.5" /> : <Film className="h-3.5 w-3.5" />}
        {spin ? "⁦360°⁩" : "متحركة"}
      </span>
      {spin && !held && !compact && (
        <span className="pointer-events-none absolute inset-x-0 bottom-10 mx-auto w-fit rounded bg-black/55 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur" data-motion-hint>اسحب يميناً ويساراً للتجوّل</span>
      )}
      {!spin && paused && !compact && <span className="pointer-events-none absolute inset-0 m-auto flex h-12 w-12 items-center justify-center rounded-full bg-black/50 text-white"><Play className="h-5 w-5" /></span>}
    </div>
  );
}

/* ───────── Capture ───────── */

type Phase = "starting" | "live" | "rec" | "busy" | "review" | "nocam";

/** Shoots an animated photo or a 360° turn with the phone camera, or takes them from a video clip. */
export function MotionCapture({ onUse, onClose }: { onUse: (m: MotionMedia) => void; onClose: () => void }) {
  const [kind, setKind] = useState<ListingMediaKind>("motion");
  const [phase, setPhase] = useState<Phase>("starting");
  const [count, setCount] = useState(0);
  const [result, setResult] = useState<MotionMedia | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [byAngle, setByAngle] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const frames = useRef<HTMLCanvasElement[]>([]);
  const stopRec = useRef<(() => void) | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  async function startCamera() {
    setErr(null);
    setPhase("starting");
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("no camera");
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false });
      stream.current = s;
      if (video.current) { video.current.srcObject = s; await video.current.play().catch(() => null); }
      setPhase("live");
    } catch {
      setPhase("nocam");
    }
  }
  function stopCamera() {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
  }
  useEffect(() => { startCamera(); return () => { stopRec.current?.(); stopCamera(); }; }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function finish() {
    stopRec.current?.();
    stopRec.current = null;
    const got = frames.current;
    if (got.length < MIN_FRAMES) { setErr("اللقطة قصيرة جداً؛ أعد التصوير."); setPhase("live"); return; }
    setPhase("busy");
    setTimeout(() => {
      setResult({ kind, frames: encodeFrames(got, kind) });
      setPhase("review");
      stopCamera();
    }, 30);
  }

  async function record() {
    const v = video.current;
    if (!v || !v.videoWidth) return;
    setErr(null);
    frames.current = [];
    setCount(0);
    const shot = () => { frames.current.push(grab(v, v.videoWidth, v.videoHeight)); setCount(frames.current.length); };
    const total = kind === "spin" ? SPIN_FRAMES : MOTION_FRAMES;
    // A 360° turn follows the compass when the phone reports one: a frame every 15°.
    if (kind === "spin") {
      const ask = (window.DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> } | undefined)?.requestPermission;
      if (typeof ask === "function") await ask().catch(() => null);
    }
    setPhase("rec");
    shot();
    let last: number | null = null;
    let turned = 0;
    let angleMode = false;
    const onTurn = (e: DeviceOrientationEvent) => {
      if (e.alpha == null) return;
      if (last == null) { last = e.alpha; return; }
      let d = e.alpha - last;
      if (d > 180) d -= 360;
      if (d < -180) d += 360;
      last = e.alpha;
      turned += d;
      if (!angleMode && Math.abs(turned) > 4) { angleMode = true; setByAngle(true); }
      while (angleMode && frames.current.length < total && Math.abs(turned) >= frames.current.length * (360 / total)) shot();
      if (angleMode && frames.current.length >= total) finish();
    };
    const timer = setInterval(() => {
      if (angleMode) return;
      shot();
      if (frames.current.length >= total) finish();
    }, kind === "spin" ? SPIN_MS : MOTION_MS);
    if (kind === "spin") window.addEventListener("deviceorientation", onTurn);
    stopRec.current = () => { clearInterval(timer); window.removeEventListener("deviceorientation", onTurn); };
  }

  async function fromVideo(file?: File | null) {
    if (!file) return;
    if (!/^video\//.test(file.type)) return setErr("اختر مقطع فيديو.");
    setErr(null);
    setPhase("busy");
    try {
      const got = await framesFromVideo(file, kind);
      stopCamera();
      setResult({ kind, frames: encodeFrames(got, kind) });
      setPhase("review");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "تعذّرت قراءة الفيديو.");
      setPhase(stream.current ? "live" : "nocam");
    }
  }

  const total = kind === "spin" ? SPIN_FRAMES : MOTION_FRAMES;
  const pick = (k: ListingMediaKind) => `flex-1 rounded-lg py-2 text-sm font-semibold transition ${kind === k ? "bg-white text-ink-900 shadow-sm dark:bg-[#F7F7F5]" : "text-slate-500"}`;
  return (
    <Modal open title="تصوير متحرك أو ⁦360°⁩" onClose={onClose}>
      <div className="space-y-4" data-motion-capture>
        {phase !== "review" && (
          <div className="flex rounded-xl bg-slate-100 p-1" role="tablist">
            <button type="button" role="tab" aria-selected={kind === "motion"} className={pick("motion")} disabled={phase === "rec"} onClick={() => setKind("motion")} data-motion-kind="motion"><Film className="me-1 inline h-4 w-4" />صورة متحركة</button>
            <button type="button" role="tab" aria-selected={kind === "spin"} className={pick("spin")} disabled={phase === "rec"} onClick={() => setKind("spin")} data-motion-kind="spin"><Rotate3d className="me-1 inline h-4 w-4" />جولة ⁦360°⁩</button>
          </div>
        )}
        {phase !== "review" && (
          <p className="text-sm leading-6 text-slate-500" data-motion-tip>
            {kind === "motion"
              ? "ثبّت الجوال على مشهد فيه حركة (نافورة، ستارة، إطلالة) واضغط «تصوير»: نلتقط خمس ثوانٍ تُعرض كصورة حيّة في البطاقة."
              : "قف في منتصف المكان، اضغط «تصوير» ثم استدر ببطء حول نفسك دورة كاملة. يتجوّل الزائر فيها بالسحب."}
          </p>
        )}

        {phase === "review" && result ? (
          <>
            <MotionViewer media={result} className="aspect-[4/3] w-full rounded-2xl" />
            <p className="text-center text-xs text-slate-400"><span className="num">{result.frames.length}</span> لقطة · {MEDIA_LABEL[result.kind]}</p>
            <div className="flex gap-2">
              <button type="button" className="btn-primary flex-1 justify-center" onClick={() => onUse(result)} data-motion-use>استخدامها في البطاقة</button>
              <button type="button" className="btn-ghost" onClick={() => { setResult(null); startCamera(); }} data-motion-retake><RefreshCw className="h-4 w-4" /> إعادة</button>
            </div>
          </>
        ) : (
          <>
            <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-ink-950" data-motion-stage>
              <video ref={video} className={`h-full w-full object-cover ${phase === "nocam" ? "hidden" : ""}`} playsInline muted data-motion-video />
              {(phase === "starting" || phase === "busy") && <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-sm text-white/80"><Loader2 className="h-6 w-6 animate-spin" />{phase === "busy" ? "جارٍ تجهيز اللقطات…" : "تشغيل الكاميرا…"}</div>}
              {phase === "nocam" && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-6 text-center text-sm text-white/80" data-motion-nocam>
                  <Camera className="h-7 w-7" />
                  الكاميرا غير متاحة هنا. صوّر مقطعاً قصيراً بكاميرا الجوال واختره، ونحوّله إلى {MEDIA_LABEL[kind]}.
                </div>
              )}
              {phase === "live" && kind === "spin" && <div className="pointer-events-none absolute inset-y-0 start-1/2 w-px bg-white/40" aria-hidden="true" />}
              {phase === "rec" && (
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 p-3 text-white" data-motion-progress>
                  <div className="mb-1.5 flex items-center justify-between text-xs font-semibold">
                    <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 animate-pulse rounded-full bg-red-500" />{kind === "spin" ? (byAngle ? "استمر في الدوران…" : "استدر ببطء…") : "ثبّت الجوال…"}</span>
                    <span className="num">{count} / {total}</span>
                  </div>
                  <div className="h-1 overflow-hidden rounded bg-white/25"><div className="h-full bg-white transition-all" style={{ width: `${Math.min(100, (count / total) * 100)}%` }} /></div>
                </div>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {phase === "rec" ? (
                <button type="button" className="btn-primary flex-1 justify-center" onClick={finish} data-motion-stop><CircleStop className="h-4 w-4" /> إيقاف</button>
              ) : (
                <button type="button" className="btn-primary flex-1 justify-center" disabled={phase !== "live"} onClick={record} data-motion-record><Camera className="h-4 w-4" /> تصوير</button>
              )}
              <button type="button" className="btn-ghost" disabled={phase === "rec" || phase === "busy"} onClick={() => fileRef.current?.click()} data-motion-from-video><Video className="h-4 w-4" /> من فيديو</button>
              <input ref={fileRef} type="file" accept="video/*" className="hidden" onChange={(e) => { fromVideo(e.target.files?.[0]); e.target.value = ""; }} data-motion-file />
            </div>
          </>
        )}
        {err && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800" data-motion-error>{err}</p>}
      </div>
    </Modal>
  );
}
