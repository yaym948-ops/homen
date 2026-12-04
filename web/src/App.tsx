import { Navigate, Route, Routes } from "react-router-dom";
import { AdminLayout, Layout } from "./components/Layout";
import { Mark } from "./components/Logo";
import { AdminCompanies, AdminTeam, AdminWhatsApp } from "./pages/Admin";
import { useSession } from "./lib/session";
import { ContractDetail, Contracts } from "./pages/Contracts";
import { AdminOverview } from "./pages/AdminOverview";
import { Dashboard } from "./pages/Dashboard";
import { Insights } from "./pages/Insights";
import { Landing, LandingPaid } from "./pages/Landing";
import { Login, NoAccess } from "./pages/Login";
import { ShortTerm, Tasks } from "./pages/Operations";
import { Extensions, Payments } from "./pages/Payments";
import { Messages, Services } from "./pages/Services";
import { Settings } from "./pages/Settings";
import { Units } from "./pages/Units";

function Splash() {
  return (
    <div className="flex min-h-screen items-center justify-center">
      <div className="animate-pulse"><Mark className="h-16 w-16" /></div>
    </div>
  );
}

function Private() {
  const { loading, user, profile, company, platformAdmin } = useSession();
  if (loading) return <Splash />;
  if (!user) return <Login />;
  if (!profile) return platformAdmin ? <Navigate to="/admin" replace /> : <NoAccess />;
  if (company?.suspended) return <NoAccess suspended />;
  return <Layout />;
}

function PlatformOnly() {
  const { loading, user, platformAdmin } = useSession();
  if (loading) return <Splash />;
  if (!user) return <Login />;
  if (!platformAdmin) return <Navigate to="/" replace />;
  return <AdminLayout />;
}

export function App() {
  return (
    <Routes>
      {/* Public services landing page (QR in each unit) */}
      <Route path="/s/:cid/:code" element={<Landing />} />
      <Route path="/s/:cid/:code/paid" element={<LandingPaid />} />
      <Route path="/admin" element={<PlatformOnly />}>
        <Route index element={<AdminOverview />} />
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
        <Route path="extensions" element={<Extensions />} />
        <Route path="units" element={<Units />} />
        <Route path="short-term" element={<ShortTerm />} />
        <Route path="tasks" element={<Tasks />} />
        <Route path="services" element={<Services />} />
        <Route path="messages" element={<Messages />} />
        <Route path="settings" element={<Settings />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
