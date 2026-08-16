import { Router } from 'express';
import { verifyToken, requireRole } from '../middleware/auth';
import {
  login,
  getCurrentUser,
  searchPatients,
  getPatientById,
  createPatient,
  createVisit,
  getQueue,
  updateVisitStatus,
  recordVitals,
  getVitalsByVisit,
  createConsultation,
  getConsultationByVisit,
  createLabOrder,
  getLabOrders,
  payLabOrder,
  submitLabResults,
  createRadiologyOrder,
  getRadiologyOrders,
  payRadiologyOrder,
  submitRadiologyReport,
  createPrescription,
  getPrescriptions,
  dispensePrescription,
  getMedicines,
  createMedicine,
  restockMedicine,
  getAdmissions,
  createAdmission,
  addNursingNote,
  dischargeAdmission,
  createInvoice,
  getInvoices,
  processPayment,
  getAppointments,
  createAppointment,
  createPublicAppointment,
  getAdminStats,
  getAuditLogs,
  getUsers,
  createUser,
  getPayrollRecords,
  disbursePayroll,
  updatePayrollStatus,
  getPayrollSummary
} from '../controllers/apiControllers';

const router = Router();

// Auth
router.post('/auth/login', login);
router.get('/auth/me', verifyToken, getCurrentUser);

// Patient & Reception
router.get('/patients', verifyToken, searchPatients);
router.get('/patients/search', verifyToken, searchPatients);
router.get('/patients/:id', verifyToken, getPatientById);
router.post('/patients', verifyToken, requireRole(['super_admin', 'admin', 'receptionist']), createPatient);

// Visit Queue
router.post('/visits', verifyToken, requireRole(['super_admin', 'admin', 'receptionist']), createVisit);
router.get('/visits/queue', verifyToken, getQueue);
router.patch('/visits/:id/status', verifyToken, updateVisitStatus);

// Triage / Vitals
router.post('/vitals', verifyToken, requireRole(['super_admin', 'admin', 'nurse', 'doctor']), recordVitals);
router.get('/vitals/visit/:visitId', verifyToken, getVitalsByVisit);

// Consultation
router.post('/consultations', verifyToken, requireRole(['super_admin', 'admin', 'doctor']), createConsultation);
router.get('/consultations/visit/:visitId', verifyToken, getConsultationByVisit);

// Laboratory
router.post('/laboratory/orders', verifyToken, requireRole(['super_admin', 'admin', 'doctor']), createLabOrder);
router.get('/laboratory/orders', verifyToken, getLabOrders);
router.patch('/laboratory/orders/:id/pay', verifyToken, payLabOrder);
router.put('/laboratory/orders/:id/results', verifyToken, requireRole(['super_admin', 'admin', 'lab_tech']), submitLabResults);

// Radiology
router.post('/radiology/orders', verifyToken, requireRole(['super_admin', 'admin', 'doctor']), createRadiologyOrder);
router.get('/radiology/orders', verifyToken, getRadiologyOrders);
router.patch('/radiology/orders/:id/pay', verifyToken, payRadiologyOrder);
router.put('/radiology/orders/:id/report', verifyToken, requireRole(['super_admin', 'admin', 'radiologist']), submitRadiologyReport);

// Pharmacy & Inventory
router.post('/pharmacy/prescriptions', verifyToken, requireRole(['super_admin', 'admin', 'doctor']), createPrescription);
router.get('/pharmacy/prescriptions', verifyToken, getPrescriptions);
router.patch('/pharmacy/prescriptions/:id/dispense', verifyToken, requireRole(['super_admin', 'admin', 'pharmacist']), dispensePrescription);
router.get('/pharmacy/medicines', verifyToken, getMedicines);
router.post('/pharmacy/medicines', verifyToken, requireRole(['super_admin', 'admin', 'pharmacist']), createMedicine);
router.patch('/pharmacy/medicines/:id/restock', verifyToken, requireRole(['super_admin', 'admin', 'pharmacist']), restockMedicine);

// Inpatient Wards
router.get('/admissions', verifyToken, getAdmissions);
router.post('/admissions', verifyToken, requireRole(['super_admin', 'admin', 'doctor', 'nurse']), createAdmission);
router.post('/admissions/:id/nursing-note', verifyToken, requireRole(['super_admin', 'admin', 'nurse', 'doctor']), addNursingNote);
router.patch('/admissions/:id/discharge', verifyToken, requireRole(['super_admin', 'admin', 'doctor']), dischargeAdmission);

// Billing & Finance
router.post('/billing/invoices', verifyToken, requireRole(['super_admin', 'admin', 'receptionist', 'doctor', 'cashier', 'accountant']), createInvoice);
router.get('/billing/invoices', verifyToken, getInvoices);
router.post('/billing/invoices/:id/pay', verifyToken, requireRole(['super_admin', 'admin', 'receptionist', 'cashier', 'accountant']), processPayment);

// Appointments
router.get('/appointments', verifyToken, getAppointments);
router.post('/appointments', verifyToken, createAppointment);
router.post('/public/appointments', createPublicAppointment);

// Admin & Reports
router.get('/admin/stats', verifyToken, requireRole(['super_admin', 'admin', 'accountant']), getAdminStats);
router.get('/admin/audit-logs', verifyToken, requireRole(['super_admin', 'admin']), getAuditLogs);
router.get('/admin/users', verifyToken, requireRole(['super_admin', 'admin']), getUsers);
router.post('/admin/users', verifyToken, requireRole(['super_admin', 'admin']), createUser);

// Admin Payroll & Salaries
router.get('/admin/payroll', verifyToken, requireRole(['super_admin', 'admin', 'accountant']), getPayrollRecords);
router.post('/admin/payroll', verifyToken, requireRole(['super_admin', 'admin', 'accountant']), disbursePayroll);
router.patch('/admin/payroll/:id/status', verifyToken, requireRole(['super_admin', 'admin', 'accountant']), updatePayrollStatus);
router.get('/admin/payroll/summary', verifyToken, requireRole(['super_admin', 'admin', 'accountant']), getPayrollSummary);

export default router;
