import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  Home,
  Users,
  ClipboardCheck,
  User,
  FlaskConical,
  Layers,
  ShoppingBag,
  CreditCard,
  Calendar,
  Building2,
  FileBarChart,
  ShieldCheck,
  LogOut,
  Globe
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const Sidebar: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const navItems = [
    { name: 'Public Hospital Website', path: '/portfolio', roles: ['super_admin', 'admin', 'receptionist', 'nurse', 'doctor', 'lab_tech', 'radiologist', 'pharmacist', 'cashier', 'patient'], icon: Globe },
    { name: 'Dashboard', path: '/admin/dashboard', roles: ['super_admin', 'admin'], icon: Home },
    { name: 'Card Room & Reception', path: '/reception', roles: ['super_admin', 'admin', 'receptionist'], icon: Users },
    { name: 'Nurse Triage', path: '/triage', roles: ['super_admin', 'admin', 'nurse'], icon: ClipboardCheck },
    { name: 'Doctor Consultation', path: '/doctor', roles: ['super_admin', 'admin', 'doctor'], icon: User },
    { name: 'Laboratory', path: '/laboratory', roles: ['super_admin', 'admin', 'lab_tech', 'doctor'], icon: FlaskConical },
    { name: 'Radiology (DICOM)', path: '/radiology', roles: ['super_admin', 'admin', 'radiologist', 'doctor'], icon: Layers },
    { name: 'Pharmacy & Stock', path: '/pharmacy', roles: ['super_admin', 'admin', 'pharmacist', 'doctor'], icon: ShoppingBag },
    { name: 'Inpatient Wards', path: '/inpatient', roles: ['super_admin', 'admin', 'doctor', 'nurse'], icon: Building2 },
    { name: 'Billing & Cashier', path: '/billing', roles: ['super_admin', 'admin', 'cashier', 'accountant'], icon: CreditCard },
    { name: 'Appointments Desk', path: '/appointments', roles: ['super_admin', 'admin', 'receptionist', 'doctor', 'patient'], icon: Calendar },
    { name: 'Reports & Export', path: '/admin/reports', roles: ['super_admin', 'admin', 'accountant'], icon: FileBarChart },
    { name: 'Patient Portal', path: '/patient-portal', roles: ['super_admin', 'admin', 'patient'], icon: User },
    { name: 'Audit Logs', path: '/admin/audit-logs', roles: ['super_admin', 'admin'], icon: ShieldCheck }
  ];

  const filteredNavItems = navItems.filter(item => {
    if (!user) return false;
    if (user.role === 'super_admin' || user.role === 'admin') return true;
    return item.roles.includes(user.role);
  });

  return (
    <aside className="w-64 bg-white border-r border-border-gray min-h-screen flex flex-col justify-between p-4 selection:bg-soft-aqua">
      <div>
        {/* Brand Header */}
        <div className="flex items-center gap-3 px-3 py-4 mb-6 border-b border-border-gray">
          <div className="w-10 h-10 rounded-xl bg-deep-navy flex items-center font-black justify-center text-soft-aqua text-xl shadow-md">
            M+
          </div>
          <div>
            <h1 className="font-extrabold text-deep-navy text-lg tracking-tight">MediCare</h1>
            <p className="text-xs text-muted-navy font-medium">Hospital Information System</p>
          </div>
        </div>

        {/* Navigation Menu */}
        <nav className="space-y-1">
          {filteredNavItems.map(item => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.path}
                to={item.path}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3.5 py-2.5 rounded-xl font-medium text-sm transition-all ${
                    isActive
                      ? 'bg-soft-aqua/25 text-deep-navy font-bold shadow-sm'
                      : 'text-muted-navy hover:bg-soft-gray hover:text-deep-navy'
                  }`
                }
              >
                <Icon className="w-5 h-5 flex-shrink-0 text-deep-navy" />
                <span>{item.name}</span>
              </NavLink>
            );
          })}
        </nav>
      </div>

      {/* User Footer Profile Card with Logout & Credits */}
      <div className="space-y-2">
        {user && (
          <div className="p-3 bg-aqua-mist rounded-xl border border-soft-aqua/30 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 overflow-hidden">
              <div className="w-8 h-8 rounded-full bg-deep-navy text-soft-aqua font-bold flex items-center justify-center text-xs shadow shrink-0">
                {user.name.charAt(0)}
              </div>
              <div className="overflow-hidden">
                <h4 className="text-xs font-bold text-deep-navy truncate">{user.name}</h4>
                <p className="text-[10px] font-semibold text-muted-navy uppercase tracking-wider truncate">
                  {user.role.replace('_', ' ')}
                </p>
              </div>
            </div>

            <button
              onClick={handleLogout}
              className="p-1.5 text-muted-navy hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors shrink-0"
              title="Log Out of MediCare"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Developer Attribution */}
        <div className="px-2 text-center text-[10px] text-muted-navy">
          <span>Developed by <strong className="text-deep-navy">Tobya</strong> • </span>
          <a
            href="https://dagimbekelebunera.vercel.app/"
            target="_blank"
            rel="noopener noreferrer"
            className="text-emerald-700 hover:underline font-bold"
          >
            Dagim Bekele ↗
          </a>
        </div>
      </div>
    </aside>
  );
};
