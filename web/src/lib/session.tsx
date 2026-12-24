import { onAuthStateChanged, signOut, type User } from "firebase/auth";
import { doc, onSnapshot } from "firebase/firestore";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { auth, clearLocalData, db } from "./firebase";
import type { Company, Host, OpStaff, PlatformAdmin, UserProfile } from "./format";

export interface Session {
  loading: boolean;
  user: User | null;
  profile: (UserProfile & { uid: string }) | null;
  company: (Company & { id: string }) | null;
  /** Runs homen itself: companies and the WhatsApp connection. */
  platformAdmin: PlatformAdmin | null;
  /** homeN Hosting: a short-term host, or a cleaner / supervisor of an operator. */
  host: Host | null;
  opStaff: OpStaff | null;
  cid: string;
  logout: () => Promise<void>;
}

const Ctx = createContext<Session>(null as unknown as Session);
export const useSession = () => useContext(Ctx);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<Session["profile"]>(null);
  const [profileFor, setProfileFor] = useState<string | null | undefined>(undefined);
  const [company, setCompany] = useState<Session["company"]>(null);
  const [platformAdmin, setPlatformAdmin] = useState<PlatformAdmin | null>(null);
  const [adminFor, setAdminFor] = useState<string | null | undefined>(undefined);
  const [host, setHost] = useState<Host | null>(null);
  const [hostFor, setHostFor] = useState<string | null | undefined>(undefined);
  const [opStaff, setOpStaff] = useState<OpStaff | null>(null);
  const [staffFor, setStaffFor] = useState<string | null | undefined>(undefined);

  useEffect(() => onAuthStateChanged(auth, (u) => { setUser(u); setAuthReady(true); }), []);

  useEffect(() => {
    setProfile(null);
    if (!user) { setProfileFor(null); return; }
    return onSnapshot(doc(db, "users", user.uid), (s) => {
      setProfile(s.exists() ? { ...(s.data() as UserProfile), uid: user.uid } : null);
      setProfileFor(user.uid);
    }, () => setProfileFor(user.uid));
  }, [user]);

  useEffect(() => {
    setPlatformAdmin(null);
    if (!user) { setAdminFor(null); return; }
    return onSnapshot(doc(db, "platformAdmins", user.uid), (s) => {
      setPlatformAdmin(s.exists() ? (s.data() as PlatformAdmin) : null);
      setAdminFor(user.uid);
    }, () => setAdminFor(user.uid));
  }, [user]);

  useEffect(() => {
    setHost(null);
    if (!user) { setHostFor(null); return; }
    return onSnapshot(doc(db, "hosts", user.uid), (s) => { setHost(s.exists() ? (s.data() as Host) : null); setHostFor(user.uid); }, () => setHostFor(user.uid));
  }, [user]);

  useEffect(() => {
    setOpStaff(null);
    if (!user) { setStaffFor(null); return; }
    return onSnapshot(doc(db, "opStaff", user.uid), (s) => { setOpStaff(s.exists() ? (s.data() as OpStaff) : null); setStaffFor(user.uid); }, () => setStaffFor(user.uid));
  }, [user]);

  useEffect(() => {
    setCompany(null);
    if (!profile?.companyId) return;
    return onSnapshot(doc(db, "companies", profile.companyId), (s) => {
      setCompany(s.exists() ? { ...(s.data() as Company), id: s.id } : null);
    });
  }, [profile?.companyId]);

  // Each lookup counts as ready only once it has answered for the current user, so there is
  // never a render where a just-signed-in user looks like they have no profile or no admin role.
  const uid = user?.uid ?? null;
  const loading = !authReady || profileFor !== uid || adminFor !== uid || hostFor !== uid || staffFor !== uid || (!!profile && !company);
  return (
    <Ctx.Provider value={{ loading, user, profile, company, platformAdmin, host, opStaff, cid: profile?.companyId || "", logout: async () => { await signOut(auth); await clearLocalData(); window.location.replace("/"); } }}>
      {children}
    </Ctx.Provider>
  );
}
