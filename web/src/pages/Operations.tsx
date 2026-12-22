import { addDoc, collection, doc, orderBy, updateDoc, where } from "firebase/firestore";
import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { useState } from "react";
import { Badge, Empty, ErrorNote, Field, Modal, PageHeader } from "../components/ui";
import { db, errorText } from "../lib/firebase";
import { storage } from "../lib/storage";
import { TASK_STATUS, addDays, todayRiyadh, type CleaningTask, type TaskStatus, type Unit } from "../lib/format";
import { useCompanyCollection, type WithId } from "../lib/hooks";
import { useSession } from "../lib/session";

export function Tasks() {
  const today = todayRiyadh();
  const [range, setRange] = useState<"today" | "week" | "all">("week");
  const until = range === "today" ? today : range === "week" ? addDays(today, 7) : addDays(today, 60);
  const { rows, loading } = useCompanyCollection<CleaningTask>(
    "tasks",
    [where("status", "in", ["pending", "in_progress"]), where("date", "<=", until), orderBy("date")],
    [until],
  );
  const { rows: units } = useCompanyCollection<Unit>("units");
  const [open, setOpen] = useState(false);
  const [doneTask, setDoneTask] = useState<WithId<CleaningTask> | null>(null);
  const { cid } = useSession();
  const setStatus = (id: string, status: TaskStatus) => updateDoc(doc(db, "companies", cid, "tasks", id), { status });

  return (
    <div>
      <PageHeader
        title="مهام التنظيف"
        subtitle="تُنشأ تلقائياً بعد خروج النزيل ومن طلبات الخدمات المدفوعة"
        actions={<button className="btn-ghost" onClick={() => setOpen(true)}>+ مهمة يدوية</button>}
      />
      <div className="mb-4 flex gap-2">
        {([["today", "اليوم"], ["week", "7 أيام"], ["all", "الكل"]] as const).map(([k, l]) => (
          <button key={k} onClick={() => setRange(k)} className={`rounded px-4 py-1.5 text-sm font-semibold ${range === k ? "bg-ink-950 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200"}`}>{l}</button>
        ))}
      </div>
      {!loading && rows.length === 0 ? (
        <Empty>لا توجد مهام مفتوحة.</Empty>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {rows.map((t) => {
            const late = t.date < today;
            return (
              <div key={t.id} className={`card ${late ? "border-amber-300" : ""}`}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold">{t.unitName}</div>
                    <div className="text-sm text-slate-500">{t.title}</div>
                  </div>
                  <Badge tone={TASK_STATUS[t.status].tone}>{TASK_STATUS[t.status].label}</Badge>
                </div>
                <div className={`mt-2 text-sm ${late ? "font-semibold text-amber-700" : "text-slate-600"}`}>
                  <span className="num">{t.date}</span>{t.date === today ? " · اليوم" : late ? " · متأخرة" : ""}
                </div>
                {t.notes && <p className="mt-2 text-xs text-slate-500">{t.notes}</p>}
                <div className="mt-4 flex gap-2">
                  {t.status === "pending" && <button className="btn-ghost flex-1" onClick={() => setStatus(t.id, "in_progress")}>بدء</button>}
                  <button className="btn-saudi flex-1" onClick={() => setDoneTask(t)}>إنهاء مع الصور</button>
                </div>
              </div>
            );
          })}
        </div>
      )}
      <TaskForm open={open} onClose={() => setOpen(false)} units={units} />
      <DoneModal task={doneTask} onClose={() => setDoneTask(null)} />
    </div>
  );
}

function TaskForm({ open, onClose, units }: { open: boolean; onClose: () => void; units: WithId<Unit>[] }) {
  const { cid } = useSession();
  const [f, setF] = useState({ unitId: "", date: todayRiyadh(), title: "تنظيف", notes: "" });
  const [err, setErr] = useState<string | null>(null);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    const unit = units.find((u) => u.id === f.unitId);
    if (!unit) return setErr("اختر الوحدة");
    try {
      const t: CleaningTask = { unitId: unit.id, unitName: unit.name, date: f.date, origin: "service", title: f.title, notes: f.notes, status: "pending", createdAt: Date.now() };
      await addDoc(collection(db, "companies", cid, "tasks"), t);
      onClose();
    } catch (e) {
      setErr(errorText(e));
    }
  }
  return (
    <Modal open={open} title="مهمة يدوية" onClose={onClose}>
      <form onSubmit={save} className="space-y-3">
        <Field label="الوحدة">
          <select className="input" value={f.unitId} onChange={(e) => setF({ ...f, unitId: e.target.value })} required>
            <option value="">اختر</option>
            {units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
        </Field>
        <Field label="التاريخ"><input className="input num" type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} required /></Field>
        <Field label="العنوان"><input className="input" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} required /></Field>
        <Field label="ملاحظات"><textarea className="input" rows={2} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
        <ErrorNote text={err} />
        <button className="btn-primary w-full">حفظ</button>
      </form>
    </Modal>
  );
}

function DoneModal({ task, onClose }: { task: WithId<CleaningTask> | null; onClose: () => void }) {
  const { cid } = useSession();
  const [files, setFiles] = useState<File[]>([]);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function save() {
    if (!task) return;
    setBusy(true);
    setErr(null);
    try {
      const urls: string[] = [];
      for (const [i, f] of files.entries()) {
        const path = `companies/${cid}/tasks/${task.id}-${Date.now()}-${i}.${(f.name.split(".").pop() || "jpg").replace(/\W/g, "")}`;
        await uploadBytes(ref(storage, path), f, { contentType: f.type });
        urls.push(await getDownloadURL(ref(storage, path)));
      }
      await updateDoc(doc(db, "companies", cid, "tasks", task.id), {
        status: "done",
        doneAt: Date.now(),
        photoUrls: [...(task.photoUrls || []), ...urls],
        notes: [task.notes, notes].filter(Boolean).join("\n"),
      });
      setFiles([]);
      setNotes("");
      onClose();
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal open={!!task} title={`إنهاء: ${task?.unitName ?? ""}`} onClose={onClose}>
      <div className="space-y-3">
        <Field label="صور بعد التنظيف" hint="تحفظ مع المهمة كدليل على حالة الوحدة">
          <input className="input" type="file" accept="image/*" multiple capture="environment" onChange={(e) => setFiles(Array.from(e.target.files || []).slice(0, 10))} />
        </Field>
        <Field label="ملاحظات (أضرار، نواقص)"><textarea className="input" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
        <ErrorNote text={err} />
        <button className="btn-saudi w-full" disabled={busy} onClick={save}>{busy ? "جارٍ الرفع…" : "تأكيد الإنهاء"}</button>
      </div>
    </Modal>
  );
}
