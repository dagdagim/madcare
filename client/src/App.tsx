import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { SocketProvider } from './context/SocketContext';
import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { getDefaultRouteForRole } from './utils/roleRoutes';

// Pages
import { LoginPage } from './pages/LoginPage';
import { ReceptionPage } from './pages/ReceptionPage';
import { NurseTriagePage } from './pages/NurseTriagePage';
import { DoctorDashboardPage } from './pages/DoctorDashboardPage';
import { LaboratoryPage } from './pages/LaboratoryPage';
import { RadiologyPage } from './pages/RadiologyPage';
import { PharmacyPage } from './pages/PharmacyPage';
import { InpatientPage } from './pages/InpatientPage';
import { BillingPage } from './pages/BillingPage';
import { AppointmentsPage } from './pages/AppointmentsPage';
import { ReportsPage } from './pages/ReportsPage';
import { PatientPortalPage } from './pages/PatientPortalPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { PortfolioPage } from './pages/PortfolioPage';

const RootRedirect: React.FC = () => {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen bg-aqua-mist flex items-center justify-center text-deep-navy font-semibold">
        Loading MediCare Workstation...
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return <Navigate to={getDefaultRouteForRole(user.role)} replace />;
};

const ProtectedLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-aqua-mist flex items-center justify-center text-deep-navy font-semibold">
        Loading MediCare Workstation...
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return (
    <div className="min-h-screen bg-aqua-mist flex flex-col font-sans">
      <div className="flex flex-1">
        <Sidebar />
        <div className="flex-1 flex flex-col min-w-0">
          <Header />
          <main className="flex-1 overflow-y-auto">{children}</main>
        </div>
      </div>
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <AuthProvider>
      <SocketProvider>
        <Router>
          <Routes>
            <Route path="/login" element={<LoginPage />} />

            <Route
              path="/admin/dashboard"
              element={
                <ProtectedLayout>
                  <AdminDashboardPage />
                </ProtectedLayout>
              }
            />
            <Route
              path="/reception"
              element={
                <ProtectedLayout>
                  <ReceptionPage />
                </ProtectedLayout>
              }
            />
            <Route
              path="/triage"
              element={
                <ProtectedLayout>
                  <NurseTriagePage />
                </ProtectedLayout>
              }
            />
            <Route
              path="/doctor"
              element={
                <ProtectedLayout>
                  <DoctorDashboardPage />
                </ProtectedLayout>
              }
            />
            <Route
              path="/laboratory"
              element={
                <ProtectedLayout>
                  <LaboratoryPage />
                </ProtectedLayout>
              }
            />
            <Route
              path="/radiology"
              element={
                <ProtectedLayout>
                  <RadiologyPage />
                </ProtectedLayout>
              }
            />
            <Route
              path="/pharmacy"
              element={
                <ProtectedLayout>
                  <PharmacyPage />
                </ProtectedLayout>
              }
            />
            <Route
              path="/inpatient"
              element={
                <ProtectedLayout>
                  <InpatientPage />
                </ProtectedLayout>
              }
            />
            <Route
              path="/billing"
              element={
                <ProtectedLayout>
                  <BillingPage />
                </ProtectedLayout>
              }
            />
            <Route
              path="/appointments"
              element={
                <ProtectedLayout>
                  <AppointmentsPage />
                </ProtectedLayout>
              }
            />
            <Route
              path="/admin/reports"
              element={
                <ProtectedLayout>
                  <ReportsPage />
                </ProtectedLayout>
              }
            />
            <Route
              path="/patient-portal"
              element={
                <ProtectedLayout>
                  <PatientPortalPage />
                </ProtectedLayout>
              }
            />
            <Route
              path="/admin/audit-logs"
              element={
                <ProtectedLayout>
                  <AdminDashboardPage />
                </ProtectedLayout>
              }
            />

            <Route path="/portfolio" element={<PortfolioPage />} />
            <Route path="/" element={<PortfolioPage />} />
            <Route path="/app" element={<RootRedirect />} />
            <Route path="*" element={<RootRedirect />} />
          </Routes>
        </Router>
      </SocketProvider>
    </AuthProvider>
  );
};

export default App;
