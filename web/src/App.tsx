import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { AdminLayout, Layout } from "./components/Layout";
import { Mark } from "./components/Logo";
import { AdminCompanies, AdminTeam, AdminWhatsApp } from "./pages/Admin";
import { useSession } from "./lib/session";
import { ContractDetail, Contracts } from "./pages/Contracts";
import { AdminOverview } from "./pages/AdminOverview";
import { AdminHosts, AdminOperators, AdminPlans } from "./pages/AdminHosting";
import { HostAuth, WrongProduct } from "./hosting/Auth";
import { HostBilling, HostPaid } from "./hosting/Billing";
import { HostCleanings, HostLayout, HostOverview, HostUnitDetail, HostUnits } from "./hosting/Host";
import { OpsLayout, OpsList, OpsTask } from "./hosting/Ops";
import { Dashboard } from "./pages/Dashboard";
import { Insights } from "./pages/Insights";
import { DataIO } from "./pages/DataIO";
import { PublicInvoice } from "./components/Invoice";
import { Landing, LandingPaid } from "./pages/Landing";
import { Login, NoAccess } from "./pages/Login";
import { Home } from "./pages/Home";
import { AcceptTerms, LEGAL_VERSION, Privacy, Terms } from "./pages/Legal";
import { Payments } from "./pages/Payments";
import { Messages } from "./pages/Services";
import { Settings } from "./pages/Settings";
import { Units } from "./pages/Units";
import { OwnerDetail, Owners } from "./pages/Owners";
import { Broker } from "./pages/Broker";
import { PublicListingPage } from "./pages/BrokerPublic";
import { OfficePage } from "./pages/OfficePublic";
import { TenantPortalPage } from "./pages/TenantPortal";
import { OwnerPortalPage } from "./pages/OwnerPortal";
import { ShareTarget } from "./pages/BrokerMarket";
import { AdminCare } from "./pages/AdminCare";
import { Subscription, SubscriptionPaid } from "./pages/Subscription";
import { AdminSubscriptions } from "./pages/AdminSubscriptions";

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
    <Routes>
      {/* Public services landing page (QR in each unit) */}
      <Route path="/l/:key" element={<PublicListingPage />} />
      <Route path="/o/:cid" element={<OfficePage />} />
      <Route path="/t/:token" element={<TenantPortalPage />} />
      <Route path="/ow/:token" element={<OwnerPortalPage />} />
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
        <Route path="messages" element={<Messages />} />
        <Route path="subscription" element={<Subscription />} />
        <Route path="subscription/paid" element={<SubscriptionPaid />} />
        <Route path="settings" element={<Settings />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
