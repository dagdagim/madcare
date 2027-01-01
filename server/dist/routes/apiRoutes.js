"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const auth_1 = require("../middleware/auth");
const apiControllers_1 = require("../controllers/apiControllers");
const clinicalControllers_1 = require("../controllers/clinicalControllers");
const wardControllers_1 = require("../controllers/wardControllers");
const patientDetailsController_1 = require("../controllers/patientDetailsController");
const displayControllers_1 = require("../controllers/displayControllers");
const reminderControllers_1 = require("../controllers/reminderControllers");
const accountControllers_1 = require("../controllers/accountControllers");
const patientNumberController_1 = require("../controllers/patientNumberController");
const bookingControllers_1 = require("../controllers/bookingControllers");
const chapaControllers_1 = require("../controllers/chapaControllers");
const ministryReportController_1 = require("../controllers/ministryReportController");
const router = (0, express_1.Router)();
const doctors = (0, auth_1.requireRole)(['doctor']);
const cashDesk = (0, auth_1.requireRole)(['receptionist', 'cashier', 'accountant']);
// Auth
router.post('/auth/login', accountControllers_1.login);
router.get('/auth/me', auth_1.verifyAnyToken, accountControllers_1.getCurrentUser);
router.post('/auth/password', auth_1.verifyAnyToken, accountControllers_1.changePassword);
// Patient & Reception
router.get('/patients', auth_1.verifyToken, auth_1.staffOnly, apiControllers_1.searchPatients);
router.get('/patients/search', auth_1.verifyToken, auth_1.staffOnly, apiControllers_1.searchPatients);
router.get('/reception/desk', auth_1.verifyToken, auth_1.staffOnly, apiControllers_1.getDesk);
router.get('/patients/:id', auth_1.verifyToken, auth_1.staffOnly, apiControllers_1.getPatientById);
router.post('/patients', auth_1.verifyToken, (0, auth_1.requireRole)(['super_admin', 'admin', 'receptionist']), apiControllers_1.createPatient);
// Visit Queue
router.post('/visits', auth_1.verifyToken, (0, auth_1.requireRole)(['super_admin', 'admin', 'receptionist']), apiControllers_1.createVisit);
router.get('/visits/queue', auth_1.verifyToken, auth_1.staffOnly, apiControllers_1.getQueue);
router.patch('/visits/:id/status', auth_1.verifyToken, auth_1.staffOnly, apiControllers_1.updateVisitStatus);
// Triage / Vitals
router.post('/vitals', auth_1.verifyToken, (0, auth_1.requireRole)(['super_admin', 'admin', 'nurse', 'doctor']), apiControllers_1.recordVitals);
router.get('/vitals/visit/:visitId', auth_1.verifyToken, auth_1.staffOnly, apiControllers_1.getVitalsByVisit);
// Consultation
router.put('/consultations/visit/:visitId', auth_1.verifyToken, doctors, clinicalControllers_1.saveVisitNote);
router.post('/consultations/visit/:visitId/complete', auth_1.verifyToken, doctors, clinicalControllers_1.completeVisit);
router.get('/treatments/pending', auth_1.verifyToken, (0, auth_1.requireRole)(['nurse', 'doctor']), clinicalControllers_1.getPendingTreatments);
router.patch('/treatments/:visitId/:treatmentId/done', auth_1.verifyToken, (0, auth_1.requireRole)(['nurse', 'doctor']), clinicalControllers_1.completeTreatment);
router.get('/consultations/visit/:visitId', auth_1.verifyToken, auth_1.staffOnly, apiControllers_1.getConsultationByVisit);
// Patient chart: staff see any chart, a patient account sees only its own
router.get('/patients/:id/number', auth_1.verifyToken, (0, auth_1.requireRole)(['receptionist']), patientNumberController_1.getPatientNumber);
router.post('/patients/:id/number/sms', auth_1.verifyToken, (0, auth_1.requireRole)(['receptionist']), patientNumberController_1.textPatientNumber);
router.patch('/patients/:id/details', auth_1.verifyToken, (0, auth_1.requireRole)(['nurse', 'doctor', 'lab_tech', 'receptionist']), patientDetailsController_1.savePatientDetails);
router.get('/patients/:id/chart', auth_1.verifyToken, (0, auth_1.requireRole)(['doctor', 'nurse']), clinicalControllers_1.getPatientChart);
router.get('/portal/me', auth_1.verifyToken, clinicalControllers_1.getMyChart);
// Laboratory
router.post('/laboratory/orders', auth_1.verifyToken, (0, auth_1.requireRole)(['super_admin', 'admin', 'doctor']), clinicalControllers_1.createLabOrder);
router.get('/laboratory/orders', auth_1.verifyToken, auth_1.staffOnly, apiControllers_1.getLabOrders);
router.patch('/laboratory/orders/:id/pay', auth_1.verifyToken, cashDesk, clinicalControllers_1.payLabOrder);
router.put('/laboratory/orders/:id/results', auth_1.verifyToken, (0, auth_1.requireRole)(['super_admin', 'admin', 'lab_tech']), clinicalControllers_1.submitLabResults);
router.get('/laboratory/reference', auth_1.verifyToken, auth_1.staffOnly, clinicalControllers_1.getLabReference);
router.get('/laboratory/critical', auth_1.verifyToken, doctors, clinicalControllers_1.getCriticalResults);
router.post('/laboratory/orders/:id/acknowledge', auth_1.verifyToken, doctors, clinicalControllers_1.acknowledgeCritical);
// Radiology
router.post('/radiology/orders', auth_1.verifyToken, (0, auth_1.requireRole)(['super_admin', 'admin', 'doctor']), clinicalControllers_1.createRadiologyOrder);
router.get('/radiology/orders', auth_1.verifyToken, auth_1.staffOnly, apiControllers_1.getRadiologyOrders);
router.patch('/radiology/orders/:id/pay', auth_1.verifyToken, cashDesk, clinicalControllers_1.payRadiologyOrder);
router.put('/radiology/orders/:id/report', auth_1.verifyToken, (0, auth_1.requireRole)(['super_admin', 'admin', 'radiologist']), clinicalControllers_1.submitRadiologyReport);
// Pharmacy & Inventory
router.post('/pharmacy/prescriptions', auth_1.verifyToken, (0, auth_1.requireRole)(['super_admin', 'admin', 'doctor']), clinicalControllers_1.createPrescription);
router.post('/pharmacy/prescriptions/preview', auth_1.verifyToken, doctors, clinicalControllers_1.previewPrescription);
router.patch('/pharmacy/prescriptions/:id/cancel', auth_1.verifyToken, doctors, clinicalControllers_1.cancelPrescription);
router.get('/pharmacy/prescriptions', auth_1.verifyToken, auth_1.staffOnly, apiControllers_1.getPrescriptions);
router.patch('/pharmacy/prescriptions/:id/dispense', auth_1.verifyToken, (0, auth_1.requireRole)(['super_admin', 'admin', 'pharmacist']), clinicalControllers_1.dispensePrescription);
router.get('/pharmacy/medicines', auth_1.verifyToken, auth_1.staffOnly, apiControllers_1.getMedicines);
router.post('/pharmacy/medicines', auth_1.verifyToken, (0, auth_1.requireRole)(['super_admin', 'admin', 'pharmacist']), apiControllers_1.createMedicine);
router.patch('/pharmacy/medicines/:id', auth_1.verifyToken, (0, auth_1.requireRole)(['pharmacist']), clinicalControllers_1.correctStock);
router.patch('/pharmacy/medicines/:id/price', auth_1.verifyToken, (0, auth_1.requireRole)(['pharmacist']), clinicalControllers_1.setMedicinePrice);
router.post('/pharmacy/prescriptions/:id/from-stock', auth_1.verifyToken, (0, auth_1.requireRole)(['pharmacist']), clinicalControllers_1.giveFromStock);
router.patch('/pharmacy/medicines/:id/restock', auth_1.verifyToken, (0, auth_1.requireRole)(['super_admin', 'admin', 'pharmacist']), apiControllers_1.restockMedicine);
// Inpatient Wards
router.get('/admissions', auth_1.verifyToken, auth_1.staffOnly, apiControllers_1.getAdmissions);
router.post('/admissions', auth_1.verifyToken, (0, auth_1.requireRole)(['super_admin', 'admin', 'doctor', 'nurse']), wardControllers_1.createAdmission);
router.post('/admissions/:id/nursing-note', auth_1.verifyToken, (0, auth_1.requireRole)(['super_admin', 'admin', 'nurse', 'doctor']), apiControllers_1.addNursingNote);
router.patch('/admissions/:id/discharge', auth_1.verifyToken, (0, auth_1.requireRole)(['super_admin', 'admin', 'doctor']), wardControllers_1.dischargeAdmission);
// Ward medicines: doctors order and stop, nurses record each dose
router.get('/ward/doses/due', auth_1.verifyToken, (0, auth_1.requireRole)(['nurse', 'doctor']), wardControllers_1.getDueDoses);
router.get('/admissions/:id/medicines', auth_1.verifyToken, (0, auth_1.requireRole)(['nurse', 'doctor']), wardControllers_1.getWardMedicines);
router.post('/admissions/:id/medicines/preview', auth_1.verifyToken, doctors, wardControllers_1.previewWardMedicine);
router.post('/admissions/:id/medicines', auth_1.verifyToken, doctors, wardControllers_1.orderWardMedicine);
router.patch('/ward/medicines/:orderNo/stop', auth_1.verifyToken, doctors, wardControllers_1.stopWardMedicine);
router.post('/ward/medicines/:orderNo/doses', auth_1.verifyToken, (0, auth_1.requireRole)(['nurse']), wardControllers_1.recordDose);
// Waiting-room screen
router.post('/visits/:id/call', auth_1.verifyToken, auth_1.staffOnly, displayControllers_1.callPatient);
router.post('/visits/:id/skip', auth_1.verifyToken, auth_1.staffOnly, displayControllers_1.skipPatient);
router.get('/public/display', displayControllers_1.getDisplay);
// Billing & Finance
router.post('/billing/invoices', auth_1.verifyToken, (0, auth_1.requireRole)(['super_admin', 'admin', 'receptionist', 'doctor', 'cashier', 'accountant']), apiControllers_1.createInvoice);
router.get('/billing/invoices', auth_1.verifyToken, auth_1.staffOnly, apiControllers_1.getInvoices);
router.post('/billing/invoices/:id/pay', auth_1.verifyToken, (0, auth_1.requireRole)(['super_admin', 'admin', 'receptionist', 'cashier', 'accountant']), clinicalControllers_1.processPayment);
// Payments on Chapa's page
router.get('/billing/chapa', auth_1.verifyToken, cashDesk, chapaControllers_1.getChapa);
router.post('/billing/invoices/:id/chapa', auth_1.verifyToken, cashDesk, chapaControllers_1.startChapa);
router.get('/billing/chapa/:txRef', auth_1.verifyToken, cashDesk, chapaControllers_1.getChapaPayment);
router.post('/billing/chapa/:txRef/cancel', auth_1.verifyToken, cashDesk, chapaControllers_1.cancelChapa);
router.post('/billing/chapa/:txRef/refunded', auth_1.verifyToken, (0, auth_1.requireRole)(['cashier', 'accountant']), chapaControllers_1.chapaRefunded);
router.all('/public/chapa', chapaControllers_1.chapaCalled);
router.get('/public/payments/:txRef', chapaControllers_1.getPublicPayment);
router.post('/public/payments/:txRef/again', chapaControllers_1.retryPublicPayment);
// Appointments
router.get('/appointments', auth_1.verifyToken, auth_1.staffOnly, apiControllers_1.getAppointments);
router.post('/appointments', auth_1.verifyToken, auth_1.staffOnly, bookingControllers_1.createAppointment);
router.post('/appointments/:id/check-in', auth_1.verifyToken, cashDesk, bookingControllers_1.checkInAppointment);
router.post('/appointments/:id/no-show', auth_1.verifyToken, cashDesk, bookingControllers_1.missedAppointment);
router.post('/appointments/:id/patient', auth_1.verifyToken, cashDesk, bookingControllers_1.decidePatient);
router.get('/public/booking', bookingControllers_1.getPublicBooking);
router.post('/public/returning/code', bookingControllers_1.sendReturningCode);
router.post('/public/returning/confirm', bookingControllers_1.confirmReturning);
router.post('/public/appointments', bookingControllers_1.createPublicAppointment);
// Appointment reminders by SMS
router.get('/reminders', auth_1.verifyToken, (0, auth_1.requireRole)(['receptionist']), reminderControllers_1.getReminders);
router.post('/reminders/run', auth_1.verifyToken, (0, auth_1.requireRole)(['receptionist']), reminderControllers_1.runReminders);
// Admin & Reports
router.get('/reports/ministry', auth_1.verifyToken, (0, auth_1.requireRole)([]), ministryReportController_1.getMinistryReport);
router.get('/admin/stats', auth_1.verifyToken, (0, auth_1.requireRole)(['super_admin', 'admin', 'accountant']), apiControllers_1.getAdminStats);
router.get('/admin/audit-logs', auth_1.verifyToken, (0, auth_1.requireRole)(['super_admin', 'admin']), apiControllers_1.getAuditLogs);
router.get('/admin/users', auth_1.verifyToken, (0, auth_1.requireRole)(['super_admin', 'admin']), accountControllers_1.getUsers);
router.post('/admin/users', auth_1.verifyToken, (0, auth_1.requireRole)([]), accountControllers_1.createUser);
router.post('/admin/users/:id/reset-password', auth_1.verifyToken, (0, auth_1.requireRole)([]), accountControllers_1.resetPassword);
router.post('/admin/users/:id/close', auth_1.verifyToken, (0, auth_1.requireRole)([]), accountControllers_1.closeUser);
router.post('/admin/users/:id/reopen', auth_1.verifyToken, (0, auth_1.requireRole)([]), accountControllers_1.reopenUser);
// Admin Payroll & Salaries
router.get('/admin/payroll', auth_1.verifyToken, (0, auth_1.requireRole)(['super_admin', 'admin', 'accountant']), apiControllers_1.getPayrollRecords);
router.post('/admin/payroll', auth_1.verifyToken, (0, auth_1.requireRole)(['super_admin', 'admin', 'accountant']), apiControllers_1.disbursePayroll);
router.patch('/admin/payroll/:id/status', auth_1.verifyToken, (0, auth_1.requireRole)(['super_admin', 'admin', 'accountant']), apiControllers_1.updatePayrollStatus);
router.get('/admin/payroll/summary', auth_1.verifyToken, (0, auth_1.requireRole)(['super_admin', 'admin', 'accountant']), apiControllers_1.getPayrollSummary);
exports.default = router;
