import { collection, onSnapshot, query, type QueryConstraint } from "firebase/firestore";
import { useEffect, useState } from "react";
import { db } from "./firebase";
import { useSession } from "./session";

export type WithId<T> = T & { id: string };

/** Live list of a company sub-collection. Re-subscribes when `deps` change. */
export function useCompanyCollection<T>(name: string, constraints: QueryConstraint[] = [], deps: unknown[] = []) {
  const { cid } = useSession();
  const [rows, setRows] = useState<WithId<T>[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!cid) return;
    setLoading(true);
    const q = query(collection(db, "companies", cid, name), ...constraints);
    return onSnapshot(
      q,
      (s) => { setRows(s.docs.map((d) => ({ ...(d.data() as T), id: d.id }))); setLoading(false); setError(null); },
      (e) => { setError(e.message); setLoading(false); },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cid, name, ...deps]);
  return { rows, loading, error };
}
