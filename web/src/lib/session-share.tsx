/*
 * The session for the light visitor pages (see firebase-share.ts): visitors are not signed in, so the
 * page renders at once; sign-in loads afterwards in the background only to tell whether the viewer is
 * the office's own staff (whose visits are not counted as views).
 */
import type { User } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { db, loadAuth } from "./firebase-share";
import type { UserProfile } from "./format";
import type { Session } from "./session";

const Ctx = createContext<Session>(null as unknown as Session);
export const useSession = () => useContext(Ctx);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{ loading: boolean; user: User | null; profile: Session["profile"] }>({ loading: true, user: null, profile: null });
  useEffect(() => {
    let off = () => {};
    let live = true;
    // After the first paint, so the page itself never waits on it.
    const t = setTimeout(() => {
      loadAuth().then(({ auth, onAuthStateChanged }) => {
        if (!live) return;
        off = onAuthStateChanged(auth, async (u) => {
          if (!u) return live && setState({ loading: false, user: null, profile: null });
          const p = await getDoc(doc(db, "users", u.uid)).catch(() => null);
          if (live) setState({ loading: false, user: u, profile: p?.exists() ? { ...(p.data() as UserProfile), uid: u.uid } : null });
        });
      }).catch(() => live && setState({ loading: false, user: null, profile: null }));
    }, 0);
    return () => { live = false; clearTimeout(t); off(); };
  }, []);
  const value: Session = { ...state, company: null, platformAdmin: null, host: null, opStaff: null, cid: state.profile?.companyId || "", logout: async () => { window.location.assign("/"); } };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
