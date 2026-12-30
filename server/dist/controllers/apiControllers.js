"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getPayrollSummary = exports.updatePayrollStatus = exports.disbursePayroll = exports.getPayrollRecords = exports.createUser = exports.getUsers = exports.getAuditLogs = exports.getAdminStats = exports.createPublicAppointment = exports.createAppointment = exports.getAppointments = exports.getInvoices = exports.createInvoice = exports.addNursingNote = exports.getAdmissions = exports.restockMedicine = exports.createMedicine = exports.getMedicines = exports.getPrescriptions = exports.getRadiologyOrders = exports.getLabOrders = exports.getConsultationByVisit = exports.getVitalsByVisit = exports.recordVitals = exports.updateVisitStatus = exports.getQueue = exports.createVisit = exports.createPatient = exports.getPatientById = exports.searchPatients = exports.getCurrentUser = exports.login = exports.recordAudit = void 0;
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const auth_1 = require("../middleware/auth");
const hospitalTime_1 = require("../config/hospitalTime");
const socketHandler_1 = require("../sockets/socketHandler");
const repo_1 = require("../config/repo");
const client_1 = require("../db/client");
const withoutPassword = ({ passwordHash, ...user }) => ({ ...user, id: user._id });
// Helper to log audit
const recordAudit = async (req, action, details, patientId) => {
    try {
        const auditData = {
            userId: req.user?.id || 'system',
            userName: req.user?.name || 'System User',
            userRole: req.user?.role || 'system',
            action,
            details,
            patientId,
            ipAddress: req.ip || (req.socket ? req.socket.remoteAddress : undefined) || '127.0.0.1',
            createdAt: new Date()
        };
        await repo_1.repos.auditLogs.create(auditData);
    }
    catch (err) {
        console.error('[AuditLog] Error recording audit:', err);
    }
};
exports.recordAudit = recordAudit;
// ========================================================
// 1. AUTH CONTROLLER
// ========================================================
const login = async (req, res) => {
    try {
        const { email, password } = req.body;
        const cleanEmail = String(email || '').toLowerCase().trim();
        const user = await repo_1.repos.users.findOne({ email: cleanEmail });
        if (!user) {
            return res.status(401).json({ message: 'Invalid email or password' });
        }
        const isMatch = bcryptjs_1.default.compareSync(String(password || ''), user.passwordHash);
        if (!isMatch) {
            return res.status(401).json({ message: 'Invalid email or password' });
        }
        const userId = user._id;
        const token = (0, auth_1.generateToken)({
            id: userId,
            name: user.name,
            email: user.email,
            role: user.role,
            department: user.department
        });
        await (0, exports.recordAudit)({ user: { id: userId, name: user.name, email: user.email, role: user.role, department: user.department } }, 'USER_LOGIN', `User ${user.name} signed in successfully as ${user.role}`);
        return res.json({
            token,
            user: {
                id: userId,
                name: user.name,
                email: user.email,
                role: user.role,
                department: user.department,
                avatarUrl: user.avatarUrl
            }
        });
    }
    catch (error) {
        console.error('Login error:', error);
        return res.status(500).json({ message: error.message || 'Server login error' });
    }
};
exports.login = login;
const getCurrentUser = async (req, res) => {
    try {
        if (!req.user)
            return res.status(401).json({ message: 'Not authenticated' });
        const user = await repo_1.repos.users.findOne({ _id: req.user.id });
        if (!user)
            return res.status(404).json({ message: 'User not found' });
        return res.json(withoutPassword(user));
    }
    catch (error) {
        return res.status(500).json({ message: error.message });
    }
};
exports.getCurrentUser = getCurrentUser;
// ========================================================
// 2. PATIENT & RECEPTION CONTROLLER
// ========================================================
const searchPatients = async (req, res) => {
    try {
        const q = String(req.query.query || '').trim();
        if (!q)
            return res.json(await repo_1.repos.patients.find({}, { by: 'registrationDate', limit: 20 }));
        const like = (0, repo_1.contains)(q);
        const any = ['patientId', 'fullName', 'phone', 'nationalId', 'email'].map(field => ({ [field]: like }));
        return res.json(await repo_1.repos.patients.find({ any }, { by: 'registrationDate', limit: 50 }));
    }
    catch (error) {
        return res.status(500).json({ message: error.message });
    }
};
exports.searchPatients = searchPatients;
const getPatientById = async (req, res) => {
    try {
        const { id } = req.params;
        const patient = await repo_1.repos.patients.findOne({ any: [{ patientId: id }, { _id: id }] });
        if (!patient)
            return res.status(404).json({ message: 'Patient not found' });
        return res.json({ patient, visits: await repo_1.repos.visits.find({ patientId: patient.patientId }, { by: 'registrationDate' }) });
    }
    catch (error) {
        return res.status(500).json({ message: error.message });
    }
};
exports.getPatientById = getPatientById;
const newPatient = (data) => (0, repo_1.createNumbered)(repo_1.repos.patients, 'patientId', 'MC', 246, { ...data, registrationDate: new Date() });
// The token carries the last digits of the visit number, so two people waiting never share one.
const newVisit = (prefix, data) => (0, repo_1.createNumbered)(repo_1.repos.visits, 'visitId', 'VIS', 8915, (visitId) => ({
    ...data, queueToken: `${prefix}-${visitId.slice(-3)}`, registrationDate: new Date()
}));
const newInvoice = (data) => (0, repo_1.createNumbered)(repo_1.repos.invoices, 'invoiceId', 'INV', 982, { ...data, createdAt: new Date() });
const newAppointment = (data) => (0, repo_1.createNumbered)(repo_1.repos.appointments, 'appointmentId', 'APT', 45, { status: 'Scheduled', ...data, createdAt: new Date() }, 4);
const createPatient = async (req, res) => {
    try {
        const patient = await newPatient(req.body);
        await (0, exports.recordAudit)(req, 'CREATE_PATIENT', `Registered new patient ${patient.fullName} (${patient.patientId})`, patient.patientId);
        return res.status(201).json(patient);
    }
    catch (error) {
        return res.status(500).json({ message: error.message });
    }
};
exports.createPatient = createPatient;
// ========================================================
// 3. VISIT & QUEUE CONTROLLER
// ========================================================
const createVisit = async (req, res) => {
    try {
        const { patientId, visitType, reasonForVisit } = req.body;
        const department = req.body.department || 'General Medicine';
        const patient = await repo_1.repos.patients.findOne({ patientId });
        if (!patient)
            return res.status(404).json({ message: 'Patient not found' });
        const visit = await newVisit(visitType === 'Emergency' ? 'E' : department[0].toUpperCase(), {
            patientId, patientName: patient.fullName, visitType: visitType || 'Outpatient', department,
            reasonForVisit: reasonForVisit || 'General Consultation', status: 'WAITING_TRIAGE'
        });
        (0, socketHandler_1.emitEvent)('queue-update', { visit, message: `New patient token ${visit.queueToken} queued in ${department}` });
        await (0, exports.recordAudit)(req, 'CREATE_VISIT', `Created visit ${visit.visitId} (token ${visit.queueToken}) for ${patient.fullName}`, patientId);
        return res.status(201).json(visit);
    }
    catch (error) {
        return res.status(500).json({ message: error.message });
    }
};
exports.createVisit = createVisit;
const getQueue = async (req, res) => {
    try {
        const { department, status } = req.query;
        const filter = {};
        if (department && department !== 'All')
            filter.department = department;
        if (status && status !== 'All')
            filter.status = status;
        return res.json(await repo_1.repos.visits.find(filter, { by: 'registrationDate' }));
    }
    catch (error) {
        return res.status(500).json({ message: error.message });
    }
};
exports.getQueue = getQueue;
const updateVisitStatus = async (req, res) => {
    try {
        const { id } = req.params;
        const { status, doctorName, doctorId } = req.body;
        const visit = await repo_1.repos.visits.updateOne({ any: [{ visitId: id }, { _id: id }] }, {
            status,
            ...(doctorName ? { attendingDoctorName: doctorName } : {}),
            ...(doctorId ? { attendingDoctorId: doctorId } : {}),
            ...(status === 'DISCHARGED' ? { dischargeDate: new Date() } : {})
        });
        if (!visit)
            return res.status(404).json({ message: 'Visit not found' });
        (0, socketHandler_1.emitEvent)('queue-update', { visit, message: `Patient ${visit.patientName} status changed to ${status}` });
        await (0, exports.recordAudit)(req, 'UPDATE_VISIT_STATUS', `Visit ${visit.visitId} status changed to ${status}`, visit.patientId);
        return res.json(visit);
    }
    catch (error) {
        return res.status(500).json({ message: error.message });
    }
};
exports.updateVisitStatus = updateVisitStatus;
// ========================================================
// 4. TRIAGE / VITAL SIGNS CONTROLLER
// ========================================================
const recordVitals = async (req, res) => {
    try {
        const { visitId, patientId, temperature, weight, height, bpSystolic, bpDiastolic, pulse, spO2, respRate, painScore, glucose, bloodGroup, notes, triageLevel } = req.body;
        const bmi = height > 0 && weight > 0 ? Number((weight / (height * height)).toFixed(1)) : undefined;
        const reading = {
            visitId, patientId, temperature, weight, height, bpSystolic, bpDiastolic, pulse, spO2, respRate, painScore, glucose, bloodGroup, bmi, notes,
            recordedBy: req.user?.name || 'Triage Nurse', createdAt: new Date()
        };
        const vitals = await repo_1.repos.vitals.updateOne({ visitId }, reading) || await repo_1.repos.vitals.create(reading);
        // Update the patient's blood group if the triage nurse entered one
        if (bloodGroup && !/pending|unknown/i.test(bloodGroup))
            await repo_1.repos.patients.updateOne({ patientId }, { bloodGroup });
        await repo_1.repos.visits.updateOne({ visitId }, { status: 'WAITING_DOCTOR', ...(triageLevel ? { triageLevel } : {}) });
        (0, socketHandler_1.emitEvent)('queue-update', { visitId, status: 'WAITING_DOCTOR', message: `Vitals recorded for ${visitId}` });
        await (0, exports.recordAudit)(req, 'RECORD_VITALS', `Recorded vital signs and blood group (${bloodGroup || 'N/A'}) for visit ${visitId}`, patientId);
        return res.status(201).json(vitals);
    }
    catch (error) {
        return res.status(500).json({ message: error.message });
    }
};
exports.recordVitals = recordVitals;
const getVitalsByVisit = async (req, res) => {
    try {
        return res.json(await repo_1.repos.vitals.findOne({ visitId: req.params.visitId }));
    }
    catch (error) {
        return res.status(500).json({ message: error.message });
    }
};
exports.getVitalsByVisit = getVitalsByVisit;
// ========================================================
// 5. CONSULTATION CONTROLLER
// ========================================================
const getConsultationByVisit = async (req, res) => {
    try {
        return res.json(await repo_1.repos.consultations.findOne({ visitId: req.params.visitId }));
    }
    catch (error) {
        return res.status(500).json({ message: error.message });
    }
};
exports.getConsultationByVisit = getConsultationByVisit;
// ========================================================
// 6. LABORATORY CONTROLLER
// ========================================================
const getLabOrders = async (req, res) => {
    try {
        return res.json(await repo_1.repos.labOrders.find({}, { by: 'createdAt' }));
    }
    catch (error) {
        return res.status(500).json({ message: error.message });
    }
};
exports.getLabOrders = getLabOrders;
// ========================================================
// 7. RADIOLOGY CONTROLLER
// ========================================================
const getRadiologyOrders = async (req, res) => {
    try {
        return res.json(await repo_1.repos.radiologyOrders.find({}, { by: 'createdAt' }));
    }
    catch (error) {
        return res.status(500).json({ message: error.message });
    }
};
exports.getRadiologyOrders = getRadiologyOrders;
// ========================================================
// 8. PHARMACY & INVENTORY CONTROLLER
// ========================================================
const getPrescriptions = async (req, res) => {
    try {
        return res.json(await repo_1.repos.prescriptions.find({}, { by: 'createdAt' }));
    }
    catch (error) {
        return res.status(500).json({ message: error.message });
    }
};
exports.getPrescriptions = getPrescriptions;
const getMedicines = async (req, res) => {
    try {
        const medicines = await repo_1.repos.medicines.find();
        return res.json(medicines.sort((a, b) => a.name.localeCompare(b.name)));
    }
    catch (error) {
        return res.status(500).json({ message: error.message });
    }
};
exports.getMedicines = getMedicines;
const createMedicine = async (req, res) => {
    try {
        const med = await repo_1.repos.medicines.create(req.body);
        await (0, exports.recordAudit)(req, 'CREATE_MEDICINE', `Added medicine ${med.name} into stock`);
        return res.status(201).json(med);
    }
    catch (error) {
        return res.status(500).json({ message: error.message });
    }
};
exports.createMedicine = createMedicine;
const restockMedicine = async (req, res) => {
    try {
        const { id } = req.params;
        const { quantityToAdd, batchNo, expiryDate } = req.body;
        const qty = Number(quantityToAdd || 0);
        const med = await repo_1.repos.medicines.updateOne({ any: [{ _id: id }, { name: id }] }, {
            stockQuantity: (0, repo_1.plus)(qty),
            ...(batchNo && expiryDate ? { batches: (0, repo_1.append)({ batchNo, expiryDate, quantity: qty }) } : {})
        });
        if (!med)
            return res.status(404).json({ message: 'Medicine not found' });
        await (0, exports.recordAudit)(req, 'RESTOCK_MEDICINE', `Restocked +${qty} units of ${med.name}`);
        return res.json(med);
    }
    catch (error) {
        return res.status(500).json({ message: error.message });
    }
};
exports.restockMedicine = restockMedicine;
// ========================================================
// 9. INPATIENT & WARD CONTROLLER
// ========================================================
const getAdmissions = async (req, res) => {
    try {
        return res.json(await repo_1.repos.admissions.find({}, { by: 'admissionDate' }));
    }
    catch (error) {
        return res.status(500).json({ message: error.message });
    }
};
exports.getAdmissions = getAdmissions;
const addNursingNote = async (req, res) => {
    try {
        const { id } = req.params;
        const noteEntry = `[${new Date().toLocaleTimeString('en-GB', { timeZone: 'Africa/Addis_Ababa', hour: '2-digit', minute: '2-digit' })}] ${req.body.note}`;
        const adm = await repo_1.repos.admissions.updateOne({ any: [{ admissionId: id }, { _id: id }] }, { nursingNotes: (0, repo_1.append)(noteEntry) });
        if (!adm)
            return res.status(404).json({ message: 'Admission not found' });
        return res.json(adm);
    }
    catch (error) {
        return res.status(500).json({ message: error.message });
    }
};
exports.addNursingNote = addNursingNote;
// ========================================================
// 10. BILLING & FINANCE CONTROLLER
// ========================================================
const createInvoice = async (req, res) => {
    try {
        const { visitId, patientId, patientName, items, insuranceCoveragePercent, paymentStatus, paymentMethod, paidAmount } = req.body;
        const year = new Date().getFullYear();
        const subtotal = (items || []).reduce((acc, item) => acc + (item.totalPrice || item.price || 0), 0);
        const coverage = Number(insuranceCoveragePercent || 0);
        const insuranceAmount = Number((subtotal * (coverage / 100)).toFixed(2));
        const patientAmount = Number((subtotal - insuranceAmount).toFixed(2));
        const isPaid = paymentStatus === 'PAID';
        const actualPaidAmount = paidAmount !== undefined ? Number(paidAmount) : (isPaid ? patientAmount : 0);
        const actualStatus = paymentStatus || (actualPaidAmount >= patientAmount && patientAmount > 0 ? 'PAID' : 'UNPAID');
        const receiptId = isPaid || actualPaidAmount > 0 ? `REC-${year}-${String(Math.floor(Math.random() * 90000) + 10000)}` : undefined;
        const invoice = await newInvoice({
            receiptId,
            visitId: visitId || `REG-${patientId}`,
            patientId,
            patientName,
            items: items || [],
            subtotal,
            insuranceCoveragePercent: coverage,
            insuranceAmount,
            patientAmount,
            paidAmount: actualPaidAmount,
            paymentStatus: actualStatus,
            paymentMethod: paymentMethod || (isPaid ? 'Cash' : undefined),
            cashierName: isPaid ? (req.user?.name || 'Counter Desk') : undefined,
            paidAt: isPaid ? new Date() : undefined
        });
        await (0, exports.recordAudit)(req, 'CREATE_INVOICE', `Generated invoice ${invoice.invoiceId} for ${patientName} (ETB ${patientAmount}) - Status: ${actualStatus}`, patientId);
        return res.status(201).json(invoice);
    }
    catch (error) {
        return res.status(500).json({ message: error.message });
    }
};
exports.createInvoice = createInvoice;
const getInvoices = async (req, res) => {
    try {
        return res.json(await repo_1.repos.invoices.find({}, { by: 'createdAt' }));
    }
    catch (error) {
        return res.status(500).json({ message: error.message });
    }
};
exports.getInvoices = getInvoices;
// ========================================================
// 11. APPOINTMENTS CONTROLLER
// ========================================================
const getAppointments = async (req, res) => {
    try {
        const list = await repo_1.repos.appointments.find();
        return res.json(list.sort((a, b) => `${a.date}`.localeCompare(`${b.date}`)));
    }
    catch (error) {
        return res.status(500).json({ message: error.message });
    }
};
exports.getAppointments = getAppointments;
const createAppointment = async (req, res) => {
    try {
        const appointment = await newAppointment(req.body);
        (0, socketHandler_1.emitEvent)('appointment-booked', {
            appointment,
            message: `New Appointment: ${req.body.patientName} (${req.body.department || 'General'}) on ${req.body.date}`
        });
        (0, socketHandler_1.emitEvent)('queue-update', { type: 'appointment', data: appointment });
        await (0, exports.recordAudit)(req, 'CREATE_APPOINTMENT', `Scheduled appointment ${appointment.appointmentId} on ${req.body.date}`, req.body.patientId);
        return res.status(201).json(appointment);
    }
    catch (error) {
        return res.status(500).json({ message: error.message });
    }
};
exports.createAppointment = createAppointment;
const createPublicAppointment = async (req, res) => {
    try {
        const year = new Date().getFullYear();
        const { patientName, patientPhone, patientEmail, gender, age, department, doctorName, date, timeSlot, reason } = req.body;
        if (!patientName || !patientPhone) {
            return res.status(400).json({ message: 'Patient full name and phone number are required.' });
        }
        const dept = department || 'General Medicine';
        const doctor = doctorName || 'Attending Physician';
        const why = reason || 'Online Consultation Booking';
        const years = Number(age) || 30;
        const patientId = req.body.patientId
            || (await repo_1.repos.patients.findOne({ phone: patientPhone }))?.patientId
            || (await newPatient({
                fullName: patientName, phone: patientPhone, email: patientEmail || '', gender: gender || 'Other',
                age: years, dob: `${year - years}-01-01`, emergencyContactName: 'Self', emergencyContactPhone: patientPhone,
                bloodGroup: 'Pending Triage', allergies: [], chronicConditions: []
            })).patientId;
        const appointment = await newAppointment({
            patientId, patientName, patientPhone, patientEmail, doctorId: req.body.doctorId || 'doc-1', doctorName: doctor,
            department: dept, date: date || (0, hospitalTime_1.localDate)(), timeSlot: timeSlot || '09:00 AM', reason: why
        });
        // The visit waits for the 100 ETB registration fee before it joins the triage queue.
        const visit = await newVisit('A', {
            patientId, patientName, visitType: 'Appointment', department: dept, reasonForVisit: why, status: 'WAITING_REGISTRATION_PAYMENT'
        });
        const invoice = await newInvoice({
            visitId: visit.visitId, patientId, patientName, department: dept, doctorName: doctor,
            subtotal: 100, insuranceCoveragePercent: 0, totalAmount: 100, patientAmount: 100, insuranceAmount: 0, paidAmount: 0,
            paymentStatus: 'UNPAID', paymentMethod: 'Unpaid',
            items: [{ description: `Hospital Outpatient Registration & Card Fee (${department || 'General'})`, quantity: 1, unitPrice: 100, totalPrice: 100, category: 'Registration' }]
        });
        (0, socketHandler_1.emitEvent)('appointment-booked', { appointment, visit, invoice, message: `New Online Appointment: ${patientName} (${dept}) - Registration Fee Pending` });
        (0, socketHandler_1.emitEvent)('queue-update', { type: 'appointment', data: appointment, visit, invoice });
        return res.status(201).json({ ...appointment, visitId: visit.visitId, invoiceId: invoice.invoiceId });
    }
    catch (error) {
        console.error('createPublicAppointment error:', error);
        return res.status(500).json({ message: error.message });
    }
};
exports.createPublicAppointment = createPublicAppointment;
// ========================================================
// 12. ADMIN & AUDIT LOG CONTROLLER
// ========================================================
const getAdminStats = async (req, res) => {
    try {
        const [visits, invoices, labOrders, appointments, medicines] = await Promise.all([
            repo_1.repos.visits.find(), repo_1.repos.invoices.find(), repo_1.repos.labOrders.find(), repo_1.repos.appointments.find(), repo_1.repos.medicines.find()
        ]);
        const doctorsCount = await repo_1.repos.users.count({ role: 'doctor' });
        // Days start at midnight in the hospital, not on the server.
        const today = (0, hospitalTime_1.localDate)();
        const isToday = (date) => !!date && (0, hospitalTime_1.localDate)(date) === today;
        const visitTrends = Array.from({ length: 7 }, (_, i) => {
            const date = (0, hospitalTime_1.addDays)(today, i - 6);
            return {
                day: new Date(`${date}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' }),
                visits: visits.filter(v => (0, hospitalTime_1.localDate)(v.registrationDate) === date).length
            };
        });
        const byDepartment = new Map();
        visits.forEach(v => byDepartment.set(v.department, (byDepartment.get(v.department) || 0) + 1));
        return res.json({
            totalPatientsToday: visits.filter(v => isToday(v.registrationDate)).length,
            todayRevenue: invoices.filter(i => isToday(i.paidAt)).reduce((sum, i) => sum + (i.paidAmount || 0), 0),
            pendingPaymentsCount: invoices.filter(i => ['UNPAID', 'PARTIAL'].includes(i.paymentStatus)).length,
            databaseConnected: !(0, client_1.isDemo)() && await (0, client_1.isDatabaseUp)(),
            doctorsCount,
            labTestsToday: labOrders.filter(o => isToday(o.createdAt)).length,
            appointmentsToday: appointments.filter(a => a.date === today).length,
            lowStockMedicinesCount: medicines.filter(m => m.stockQuantity <= m.minStockLevel).length,
            visitTrends,
            departmentDistribution: [...byDepartment].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value)
        });
    }
    catch (error) {
        return res.status(500).json({ message: error.message });
    }
};
exports.getAdminStats = getAdminStats;
const getAuditLogs = async (req, res) => {
    try {
        return res.json(await repo_1.repos.auditLogs.find({}, { by: 'createdAt', limit: 100 }));
    }
    catch (error) {
        return res.status(500).json({ message: error.message });
    }
};
exports.getAuditLogs = getAuditLogs;
const getUsers = async (req, res) => {
    try {
        return res.json((await repo_1.repos.users.find({}, { by: 'createdAt' })).map(withoutPassword));
    }
    catch (error) {
        return res.status(500).json({ message: error.message });
    }
};
exports.getUsers = getUsers;
const createUser = async (req, res) => {
    try {
        const { name, email, password, role, department, phone } = req.body;
        if (!name || !email || String(password || '').length < 8) {
            return res.status(400).json({ message: 'Enter a name, an email and a password of at least 8 characters.' });
        }
        const cleanEmail = String(email).toLowerCase().trim();
        if (await repo_1.repos.users.findOne({ email: cleanEmail }))
            return res.status(400).json({ message: 'User with this email already exists' });
        const user = await repo_1.repos.users.create({ name, email: cleanEmail, passwordHash: bcryptjs_1.default.hashSync(String(password), bcryptjs_1.default.genSaltSync(10)), role, department, phone });
        await (0, exports.recordAudit)(req, 'CREATE_USER', `Created staff account for ${name} (${role})`);
        return res.status(201).json(withoutPassword(user));
    }
    catch (error) {
        return res.status(500).json({ message: error.message });
    }
};
exports.createUser = createUser;
// ========================================================
// 12. PAYROLL & EMPLOYEE COMPENSATION CONTROLLERS
// ========================================================
const getPayrollRecords = async (req, res) => {
    try {
        const { month, department, status, search } = req.query;
        const filter = {};
        if (month && month !== 'ALL')
            filter.month = month;
        if (department && department !== 'ALL')
            filter.department = department;
        if (status && status !== 'ALL')
            filter.paymentStatus = status;
        if (search)
            filter.any = ['employeeName', 'employeeEmail', 'payrollId', 'transactionReference'].map(field => ({ [field]: (0, repo_1.contains)(String(search)) }));
        return res.json(await repo_1.repos.payroll.find(filter, { by: 'paymentDate' }));
    }
    catch (error) {
        return res.status(500).json({ message: error.message });
    }
};
exports.getPayrollRecords = getPayrollRecords;
const disbursePayroll = async (req, res) => {
    try {
        const { employeeId, employeeName, employeeEmail, role, department, month, baseSalary, allowances = 0, bonus = 0, deductions = 0, paymentMethod = 'Bank Transfer (CBE)', notes } = req.body;
        if (!employeeId || !employeeName || !month || !baseSalary) {
            return res.status(400).json({ message: 'Missing required payroll fields (employeeId, employeeName, month, baseSalary)' });
        }
        const numBase = Number(baseSalary) || 0;
        const numAllow = Number(allowances) || 0;
        const numBonus = Number(bonus) || 0;
        const numDeduct = Number(deductions) || 0;
        const netSalary = numBase + numAllow + numBonus - numDeduct;
        // Only a reference that the bank really gave is stored. It is never made up here.
        const transactionReference = String(req.body.transactionReference || '').trim().slice(0, 60);
        const disbursedBy = req.user?.name || 'Dr. Samuel Vance (Admin)';
        const payload = {
            employeeId,
            employeeName,
            employeeEmail: employeeEmail || `${employeeName.toLowerCase().replace(/\s+/g, '.')}@medcare.com`,
            role: role || 'Staff',
            department: department || 'General',
            month,
            baseSalary: numBase,
            allowances: numAllow,
            bonus: numBonus,
            deductions: numDeduct,
            netSalary,
            paymentMethod,
            paymentStatus: 'PAID',
            paymentDate: new Date(),
            transactionReference,
            disbursedBy,
            notes: notes || `Salary disbursement for ${month}`,
            createdAt: new Date()
        };
        const record = await (0, repo_1.createNumbered)(repo_1.repos.payroll, 'payrollId', 'PAY', 1, payload, 4);
        await (0, exports.recordAudit)(req, 'DISBURSE_PAYROLL', `Disbursed ${netSalary} ETB salary to ${employeeName} (${role}) for ${month} via ${paymentMethod}`);
        (0, socketHandler_1.emitEvent)('payroll-disbursed', record, 'admin-room');
        return res.status(201).json(record);
    }
    catch (error) {
        return res.status(500).json({ message: error.message });
    }
};
exports.disbursePayroll = disbursePayroll;
const updatePayrollStatus = async (req, res) => {
    try {
        const { id } = req.params;
        const { paymentStatus } = req.body;
        const record = await repo_1.repos.payroll.updateOne({ any: [{ _id: id }, { payrollId: id }] }, { paymentStatus, ...(paymentStatus === 'PAID' ? { paymentDate: new Date() } : {}) });
        if (!record)
            return res.status(404).json({ message: 'Payroll record not found' });
        await (0, exports.recordAudit)(req, 'UPDATE_PAYROLL_STATUS', `Updated payroll status for ${record.payrollId} to ${paymentStatus}`);
        return res.json(record);
    }
    catch (error) {
        return res.status(500).json({ message: error.message });
    }
};
exports.updatePayrollStatus = updatePayrollStatus;
const getPayrollSummary = async (req, res) => {
    try {
        const allRecords = await repo_1.repos.payroll.find();
        const currentMonth = new Date(`${(0, hospitalTime_1.localDate)()}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
        const monthRecords = allRecords.filter(r => r.month === currentMonth || !r.month);
        const totalBudget = monthRecords.reduce((acc, r) => acc + (r.netSalary || 0), 0);
        const totalPaid = monthRecords.filter(r => r.paymentStatus === 'PAID').reduce((acc, r) => acc + (r.netSalary || 0), 0);
        const totalPending = monthRecords.filter(r => r.paymentStatus === 'PENDING' || r.paymentStatus === 'PROCESSING').reduce((acc, r) => acc + (r.netSalary || 0), 0);
        const employeesPaidCount = monthRecords.filter(r => r.paymentStatus === 'PAID').length;
        return res.json({
            currentMonth,
            totalBudget,
            totalPaid,
            totalPending,
            employeesPaidCount,
            totalRecordsCount: allRecords.length
        });
    }
    catch (error) {
        return res.status(500).json({ message: error.message });
    }
};
exports.getPayrollSummary = getPayrollSummary;
