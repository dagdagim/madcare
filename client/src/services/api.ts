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
  IPrescriptionItem,
  ISafetyAlert,
  IPatientChart,
  IPatientDetails,
  IPendingTreatment,
  IMedicine,
  IInvoice,
  IChapa,
  IChapaPayment,
  IChapaResult,
  IBookedWithFee,
  IPublicBooking,
  IBookedFree,
  ICard,
  IFoundFile,
  IPublicPayment,
  IBookingState,
  IAppointment,
  IAdmission,
  IAdminStats,
  IAuditLog,
  IPayrollRecord,
  IPayrollSummary,
  IAnalyteReference,
  IDisplay,
  IDoseRecord,
  IDueDose,
  IMinistryReport,
  IReminders,
  IPatientNumber,
  IRoomCall,
  IWardMedicine,
  IWardMedicineDraft
} from '../types';

const API_BASE_URL = import.meta.env.VITE_API_URL 
  ? (import.meta.env.VITE_API_URL.endsWith('/api') ? import.meta.env.VITE_API_URL : `${import.meta.env.VITE_API_URL}/api`)
  : (import.meta.env.PROD ? 'https://madcare.onrender.com/api' : 'http://localhost:5000/api');

export const SOCKET_URL: string = import.meta.env.VITE_SOCKET_URL || (import.meta.env.PROD ? 'https://madcare.onrender.com' : '');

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
export const loginUser = (data: { email: string; password: string }) => api.post<{ token: string; user: IUser }>('/auth/login', data);
export const changePasswordApi = (data: { currentPassword: string; newPassword: string }) => api.post<{ token: string; user: IUser }>('/auth/password', data);
export const getCurrentUserApi = () => api.get<IUser>('/auth/me');

// Patients & Reception
export const searchPatientsApi = (query?: string) => api.get<IPatient[]>(`/patients${query ? `?query=${encodeURIComponent(query)}` : ''}`);
export const getPatientsApi = searchPatientsApi;
/** The last 24 hours at reception: new files not sent on yet, and the visits that were. */
export const getDeskApi = () => api.get<{ waiting: IPatient[]; sent: IVisit[] }>('/reception/desk');
export const getPatientByIdApi = (id: string) => api.get<{ patient: IPatient; visits: IVisit[]; card: ICard | null }>(`/patients/${id}`);
export const createPatientApi = (data: Partial<IPatient>) => api.post<IPatient>('/patients', data);

// Visits & Queue
export const createVisitApi = (data: { patientId: string; visitType: string; department: string; reasonForVisit: string; appointmentId?: string }) => api.post<IVisit>('/visits', data);
export const getQueueApi = (department?: string, status?: string) => {
  const params = new URLSearchParams();
  if (department) params.append('department', department);
  if (status) params.append('status', status);
  return api.get<IVisit[]>(`/visits/queue?${params.toString()}`);
};
export const updateVisitStatusApi = (id: string, data: { status: string; doctorName?: string; doctorId?: string }) => api.patch<IVisit>(`/visits/${id}/status`, data);

// Vitals
export const recordVitalsApi = (data: Partial<IVitalSigns> & { details?: IPatientDetails }) => api.post<IVitalSigns>('/vitals', data);
export const getVitalsByVisitApi = (visitId: string) => api.get<IVitalSigns>(`/vitals/visit/${visitId}`);

// Consultations
export const saveVisitNoteApi = (visitId: string, data: Partial<IConsultation>) => api.put<IConsultation>(`/consultations/visit/${visitId}`, data);
export const completeVisitApi = (visitId: string, finishWithOpenOrders = false) =>
  api.post<{ visit: IVisit; note: IConsultation }>(`/consultations/visit/${visitId}/complete`, { finishWithOpenOrders });
export const savePatientDetailsApi = (patientId: string, data: IPatientDetails) => api.patch<IPatient>(`/patients/${patientId}/details`, data);
export const getPatientChartApi = (patientId: string) => api.get<IPatientChart>(`/patients/${patientId}/chart`);
export const getMyChartApi = () => api.get<IPatientChart>('/portal/me');
export const getPendingTreatmentsApi = () => api.get<IPendingTreatment[]>('/treatments/pending');
export const completeTreatmentApi = (visitId: string, treatmentId: string) => api.patch<IConsultation>(`/treatments/${visitId}/${treatmentId}/done`);
export const getConsultationByVisitApi = (visitId: string) => api.get<IConsultation>(`/consultations/visit/${visitId}`);

// Lab
export const createLabOrderApi = (data: Partial<ILaboratoryOrder>) => api.post<ILaboratoryOrder>('/laboratory/orders', data);
export const getLabOrdersApi = () => api.get<ILaboratoryOrder[]>('/laboratory/orders');
export const payLabOrderApi = (id: string, data?: { paymentMethod?: string; paidAmount?: number }) => api.patch<ILaboratoryOrder>(`/laboratory/orders/${id}/pay`, data || {});
export const submitLabResultsApi = (id: string, data: { tests: any[]; comments?: string }) => api.put<ILaboratoryOrder>(`/laboratory/orders/${id}/results`, data);
export const getLabReferenceApi = (tests: string[]) => api.get<Record<string, IAnalyteReference[]>>('/laboratory/reference', { params: { tests: tests.join('|') } });
export const getCriticalResultsApi = () => api.get<ILaboratoryOrder[]>('/laboratory/critical');
export const acknowledgeCriticalApi = (id: string) => api.post<ILaboratoryOrder>(`/laboratory/orders/${id}/acknowledge`);

// Radiology
export const createRadiologyOrderApi = (data: Partial<IRadiologyOrder>) => api.post<IRadiologyOrder>('/radiology/orders', data);
export const getRadiologyOrdersApi = () => api.get<IRadiologyOrder[]>('/radiology/orders');
export const payRadiologyOrderApi = (id: string, data?: { paymentMethod?: string; paidAmount?: number }) => api.patch<IRadiologyOrder>(`/radiology/orders/${id}/pay`, data || {});
export const submitRadiologyReportApi = (id: string, data: { findings: string; impression: string; imageUrl?: string }) => api.put<IRadiologyOrder>(`/radiology/orders/${id}/report`, data);

// Pharmacy
export const previewPrescriptionApi = (patientId: string, items: IPrescriptionItem[]) =>
  api.post<{ items: IPrescriptionItem[]; alerts: ISafetyAlert[]; activeMedicines: string[] }>('/pharmacy/prescriptions/preview', { patientId, items });
export const cancelPrescriptionApi = (id: string, reason: string) => api.patch<IPrescription>(`/pharmacy/prescriptions/${id}/cancel`, { reason });
export const createPrescriptionApi = (data: Partial<IPrescription>) => api.post<IPrescription>('/pharmacy/prescriptions', data);
export const getPrescriptionsApi = () => api.get<IPrescription[]>('/pharmacy/prescriptions');
export const dispensePrescriptionApi = (id: string) => api.patch<IPrescription>(`/pharmacy/prescriptions/${id}/dispense`);
export const getMedicinesApi = () => api.get<IMedicine[]>('/pharmacy/medicines');
export const createMedicineApi = (data: Partial<IMedicine>) => api.post<IMedicine>('/pharmacy/medicines', data);
export const correctStockApi = (id: string, data: { countedFrom: number; stockQuantity: number; location: string; batches: IMedicine['batches'] }) => api.patch<IMedicine>(`/pharmacy/medicines/${id}`, data);
export const setMedicinePriceApi = (id: string, sellingPrice: number) => api.patch<IMedicine>(`/pharmacy/medicines/${id}/price`, { sellingPrice });
export const giveFromStockApi = (id: string) => api.post<IPrescription>(`/pharmacy/prescriptions/${id}/from-stock`);
export const restockMedicineApi = (id: string, data: { quantityToAdd: number; batchNo?: string; expiryDate?: string }) => api.patch<IMedicine>(`/pharmacy/medicines/${id}/restock`, data);

// Inpatient Wards
export const getAdmissionsApi = () => api.get<IAdmission[]>('/admissions');
export const createAdmissionApi = (data: Partial<IAdmission>) => api.post<IAdmission>('/admissions', data);
export const addNursingNoteApi = (id: string, note: string) => api.post<IAdmission>(`/admissions/${id}/nursing-note`, { note });
export const dischargeAdmissionApi = (id: string, data: { outcome: string; diagnosis: string; diagnosisCode?: string }) => api.patch<IAdmission>(`/admissions/${id}/discharge`, data);

// Ward medicines
export const getDueDosesApi = () => api.get<IDueDose[]>('/ward/doses/due');
export const getWardMedicinesApi = (admissionId: string, from: string, to: string) =>
  api.get<{ allergies: string[]; orders: IWardMedicine[] }>(`/admissions/${admissionId}/medicines`, { params: { from, to } });
export const previewWardMedicineApi = (admissionId: string, data: IWardMedicineDraft) => api.post<{ alerts: ISafetyAlert[]; current: string[] }>(`/admissions/${admissionId}/medicines/preview`, data);
export const orderWardMedicineApi = (admissionId: string, data: IWardMedicineDraft) => api.post<IWardMedicine>(`/admissions/${admissionId}/medicines`, data);
export const stopWardMedicineApi = (orderNo: string, reason: string) => api.patch<IWardMedicine>(`/ward/medicines/${orderNo}/stop`, { reason });
export const recordDoseApi = (orderNo: string, data: { status: string; reason?: string; scheduledFor?: string; correct?: boolean }) => api.post<IDoseRecord>(`/ward/medicines/${orderNo}/doses`, data);

// Waiting-room screen
export const callPatientApi = (visitId: string, room: string) => api.post<IRoomCall>(`/visits/${visitId}/call`, { room });
export const skipPatientApi = (visitId: string) => api.post<IVisit>(`/visits/${visitId}/skip`);
export const getDisplayApi = () => api.get<IDisplay>('/public/display');

// Billing
export const createInvoiceApi = (data: Partial<IInvoice>) => api.post<IInvoice>('/billing/invoices', data);
export const getInvoicesApi = () => api.get<IInvoice[]>('/billing/invoices');
export const processPaymentApi = (id: string, data: { paymentMethod: string; paidAmount: number }) => api.post<IInvoice>(`/billing/invoices/${id}/pay`, data);
export const getChapaApi = () => api.get<IChapa>('/billing/chapa');
export const startChapaApi = (invoiceId: string, amount: number) => api.post<IChapaResult>(`/billing/invoices/${invoiceId}/chapa`, { amount });
export const checkChapaApi = (txRef: string) => api.get<IChapaResult>(`/billing/chapa/${txRef}`);
export const cancelChapaApi = (txRef: string) => api.post<IChapaResult>(`/billing/chapa/${txRef}/cancel`);
export const chapaRefundedApi = (txRef: string) => api.post<IChapaPayment>(`/billing/chapa/${txRef}/refunded`);

// Appointments
export const getAppointmentsApi = () => api.get<IAppointment[]>('/appointments');
export const createAppointmentApi = (data: Partial<IAppointment> & { askFee?: boolean }) => api.post<IBookedWithFee>('/appointments', data);
export const checkInApi = (appointmentId: string) => api.post<IVisit>(`/appointments/${appointmentId}/check-in`);
export const missedAppointmentApi = (appointmentId: string) => api.post<IAppointment>(`/appointments/${appointmentId}/no-show`);
export const createPublicAppointmentApi = (data: any) => api.post<IPublicBooking | IBookedFree>('/public/appointments', data);
export const returningCodeApi = (who: string) => api.post<{ ticket: string; practiceCode?: string }>('/public/returning/code', { who });
export const confirmReturningApi = (ticket: string, code: string) => api.post<{ patients: IFoundFile[] }>('/public/returning/confirm', { ticket, code });
export const decidePatientApi = (appointmentId: string, same: boolean) => api.post<IAppointment>(`/appointments/${appointmentId}/patient`, { same });
export const publicPaymentApi = (txRef: string) => api.get<IPublicPayment>(`/public/payments/${txRef}`);
export const retryPublicPaymentApi = (txRef: string) => api.post<{ txRef: string; status: string; checkoutUrl?: string }>(`/public/payments/${encodeURIComponent(txRef)}/again`);
export const bookingStateApi = () => api.get<IBookingState>('/public/booking');

// Appointment reminders
export const getPatientNumberApi = (patientId: string) => api.get<IPatientNumber>(`/patients/${patientId}/number`);
export const textPatientNumberApi = (patientId: string) => api.post<{ status: string }>(`/patients/${patientId}/number/sms`);
export const getRemindersApi = () => api.get<IReminders>('/reminders');
export const runRemindersApi = () => api.post<{ sent: number; failed: number }>('/reminders/run');

// Admin & Reports
export const getMinistryReportApi = (from: string, to: string) => api.get<IMinistryReport>('/reports/ministry', { params: { from, to } });
export const getAdminStatsApi = () => api.get<IAdminStats>('/admin/stats');
export const getAuditLogsApi = () => api.get<IAuditLog[]>('/admin/audit-logs');
export const getUsersApi = () => api.get<IUser[]>('/admin/users');
/** The temporary password is in this answer only. The server keeps no readable copy. */
export const createUserApi = (data: Partial<IUser>) => api.post<{ user: IUser; temporaryPassword: string }>('/admin/users', data);
export const resetPasswordApi = (id: string) => api.post<{ user: IUser; temporaryPassword: string }>(`/admin/users/${id}/reset-password`);
export const reopenUserApi = (id: string) => api.post<{ user: IUser; temporaryPassword: string }>(`/admin/users/${id}/reopen`);
export const closeUserApi = (id: string) => api.post<{ user: IUser }>(`/admin/users/${id}/close`);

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
