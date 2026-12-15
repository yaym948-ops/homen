// Client lists (قوائم العملاء): the broker's own groups — VIP, investors, cash buyers… — to sort
// clients beyond their stage, filter by them and see them on each card.
import { addDoc, arrayRemove, arrayUnion, collection, deleteDoc, deleteField, doc, orderBy, updateDoc, writeBatch } from "firebase/firestore";
import { ArrowLeftRight, Check, CheckCircle2, Copy, ListPlus, MessageCircle, Plus, Settings2, SkipForward, Trash2 } from "lucide-react";
import { useState } from "react";
import { LIST_COLORS, MAX_LISTS, NAME_TOKEN, broadcastTemplate, isOpenLead, leadWhatsAppUrl, personalize, type Lead, type LeadList, type LeadListColor, type LeadStatus } from "../../../functions/src/core/broker";
import { ErrorNote, Modal } from "../components/ui";
import { db, errorText } from "../lib/firebase";
import { phoneText } from "../lib/format";
import { LEAD_STAGE } from "./BrokerViewings";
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

/** Ready-made lists offered until the office has created them. */
const SUGGESTED: { name: string; color: LeadListColor }[] = [
  { name: "عملاء مميزون", color: "gold" },
  { name: "مستثمرون", color: "violet" },
  { name: "تمويل جاهز", color: "green" },
  { name: "عاجل", color: "rose" },
  { name: "يدفع كاش", color: "brand" },
  { name: "دعم سكني", color: "sky" },
  { name: "مستأجرون", color: "sky" },
  { name: "شركات", color: "slate" },
  { name: "عائلات", color: "brand" },
  { name: "متابعة لاحقاً", color: "slate" },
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
        {!full && SUGGESTED.some((s) => !lists.some((l) => l.name === s.name)) && (
          <div>
            <div className="mb-2 text-xs text-slate-500">{lists.length ? "قوائم جاهزة بضغطة:" : "أو ابدأ بقوائم جاهزة:"}</div>
            <div className="flex flex-wrap gap-2">
              {SUGGESTED.filter((s) => !lists.some((l) => l.name === s.name)).map((s) => (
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

/* ───────── Acting on a whole list ───────── */

const leadRef = (cid: string, id: string) => doc(db, "companies", cid, "leads", id);

/** Runs one update per client in batches (Firestore allows 500 writes per batch). */
async function eachLead(cid: string, rows: WithId<Lead>[], patch: (x: WithId<Lead>) => Record<string, unknown>) {
  for (let i = 0; i < rows.length; i += 400) {
    const b = writeBatch(db);
    for (const x of rows.slice(i, i + 400)) b.update(leadRef(cid, x.id), patch(x));
    await b.commit();
  }
}

/** Shown above the clients while a list is picked: message, move, copy or tag all of them at once. */
export function ListActions({ list, members, lists, company }: { list: LeadListRow; members: WithId<Lead>[]; lists: LeadListRow[]; company?: string }) {
  const [mode, setMode] = useState<"send" | "stage" | "tag" | null>(null);
  const [copied, setCopied] = useState(false);
  const t = LIST_TONE[list.color] ?? LIST_TONE.slate;
  async function copy() {
    const text = members.map((m) => `${m.name}\t${phoneText(m.phone)}`).join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      prompt("انسخ الأرقام:", text);
    }
  }
  if (!members.length) return null;
  const btn = "inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition";
  return (
    <>
    <div className={`mb-4 flex flex-wrap items-center gap-2 rounded-2xl p-2.5 ring-1 ${t.chip}`} data-list-actions>
      <div className="flex min-w-0 flex-1 basis-40 items-center gap-2 px-1 text-sm font-bold">
        <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${t.dot}`} aria-hidden="true" />
        <span className="truncate">{list.name}</span>
        <span className="num shrink-0 text-xs font-semibold opacity-70">{members.length} {members.length === 1 ? "عميل" : members.length <= 10 ? "عملاء" : "عميلاً"}</span>
      </div>
      <div className="grid w-full grid-cols-2 gap-1.5 sm:flex sm:w-auto sm:flex-wrap">
        <button className={`${btn} bg-saudi-600 text-white hover:bg-saudi-700`} onClick={() => setMode("send")} data-list-broadcast><MessageCircle className="h-3.5 w-3.5" /> رسالة للجميع</button>
        <button className={`${btn} bg-white text-ink-900 ring-1 ring-black/5 hover:ring-black/15`} onClick={() => setMode("stage")} data-list-stage><ArrowLeftRight className="h-3.5 w-3.5" /> نقل لمرحلة</button>
        <button className={`${btn} bg-white text-ink-900 ring-1 ring-black/5 hover:ring-black/15`} onClick={() => setMode("tag")} data-list-tag><ListPlus className="h-3.5 w-3.5" /> لقائمة أخرى</button>
        <button className={`${btn} bg-white text-ink-900 ring-1 ring-black/5 hover:ring-black/15`} onClick={copy} data-list-copy>{copied ? <><Check className="h-3.5 w-3.5 text-saudi-600" /> نُسخت</> : <><Copy className="h-3.5 w-3.5" /> نسخ الأرقام</>}</button>
      </div>
    </div>
      {mode === "send" && <Broadcast list={list} members={members} company={company} onClose={() => setMode(null)} />}
      {mode === "stage" && <MoveStage list={list} members={members} onClose={() => setMode(null)} />}
      {mode === "tag" && <TagAll list={list} members={members} lists={lists} onClose={() => setMode(null)} />}
    </>
  );
}

/**
 * One WhatsApp message to every open client in the list. wa.me can only open one chat at a
 * time, so it walks the list: open the chat with the message ready, send it there, come back
 * for the next one. Each client opened counts as contacted.
 */
function Broadcast({ list, members, company, onClose }: { list: LeadListRow; members: WithId<Lead>[]; company?: string; onClose: () => void }) {
  const { cid } = useSession();
  const queue = members.filter((m) => isOpenLead(m.status));
  const skippedClosed = members.length - queue.length;
  const [text, setText] = useState(() => broadcastTemplate(company));
  const [started, setStarted] = useState(false);
  const [done, setDone] = useState<Record<string, "sent" | "skip">>({});
  const next = queue.find((m) => !done[m.id]);
  const sentCount = Object.values(done).filter((v) => v === "sent").length;
  const ready = text.replace(NAME_TOKEN, "").trim().length > 12;
  function opened(m: WithId<Lead>) {
    setDone((d) => ({ ...d, [m.id]: "sent" }));
    void updateDoc(leadRef(cid!, m.id), { contactedAt: Date.now(), ...(m.status === "new" ? { status: "contacted" } : {}) }).catch(() => undefined);
  }
  return (
    <Modal open title={`رسالة لقائمة «${list.name}»`} onClose={onClose}>
      <div className="space-y-4" data-broadcast>
        {!started ? (
          <>
            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label className="text-sm font-semibold" htmlFor="bc-text">نص الرسالة</label>
                <button type="button" className="rounded-full bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-700 ring-1 ring-brand-200 hover:bg-brand-100" onClick={() => setText((v) => v + NAME_TOKEN)} data-broadcast-token>+ اسم العميل</button>
              </div>
              <textarea id="bc-text" className="input min-h-32 leading-7" value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} placeholder="اكتب العرض أو الخبر الذي تريد إرساله" data-broadcast-text />
              <p className="mt-1 text-xs text-slate-500">يُستبدل <b className="text-brand-700">{NAME_TOKEN}</b> باسم كل عميل.</p>
            </div>
            {queue[0] && (
              <div className="rounded-2xl bg-[#e7fbe4] p-3.5 text-sm leading-7 text-[#0b2321] ring-1 ring-[#c8eec2] dark:bg-[#e7fbe4]" data-broadcast-preview>
                <div className="mb-1 text-[11px] font-semibold text-[#3d6b3a]">كما ستصل إلى {queue[0].name}</div>
                <div className="whitespace-pre-line">{personalize(text, queue[0]) || "…"}</div>
              </div>
            )}
            <div className="text-xs text-slate-500">
              تصل إلى <span className="num font-semibold text-ink-900">{queue.length}</span> {queue.length === 1 ? "عميل" : "عملاء"}{skippedClosed > 0 && <> · يُستثنى <span className="num">{skippedClosed}</span> أُغلق طلبهم</>}
            </div>
            <div className="flex justify-end gap-2">
              <button className="btn-ghost" onClick={onClose}>إلغاء</button>
              <button className="btn-saudi" disabled={!ready || !queue.length} onClick={() => setStarted(true)} data-broadcast-start><MessageCircle className="h-4 w-4" /> ابدأ الإرسال</button>
            </div>
          </>
        ) : (
          <>
            <div>
              <div className="mb-1.5 flex justify-between text-xs font-semibold text-slate-500"><span>أُرسلت <span className="num">{sentCount}</span> من <span className="num">{queue.length}</span></span>{!next && <span className="text-saudi-700">اكتمل</span>}</div>
              <div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-saudi-500 transition-all" style={{ width: `${(Object.keys(done).length / Math.max(1, queue.length)) * 100}%` }} /></div>
            </div>
            {next ? (
              <div className="rounded-2xl bg-slate-50 p-4 ring-1 ring-slate-200/70" data-broadcast-next={next.name}>
                <div className="text-xs text-slate-500">التالي</div>
                <div className="mt-0.5 font-bold">{next.name} <span className="num ms-1 text-sm font-normal text-slate-500" dir="ltr">{phoneText(next.phone)}</span></div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <a className="btn-saudi flex-1 justify-center" href={leadWhatsAppUrl(next.phone, personalize(text, next))} target="_blank" rel="noreferrer" onClick={() => opened(next)} data-broadcast-send><MessageCircle className="h-4 w-4" /> افتح واتساب {next.name.split(/\s+/)[0]}</a>
                  <button className="btn-ghost" onClick={() => setDone((d) => ({ ...d, [next.id]: "skip" }))} data-broadcast-skip><SkipForward className="h-4 w-4" /> تخطٍّ</button>
                </div>
                <p className="mt-2.5 text-xs text-slate-500">تُفتح المحادثة والرسالة جاهزة: اضغط إرسال في واتساب ثم ارجع هنا للعميل التالي.</p>
              </div>
            ) : (
              <div className="flex items-center gap-3 rounded-2xl bg-saudi-50 p-4 text-saudi-800 ring-1 ring-saudi-200" data-broadcast-done>
                <CheckCircle2 className="h-6 w-6 shrink-0" />
                <div className="text-sm"><b>انتهت القائمة.</b> فُتحت محادثة <span className="num">{sentCount}</span> {sentCount === 1 ? "عميل" : "عملاء"} وسُجّل التواصل معهم.</div>
              </div>
            )}
            <ul className="max-h-48 divide-y divide-slate-100 overflow-y-auto rounded-2xl text-sm ring-1 ring-slate-200" data-broadcast-queue>
              {queue.map((m) => (
                <li key={m.id} className={`flex items-center gap-2 px-3 py-2 ${m.id === next?.id ? "bg-brand-50/60 font-semibold" : ""}`}>
                  <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${done[m.id] === "sent" ? "bg-saudi-500 text-white" : done[m.id] === "skip" ? "bg-slate-200 text-slate-500" : "ring-1 ring-slate-300"}`}>{done[m.id] === "sent" ? <Check className="h-3 w-3" /> : done[m.id] === "skip" ? <SkipForward className="h-3 w-3" /> : null}</span>
                  <span className="min-w-0 flex-1 truncate">{m.name}</span>
                  {done[m.id] !== "sent" && m.id !== next?.id && <a className="text-xs font-semibold text-saudi-700 hover:underline" href={leadWhatsAppUrl(m.phone, personalize(text, m))} target="_blank" rel="noreferrer" onClick={() => opened(m)}>إرسال</a>}
                </li>
              ))}
            </ul>
            <div className="flex justify-between gap-2">
              <button className="btn-ghost text-xs" onClick={() => setStarted(false)}>تعديل الرسالة</button>
              <button className="btn-primary" onClick={onClose}>{next ? "إغلاق" : "تم"}</button>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}

/** Moves every client in the list to one stage (not «لم يكمل», which asks for a reason per client). */
function MoveStage({ list, members, onClose }: { list: LeadListRow; members: WithId<Lead>[]; onClose: () => void }) {
  const { cid } = useSession();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const stages = (Object.keys(LEAD_STAGE) as LeadStatus[]).filter((s) => s !== "lost");
  async function move(s: LeadStatus) {
    const rows = members.filter((m) => m.status !== s);
    if (!rows.length) return onClose();
    setBusy(true);
    try {
      await eachLead(cid!, rows, (m) => ({ status: s, lostReason: deleteField(), ...(m.status === "new" && s !== "new" ? { contactedAt: Date.now() } : {}) }));
      onClose();
    } catch (e) {
      setErr(errorText(e));
      setBusy(false);
    }
  }
  return (
    <Modal open title={`نقل عملاء «${list.name}» إلى مرحلة`} onClose={onClose}>
      <div className="space-y-3" data-move-stage>
        <p className="text-sm text-slate-500">ينتقل <span className="num font-semibold text-ink-900">{members.length}</span> {members.length === 1 ? "عميل" : "عملاء"} كلهم إلى المرحلة التي تختارها.</p>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {stages.map((s) => {
            const n = members.filter((m) => m.status === s).length;
            return (
              <button key={s} disabled={busy} onClick={() => move(s)} className="flex items-center justify-between gap-2 rounded-xl bg-white px-3.5 py-3 text-start text-sm font-semibold ring-1 ring-slate-200 transition hover:ring-brand-300 disabled:opacity-50" data-move-to={s}>
                <span className="flex items-center gap-2"><span className={`h-2.5 w-2.5 rounded-full ${LEAD_STAGE[s].bar}`} />{LEAD_STAGE[s].label}</span>
                {n > 0 && <span className="num text-xs font-normal text-slate-400">{n} فيها الآن</span>}
              </button>
            );
          })}
        </div>
        <ErrorNote text={err} />
        <div className="flex justify-end"><button className="btn-ghost" onClick={onClose}>إلغاء</button></div>
      </div>
    </Modal>
  );
}

/** Adds every client in this list to another list too. */
function TagAll({ list, members, lists, onClose }: { list: LeadListRow; members: WithId<Lead>[]; lists: LeadListRow[]; onClose: () => void }) {
  const { cid } = useSession();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const others = lists.filter((l) => l.id !== list.id);
  async function tag(l: LeadListRow) {
    const rows = members.filter((m) => !m.lists?.includes(l.id));
    setBusy(true);
    try {
      await eachLead(cid!, rows, () => ({ lists: arrayUnion(l.id) }));
      onClose();
    } catch (e) {
      setErr(errorText(e));
      setBusy(false);
    }
  }
  return (
    <Modal open title={`إضافة عملاء «${list.name}» لقائمة أخرى`} onClose={onClose}>
      <div className="space-y-3" data-tag-all>
        {others.length ? (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {others.map((l) => {
              const t = LIST_TONE[l.color] ?? LIST_TONE.slate;
              const missing = members.filter((m) => !m.lists?.includes(l.id)).length;
              return (
                <button key={l.id} disabled={busy || !missing} onClick={() => tag(l)} className={`flex items-center justify-between gap-2 rounded-xl px-3.5 py-3 text-start text-sm font-semibold ring-1 transition disabled:opacity-50 ${t.chip}`} data-tag-to={l.name}>
                  <span className="flex items-center gap-2"><span className={`h-2.5 w-2.5 rounded-full ${t.dot}`} />{l.name}</span>
                  <span className="num text-xs font-normal opacity-70">{missing ? `+${missing}` : "كلهم فيها"}</span>
                </button>
              );
            })}
          </div>
        ) : <p className="text-sm text-slate-500">لا قوائم أخرى بعد. أنشئ قائمة من زر «إدارة».</p>}
        <ErrorNote text={err} />
        <div className="flex justify-end"><button className="btn-ghost" onClick={onClose}>إلغاء</button></div>
      </div>
    </Modal>
  );
}
