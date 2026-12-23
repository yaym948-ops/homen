import { collection, deleteField, doc, getDocs, query, updateDoc, where, writeBatch } from "firebase/firestore";
import { cardThemeOf, isHexColor, publicKey, type CardTheme, type Listing } from "../../../functions/src/core/broker";
import { db } from "./firebase";

/** The office's look: its default listing template and its colour, kept on the company, its office page and its published cards. */

/** Published listing cards carry copies of the office logo and colour; keep them in step when those change. */
export async function syncPublicCards(cid: string, patch: Record<string, unknown>) {
  const docs = (await getDocs(query(collection(db, "publicListings"), where("cid", "==", cid)))).docs;
  for (let i = 0; i < docs.length; i += 200) {
    const b = writeBatch(db);
    for (const x of docs.slice(i, i + 200)) b.update(x.ref, patch);
    await b.commit();
  }
}

/** «classic» is the default, so it is stored as no value. */
export const themeValue = (t: CardTheme) => (t === "classic" ? deleteField() : t);

/** The template every new listing starts with; the office page (/o/…) follows it too. */
export async function saveOfficeTheme(cid: string, officeSlug: string | undefined, theme: CardTheme) {
  await updateDoc(doc(db, "companies", cid), { brokerCardTheme: themeValue(theme) });
  if (officeSlug) await updateDoc(doc(db, "offices", officeSlug), { theme, updatedAt: Date.now() });
}

/** The office colour, for the «لون المكتب» template: the company, its office page and its published cards. */
export async function saveOfficeColor(cid: string, officeSlug: string | undefined, color: string) {
  if (!isHexColor(color)) return;
  await updateDoc(doc(db, "companies", cid), { brokerBrandColor: color });
  await syncPublicCards(cid, { brandColor: color });
  if (officeSlug) await updateDoc(doc(db, "offices", officeSlug), { brandColor: color, updatedAt: Date.now() });
}

/** Existing listings (and their public cards) take the template too; returns how many changed. */
export async function applyThemeToListings(cid: string, theme: CardTheme): Promise<number> {
  const v = themeValue(theme);
  const docs = (await getDocs(collection(db, "companies", cid, "listings"))).docs.filter((x) => cardThemeOf((x.data() as Listing).cardTheme) !== theme);
  for (let i = 0; i < docs.length; i += 200) {
    const b = writeBatch(db);
    for (const x of docs.slice(i, i + 200)) {
      b.update(x.ref, { cardTheme: v });
      if ((x.data() as Listing).published) b.update(doc(db, "publicListings", publicKey(cid, x.id)), { cardTheme: v });
    }
    await b.commit();
  }
  return docs.length;
}
