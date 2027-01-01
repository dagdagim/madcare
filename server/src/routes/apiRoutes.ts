import { Router } from 'express';
import { verifyToken, verifyAnyToken, requireRole, staffOnly } from '../middleware/auth';
import {
  searchPatients,
  getDesk,
  getPatientById,
  createPatient,
  createVisit,
  getQueue,
  updateVisitStatus,
  recordVitals,
  getVitalsByVisit,
  getConsultationByVisit,
  getLabOrders,
  getRadiologyOrders,
  getPrescriptions,
  getMedicines,
  createMedicine,
  restockMedicine,
  getAdmissions,
  addNursingNote,
  createInvoice,
  getInvoices,
  getAppointments,
  getAdminStats,
  getAuditLogs,
  getPayrollRecords,
  disbursePayroll,
  updatePayrollStatus,
  getPayrollSummary
} from '../controllers/apiControllers';
import {
  saveVisitNote,
  completeVisit,
  getPendingTreatments,
  completeTreatment,
  getPatientChart,
  getMyChart,
  createLabOrder,
  payLabOrder,
  submitLabResults,
  getLabReference,
  getCriticalResults,
  acknowledgeCritical,
  createRadiologyOrder,
  payRadiologyOrder,
  submitRadiologyReport,
  previewPrescription,
  createPrescription,
  cancelPrescription,
  dispensePrescription,
  giveFromStock,
  correctStock,
  setMedicinePrice,
  processPayment
} from '../controllers/clinicalControllers';
import {
  createAdmission, dischargeAdmission, getDueDoses, getWardMedicines, orderWardMedicine, previewWardMedicine, recordDose, stopWardMedicine
} from '../controllers/wardControllers';
import { savePatientDetails } from '../controllers/patientDetailsController';
import { callPatient, getDisplay, skipPatient } from '../controllers/displayControllers';
import { getReminders, runReminders } from '../controllers/reminderControllers';
import { changePassword, closeUser, createUser, getCurrentUser, getUsers, login, reopenUser, resetPassword } from '../controllers/accountControllers';
import { getPatientNumber, textPatientNumber } from '../controllers/patientNumberController';
import { checkInAppointment, confirmReturning, createAppointment, createPublicAppointment, decidePatient, getPublicBooking, missedAppointment, sendReturningCode } from '../controllers/bookingControllers';
import { cancelChapa, chapaCalled, chapaRefunded, getChapa, getChapaPayment, getPublicPayment, retryPublicPayment, startChapa } from '../controllers/chapaControllers';
import { getMinistryReport } from '../controllers/ministryReportController';

const router = Router();
const doctors = requireRole(['doctor']);
const cashDesk = requireRole(['receptionist', 'cashier', 'accountant']);

// Auth
router.post('/auth/login', login);
router.get('/auth/me', verifyAnyToken, getCurrentUser);
router.post('/auth/password', verifyAnyToken, changePassword);

// Patient & Reception
router.get('/patients', verifyToken, staffOnly, searchPatients);
router.get('/patients/search', verifyToken, staffOnly, searchPatients);
router.get('/reception/desk', verifyToken, staffOnly, getDesk);
router.get('/patients/:id', verifyToken, staffOnly, getPatientById);
router.post('/patients', verifyToken, requireRole(['super_admin', 'admin', 'receptionist']), createPatient);

// Visit Queue
router.post('/visits', verifyToken, requireRole(['super_admin', 'admin', 'receptionist']), createVisit);
router.get('/visits/queue', verifyToken, staffOnly, getQueue);
router.patch('/visits/:id/status', verifyToken, staffOnly, updateVisitStatus);

// Triage / Vitals
router.post('/vitals', verifyToken, requireRole(['super_admin', 'admin', 'nurse', 'doctor']), recordVitals);
router.get('/vitals/visit/:visitId', verifyToken, staffOnly, getVitalsByVisit);

// Consultation
router.put('/consultations/visit/:visitId', verifyToken, doctors, saveVisitNote);
router.post('/consultations/visit/:visitId/complete', verifyToken, doctors, completeVisit);
router.get('/treatments/pending', verifyToken, requireRole(['nurse', 'doctor']), getPendingTreatments);
router.patch('/treatments/:visitId/:treatmentId/done', verifyToken, requireRole(['nurse', 'doctor']), completeTreatment);
router.get('/consultations/visit/:visitId', verifyToken, staffOnly, getConsultationByVisit);

// Patient chart: staff see any chart, a patient account sees only its own
router.get('/patients/:id/number', verifyToken, requireRole(['receptionist']), getPatientNumber);
router.post('/patients/:id/number/sms', verifyToken, requireRole(['receptionist']), textPatientNumber);
router.patch('/patients/:id/details', verifyToken, requireRole(['nurse', 'doctor', 'lab_tech', 'receptionist']), savePatientDetails);
router.get('/patients/:id/chart', verifyToken, requireRole(['doctor', 'nurse']), getPatientChart);
router.get('/portal/me', verifyToken, getMyChart);

// Laboratory
router.post('/laboratory/orders', verifyToken, requireRole(['super_admin', 'admin', 'doctor']), createLabOrder);
router.get('/laboratory/orders', verifyToken, staffOnly, getLabOrders);
router.patch('/laboratory/orders/:id/pay', verifyToken, cashDesk, payLabOrder);
router.put('/laboratory/orders/:id/results', verifyToken, requireRole(['super_admin', 'admin', 'lab_tech']), submitLabResults);

router.get('/laboratory/reference', verifyToken, staffOnly, getLabReference);
router.get('/laboratory/critical', verifyToken, doctors, getCriticalResults);
router.post('/laboratory/orders/:id/acknowledge', verifyToken, doctors, acknowledgeCritical);

// Radiology
router.post('/radiology/orders', verifyToken, requireRole(['super_admin', 'admin', 'doctor']), createRadiologyOrder);
router.get('/radiology/orders', verifyToken, staffOnly, getRadiologyOrders);
router.patch('/radiology/orders/:id/pay', verifyToken, cashDesk, payRadiologyOrder);
router.put('/radiology/orders/:id/report', verifyToken, requireRole(['super_admin', 'admin', 'radiologist']), submitRadiologyReport);

// Pharmacy & Inventory
router.post('/pharmacy/prescriptions', verifyToken, requireRole(['super_admin', 'admin', 'doctor']), createPrescription);
router.post('/pharmacy/prescriptions/preview', verifyToken, doctors, previewPrescription);
router.patch('/pharmacy/prescriptions/:id/cancel', verifyToken, doctors, cancelPrescription);
router.get('/pharmacy/prescriptions', verifyToken, staffOnly, getPrescriptions);
router.patch('/pharmacy/prescriptions/:id/dispense', verifyToken, requireRole(['super_admin', 'admin', 'pharmacist']), dispensePrescription);
router.get('/pharmacy/medicines', verifyToken, staffOnly, getMedicines);
router.post('/pharmacy/medicines', verifyToken, requireRole(['super_admin', 'admin', 'pharmacist']), createMedicine);
router.patch('/pharmacy/medicines/:id', verifyToken, requireRole(['pharmacist']), correctStock);
router.patch('/pharmacy/medicines/:id/price', verifyToken, requireRole(['pharmacist']), setMedicinePrice);
router.post('/pharmacy/prescriptions/:id/from-stock', verifyToken, requireRole(['pharmacist']), giveFromStock);
router.patch('/pharmacy/medicines/:id/restock', verifyToken, requireRole(['super_admin', 'admin', 'pharmacist']), restockMedicine);

// Inpatient Wards
router.get('/admissions', verifyToken, staffOnly, getAdmissions);
router.post('/admissions', verifyToken, requireRole(['super_admin', 'admin', 'doctor', 'nurse']), createAdmission);
router.post('/admissions/:id/nursing-note', verifyToken, requireRole(['super_admin', 'admin', 'nurse', 'doctor']), addNursingNote);
router.patch('/admissions/:id/discharge', verifyToken, requireRole(['super_admin', 'admin', 'doctor']), dischargeAdmission);

// Ward medicines: doctors order and stop, nurses record each dose
router.get('/ward/doses/due', verifyToken, requireRole(['nurse', 'doctor']), getDueDoses);
router.get('/admissions/:id/medicines', verifyToken, requireRole(['nurse', 'doctor']), getWardMedicines);
router.post('/admissions/:id/medicines/preview', verifyToken, doctors, previewWardMedicine);
router.post('/admissions/:id/medicines', verifyToken, doctors, orderWardMedicine);
router.patch('/ward/medicines/:orderNo/stop', verifyToken, doctors, stopWardMedicine);
router.post('/ward/medicines/:orderNo/doses', verifyToken, requireRole(['nurse']), recordDose);

// Waiting-room screen
router.post('/visits/:id/call', verifyToken, staffOnly, callPatient);
router.post('/visits/:id/skip', verifyToken, staffOnly, skipPatient);
router.get('/public/display', getDisplay);

// Billing & Finance
router.post('/billing/invoices', verifyToken, requireRole(['super_admin', 'admin', 'receptionist', 'doctor', 'cashier', 'accountant']), createInvoice);
router.get('/billing/invoices', verifyToken, staffOnly, getInvoices);
router.post('/billing/invoices/:id/pay', verifyToken, requireRole(['super_admin', 'admin', 'receptionist', 'cashier', 'accountant']), processPayment);

// Payments on Chapa's page
router.get('/billing/chapa', verifyToken, cashDesk, getChapa);
router.post('/billing/invoices/:id/chapa', verifyToken, cashDesk, startChapa);
router.get('/billing/chapa/:txRef', verifyToken, cashDesk, getChapaPayment);
router.post('/billing/chapa/:txRef/cancel', verifyToken, cashDesk, cancelChapa);
router.post('/billing/chapa/:txRef/refunded', verifyToken, requireRole(['cashier', 'accountant']), chapaRefunded);
router.all('/public/chapa', chapaCalled);
router.get('/public/payments/:txRef', getPublicPayment);
router.post('/public/payments/:txRef/again', retryPublicPayment);

// Appointments
router.get('/appointments', verifyToken, staffOnly, getAppointments);
router.post('/appointments', verifyToken, staffOnly, createAppointment);
router.post('/appointments/:id/check-in', verifyToken, cashDesk, checkInAppointment);
router.post('/appointments/:id/no-show', verifyToken, cashDesk, missedAppointment);
router.post('/appointments/:id/patient', verifyToken, cashDesk, decidePatient);
router.get('/public/booking', getPublicBooking);
router.post('/public/returning/code', sendReturningCode);
router.post('/public/returning/confirm', confirmReturning);
router.post('/public/appointments', createPublicAppointment);

// Appointment reminders by SMS
router.get('/reminders', verifyToken, requireRole(['receptionist']), getReminders);
router.post('/reminders/run', verifyToken, requireRole(['receptionist']), runReminders);

// Admin & Reports
router.get('/reports/ministry', verifyToken, requireRole([]), getMinistryReport);
router.get('/admin/stats', verifyToken, requireRole(['super_admin', 'admin', 'accountant']), getAdminStats);
router.get('/admin/audit-logs', verifyToken, requireRole(['super_admin', 'admin']), getAuditLogs);
router.get('/admin/users', verifyToken, requireRole(['super_admin', 'admin']), getUsers);
router.post('/admin/users', verifyToken, requireRole([]), createUser);
router.post('/admin/users/:id/reset-password', verifyToken, requireRole([]), resetPassword);
router.post('/admin/users/:id/close', verifyToken, requireRole([]), closeUser);
router.post('/admin/users/:id/reopen', verifyToken, requireRole([]), reopenUser);

// Admin Payroll & Salaries
router.get('/admin/payroll', verifyToken, requireRole(['super_admin', 'admin', 'accountant']), getPayrollRecords);
router.post('/admin/payroll', verifyToken, requireRole(['super_admin', 'admin', 'accountant']), disbursePayroll);
router.patch('/admin/payroll/:id/status', verifyToken, requireRole(['super_admin', 'admin', 'accountant']), updatePayrollStatus);
router.get('/admin/payroll/summary', verifyToken, requireRole(['super_admin', 'admin', 'accountant']), getPayrollSummary);

export default router;
