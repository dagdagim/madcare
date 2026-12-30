import React, { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, Users, ClipboardCheck, Stethoscope, FlaskConical, ScanLine, Pill, CreditCard, CalendarDays, BedDouble, FileBarChart, ShieldCheck,
  LogOut, Globe, HeartPulse, Route as RouteIcon, X, Landmark, Tv, KeyRound
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { canOpen, roleName } from '../utils/roleRoutes';
import { PasswordDialog } from './PasswordForm';

const GROUPS = [
  { title: 'Patient care', items: [
    { name: 'Patient flow', path: '/flow', icon: RouteIcon },
    { name: 'Reception', path: '/reception', icon: Users },
    { name: 'Appointments', path: '/appointments', icon: CalendarDays },
    { name: 'Triage and treatment', path: '/triage', icon: ClipboardCheck },
    { name: 'Doctor', path: '/doctor', icon: Stethoscope },
    { name: 'Wards', path: '/inpatient', icon: BedDouble },
    { name: 'My health record', path: '/patient-portal', icon: HeartPulse }
  ] },
  { title: 'Tests and medicines', items: [
    { name: 'Laboratory', path: '/laboratory', icon: FlaskConical },
    { name: 'Radiology', path: '/radiology', icon: ScanLine },
    { name: 'Pharmacy', path: '/pharmacy', icon: Pill }
  ] },
  { title: 'Office', items: [
    { name: 'Billing', path: '/billing', icon: CreditCard },
    { name: 'Dashboard', path: '/admin/dashboard', icon: LayoutDashboard },
    { name: 'Reports', path: '/admin/reports', icon: FileBarChart },
    { name: 'Ministry report', path: '/admin/ministry-report', icon: Landmark },
    { name: 'Audit log', path: '/admin/audit-logs', icon: ShieldCheck }
  ] }
];

export const Sidebar: React.FC<{ open: boolean; onClose: () => void }> = ({ open, onClose }) => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [changing, setChanging] = useState(false);
  if (!user) return null;
  const groups = GROUPS.map(g => ({ ...g, items: g.items.filter(i => canOpen(user.role, i.path)) })).filter(g => g.items.length);

  return (
    <>
      <div className={`fixed inset-0 z-40 bg-deep-navy/50 lg:hidden transition-opacity duration-200 ${open ? '' : 'opacity-0 pointer-events-none'}`} onClick={onClose} />
      <aside className={`fixed lg:sticky top-0 left-0 z-50 lg:z-auto h-screen w-60 shrink-0 bg-deep-navy text-white flex flex-col transition-[transform,visibility] duration-200 ease-out lg:translate-x-0 lg:visible ${open ? 'translate-x-0' : '-translate-x-full invisible'}`}>
        <div className="flex items-center gap-3 px-5 h-16 shrink-0">
          <svg viewBox="0 0 32 32" className="w-8 h-8" aria-hidden="true"><rect width="32" height="32" rx="8" fill="#79CFC5" /><path d="M13 7h6v6h6v6h-6v6h-6v-6H7v-6h6z" fill="#17324D" /></svg>
          <span className="font-bold text-lg flex-1">MediCare</span>
          <button className="lg:hidden p-1.5" aria-label="Close menu" onClick={onClose}><X className="w-5 h-5" /></button>
        </div>
        <nav className="flex-1 overflow-y-auto px-3 py-2 space-y-5" aria-label="Main">
          {groups.map(g => (
            <div key={g.title}>
              {groups.length > 1 && <p className="px-3 pb-1 text-2xs text-white/70">{g.title}</p>}
              {g.items.map(({ name, path, icon: Icon }) => (
                <NavLink key={path} to={path} className={({ isActive }) => `flex items-center gap-3 px-3 py-2 rounded-xl text-sm focus-visible:!outline-white ${isActive ? 'bg-white text-deep-navy font-bold' : 'text-white/90 hover:bg-white/10'}`}>
                  <Icon className="w-[18px] h-[18px] shrink-0" />{name}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="p-3 border-t border-white/15 shrink-0">
          <div className="flex items-center gap-2 px-2 pb-2">
            <div className="flex-1 min-w-0"><p className="text-sm font-bold truncate">{user.name}</p><p className="text-2xs text-white/75">{roleName(user.role)}</p></div>
            <button onClick={() => { logout(); navigate('/login'); }} className="p-2 rounded-lg hover:bg-white/10 focus-visible:!outline-white" aria-label="Sign out" title="Sign out"><LogOut className="w-[18px] h-[18px]" /></button>
          </div>
          <button onClick={() => { onClose(); setChanging(true); }} className="flex items-center gap-2 px-2 py-1 text-2xs text-white/75 hover:text-white focus-visible:!outline-white"><KeyRound className="w-3.5 h-3.5" />Change password</button>
          <NavLink to="/portfolio" className="flex items-center gap-2 px-2 py-1 text-2xs text-white/75 hover:text-white"><Globe className="w-3.5 h-3.5" />Hospital website</NavLink>
          {user.role !== 'patient' && <a href="/display" target="_blank" rel="noopener" className="flex items-center gap-2 px-2 py-1 text-2xs text-white/75 hover:text-white"><Tv className="w-3.5 h-3.5" />Waiting-room screen</a>}
          <p className="px-2 pt-1 text-2xs text-white/75">Built by Tobya and <a className="underline hover:text-white" href="https://dagimbekelebunera.vercel.app/" target="_blank" rel="noopener noreferrer">Dagim Bekele</a></p>
        </div>
      </aside>
      {changing && <PasswordDialog onClose={() => setChanging(false)} />}
    </>
  );
};
