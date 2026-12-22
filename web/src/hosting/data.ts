import { collection, collectionGroup, onSnapshot, query, type QueryConstraint } from "firebase/firestore";
import { getDownloadURL, ref } from "firebase/storage";
import { useEffect, useState } from "react";
import { db } from "../lib/firebase";
import { storage } from "../lib/storage";
import { useSession } from "../lib/session";

export type WithId<T> = T & { id: string };

/** Live list of one of the signed-in host's collections (hosts/{uid}/{name}). */
export function useHostCollection<T>(name: string, constraints: QueryConstraint[] = [], deps: unknown[] = []) {
  const { user } = useSession();
  const [rows, setRows] = useState<WithId<T>[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    if (!user) return;
    return onSnapshot(query(collection(db, "hosts", user.uid, name), ...constraints), (s) => {
      setRows(s.docs.map((d) => ({ ...(d.data() as T), id: d.id })));
      setLoading(false);
    }, () => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, name, ...deps]);
  return { rows, loading };
}

/** Live list across hosts (cleaners: their operator's cleanings). */
export function useGroup<T>(name: string, constraints: QueryConstraint[], deps: unknown[]) {
  const [rows, setRows] = useState<(WithId<T> & { path: string })[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    return onSnapshot(query(collectionGroup(db, name), ...constraints), (s) => {
      setRows(s.docs.map((d) => ({ ...(d.data() as T), id: d.id, path: d.ref.path })));
      setLoading(false);
    }, (e) => { setError(e.message); setLoading(false); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return { rows, loading, error };
}

const urlCache = new Map<string, string>();

/** Turns a Storage path into a viewable URL (cached). */
export function usePhoto(path: string) {
  const [url, setUrl] = useState(urlCache.get(path) || "");
  useEffect(() => {
    if (urlCache.has(path)) return;
    getDownloadURL(ref(storage, path)).then((u) => { urlCache.set(path, u); setUrl(u); }).catch(() => setUrl(""));
  }, [path]);
  return url;
}

export const riyal = (h: number) => `${(h / 100).toLocaleString("en-US", { maximumFractionDigits: 2 })} ر.س`;
