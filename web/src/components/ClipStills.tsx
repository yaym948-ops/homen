import { useEffect, useMemo, useState } from "react";
import { Check, Film, Loader2 } from "lucide-react";
import { pickStills, sharpness, signature, type Still } from "../../../functions/src/core/stills";
import { ErrorNote, Modal } from "./ui";

/** Frames read from the clip, spread over its whole length. */
const SAMPLES = 24;
/** Frames offered to choose from. */
const OFFER = 12;
/** Width of the small grey copy each frame is judged on. */
const PROBE = 160;
/** Longest side of a kept frame (the gallery shrinks it again on adding, like any photo). */
const SIDE = 1280;

interface Frame extends Still { blob: Blob }

/** Reads `SAMPLES` frames from a clip: each one's sharpness and look (for choosing) and a JPEG of it. */
async function readClip(file: File, onStep: (k: number) => void): Promise<Frame[]> {
  const url = URL.createObjectURL(file);
  const v = document.createElement("video");
  v.muted = true; v.playsInline = true; v.preload = "auto"; v.src = url;
  try {
    await new Promise<void>((ok, no) => { v.onloadeddata = () => ok(); v.onerror = () => no(new Error("تعذّرت قراءة المقطع. جرّب مقطعاً آخر (MP4 أو MOV).")); });
    let dur = v.duration;
    if (!isFinite(dur)) { v.currentTime = 1e7; await new Promise((ok) => { v.onseeked = ok; }); dur = v.duration; }
    if (!isFinite(dur) || dur <= 0) throw new Error("تعذّرت قراءة مدة المقطع.");
    const vw = v.videoWidth, vh = v.videoHeight;
    const ph = Math.max(1, Math.round((PROBE * vh) / vw));
    const probe = document.createElement("canvas"); probe.width = PROBE; probe.height = ph;
    const pg = probe.getContext("2d", { willReadFrequently: true })!;
    const k = Math.min(1, SIDE / Math.max(vw, vh));
    const full = document.createElement("canvas"); full.width = Math.round(vw * k); full.height = Math.round(vh * k);
    const fg = full.getContext("2d")!;
    const out: Frame[] = [];
    for (let i = 0; i < SAMPLES; i++) {
      const t = Math.min(dur - 0.05, (dur * (i + 0.5)) / SAMPLES);
      v.currentTime = Math.max(0, t);
      await new Promise((ok) => { v.onseeked = ok; });
      pg.drawImage(v, 0, 0, PROBE, ph);
      const px = pg.getImageData(0, 0, PROBE, ph).data;
      const gray = new Float32Array(PROBE * ph);
      for (let j = 0; j < gray.length; j++) gray[j] = 0.299 * px[j * 4] + 0.587 * px[j * 4 + 1] + 0.114 * px[j * 4 + 2];
      fg.drawImage(v, 0, 0, full.width, full.height);
      const blob = await new Promise<Blob | null>((ok) => full.toBlob(ok, "image/jpeg", 0.9));
      if (blob) out.push({ t, sharp: sharpness(gray, PROBE, ph), sig: signature(gray, PROBE, ph), blob });
      onStep(i + 1);
    }
    return out;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * «صور من مقطع»: a phone clip becomes still photos. The clearest, distinct frames are offered in a grid; the office
 * ticks the ones to keep (up to the free places) and they join the gallery as ordinary photos. Everything happens on
 * the device: the clip itself is neither uploaded nor kept.
 */
export function ClipStills({ file, room, onAdd, onClose }: { file: File; room: number; onAdd: (photos: Blob[]) => Promise<void>; onClose: () => void }) {
  const [step, setStep] = useState(0);
  const [offer, setOffer] = useState<Frame[] | null>(null);
  const [chosen, setChosen] = useState<number[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let stop = false;
    readClip(file, (k) => { if (!stop) setStep(k); })
      .then((fr) => {
        if (stop) return;
        const picked = pickStills(fr, OFFER).map((i) => fr[i]);
        if (!picked.length) setErr("لم نجد لقطات واضحة في المقطع. جرّب تصويراً أبطأ وأثبت.");
        setOffer(picked);
      })
      .catch((e) => { if (!stop) setErr(e instanceof Error ? e.message : "تعذّرت قراءة المقطع."); });
    return () => { stop = true; };
  }, [file]);
  const urls = useMemo(() => (offer ?? []).map((f) => URL.createObjectURL(f.blob)), [offer]);
  useEffect(() => () => urls.forEach((u) => URL.revokeObjectURL(u)), [urls]);
  const toggle = (i: number) => setChosen((c) => (c.includes(i) ? c.filter((x) => x !== i) : c.length < room ? [...c, i] : c));
  async function add() {
    if (!offer || !chosen.length) return;
    setBusy(true);
    try {
      await onAdd([...chosen].sort((a, b) => a - b).map((i) => offer[i].blob));
      onClose();
    } catch (e) { setErr(e instanceof Error ? e.message : "تعذّرت إضافة الصور."); setBusy(false); }
  }
  return (
    <Modal open title="صور من مقطع" onClose={onClose}>
      <div className="space-y-4" data-clip-stills>
        {!offer && !err && (
          <div className="flex flex-col items-center gap-3 py-8 text-center" data-clip-reading>
            <Film className="h-8 w-8 text-brand-700" />
            <p className="text-sm text-slate-600">نقرأ المقطع ونختار أوضح لقطاته…</p>
            <div className="h-1.5 w-56 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-brand-700 transition-all" style={{ width: `${(step / SAMPLES) * 100}%` }} /></div>
            <p className="text-xs text-slate-400">المقطع يبقى على جهازك ولا يُرفع.</p>
          </div>
        )}
        <ErrorNote text={err} />
        {offer && offer.length > 0 && (
          <>
            <p className="text-sm text-slate-600">اختر الصور التي تريدها في المعرض. تظهر كصور عادية ويمكنك حذف أي منها لاحقاً.</p>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4" data-clip-grid>
              {offer.map((f, i) => {
                const on = chosen.includes(i);
                return (
                  <button key={f.t} type="button" onClick={() => toggle(i)} aria-pressed={on} disabled={!on && chosen.length >= room}
                    className={`relative aspect-square overflow-hidden rounded-xl ring-2 transition disabled:opacity-40 ${on ? "ring-brand-700" : "ring-transparent hover:ring-lavender-300"}`} data-clip-still={i} data-clip-t={f.t.toFixed(1)}>
                    <img src={urls[i]} alt="" className="h-full w-full object-cover" />
                    {on && <span className="absolute end-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-brand-700 text-white shadow"><Check className="h-4 w-4" /></span>}
                  </button>
                );
              })}
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm text-slate-500" data-clip-count>اخترت <span className="num font-bold text-ink-900">{chosen.length}</span> من <span className="num">{room}</span> متاحة</span>
              <button type="button" className="btn-primary" disabled={!chosen.length || busy} onClick={add} data-clip-add>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null} أضف إلى الصور
              </button>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
