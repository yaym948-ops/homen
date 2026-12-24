/*
 * The light entry for the pages a broker sends to clients: /l/ listing, /o/ office and /c/ client page.
 * Built on its own (`HOMEN_ENTRY=share vite build`, see vite.config.ts) with firebase-share.ts and
 * session-share.tsx in place of the app's, so a visitor opening a link from WhatsApp downloads only
 * these pages and the data layer, not the whole app.
 */
import React, { Suspense, lazy, useEffect, type ComponentType } from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, Route, Routes, useLocation } from "react-router-dom";
import "./index.css";
import { Mark } from "./components/Logo";
import { SessionProvider } from "./lib/session";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const page = (load: () => Promise<Record<string, unknown>>, name: string) => lazy(() => load().then((m) => ({ default: m[name] as ComponentType<any> })));
const PublicListingPage = page(() => import("./pages/BrokerPublic"), "PublicListingPage");
const OfficePage = page(() => import("./pages/OfficePublic"), "OfficePage");
const ClientLinkPage = page(() => import("./pages/ClientLink"), "ClientLinkPage");

function Splash() {
  return <div className="flex min-h-screen items-center justify-center"><div className="animate-pulse"><Mark className="h-16 w-16" /></div></div>;
}

/** Any other address (the app's home, sign-in, …) belongs to the full app: load it from the server. */
function ToApp() {
  const { pathname } = useLocation();
  const ours = /^\/(l|o|c)\//.test(pathname);
  useEffect(() => { if (!ours) window.location.reload(); }, [ours]);
  return ours ? <div className="flex min-h-screen items-center justify-center p-6 text-center text-slate-500">الرابط غير صحيح.</div> : <Splash />;
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <BrowserRouter>
      <SessionProvider>
        <Suspense fallback={<Splash />}>
          <Routes>
            <Route path="/l/:key" element={<PublicListingPage />} />
            <Route path="/o/:cid" element={<OfficePage />} />
            <Route path="/c/:token" element={<ClientLinkPage />} />
            <Route path="*" element={<ToApp />} />
          </Routes>
        </Suspense>
      </SessionProvider>
    </BrowserRouter>
  </React.StrictMode>,
);
