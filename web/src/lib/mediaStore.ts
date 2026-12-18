import { deleteDoc, doc, getDoc, setDoc, type DocumentReference, type Firestore } from "firebase/firestore";
import type { MotionMedia } from "../components/Motion";

/**
 * An animated photo or 360° turn is stored as JPEG frames in Firestore docs (no storage bucket).
 * A long one does not fit in one doc (1 MiB), so the frames are split into parts:
 * the first doc holds `kind`, the first frames and `parts`; the others hold the rest in order.
 */

/** Characters per doc, well under Firestore's 1 MiB. */
const PART_BUDGET = 860_000;
/** Frames per doc (the rules allow up to 36). */
const PART_FRAMES = 36;
export const MAX_PARTS = 3;

type PartRef = (i: number) => DocumentReference;

/** The listing's private copy: companies/{cid}/listingMedia/{id}, then {id}_p1, {id}_p2. */
export const privateMedia = (db: Firestore, cid: string, id: string): PartRef => (i) => doc(db, "companies", cid, "listingMedia", i ? `${id}_p${i}` : id);
/** The public page's copy: publicListings/{key}/media/main, then main1, main2. */
export const publicMedia = (db: Firestore, key: string): PartRef => (i) => doc(db, "publicListings", key, "media", i ? `main${i}` : "main");

export function splitFrames(frames: string[]): string[][] {
  const parts: string[][] = [[]];
  let size = 0;
  for (const f of frames) {
    const cur = parts[parts.length - 1];
    if (cur.length && (size + f.length > PART_BUDGET || cur.length >= PART_FRAMES)) { parts.push([f]); size = f.length; }
    else { cur.push(f); size += f.length; }
  }
  return parts.slice(0, MAX_PARTS);
}

/** Writes every part (the first last, so a reader never sees a `parts` count ahead of its docs) and clears leftovers. */
export async function saveMedia(ref: PartRef, m: MotionMedia, extra: Record<string, unknown> = {}) {
  const parts = splitFrames(m.frames);
  for (let i = 1; i < parts.length; i++) await setDoc(ref(i), { kind: m.kind, frames: parts[i], ...extra });
  await setDoc(ref(0), { kind: m.kind, frames: parts[0], ...(parts.length > 1 ? { parts: parts.length } : {}), ...extra });
  for (let i = parts.length; i < MAX_PARTS; i++) await deleteDoc(ref(i)).catch(() => null);
}

export async function loadMedia(ref: PartRef): Promise<MotionMedia | null> {
  const first = (await getDoc(ref(0))).data();
  if (!first?.frames?.length) return null;
  const n = Math.min(Number(first.parts) || 1, MAX_PARTS);
  const rest = await Promise.all(Array.from({ length: n - 1 }, (_, i) => getDoc(ref(i + 1)).then((d) => (d.data()?.frames as string[] | undefined) ?? []).catch(() => [])));
  const frames = [...(first.frames as string[]), ...rest.flat()];
  return frames.length > 1 ? { kind: first.kind, frames } : null;
}

export async function deleteMedia(ref: PartRef) {
  for (let i = 0; i < MAX_PARTS; i++) await deleteDoc(ref(i)).catch(() => null);
}
