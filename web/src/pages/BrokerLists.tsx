// Client lists (قوائم العملاء): the broker's own groups — VIP, investors, cash buyers… — to sort
// clients beyond their stage, filter by them and see them on each card.
import { addDoc, arrayRemove, arrayUnion, collection, deleteDoc, doc, orderBy, updateDoc, writeBatch } from "firebase/firestore";
import { Check, ListPlus, Plus, Settings2, Trash2 } from "lucide-react";
import { useState } from "react";
import { LIST_COLORS, MAX_LISTS, type Lead, type LeadList, type LeadListColor } from "../../../functions/src/core/broker";
import { ErrorNote, Modal } from "../components/ui";
import { db, errorText } from "../lib/firebase";
import { useCompanyCollection, type WithId } from "../lib/hooks";
import { useSession } from "../lib/session";

export const LIST_TONE: Record<LeadListColor, { dot: string; chip: string; on: string }> = {
  brand: { dot: "bg-brand-500", chip: "bg-brand-50 text-brand-800 ring-brand-200", on: "bg-brand-600 text-white ring-brand-600" },
  gold: { dot: "bg-[#D9B45A]", chip: "bg-[#FBF3DC] text-[#7A5B12] ring-[#EAD597]", on: "bg-[#B8922F] text-white ring-[#B8922F]" },
  rose: { dot: "bg-rose-500", chip: "bg-rose-50 text-rose-700 ring-rose-200", on: "bg-rose-600 text-white ring-rose-600" },
  violet: { dot: "bg-violet-500", chip: "bg-violet-50 text-violet-700 ring-violet-200", on: "bg-violet-600 text-white ring-violet-600" },
  sky: { dot: "bg-sky-500", chip: "bg-sky-50 text-sky-700 ring-sky-200", on: "bg-sky-600 text-white ring-sky-600" },
  green: { dot: "bg-saudi-500", chip: "bg-saudi-50 text-saudi-700 ring-saudi-200", on: "bg-saudi-600 text-white ring-saudi-600" },
  slate: { dot: "bg-slate-500", chip: "bg-slate-100 text-slate-700 ring-slate-200", on: "bg-slate-700 text-white ring-slate-700" },
};

/** Ready-made names offered when the office has no lists yet. */
const SUGGESTED: { name: string; color: LeadListColor }[] = [
  { name: "عملاء مميزون", color: "gold" },
  { name: "مستثمرون", color: "violet" },
  { name: "تمويل جاهز", color: "green" },
  { name: "عاجل", color: "rose" },
];

export type LeadListRow = WithId<LeadList>;

export function useLeadLists() {
  return useCompanyCollection<LeadList>("leadLists", [orderBy("createdAt")]);
}

const listsRef = (cid: string) => collection(db, "companies", cid, "leadLists");

async function createList(cid: string, name: string, color: LeadListColor) {
  return addDoc(listsRef(cid), { name: name.trim().slice(0, 30), color, createdAt: Date.now() } satisfies LeadList);
}

/** The filter row above the clients: one chip per list with its count. */
export function ListsBar({ leads, lists, active, onPick }: { leads: WithId<Lead>[]; lists: LeadListRow[]; active: string | null; onPick: (id: string | null) => void }) {
  const [managing, setManaging] = useState(false);
  return (
    <div className="mb-4 flex items-center gap-2" data-lists-bar>
      <div className="chips flex min-w-0 flex-1 items-center gap-1.5">
        <span className="shrink-0 text-xs font-semibold text-slate-500">القوائم</span>
        {lists.map((l) => {
          const n = leads.filter((x) => x.lists?.includes(l.id)).length;
          const on = active === l.id;
          const t = LIST_TONE[l.color] ?? LIST_TONE.slate;
          return (
            <button key={l.id} onClick={() => onPick(on ? null : l.id)} aria-pressed={on} className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold ring-1 transition ${on ? t.on : "bg-white text-slate-600 ring-slate-200 hover:ring-slate-300"}`} data-list-chip={l.name}>
              {!on && <span className={`h-2 w-2 rounded-full ${t.dot}`} aria-hidden="true" />}
              {l.name} <span className={`num ${on ? "text-white/80" : "text-slate-400"}`}>{n}</span>
            </button>
          );
        })}
        {!lists.length && <span className="text-xs text-slate-400">رتّب عملاءك في قوائم: مميزون، مستثمرون، تمويل جاهز…</span>}
      </div>
      <button className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-brand-700 ring-1 ring-slate-200 hover:ring-brand-300" onClick={() => setManaging(true)} data-lists-manage>
        {lists.length ? <><Settings2 className="h-3.5 w-3.5" /> إدارة</> : <><ListPlus className="h-3.5 w-3.5" /> إنشاء قوائم</>}
      </button>
      {managing && <ManageLists lists={lists} leads={leads} onClose={() => setManaging(false)} />}
    </div>
  );
}

function ColorPicker({ value, onChange }: { value: LeadListColor; onChange: (c: LeadListColor) => void }) {
  return (
    <div className="flex gap-1.5" role="radiogroup" aria-label="اللون">
      {LIST_COLORS.map((c) => (
        <button key={c} type="button" role="radio" aria-checked={value === c} aria-label={c} onClick={() => onChange(c)} className={`flex h-6 w-6 items-center justify-center rounded-full ${LIST_TONE[c].dot} ring-offset-2 transition ${value === c ? "ring-2 ring-ink-900" : "hover:scale-110"}`}>
          {value === c && <Check className="h-3.5 w-3.5 text-white" />}
        </button>
      ))}
    </div>
  );
}

function ManageLists({ lists, leads, onClose }: { lists: LeadListRow[]; leads: WithId<Lead>[]; onClose: () => void }) {
  const { cid } = useSession();
  const [name, setName] = useState("");
  const [color, setColor] = useState<LeadListColor>("brand");
  const [err, setErr] = useState<string | null>(null);
  const full = lists.length >= MAX_LISTS;
  async function add(n = name, c = color) {
    if (!n.trim() || full) return;
    if (lists.some((l) => l.name === n.trim())) return setErr("توجد قائمة بهذا الاسم.");
    setErr(null);
    try {
      await createList(cid!, n, c);
      setName("");
    } catch (e) {
      setErr(errorText(e));
    }
  }
  async function remove(l: LeadListRow) {
    const members = leads.filter((x) => x.lists?.includes(l.id));
    if (!confirm(members.length ? `حذف قائمة «${l.name}»؟ سيبقى عملاؤها (${members.length}) دون حذف.` : `حذف قائمة «${l.name}»؟`)) return;
    try {
      for (let i = 0; i < members.length; i += 400) {
        const b = writeBatch(db);
        for (const m of members.slice(i, i + 400)) b.update(doc(db, "companies", cid!, "leads", m.id), { lists: arrayRemove(l.id) });
        await b.commit();
      }
      await deleteDoc(doc(listsRef(cid!), l.id));
    } catch (e) {
      setErr(errorText(e));
    }
  }
  const save = (l: LeadListRow, patch: Partial<LeadList>) => updateDoc(doc(listsRef(cid!), l.id), patch).catch((e) => setErr(errorText(e)));
  return (
    <Modal open title="قوائم العملاء" onClose={onClose}>
      <div className="space-y-4" data-lists-modal>
        {lists.length > 0 && (
          <ul className="divide-y divide-slate-100 rounded-2xl ring-1 ring-slate-200">
            {lists.map((l) => (
              <li key={l.id} className="flex flex-wrap items-center gap-3 p-3" data-list-row>
                <input className="input min-w-0 flex-1 basis-40 py-1.5" defaultValue={l.name} maxLength={30} aria-label="اسم القائمة" onBlur={(e) => e.target.value.trim() && e.target.value.trim() !== l.name && save(l, { name: e.target.value.trim() })} />
                <ColorPicker value={l.color} onChange={(c) => save(l, { color: c })} />
                <button className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600" onClick={() => remove(l)} aria-label={`حذف ${l.name}`}><Trash2 className="h-4 w-4" /></button>
              </li>
            ))}
          </ul>
        )}
        {!full && (
          <form className="space-y-3 rounded-2xl bg-slate-50 p-3.5 ring-1 ring-slate-200/70" onSubmit={(e) => { e.preventDefault(); add(); }}>
            <div className="text-sm font-semibold">قائمة جديدة</div>
            <div className="flex gap-2">
              <input className="input flex-1" value={name} onChange={(e) => setName(e.target.value)} maxLength={30} placeholder="مثل: يدفع كاش، شمال الرياض" data-list-name />
              <button className="btn-primary" disabled={!name.trim()} data-list-add><Plus className="h-4 w-4" /> إضافة</button>
            </div>
            <ColorPicker value={color} onChange={setColor} />
          </form>
        )}
        {!lists.length && (
          <div>
            <div className="mb-2 text-xs text-slate-500">أو ابدأ بقوائم جاهزة:</div>
            <div className="flex flex-wrap gap-2">
              {SUGGESTED.map((s) => (
                <button key={s.name} className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ring-1 ${LIST_TONE[s.color].chip}`} onClick={() => add(s.name, s.color)} data-list-suggest>
                  <Plus className="h-3 w-3" /> {s.name}
                </button>
              ))}
            </div>
          </div>
        )}
        <ErrorNote text={err} />
        <div className="flex justify-end"><button className="btn-ghost" onClick={onClose}>تم</button></div>
      </div>
    </Modal>
  );
}

/** The lists a client is in, as small coloured chips on the card. */
export function LeadListChips({ lead, lists }: { lead: Lead; lists: LeadListRow[] }) {
  const mine = lists.filter((l) => lead.lists?.includes(l.id));
  if (!mine.length) return null;
  return (
    <span className="inline-flex flex-wrap gap-1" data-lead-lists>
      {mine.map((l) => <span key={l.id} className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${(LIST_TONE[l.color] ?? LIST_TONE.slate).chip}`}>{l.name}</span>)}
    </span>
  );
}

/** Put one client in or out of lists. */
export function ListPicker({ lead, lists, onClose }: { lead: WithId<Lead>; lists: LeadListRow[]; onClose: () => void }) {
  const { cid } = useSession();
  const [name, setName] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const ref = doc(db, "companies", cid!, "leads", lead.id);
  const toggle = (l: LeadListRow) => updateDoc(ref, { lists: lead.lists?.includes(l.id) ? arrayRemove(l.id) : arrayUnion(l.id) }).catch((e) => setErr(errorText(e)));
  async function addNew(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || lists.length >= MAX_LISTS) return;
    try {
      const r = await createList(cid!, name, LIST_COLORS[lists.length % LIST_COLORS.length]);
      await updateDoc(ref, { lists: arrayUnion(r.id) });
      setName("");
    } catch (e2) {
      setErr(errorText(e2));
    }
  }
  return (
    <Modal open title={`قوائم ${lead.name}`} onClose={onClose}>
      <div className="space-y-4" data-list-picker>
        {lists.length > 0 ? (
          <div className="grid gap-2 sm:grid-cols-2">
            {lists.map((l) => {
              const on = !!lead.lists?.includes(l.id);
              const t = LIST_TONE[l.color] ?? LIST_TONE.slate;
              return (
                <button key={l.id} type="button" role="checkbox" aria-checked={on} onClick={() => toggle(l)} className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-start text-sm font-semibold ring-1 transition ${on ? t.chip : "bg-white text-slate-600 ring-slate-200 hover:ring-slate-300"}`} data-pick-list={l.name}>
                  <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md ${on ? t.dot : "ring-1 ring-slate-300"}`}>{on && <Check className="h-3.5 w-3.5 text-white" />}</span>
                  {l.name}
                </button>
              );
            })}
          </div>
        ) : <p className="text-sm text-slate-500">لا قوائم بعد. أنشئ أول قائمة:</p>}
        {lists.length < MAX_LISTS && (
          <form className="flex gap-2" onSubmit={addNew}>
            <input className="input flex-1" value={name} onChange={(e) => setName(e.target.value)} maxLength={30} placeholder="قائمة جديدة وإضافته إليها" data-pick-new />
            <button className="btn-ghost" disabled={!name.trim()}><Plus className="h-4 w-4" /> إضافة</button>
          </form>
        )}
        <ErrorNote text={err} />
        <div className="flex justify-end"><button className="btn-primary" onClick={onClose}>تم</button></div>
      </div>
    </Modal>
  );
}
