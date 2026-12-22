import { Bytes, collection, deleteDoc, doc, getDocs, setDoc, updateDoc, where } from "firebase/firestore";
import { checkFile, cleanName, joinBytes, splitBytes, type ArchiveDoc, type DocKind } from "../../../functions/src/core/archive";
import { db } from "./firebase";
import { useCompanyCollection, type WithId } from "./hooks";

export type DocRow = WithId<ArchiveDoc>;

/** The company's documents, or one record's (link.id), ready or not; callers filter. */
export function useDocs(linkId?: string) {
  return useCompanyCollection<ArchiveDoc>("docs", linkId ? [where("link.id", "==", linkId)] : [], [linkId]);
}

/** A photo re-encoded as JPEG (longest side 2000 px), so phone pictures fit; a PDF goes as it is. */
export async function prepareFile(f: File): Promise<Blob> {
  if (!f.type.startsWith("image/")) return f;
  const img = await createImageBitmap(f).catch(() => null);
  if (!img) throw new Error("تعذّرت قراءة الصورة؛ استخدم JPG أو PNG.");
  const k = Math.min(1, 2000 / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * k);
  c.height = Math.round(img.height * k);
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff";
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(img, 0, 0, c.width, c.height);
  const out = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 0.85));
  if (!out) throw new Error("تعذّرت معالجة الصورة.");
  return out;
}

/** Stores the file: the doc (not ready), each part, then ready. Throws the Arabic reason on refusal. */
export async function uploadDoc(
  cid: string, uid: string, file: File,
  meta: { name: string; kind: DocKind; link: ArchiveDoc["link"] },
  onProgress?: (done: number, total: number) => void,
): Promise<string> {
  // Any photo is re-encoded first (a large or HEIC phone picture becomes a small JPEG); other files are checked as they are.
  if (!file.type.startsWith("image/")) { const why = checkFile(file); if (why) throw new Error(why); }
  const blob = await prepareFile(file);
  const why = checkFile({ size: blob.size, type: blob.type || file.type });
  if (why) throw new Error(why);
  const parts = splitBytes(new Uint8Array(await blob.arrayBuffer()));
  const ref = doc(collection(db, "companies", cid, "docs"));
  await setDoc(ref, {
    name: cleanName(meta.name), kind: meta.kind, mime: blob.type || file.type, size: blob.size, parts: parts.length,
    link: { type: meta.link.type, id: meta.link.id, label: meta.link.label.slice(0, 200) },
    ready: false, createdAt: Date.now(), createdBy: uid,
  });
  onProgress?.(0, parts.length);
  for (let i = 0; i < parts.length; i++) {
    await setDoc(doc(ref, "parts", String(i)), { b: Bytes.fromUint8Array(parts[i]) });
    onProgress?.(i + 1, parts.length);
  }
  await updateDoc(ref, { ready: true });
  return ref.id;
}

export async function docBlob(cid: string, d: DocRow): Promise<Blob> {
  const snap = await getDocs(collection(db, "companies", cid, "docs", d.id, "parts"));
  const parts = snap.docs.sort((a, b) => Number(a.id) - Number(b.id)).map((p) => (p.data().b as Bytes).toUint8Array());
  if (parts.length !== d.parts) throw new Error("المستند غير مكتمل.");
  return new Blob([joinBytes(parts).buffer as ArrayBuffer], { type: d.mime });
}

const fileName = (d: DocRow) => `${d.name}.${d.mime === "application/pdf" ? "pdf" : d.mime.split("/")[1] === "jpeg" ? "jpg" : d.mime.split("/")[1]}`;

/** Opens the document in a new tab; the tab is opened before loading so Safari doesn't block it. */
export async function openDoc(cid: string, d: DocRow) {
  const w = window.open("", "_blank");
  try {
    const url = URL.createObjectURL(await docBlob(cid, d));
    if (w) w.location.href = url; else window.location.href = url;
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch (e) { w?.close(); throw e; }
}

export async function downloadDoc(cid: string, d: DocRow) {
  const url = URL.createObjectURL(await docBlob(cid, d));
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName(d);
  document.body.appendChild(a); // detached links lose their file name in some browsers
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Admins only (the rules refuse others): the parts first, then the doc. */
export async function removeDoc(cid: string, d: DocRow) {
  const snap = await getDocs(collection(db, "companies", cid, "docs", d.id, "parts"));
  for (const p of snap.docs) await deleteDoc(p.ref);
  await deleteDoc(doc(db, "companies", cid, "docs", d.id));
}

export const docRoute = (d: DocRow) => (d.link.type === "contract" ? `/contracts/${d.link.id}` : d.link.type === "owner" ? `/owners/${d.link.id}` : "/units");
