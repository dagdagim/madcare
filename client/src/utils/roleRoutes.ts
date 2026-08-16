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
      return '/admin/dashboard';
  }
};
