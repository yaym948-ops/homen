import { collection, getDocs, query, where, writeBatch } from "firebase/firestore";
import { db } from "./firebase";

/** Published listing cards carry a copy of the office logo; keep them in step when it changes. */
export async function syncPublicCards(cid: string, patch: Record<string, unknown>) {
  const docs = (await getDocs(query(collection(db, "publicListings"), where("cid", "==", cid)))).docs;
  for (let i = 0; i < docs.length; i += 200) {
    const b = writeBatch(db);
    for (const x of docs.slice(i, i + 200)) b.update(x.ref, patch);
    await b.commit();
  }
}
