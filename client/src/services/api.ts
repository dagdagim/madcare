import axios from 'axios';
import {
  IUser,
  IPatient,
  IVisit,
  IVitalSigns,
  IConsultation,
  ILaboratoryOrder,
  IRadiologyOrder,
  IPrescription,
  IMedicine,
  IInvoice,
  IAppointment,
  IAdmission,
  IAdminStats,
  IAuditLog,
  IPayrollRecord,
  IPayrollSummary
} from '../types';

const API_BASE_URL = import.meta.env.VITE_API_URL 
  ? (import.meta.env.VITE_API_URL.endsWith('/api') ? import.meta.env.VITE_API_URL : `${import.meta.env.VITE_API_URL}/api`)
  : (import.meta.env.PROD ? 'https://madcare.onrender.com/api' : 'http://localhost:5000/api');

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json'
  }
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('medicare_token') || localStorage.getItem('medcare_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Auth
export const loginUser = (data: { email: string; password: string }) => api.post('/auth/login', data);
export const getCurrentUserApi = () => api.get<IUser>('/auth/me');

// Patients & Reception
export const searchPatientsApi = (query?: string) => api.get<IPatient[]>(`/patients${query ? `?query=${encodeURIComponent(query)}` : ''}`);
export const getPatientsApi = searchPatientsApi;
export const getPatientByIdApi = (id: string) => api.get<{ patient: IPatient; visits: IVisit[] }>(`/patients/${id}`);
export const createPatientApi = (data: Partial<IPatient>) => api.post<IPatient>('/patients', data);

// Visits & Queue
export const createVisitApi = (data: { patientId: string; visitType: string; department: string; reasonForVisit: string }) => api.post<IVisit>('/visits', data);
export const getQueueApi = (department?: string, status?: string) => {
  const params = new URLSearchParams();
  if (department) params.append('department', department);
  if (status) params.append('status', status);
  return api.get<IVisit[]>(`/visits/queue?${params.toString()}`);
};
export const updateVisitStatusApi = (id: string, data: { status: string; doctorName?: string; doctorId?: string }) => api.patch<IVisit>(`/visits/${id}/status`, data);

// Vitals
export const recordVitalsApi = (data: Partial<IVitalSigns>) => api.post<IVitalSigns>('/vitals', data);
export const getVitalsByVisitApi = (visitId: string) => api.get<IVitalSigns>(`/vitals/visit/${visitId}`);

// Consultations
export const createConsultationApi = (data: Partial<IConsultation>) => api.post<IConsultation>('/consultations', data);
export const getConsultationByVisitApi = (visitId: string) => api.get<IConsultation>(`/consultations/visit/${visitId}`);

// Lab
export const createLabOrderApi = (data: Partial<ILaboratoryOrder>) => api.post<ILaboratoryOrder>('/laboratory/orders', data);
export const getLabOrdersApi = () => api.get<ILaboratoryOrder[]>('/laboratory/orders');
export const payLabOrderApi = (id: string, data?: { paymentMethod?: string; paidAmount?: number }) => api.patch<ILaboratoryOrder>(`/laboratory/orders/${id}/pay`, data || {});
export const submitLabResultsApi = (id: string, data: { tests: any[]; comments?: string }) => api.put<ILaboratoryOrder>(`/laboratory/orders/${id}/results`, data);

// Radiology
export const createRadiologyOrderApi = (data: Partial<IRadiologyOrder>) => api.post<IRadiologyOrder>('/radiology/orders', data);
export const getRadiologyOrdersApi = () => api.get<IRadiologyOrder[]>('/radiology/orders');
export const payRadiologyOrderApi = (id: string, data?: { paymentMethod?: string; paidAmount?: number }) => api.patch<IRadiologyOrder>(`/radiology/orders/${id}/pay`, data || {});
export const submitRadiologyReportApi = (id: string, data: { findings: string; impression: string; imageUrl?: string }) => api.put<IRadiologyOrder>(`/radiology/orders/${id}/report`, data);

// Pharmacy
export const createPrescriptionApi = (data: Partial<IPrescription>) => api.post<IPrescription>('/pharmacy/prescriptions', data);
export const getPrescriptionsApi = () => api.get<IPrescription[]>('/pharmacy/prescriptions');
export const dispensePrescriptionApi = (id: string) => api.patch<IPrescription>(`/pharmacy/prescriptions/${id}/dispense`);
export const getMedicinesApi = () => api.get<IMedicine[]>('/pharmacy/medicines');
export const createMedicineApi = (data: Partial<IMedicine>) => api.post<IMedicine>('/pharmacy/medicines', data);
export const restockMedicineApi = (id: string, data: { quantityToAdd: number; batchNo?: string; expiryDate?: string }) => api.patch<IMedicine>(`/pharmacy/medicines/${id}/restock`, data);

// Inpatient Wards
export const getAdmissionsApi = () => api.get<IAdmission[]>('/admissions');
export const createAdmissionApi = (data: Partial<IAdmission>) => api.post<IAdmission>('/admissions', data);
export const addNursingNoteApi = (id: string, note: string) => api.post<IAdmission>(`/admissions/${id}/nursing-note`, { note });
export const dischargeAdmissionApi = (id: string) => api.patch<IAdmission>(`/admissions/${id}/discharge`);

// Billing
export const createInvoiceApi = (data: Partial<IInvoice>) => api.post<IInvoice>('/billing/invoices', data);
export const getInvoicesApi = () => api.get<IInvoice[]>('/billing/invoices');
export const processPaymentApi = (id: string, data: { paymentMethod: string; paidAmount: number }) => api.post<IInvoice>(`/billing/invoices/${id}/pay`, data);

// Appointments
export const getAppointmentsApi = () => api.get<IAppointment[]>('/appointments');
export const createAppointmentApi = (data: Partial<IAppointment>) => api.post<IAppointment>('/appointments', data);
export const createPublicAppointmentApi = (data: any) => api.post<IAppointment>('/public/appointments', data);

// Admin & Reports
export const getAdminStatsApi = () => api.get<IAdminStats>('/admin/stats');
export const getAuditLogsApi = () => api.get<IAuditLog[]>('/admin/audit-logs');
export const getUsersApi = () => api.get<IUser[]>('/admin/users');
export const createUserApi = (data: Partial<IUser>) => api.post<IUser>('/admin/users', data);

// Admin Payroll & Salaries
export const getPayrollRecordsApi = (params?: { month?: string; department?: string; status?: string; search?: string }) => 
  api.get<IPayrollRecord[]>('/admin/payroll', { params });
export const disbursePayrollApi = (data: any) => 
  api.post<IPayrollRecord>('/admin/payroll', data);
export const updatePayrollStatusApi = (id: string, paymentStatus: string) => 
  api.patch<IPayrollRecord>(`/admin/payroll/${id}/status`, { paymentStatus });
export const getPayrollSummaryApi = () => 
  api.get<IPayrollSummary>('/admin/payroll/summary');

export default api;
