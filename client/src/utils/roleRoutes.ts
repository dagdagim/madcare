import { Role } from '../types';

export const getDefaultRouteForRole = (role?: Role | string | null): string => {
  switch (role) {
    case 'super_admin':
    case 'admin':
      return '/admin/dashboard';
    case 'receptionist':
      return '/reception';
    case 'nurse':
      return '/triage';
    case 'doctor':
      return '/doctor';
    case 'lab_tech':
      return '/laboratory';
    case 'radiologist':
      return '/radiology';
    case 'pharmacist':
      return '/pharmacy';
    case 'cashier':
    case 'accountant':
      return '/billing';
    case 'patient':
      return '/patient-portal';
    default:
      return '/login';
  }
};

const STAFF: Role[] = ['receptionist', 'nurse', 'doctor', 'lab_tech', 'radiologist', 'pharmacist', 'cashier', 'accountant'];

/** Who may open each page. Admins may open every staff page. */
const ACCESS: Record<string, Role[]> = {
  '/flow': STAFF,
  '/reception': ['receptionist'],
  '/appointments': ['receptionist', 'doctor'],
  '/triage': ['nurse'],
  '/doctor': ['doctor'],
  '/inpatient': ['doctor', 'nurse'],
  '/laboratory': ['lab_tech', 'doctor'],
  '/radiology': ['radiologist', 'doctor'],
  '/pharmacy': ['pharmacist', 'doctor'],
  '/billing': ['cashier', 'accountant'],
  '/admin/dashboard': [],
  '/admin/reports': ['accountant'],
  '/admin/ministry-report': [],
  '/admin/audit-logs': [],
  '/patient-portal': ['patient']
};

export const canOpen = (role: Role | undefined, path: string): boolean => {
  if (!role) return false;
  if (role === 'admin' || role === 'super_admin') return path !== '/patient-portal';
  return !!ACCESS[path]?.includes(role);
};

const ROLE_NAMES: Record<Role, string> = {
  super_admin: 'Administrator', admin: 'Administrator', receptionist: 'Reception', nurse: 'Nurse', doctor: 'Doctor', lab_tech: 'Laboratory',
  radiologist: 'Radiology', pharmacist: 'Pharmacy', cashier: 'Cashier', accountant: 'Accountant', patient: 'Patient'
};
export const roleName = (role: Role) => ROLE_NAMES[role] || role;
