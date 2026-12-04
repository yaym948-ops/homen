import { onAuthStateChanged, signOut, type User } from "firebase/auth";
import { doc, onSnapshot } from "firebase/firestore";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { auth, db } from "./firebase";
import type { Company, UserProfile } from "./format";

interface Session {
  loading: boolean;
  user: User | null;
  profile: (UserProfile & { uid: string }) | null;
  company: (Company & { id: string }) | null;
  cid: string;
  logout: () => Promise<void>;
}

const Ctx = createContext<Session>(null as unknown as Session);
export const useSession = () => useContext(Ctx);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<Session["profile"]>(null);
  const [profileReady, setProfileReady] = useState(false);
  const [company, setCompany] = useState<Session["company"]>(null);

  useEffect(() => onAuthStateChanged(auth, (u) => { setUser(u); setAuthReady(true); }), []);

  useEffect(() => {
    setProfile(null);
    setProfileReady(false);
    if (!user) { setProfileReady(true); return; }
    return onSnapshot(doc(db, "users", user.uid), (s) => {
      setProfile(s.exists() ? { ...(s.data() as UserProfile), uid: user.uid } : null);
      setProfileReady(true);
    }, () => setProfileReady(true));
  }, [user]);

  useEffect(() => {
    setCompany(null);
    if (!profile?.companyId) return;
    return onSnapshot(doc(db, "companies", profile.companyId), (s) => {
      setCompany(s.exists() ? { ...(s.data() as Company), id: s.id } : null);
    });
  }, [profile?.companyId]);

  const loading = !authReady || !profileReady || (!!profile && !company);
  return (
    <Ctx.Provider value={{ loading, user, profile, company, cid: profile?.companyId || "", logout: () => signOut(auth) }}>
      {children}
    </Ctx.Provider>
  );
}
