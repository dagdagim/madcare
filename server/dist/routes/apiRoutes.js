"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const auth_1 = require("../middleware/auth");
const apiControllers_1 = require("../controllers/apiControllers");
const router = (0, express_1.Router)();
// Auth
router.post('/auth/login', apiControllers_1.login);
router.get('/auth/me', auth_1.verifyToken, apiControllers_1.getCurrentUser);
// Patient & Reception
router.get('/patients', auth_1.verifyToken, apiControllers_1.searchPatients);
router.get('/patients/search', auth_1.verifyToken, apiControllers_1.searchPatients);
router.get('/patients/:id', auth_1.verifyToken, apiControllers_1.getPatientById);
router.post('/patients', auth_1.verifyToken, (0, auth_1.requireRole)(['super_admin', 'admin', 'receptionist']), apiControllers_1.createPatient);
// Visit Queue
router.post('/visits', auth_1.verifyToken, (0, auth_1.requireRole)(['super_admin', 'admin', 'receptionist']), apiControllers_1.createVisit);
router.get('/visits/queue', auth_1.verifyToken, apiControllers_1.getQueue);
router.patch('/visits/:id/status', auth_1.verifyToken, apiControllers_1.updateVisitStatus);
// Triage / Vitals
router.post('/vitals', auth_1.verifyToken, (0, auth_1.requireRole)(['super_admin', 'admin', 'nurse', 'doctor']), apiControllers_1.recordVitals);
router.get('/vitals/visit/:visitId', auth_1.verifyToken, apiControllers_1.getVitalsByVisit);
// Consultation
router.post('/consultations', auth_1.verifyToken, (0, auth_1.requireRole)(['super_admin', 'admin', 'doctor']), apiControllers_1.createConsultation);
router.get('/consultations/visit/:visitId', auth_1.verifyToken, apiControllers_1.getConsultationByVisit);
// Laboratory
router.post('/laboratory/orders', auth_1.verifyToken, (0, auth_1.requireRole)(['super_admin', 'admin', 'doctor']), apiControllers_1.createLabOrder);
router.get('/laboratory/orders', auth_1.verifyToken, apiControllers_1.getLabOrders);
router.patch('/laboratory/orders/:id/pay', auth_1.verifyToken, apiControllers_1.payLabOrder);
router.put('/laboratory/orders/:id/results', auth_1.verifyToken, (0, auth_1.requireRole)(['super_admin', 'admin', 'lab_tech']), apiControllers_1.submitLabResults);
// Radiology
router.post('/radiology/orders', auth_1.verifyToken, (0, auth_1.requireRole)(['super_admin', 'admin', 'doctor']), apiControllers_1.createRadiologyOrder);
router.get('/radiology/orders', auth_1.verifyToken, apiControllers_1.getRadiologyOrders);
router.patch('/radiology/orders/:id/pay', auth_1.verifyToken, apiControllers_1.payRadiologyOrder);
router.put('/radiology/orders/:id/report', auth_1.verifyToken, (0, auth_1.requireRole)(['super_admin', 'admin', 'radiologist']), apiControllers_1.submitRadiologyReport);
// Pharmacy & Inventory
router.post('/pharmacy/prescriptions', auth_1.verifyToken, (0, auth_1.requireRole)(['super_admin', 'admin', 'doctor']), apiControllers_1.createPrescription);
router.get('/pharmacy/prescriptions', auth_1.verifyToken, apiControllers_1.getPrescriptions);
router.patch('/pharmacy/prescriptions/:id/dispense', auth_1.verifyToken, (0, auth_1.requireRole)(['super_admin', 'admin', 'pharmacist']), apiControllers_1.dispensePrescription);
router.get('/pharmacy/medicines', auth_1.verifyToken, apiControllers_1.getMedicines);
router.post('/pharmacy/medicines', auth_1.verifyToken, (0, auth_1.requireRole)(['super_admin', 'admin', 'pharmacist']), apiControllers_1.createMedicine);
router.patch('/pharmacy/medicines/:id/restock', auth_1.verifyToken, (0, auth_1.requireRole)(['super_admin', 'admin', 'pharmacist']), apiControllers_1.restockMedicine);
// Inpatient Wards
router.get('/admissions', auth_1.verifyToken, apiControllers_1.getAdmissions);
router.post('/admissions', auth_1.verifyToken, (0, auth_1.requireRole)(['super_admin', 'admin', 'doctor', 'nurse']), apiControllers_1.createAdmission);
router.post('/admissions/:id/nursing-note', auth_1.verifyToken, (0, auth_1.requireRole)(['super_admin', 'admin', 'nurse', 'doctor']), apiControllers_1.addNursingNote);
router.patch('/admissions/:id/discharge', auth_1.verifyToken, (0, auth_1.requireRole)(['super_admin', 'admin', 'doctor']), apiControllers_1.dischargeAdmission);
// Billing & Finance
router.post('/billing/invoices', auth_1.verifyToken, (0, auth_1.requireRole)(['super_admin', 'admin', 'receptionist', 'doctor', 'cashier', 'accountant']), apiControllers_1.createInvoice);
router.get('/billing/invoices', auth_1.verifyToken, apiControllers_1.getInvoices);
router.post('/billing/invoices/:id/pay', auth_1.verifyToken, (0, auth_1.requireRole)(['super_admin', 'admin', 'receptionist', 'cashier', 'accountant']), apiControllers_1.processPayment);
// Appointments
router.get('/appointments', auth_1.verifyToken, apiControllers_1.getAppointments);
router.post('/appointments', auth_1.verifyToken, apiControllers_1.createAppointment);
router.post('/public/appointments', apiControllers_1.createPublicAppointment);
// Admin & Reports
router.get('/admin/stats', auth_1.verifyToken, (0, auth_1.requireRole)(['super_admin', 'admin', 'accountant']), apiControllers_1.getAdminStats);
router.get('/admin/audit-logs', auth_1.verifyToken, (0, auth_1.requireRole)(['super_admin', 'admin']), apiControllers_1.getAuditLogs);
router.get('/admin/users', auth_1.verifyToken, (0, auth_1.requireRole)(['super_admin', 'admin']), apiControllers_1.getUsers);
router.post('/admin/users', auth_1.verifyToken, (0, auth_1.requireRole)(['super_admin', 'admin']), apiControllers_1.createUser);
// Admin Payroll & Salaries
router.get('/admin/payroll', auth_1.verifyToken, (0, auth_1.requireRole)(['super_admin', 'admin', 'accountant']), apiControllers_1.getPayrollRecords);
router.post('/admin/payroll', auth_1.verifyToken, (0, auth_1.requireRole)(['super_admin', 'admin', 'accountant']), apiControllers_1.disbursePayroll);
router.patch('/admin/payroll/:id/status', auth_1.verifyToken, (0, auth_1.requireRole)(['super_admin', 'admin', 'accountant']), apiControllers_1.updatePayrollStatus);
router.get('/admin/payroll/summary', auth_1.verifyToken, (0, auth_1.requireRole)(['super_admin', 'admin', 'accountant']), apiControllers_1.getPayrollSummary);
exports.default = router;
