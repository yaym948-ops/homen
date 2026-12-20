import { where } from "firebase/firestore";
import { Building2, CornerDownLeft, DoorOpen, FilePlus2, FileText, Landmark, Plus, Search, UserPlus, UserRound, Wallet, X, type LucideIcon } from "lucide-react";
import { ListingSign } from "./AppIcons";
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { searchScore } from "../../../functions/src/core/search";
import type { Lead, Listing } from "../../../functions/src/core/broker";
import { useCompanyCollection } from "../lib/hooks";
import type { Contract, OwnerAccount, Property, Unit } from "../lib/format";
import type { NavItem } from "./nav";

const OPEN_EVENT = "homen:palette";
/** Opens quick search from anywhere (buttons, the mobile bar). */
export const openPalette = () => window.dispatchEvent(new Event(OPEN_EVENT));

interface Hit { key: string; group: string; title: string; sub?: string; icon: LucideIcon; to: string; score: number; tone?: string }

const GROUP_ORDER = ["إجراءات", "الصفحات", "المستأجرون والعقود", "الوحدات", "العقارات", "الملاك", "العروض", "العملاء"];
const UNIT_STATUS: Record<string, string> = { vacant: "شاغرة", rented: "مؤجرة", maintenance: "صيانة", cleaning: "تنظيف" };

/** ⌘K / Ctrl+K / «/»: one box to jump to any tenant, unit, property, owner, listing, client or page. */
export function CommandPalette({ pages, canAct }: { pages: NavItem[]; canAct: boolean }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && (e.target.closest("input, textarea, select, [contenteditable=true]") !== null);
      if ((e.key === "k" || e.key === "K") && (e.metaKey || e.ctrlKey)) { e.preventDefault(); setOpen((v) => !v); }
      else if (e.key === "/" && !typing && !open) { e.preventDefault(); setOpen(true); }
    };
    const onOpen = () => setOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener(OPEN_EVENT, onOpen); };
  }, [open]);
  return open ? <Palette pages={pages} canAct={canAct} onClose={() => setOpen(false)} /> : null;
}

function Palette({ pages, canAct, onClose }: { pages: NavItem[]; canAct: boolean; onClose: () => void }) {
  const nav = useNavigate();
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const { rows: contracts } = useCompanyCollection<Contract>("contracts");
  const { rows: units } = useCompanyCollection<Unit>("units");
  const { rows: properties } = useCompanyCollection<Property>("properties");
  const { rows: owners } = useCompanyCollection<OwnerAccount>("owners");
  const { rows: listings } = useCompanyCollection<Listing>("listings", [where("status", "==", "active")]);
  const { rows: leads } = useCompanyCollection<Lead>("leads", [where("status", "in", ["new", "contacted", "viewing", "negotiating"])]);
  useEffect(() => { input.current?.focus(); const prev = document.body.style.overflow; document.body.style.overflow = "hidden"; return () => { document.body.style.overflow = prev; }; }, []);

  const actions: Hit[] = canAct ? [
    { key: "a-contract", group: "إجراءات", title: "عقد جديد", icon: FilePlus2, to: "/contracts?new=1", score: 1 },
    { key: "a-pay", group: "إجراءات", title: "تسجيل سداد", sub: "الدفعات غير المسددة", icon: Wallet, to: "/payments", score: 1 },
    { key: "a-prop", group: "إجراءات", title: "إضافة عقار أو أكثر", icon: Plus, to: "/units?new=1", score: 1 },
    { key: "a-listing", group: "إجراءات", title: "عرض جديد", icon: ListingSign, to: "/broker?new=1", score: 1 },
    { key: "a-owner", group: "إجراءات", title: "مالك جديد", icon: UserPlus, to: "/owners?new=1", score: 1 },
  ] : [];

  const hits = useMemo((): Hit[] => {
    const term = q.trim();
    const propName = new Map(properties.map((p) => [p.id, p.name]));
    const tenantOf = new Map(contracts.filter((c) => c.status === "active").map((c) => [c.unitId, c.tenantName]));
    if (!term) return [...actions, ...pages.map((p): Hit => ({ key: "p" + p.to, group: "الصفحات", title: p.label, icon: p.icon, to: p.to, score: 1 }))];
    const out: Hit[] = [];
    const add = (h: Omit<Hit, "score">, fields: (string | undefined)[], phone?: string, boost = 0) => { const s = searchScore(term, fields, phone); if (s) out.push({ ...h, score: s + boost }); };
    for (const a of actions) add(a, [a.title, a.sub]);
    for (const p of pages) add({ key: "p" + p.to, group: "الصفحات", title: p.label, icon: p.icon, to: p.to }, [p.label]);
    for (const c of contracts) add(
      { key: "c" + c.id, group: "المستأجرون والعقود", title: c.tenantName, sub: `${c.unitName}${propName.get(units.find((u) => u.id === c.unitId)?.propertyId ?? "") ? ` · ${propName.get(units.find((u) => u.id === c.unitId)!.propertyId)}` : ""} · ${c.status === "active" ? `حتى ${c.endDate}` : "منتهٍ"}`, icon: FileText, to: `/contracts/${c.id}`, tone: c.status === "active" ? undefined : "opacity-60" },
      [c.tenantName, c.unitName, c.ejarNumber], c.tenantPhone, c.status === "active" ? 5 : 0,
    );
    for (const u of units) add(
      { key: "u" + u.id, group: "الوحدات", title: `${u.name}${propName.get(u.propertyId) ? ` — ${propName.get(u.propertyId)}` : ""}`, sub: [UNIT_STATUS[u.status], tenantOf.get(u.id)].filter(Boolean).join(" · "), icon: DoorOpen, to: `/units?q=${encodeURIComponent(propName.get(u.propertyId) || u.name)}` },
      [`${u.name} ${propName.get(u.propertyId) ?? ""}`, u.code],
    );
    for (const p of properties) add({ key: "pr" + p.id, group: "العقارات", title: p.name, sub: [p.city, p.district].filter(Boolean).join(" — "), icon: Building2, to: `/units?q=${encodeURIComponent(p.name)}` }, [p.name, p.city, p.district]);
    for (const o of owners) add({ key: "o" + o.id, group: "الملاك", title: o.name, sub: "كشف الحساب", icon: Landmark, to: `/owners/${o.id}` }, [o.name], o.phone);
    for (const l of listings) {
      const t = `${l.category} ${l.deal === "rent" ? "للإيجار" : "للبيع"} في ${l.district}`;
      add({ key: "l" + l.id, group: "العروض", title: t, sub: `${l.city} · ${Math.round(l.price / 100).toLocaleString("en-US")} ر.س`, icon: ListingSign, to: `/broker?tab=ads&id=${l.id}` }, [t, l.city]);
    }
    for (const x of leads) add({ key: "ld" + x.id, group: "العملاء", title: x.name, sub: [x.deal === "rent" ? "يبحث عن إيجار" : "يبحث عن شراء", x.city, x.districts.slice(0, 2).join("، ")].filter(Boolean).join(" · "), icon: UserRound, to: "/broker?tab=leads" }, [x.name, x.city, ...x.districts], x.phone);
    out.sort((a, b) => GROUP_ORDER.indexOf(a.group) - GROUP_ORDER.indexOf(b.group) || b.score - a.score);
    // Keep each group short so everything fits on one screen.
    const per = new Map<string, number>();
    return out.filter((h) => { const n = (per.get(h.group) ?? 0) + 1; per.set(h.group, n); return n <= (h.group === "الصفحات" || h.group === "إجراءات" ? 3 : 6); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, contracts, units, properties, owners, listings, leads, pages, canAct]);

  useEffect(() => setActive(0), [q]);
  useEffect(() => { list.current?.querySelector(`[data-hit-index="${active}"]`)?.scrollIntoView({ block: "nearest" }); }, [active]);
  const go = (h: Hit | undefined) => { if (!h) return; onClose(); nav(h.to); };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(hits.length - 1, a + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
    else if (e.key === "Enter") { e.preventDefault(); go(hits[active]); }
    else if (e.key === "Escape") { e.preventDefault(); onClose(); }
  };

  let lastGroup = "";
  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center sm:p-6 sm:pt-[12vh]" role="dialog" aria-modal="true" aria-label="بحث سريع" data-palette>
      <div className="absolute inset-0 bg-ink-950/50 backdrop-blur-sm" onClick={onClose} />
      <div className="palette-in relative flex h-full w-full flex-col overflow-hidden bg-white shadow-2xl ring-1 ring-black/5 sm:h-auto sm:max-h-[70vh] sm:max-w-2xl sm:rounded-3xl dark:bg-ink-900">
        <div className="flex items-center gap-3 border-b border-slate-100 px-4 py-3 sm:px-5 sm:py-4 dark:border-white/10">
          <Search className="h-5 w-5 shrink-0 text-brand-600" />
          <input ref={input} className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-slate-400 sm:text-lg" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onKey}
            placeholder="ابحث عن مستأجر، وحدة، عقار، مالك، جوال…" aria-label="بحث" role="combobox" aria-expanded="true" aria-controls="palette-list" aria-activedescendant={hits[active] ? `hit-${hits[active].key}` : undefined} data-palette-input />
          <kbd className="hidden rounded-md border border-slate-200 px-1.5 py-0.5 text-[11px] font-semibold text-slate-400 sm:block">Esc</kbd>
          <button className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 sm:hidden" onClick={onClose} aria-label="إغلاق"><X className="h-5 w-5" /></button>
        </div>
        <div ref={list} id="palette-list" role="listbox" className="min-h-0 flex-1 overflow-y-auto p-2 sm:p-3" data-palette-results={hits.length}>
          {hits.length === 0 && (
            <div className="px-4 py-12 text-center" data-palette-empty>
              <Search className="mx-auto h-8 w-8 text-slate-300" />
              <p className="mt-3 font-semibold">لا نتائج لـ «{q.trim()}»</p>
              <p className="mt-1 text-sm text-slate-500">جرّب جزءاً من الاسم، أو آخر أرقام الجوال.</p>
            </div>
          )}
          {hits.map((h, i) => {
            const head = h.group !== lastGroup ? h.group : null;
            lastGroup = h.group;
            return (
              <div key={h.key}>
                {head && <div className="px-3 pb-1.5 pt-3 text-[11px] font-bold tracking-wide text-slate-400 first:pt-1">{head}</div>}
                <button type="button" id={`hit-${h.key}`} role="option" aria-selected={i === active} data-hit-index={i} data-hit={h.group}
                  onMouseMove={() => setActive(i)} onClick={() => go(h)}
                  className={`flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-start transition ${i === active ? "bg-brand-50 ring-1 ring-brand-100 dark:bg-white/10 dark:ring-white/10" : ""} ${h.tone ?? ""}`}>
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${i === active ? "bg-brand-600 text-white" : "bg-slate-100 text-slate-500 dark:bg-white/10 dark:text-slate-300"}`}><h.icon className="h-[18px] w-[18px]" strokeWidth={1.8} /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{h.title}</span>
                    {h.sub && <span className="block truncate text-xs text-slate-500">{h.sub}</span>}
                  </span>
                  {i === active && <CornerDownLeft className="h-4 w-4 shrink-0 text-brand-600 max-sm:hidden" aria-hidden="true" />}
                </button>
              </div>
            );
          })}
        </div>
        <div className="hidden items-center gap-4 border-t border-slate-100 px-5 py-2.5 text-[11px] text-slate-400 sm:flex dark:border-white/10">
          <span><kbd className="kbd">↑</kbd> <kbd className="kbd">↓</kbd> للتنقل</span>
          <span><kbd className="kbd">↵</kbd> للفتح</span>
          <span className="ms-auto">افتحه من أي مكان بـ <kbd className="kbd">Ctrl</kbd> <kbd className="kbd">K</kbd> أو <kbd className="kbd">/</kbd></span>
        </div>
      </div>
    </div>
  );
}
