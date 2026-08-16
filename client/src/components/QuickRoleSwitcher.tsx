import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Role } from '../types';
import { getDefaultRouteForRole } from '../utils/roleRoutes';
import { ShieldAlert, UserCheck, Stethoscope, Activity, TestTube, Disc, Pill, CreditCard, User } from 'lucide-react';

const rolesList: Array<{ id: Role; label: string; icon: any }> = [
  { id: 'admin', label: 'Admin', icon: ShieldAlert },
  { id: 'receptionist', label: 'Reception', icon: UserCheck },
  { id: 'nurse', label: 'Nurse / Triage', icon: Activity },
  { id: 'doctor', label: 'Doctor', icon: Stethoscope },
  { id: 'lab_tech', label: 'Lab Tech', icon: TestTube },
  { id: 'radiologist', label: 'Radiology', icon: Disc },
  { id: 'pharmacist', label: 'Pharmacy', icon: Pill },
  { id: 'cashier', label: 'Cashier', icon: CreditCard },
  { id: 'patient', label: 'Patient Portal', icon: User },
];

export const QuickRoleSwitcher: React.FC = () => {
  const { user, switchRoleDemo } = useAuth();
  const navigate = useNavigate();

  const handleRoleSwitch = async (id: Role) => {
    await switchRoleDemo(id);
    navigate(getDefaultRouteForRole(id));
  };

  return (
    <div className="bg-deep-navy text-white text-xs px-4 py-2 flex flex-wrap items-center justify-between border-b border-gray-700 shadow-sm">
      <div className="flex items-center space-x-2">
        <span className="bg-soft-aqua/20 text-soft-aqua font-semibold px-2 py-0.5 rounded text-[11px] uppercase tracking-wider">
          Demo Evaluator Mode
        </span>
        <span className="text-gray-300 hidden md:inline">Current Active User:</span>
        <span className="font-semibold text-white">{user ? `${user.name} (${user.role})` : 'Not Logged In'}</span>
      </div>

      <div className="flex items-center space-x-1 overflow-x-auto py-1">
        <span className="text-gray-400 mr-1 text-[11px]">Quick Switch Role:</span>
        {rolesList.map(({ id, label, icon: Icon }) => {
          const isActive = user?.role === id;
          return (
            <button
              key={id}
              onClick={() => handleRoleSwitch(id)}
              className={`flex items-center space-x-1 px-2.5 py-1 rounded-md text-[11px] font-medium transition-all ${
                isActive
                  ? 'bg-soft-aqua text-deep-navy shadow font-bold'
                  : 'bg-gray-800 text-gray-300 hover:bg-gray-700 hover:text-white'
              }`}
              title={`Switch session to ${label}`}
            >
              <Icon className="w-3 h-3" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
