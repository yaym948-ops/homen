/**
 * The documents archive (الأرشيف): files stored in Firestore, split into parts, because the project has no
 * storage bucket (it needs the Blaze plan). Shared by web; the rules repeat the same limits.
 */

export type DocKind = "contract" | "deed" | "id" | "invoice" | "photo" | "other";
export type DocLinkType = "contract" | "property" | "owner";

export const DOC_KINDS: { id: DocKind; label: string }[] = [
  { id: "contract", label: "عقد" },
  { id: "deed", label: "صك" },
  { id: "id", label: "هوية" },
  { id: "invoice", label: "فاتورة" },
  { id: "photo", label: "صورة" },
  { id: "other", label: "أخرى" },
];

export const LINK_LABELS: Record<DocLinkType, string> = { contract: "عقد", property: "عقار", owner: "مالك" };

export const MAX_DOC_BYTES = 10 * 1024 * 1024;
/** Bytes per part doc, well under Firestore's 1 MiB. */
export const PART_BYTES = 900_000;
export const MAX_DOC_PARTS = 12;

export interface ArchiveDoc {
  name: string;
  kind: DocKind;
  mime: string;
  size: number;
  parts: number;
  link: { type: DocLinkType; id: string; label: string };
  ready: boolean;
  createdAt: number;
  createdBy: string;
}

const MIME_OK = /^(application\/pdf|image\/(jpeg|png|webp))$/;

/** Why a file can't go in the archive, in Arabic, or null when it can. */
export function checkFile(f: { size: number; type: string }): string | null {
  if (!MIME_OK.test(f.type)) return "يُقبل ملف PDF أو صورة فقط.";
  if (!f.size) return "الملف فارغ.";
  if (f.size > MAX_DOC_BYTES) return "حجم الملف أكبر من 10 ميغابايت.";
  return null;
}

export function cleanName(s: string): string {
  const n = s.replace(/[\\/]/g, " ").replace(/\s+/g, " ").trim().slice(0, 120);
  return n || "مستند";
}

export function splitBytes(b: Uint8Array): Uint8Array[] {
  const parts: Uint8Array[] = [];
  for (let i = 0; i < b.length; i += PART_BYTES) parts.push(b.subarray(i, i + PART_BYTES));
  return parts.length ? parts : [b];
}

export function joinBytes(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

/** Ready documents matching the search (name or record) and kind, newest first. */
export function filterDocs<T extends ArchiveDoc>(docs: T[], q: string, kind: DocKind | "all"): T[] {
  const s = q.trim();
  return docs
    .filter((d) => d.ready && (kind === "all" || d.kind === kind) && (!s || d.name.includes(s) || d.link.label.includes(s)))
    .sort((a, b) => b.createdAt - a.createdAt);
}
