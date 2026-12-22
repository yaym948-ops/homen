import { Suspense, lazy, useEffect, type ComponentType } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { AdminLayout, Layout } from "./components/Layout";
import { Mark } from "./components/Logo";
import { useSession } from "./lib/session";
import { LEGAL_VERSION } from "./lib/legalVersion";

/* Every page is its own file, loaded when first opened (and fetched in the background after sign-in). */
const LOADERS: Record<string, () => Promise<Record<string, unknown>>> = {
  "./components/Invoice": () => import("./components/Invoice"),
  "./hosting/Auth": () => import("./hosting/Auth"),
  "./hosting/Billing": () => import("./hosting/Billing"),
  "./hosting/Host": () => import("./hosting/Host"),
  "./hosting/Ops": () => import("./hosting/Ops"),
  "./pages/Admin": () => import("./pages/Admin"),
  "./pages/AdminCare": () => import("./pages/AdminCare"),
  "./pages/AdminHosting": () => import("./pages/AdminHosting"),
  "./pages/AdminOverview": () => import("./pages/AdminOverview"),
  "./pages/AdminSubscriptions": () => import("./pages/AdminSubscriptions"),
  "./pages/Broker": () => import("./pages/Broker"),
  "./pages/BrokerMarket": () => import("./pages/BrokerMarket"),
  "./pages/BrokerPublic": () => import("./pages/BrokerPublic"),
  "./pages/Contracts": () => import("./pages/Contracts"),
  "./pages/Dashboard": () => import("./pages/Dashboard"),
  "./pages/DataIO": () => import("./pages/DataIO"),
  "./pages/Home": () => import("./pages/Home"),
  "./pages/Insights": () => import("./pages/Insights"),
  "./pages/Landing": () => import("./pages/Landing"),
  "./pages/Legal": () => import("./pages/Legal"),
  "./pages/Login": () => import("./pages/Login"),
  "./pages/OfficePublic": () => import("./pages/OfficePublic"),
  "./pages/OwnerPortal": () => import("./pages/OwnerPortal"),
  "./pages/ClientLink": () => import("./pages/ClientLink"),
  "./pages/Owners": () => import("./pages/Owners"),
  "./pages/Archive": () => import("./pages/Archive"),
  "./pages/Payments": () => import("./pages/Payments"),
  "./pages/Services": () => import("./pages/Services"),
  "./pages/Settings": () => import("./pages/Settings"),
  "./pages/Subscription": () => import("./pages/Subscription"),
  "./pages/TenantPortal": () => import("./pages/TenantPortal"),
  "./pages/Units": () => import("./pages/Units"),
};
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const page = (path: string, name: string) => lazy(() => LOADERS[path]().then((m) => ({ default: m[name] as ComponentType<any> })));
const AdminCompanies = page("./pages/Admin", "AdminCompanies");
const AdminTeam = page("./pages/Admin", "AdminTeam");
const AdminWhatsApp = page("./pages/Admin", "AdminWhatsApp");
const ContractDetail = page("./pages/Contracts", "ContractDetail");
const Contracts = page("./pages/Contracts", "Contracts");
const AdminOverview = page("./pages/AdminOverview", "AdminOverview");
const AdminHosts = page("./pages/AdminHosting", "AdminHosts");
const AdminOperators = page("./pages/AdminHosting", "AdminOperators");
const AdminPlans = page("./pages/AdminHosting", "AdminPlans");
const HostAuth = page("./hosting/Auth", "HostAuth");
const WrongProduct = page("./hosting/Auth", "WrongProduct");
const HostBilling = page("./hosting/Billing", "HostBilling");
const HostPaid = page("./hosting/Billing", "HostPaid");
const HostCleanings = page("./hosting/Host", "HostCleanings");
const HostLayout = page("./hosting/Host", "HostLayout");
const HostOverview = page("./hosting/Host", "HostOverview");
const HostUnitDetail = page("./hosting/Host", "HostUnitDetail");
const HostUnits = page("./hosting/Host", "HostUnits");
const OpsLayout = page("./hosting/Ops", "OpsLayout");
const OpsList = page("./hosting/Ops", "OpsList");
const OpsTask = page("./hosting/Ops", "OpsTask");
const Dashboard = page("./pages/Dashboard", "Dashboard");
const Insights = page("./pages/Insights", "Insights");
const DataIO = page("./pages/DataIO", "DataIO");
const PublicInvoice = page("./components/Invoice", "PublicInvoice");
const Landing = page("./pages/Landing", "Landing");
const LandingPaid = page("./pages/Landing", "LandingPaid");
const Login = page("./pages/Login", "Login");
const NoAccess = page("./pages/Login", "NoAccess");
const Home = page("./pages/Home", "Home");
const AcceptTerms = page("./pages/Legal", "AcceptTerms");
const Privacy = page("./pages/Legal", "Privacy");
const Terms = page("./pages/Legal", "Terms");
const Payments = page("./pages/Payments", "Payments");
const Messages = page("./pages/Services", "Messages");
const Settings = page("./pages/Settings", "Settings");
const Archive = page("./pages/Archive", "Archive");
const Units = page("./pages/Units", "Units");
const OwnerDetail = page("./pages/Owners", "OwnerDetail");
const Owners = page("./pages/Owners", "Owners");
const Broker = page("./pages/Broker", "Broker");
const PublicListingPage = page("./pages/BrokerPublic", "PublicListingPage");
const OfficePage = page("./pages/OfficePublic", "OfficePage");
const TenantPortalPage = page("./pages/TenantPortal", "TenantPortalPage");
const OwnerPortalPage = page("./pages/OwnerPortal", "OwnerPortalPage");
const ClientLinkPage = page("./pages/ClientLink", "ClientLinkPage");
const ShareTarget = page("./pages/BrokerMarket", "ShareTarget");
const AdminCare = page("./pages/AdminCare", "AdminCare");
const Subscription = page("./pages/Subscription", "Subscription");
const SubscriptionPaid = page("./pages/Subscription", "SubscriptionPaid");
const AdminSubscriptions = page("./pages/AdminSubscriptions", "AdminSubscriptions");

/** The pages a company user moves between, most used first. */
const COMPANY_PAGES = ["./pages/Dashboard", "./pages/Broker", "./pages/Contracts", "./pages/Payments", "./pages/Units", "./pages/Owners", "./pages/BrokerMarket", "./pages/Settings", "./pages/Services", "./pages/Insights"];

/** After sign-in, once the first screen has loaded, quietly fetch the company pages one at a time,
 *  so moving between them never waits for the network. Admin and hosting pages are left out, and
 *  nothing is fetched at once, so a phone's connection stays free for the data of the first screen. */
export function prefetchPages() {
  let i = 0;
  const idle = (f: () => void) => ("requestIdleCallback" in window ? (window as Window & { requestIdleCallback: (f: () => void, o?: { timeout: number }) => void }).requestIdleCallback(f, { timeout: 4000 }) : setTimeout(f, 300));
  const next = () => {
    const path = COMPANY_PAGES[i++];
    if (!path) return;
    LOADERS[path]().catch(() => null).finally(() => idle(next));
  };
  setTimeout(() => idle(next), 3500);
}

function Splash() {
  return (
    <div className="flex min-h-screen items-center justify-center">
      <div className="animate-pulse"><Mark className="h-16 w-16" /></div>
    </div>
  );
}

function Private() {
  const { loading, user, profile, company, platformAdmin, host, opStaff } = useSession();
  const { pathname } = useLocation();
  const signedIn = !!profile;
  useEffect(() => { if (signedIn) prefetchPages(); }, [signedIn]);
  if (loading) return <Splash />;
  // Visitors see the homepage at the root; any other company page asks them to sign in.
  if (!user) return pathname === "/" ? <Home /> : <Login />;
  if (!profile) {
    if (platformAdmin) return <Navigate to="/admin" replace />;
    if (host) return <Navigate to="/host" replace />;
    if (opStaff) return <Navigate to="/ops" replace />;
    return <NoAccess />;
  }
  if (company?.suspended) return <NoAccess suspended />;
  if (profile.role === "owner") return <NoAccess owner />;
  if (profile.role === "admin" && company && company.termsVersion !== LEGAL_VERSION) return <AcceptTerms />;
  return <Layout />;
}

function PlatformOnly() {
  const { loading, user, platformAdmin } = useSession();
  if (loading) return <Splash />;
  if (!user) return <Login />;
  if (!platformAdmin) return <Navigate to="/" replace />;
  return <AdminLayout />;
}

function LoginPage() {
  const { loading, user } = useSession();
  if (loading) return <Splash />;
  return user ? <Navigate to="/" replace /> : <Login />;
}

/** homeN Hosting: hosts only. Its own sign-in and sign-up, separate from property management. */
function HostOnly() {
  const { loading, user, profile, platformAdmin, host, opStaff } = useSession();
  if (loading) return <Splash />;
  if (opStaff) return <Navigate to="/ops" replace />;
  if (user && !host && profile) return <WrongProduct to="/" label="إدارة الأملاك" />;
  if (user && !host && platformAdmin) return <WrongProduct to="/admin" label="إدارة النظام" />;
  if (!user || !host) return <HostAuth />;
  return <HostLayout />;
}

/** Cleaners and supervisors of an operator. */
function OpsOnly() {
  const { loading, user, host, opStaff, profile, platformAdmin } = useSession();
  if (loading) return <Splash />;
  if (!user) return <HostAuth />;
  if (host) return <Navigate to="/host" replace />;
  if (!opStaff) return profile ? <WrongProduct to="/" label="إدارة الأملاك" /> : platformAdmin ? <WrongProduct to="/admin" label="إدارة النظام" /> : <HostAuth />;
  return <OpsLayout />;
}

export function App() {
  return (
    <Suspense fallback={<Splash />}>
    <Routes>
      {/* Public services landing page (QR in each unit) */}
      <Route path="/l/:key" element={<PublicListingPage />} />
      <Route path="/o/:cid" element={<OfficePage />} />
      <Route path="/t/:token" element={<TenantPortalPage />} />
      <Route path="/ow/:token" element={<OwnerPortalPage />} />
      <Route path="/c/:token" element={<ClientLinkPage />} />
      <Route path="/share" element={<ShareTarget />} />
      <Route path="/s/:cid/:code" element={<Landing />} />
      <Route path="/s/:cid/:code/paid" element={<LandingPaid />} />
      <Route path="/invoice/:cid/:id/:token" element={<PublicInvoice />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/privacy" element={<Privacy />} />
      <Route path="/terms" element={<Terms />} />
      <Route path="/host" element={<HostOnly />}>
        <Route index element={<HostOverview />} />
        <Route path="units" element={<HostUnits />} />
        <Route path="units/:id" element={<HostUnitDetail />} />
        <Route path="cleanings" element={<HostCleanings />} />
        <Route path="billing" element={<HostBilling />} />
        <Route path="paid" element={<HostPaid />} />
        <Route path="*" element={<Navigate to="/host" replace />} />
      </Route>
      <Route path="/ops" element={<OpsOnly />}>
        <Route index element={<OpsList />} />
        <Route path=":hostId/:id" element={<OpsTask />} />
        <Route path="c/:companyId/:id" element={<OpsTask />} />
        <Route path="*" element={<Navigate to="/ops" replace />} />
      </Route>
      <Route path="/admin" element={<PlatformOnly />}>
        <Route index element={<AdminOverview />} />
        <Route path="hosts" element={<AdminHosts />} />
        <Route path="care" element={<AdminCare />} />
        <Route path="subscriptions" element={<AdminSubscriptions />} />
        <Route path="operators" element={<AdminOperators />} />
        <Route path="plans" element={<AdminPlans />} />
        <Route path="companies" element={<AdminCompanies />} />
        <Route path="whatsapp" element={<AdminWhatsApp />} />
        <Route path="team" element={<AdminTeam />} />
        <Route path="*" element={<Navigate to="/admin" replace />} />
      </Route>
      <Route element={<Private />}>
        <Route index element={<Dashboard />} />
        <Route path="insights" element={<Insights />} />
        <Route path="contracts" element={<Contracts />} />
        <Route path="contracts/:id" element={<ContractDetail />} />
        <Route path="payments" element={<Payments />} />
        <Route path="extensions" element={<Navigate to="/payments?tab=extensions" replace />} />
        <Route path="units" element={<Units />} />
        <Route path="owners" element={<Owners />} />
        <Route path="broker" element={<Broker />} />
        <Route path="data" element={<DataIO />} />
        <Route path="owners/:id" element={<OwnerDetail />} />
        <Route path="archive" element={<Archive />} />
        <Route path="messages" element={<Messages />} />
        <Route path="subscription" element={<Subscription />} />
        <Route path="subscription/paid" element={<SubscriptionPaid />} />
        <Route path="settings" element={<Settings />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
    </Suspense>
  );
}
