import { useMemo, useState } from "react";
import { ArrowLeft, CalendarDays, Rotate3d } from "lucide-react";
import { bookingDays, bookingMessage, bookingSlots } from "../../../functions/src/core/booking";
import { MEDIA_LABEL, MotionViewer, type MotionMedia } from "./Motion";
import { Modal } from "./ui";

/**
 * «احجز معاينة» on a listing's public page: the visitor picks one of the next four days and an hour, and the
 * request opens in WhatsApp to the office, already written (nothing is stored; the office books it in «المعاينات»).
 * When the listing has a 360° turn or an animated photo, a second button opens it full size.
 */
export function BookViewing({ phone, title, office, url, media, onSend }: { phone: string; title: string; office: string; url: string; media: MotionMedia | null; onSend: () => void }) {
  const days = useMemo(() => bookingDays(Date.now()), []);
  const slots = useMemo(() => bookingSlots(), []);
  const [day, setDay] = useState(0);
  const [hour, setHour] = useState(16);
  const [tour, setTour] = useState(false);
  const href = `https://wa.me/${phone}?text=${encodeURIComponent(bookingMessage(title, days[day], hour, url))}`;
  return (
    <section className="rounded-[24px] bg-ink-950 p-5 text-white shadow-md" data-book-viewing>
      <h2 className="no-rule flex items-center gap-2 text-lg font-bold !text-white"><CalendarDays className="h-5 w-5 text-white/70" /> احجز معاينة</h2>
      <p className="mt-1 text-sm leading-6 text-white/65">اختر اليوم والوقت المناسبين، ويصل طلبك إلى {office || "المكتب"} على واتساب ليؤكد الموعد.</p>
      <div className="mt-4 grid grid-cols-4 gap-2" role="radiogroup" aria-label="اليوم">
        {days.map((d, i) => (
          <button key={d.iso} type="button" role="radio" aria-checked={i === day} onClick={() => setDay(i)}
            className={`rounded-2xl px-1 py-2.5 text-center transition ${i === day ? "bg-white/[0.14] ring-1 ring-white/60" : "ring-1 ring-white/15 hover:bg-white/[0.06]"}`} data-book-day={d.iso}>
            <span className="block text-[11px] text-white/60">{d.weekday}</span>
            <span className="num mt-0.5 block text-xl font-bold leading-none">{d.day}</span>
          </button>
        ))}
      </div>
      <label className="mt-3 flex items-center gap-2 rounded-2xl px-3 py-1 ring-1 ring-white/15">
        <span className="shrink-0 text-sm text-white/60">الموعد:</span>
        <select className="min-h-[40px] min-w-0 flex-1 bg-transparent text-sm font-semibold text-white outline-none [&>option]:text-ink-900" value={hour} onChange={(e) => setHour(Number(e.target.value))} data-book-time>
          {slots.map((s) => <option key={s.hour} value={s.hour}>{s.label}</option>)}
        </select>
      </label>
      <a href={href} target="_blank" rel="noreferrer" onClick={onSend} className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#CBB07E] py-3 font-bold text-[#0B0D0C] transition hover:bg-[#D9C295]" data-book-send>
        أكّد موعد المعاينة <ArrowLeft className="h-4 w-4" />
      </a>
      {media && (
        <button type="button" onClick={() => setTour(true)} className="mt-2 flex w-full items-center justify-center gap-2 rounded-2xl py-3 text-sm font-semibold ring-1 ring-white/25 transition hover:bg-white/[0.06]" data-book-tour>
          <Rotate3d className="h-4 w-4" /> {MEDIA_LABEL[media.kind]}
        </button>
      )}
      {media && tour && (
        <Modal open title={MEDIA_LABEL[media.kind]} onClose={() => setTour(false)} wide>
          <MotionViewer media={media} />
        </Modal>
      )}
    </section>
  );
}
