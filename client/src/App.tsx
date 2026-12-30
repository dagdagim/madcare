import React, { lazy, Suspense, useEffect, useState } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, Outlet, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { SocketProvider } from './context/SocketContext';
import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { Loading, Opening } from './components/Loading';
import { watchChoices } from './utils/motion';
import { ConnectionNotice } from './components/ConnectionNotice';
import { CriticalAlerts } from './components/CriticalAlerts';
import { PasswordPage } from './components/PasswordForm';
import { PageError } from './components/PageError';
import { Toaster } from './components/Toaster';
import { canOpen, getDefaultRouteForRole } from './utils/roleRoutes';

import { PortfolioPage } from './pages/PortfolioPage';

// Each page loads when it is first opened, so a phone does not download the whole hospital.
const LoginPage = lazy(() => import('./pages/LoginPage'));
const FlowBoardPage = lazy(() => import('./pages/FlowBoardPage'));
const ReceptionPage = lazy(() => import('./pages/ReceptionPage'));
const NurseTriagePage = lazy(() => import('./pages/NurseTriagePage'));
const DoctorDashboardPage = lazy(() => import('./pages/DoctorDashboardPage'));
const LaboratoryPage = lazy(() => import('./pages/LaboratoryPage'));
const RadiologyPage = lazy(() => import('./pages/RadiologyPage'));
const PharmacyPage = lazy(() => import('./pages/PharmacyPage'));
const InpatientPage = lazy(() => import('./pages/InpatientPage'));
const BillingPage = lazy(() => import('./pages/BillingPage'));
const AppointmentsPage = lazy(() => import('./pages/AppointmentsPage'));
const ReportsPage = lazy(() => import('./pages/ReportsPage'));
const MinistryReportPage = lazy(() => import('./pages/MinistryReportPage'));
const PatientPortalPage = lazy(() => import('./pages/PatientPortalPage'));
const AdminDashboardPage = lazy(() => import('./pages/AdminDashboardPage'));
const DisplayPage = lazy(() => import('./pages/DisplayPage'));

watchChoices();
const PageLoading = () => <div className="p-4 md:p-6"><Loading label="Opening" rows={6} /></div>;

const RootRedirect: React.FC = () => {
  const { user, loading } = useAuth();
  if (loading) return <Opening />;
  return <Navigate to={user ? getDefaultRouteForRole(user.role) : '/login'} replace />;
};

/** The signed-in layout. Sends people to their own start page if they open one they have no access to. */
const Workspace: React.FC = () => {
  const { user, loading } = useAuth();
  const { pathname } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => setMenuOpen(false), [pathname]);

  if (loading) return <Opening />;
  if (!user) return <Navigate to="/login" replace />;
  if (user.mustChangePassword) return <PasswordPage />;
  if (!canOpen(user.role, pathname.replace(/\/+$/, ''))) return <Navigate to={getDefaultRouteForRole(user.role)} replace />;

  return (
    <div className="min-h-screen flex">
      <Sidebar open={menuOpen} onClose={() => setMenuOpen(false)} />
      <div className="flex-1 flex flex-col min-w-0">
        <Header onOpenMenu={() => setMenuOpen(true)} />
        <ConnectionNotice />
        {user.role === 'doctor' && <CriticalAlerts />}
        <main className="page-in flex-1 min-w-0"><PageError key={pathname}><Suspense fallback={<PageLoading />}><Outlet /></Suspense></PageError></main>
      </div>
    </div>
  );
};

export const App: React.FC = () => (
  <AuthProvider>
    <SocketProvider>
      <Router>
        <PageError><Suspense fallback={<Opening />}><Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route element={<Workspace />}>
            <Route path="/flow" element={<FlowBoardPage />} />
            <Route path="/admin/dashboard" element={<AdminDashboardPage />} />
            <Route path="/admin/audit-logs" element={<AdminDashboardPage />} />
            <Route path="/admin/reports" element={<ReportsPage />} />
            <Route path="/admin/ministry-report" element={<MinistryReportPage />} />
            <Route path="/reception" element={<ReceptionPage />} />
            <Route path="/triage" element={<NurseTriagePage />} />
            <Route path="/doctor" element={<DoctorDashboardPage />} />
            <Route path="/laboratory" element={<LaboratoryPage />} />
            <Route path="/radiology" element={<RadiologyPage />} />
            <Route path="/pharmacy" element={<PharmacyPage />} />
            <Route path="/inpatient" element={<InpatientPage />} />
            <Route path="/billing" element={<BillingPage />} />
            <Route path="/appointments" element={<AppointmentsPage />} />
            <Route path="/patient-portal" element={<PatientPortalPage />} />
          </Route>
          <Route path="/display" element={<DisplayPage />} />
          <Route path="/portfolio" element={<PortfolioPage />} />
          <Route path="/" element={<PortfolioPage />} />
          <Route path="*" element={<RootRedirect />} />
        </Routes></Suspense></PageError>
      </Router>
      <Toaster />
    </SocketProvider>
  </AuthProvider>
);

export default App;
