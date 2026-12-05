import { Loader2, ScanText } from "lucide-react";
import { useRef, useState } from "react";
import { call, errorText } from "../lib/firebase";

/**
 * "Read from photo": the agent picks a photo or PDF of a lease or invoice; it is read on the server
 * and the form is filled for review. The same file is handed back so it is also kept as the attachment.
 */

const MAX_PDF = 7 * 1024 * 1024;

/** Photos are scaled down to ~1800px JPEG: smaller upload, fewer tokens, same legibility. */
async function toPayload(file: File): Promise<{ data: string; mediaType: string }> {
  if (file.type === "application/pdf") {
    if (file.size > MAX_PDF) throw new Error("ملف PDF أكبر من 7 ميجابايت؛ صوّر الصفحة الأولى بدلاً منه");
    return { data: await b64(file), mediaType: "application/pdf" };
  }
  if (!file.type.startsWith("image/")) throw new Error("اختر صورة أو PDF");
  const img = await createImageBitmap(file).catch(() => null);
  if (!img) {
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) throw new Error("صيغة الصورة غير مدعومة؛ استخدم JPG أو PNG");
    return { data: await b64(file), mediaType: file.type };
  }
  const scale = Math.min(1, 1800 / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * scale);
  c.height = Math.round(img.height * scale);
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff";
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(img, 0, 0, c.width, c.height);
  const blob: Blob = await new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("تعذّرت معالجة الصورة"))), "image/jpeg", 0.85));
  return { data: await b64(blob), mediaType: "image/jpeg" };
}

function b64(b: Blob): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result).split(",")[1] || "");
    r.onerror = () => rej(new Error("تعذّرت قراءة الملف"));
    r.readAsDataURL(b);
  });
}

/** Reads one photo or PDF on the server and returns the draft for the form. */
export async function readFile<T>(kind: "contract" | "invoice", file: File): Promise<T> {
  const payload = await toPayload(file);
  return (await call<unknown, { draft: T }>("readDocument")({ kind, ...payload })).draft;
}

export function ReadDocButton<T extends { missing: string[] }>({
  kind, label, onDraft,
}: { kind: "contract" | "invoice"; label: string; onDraft: (draft: T, file: File) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  async function pick(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setNote(null);
    try {
      const draft = await readFile<T>(kind, file);
      onDraft(draft, file);
      setNote(
        draft.missing.length
          ? { ok: false, text: `قُرئ المستند. لم يظهر بوضوح: ${draft.missing.join("، ")} — أكملها وراجع الباقي قبل الحفظ.` }
          : { ok: true, text: "قُرئ المستند وعُبّئت الحقول. راجعها قبل الحفظ." },
      );
    } catch (e) {
      setNote({ ok: false, text: errorText(e) });
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }
  return (
    <div className="rounded-2xl border border-dashed border-brand-300 bg-brand-50/60 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm">
          <div className="font-semibold text-ink-900">{label}</div>
          <div className="text-xs text-slate-500">صوّر المستند أو ارفع PDF، وتُعبّأ الحقول تلقائياً لتراجعها.</div>
        </div>
        <button type="button" className="btn-primary" disabled={busy} onClick={() => input.current?.click()}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ScanText className="h-4 w-4" />} {busy ? "نقرأ المستند…" : "قراءة من صورة"}
        </button>
      </div>
      <input ref={input} type="file" accept="image/*,application/pdf" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
      {note && <p className={`mt-3 text-xs ${note.ok ? "text-saudi-600" : "text-amber-700"}`}>{note.text}</p>}
    </div>
  );
}
