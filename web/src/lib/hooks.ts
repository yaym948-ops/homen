import { collection, onSnapshot, query, type QueryConstraint } from "firebase/firestore";
import { useEffect, useState } from "react";
import { db } from "./firebase";
import { useSession } from "./session";

export type WithId<T> = T & { id: string };

/** Live list of a company sub-collection. Re-subscribes when `deps` change. */
/* The last rows each list showed, kept in memory for this visit: a page opened again draws them at once,
 * instead of an empty or loading state for the moment the database takes to answer, so moving between
 * pages doesn't flash. The live answer replaces them as soon as it comes. */
const LAST = new Map<string, unknown[]>();
const LAST_MAX = 80;
function lastKey(cid: string, name: string, constraints: QueryConstraint[], deps: unknown[]) {
  try { return JSON.stringify([cid, name, constraints, deps]); } catch { return null; }
}

export function useCompanyCollection<T>(name: string, constraints: QueryConstraint[] = [], deps: unknown[] = []) {
  const { cid } = useSession();
  const key = cid ? lastKey(cid, name, constraints, deps) : null;
  const kept = key ? (LAST.get(key) as WithId<T>[] | undefined) : undefined;
  const [rows, setRows] = useState<WithId<T>[]>(kept ?? []);
  const [loading, setLoading] = useState(!kept);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!cid) return;
    const k = lastKey(cid, name, constraints, deps);
    const had = k ? (LAST.get(k) as WithId<T>[] | undefined) : undefined;
    if (had) { setRows(had); setLoading(false); } else setLoading(true);
    const q = query(collection(db, "companies", cid, name), ...constraints);
    return onSnapshot(
      q,
      (s) => {
        const next = s.docs.map((d) => ({ ...(d.data() as T), id: d.id }));
        if (k) { LAST.delete(k); LAST.set(k, next); if (LAST.size > LAST_MAX) LAST.delete(LAST.keys().next().value as string); }
        setRows(next); setLoading(false); setError(null);
      },
      (e) => { setError(e.message); setLoading(false); },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cid, name, ...deps]);
  return { rows, loading, error };
}
