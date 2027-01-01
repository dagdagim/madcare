"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getPayrollSummary = exports.updatePayrollStatus = exports.disbursePayroll = exports.getPayrollRecords = exports.getAuditLogs = exports.getAdminStats = exports.getAppointments = exports.getInvoices = exports.createInvoice = exports.addNursingNote = exports.getAdmissions = exports.restockMedicine = exports.createMedicine = exports.getMedicines = exports.getPrescriptions = exports.getRadiologyOrders = exports.getLabOrders = exports.getConsultationByVisit = exports.getVitalsByVisit = exports.recordVitals = exports.updateVisitStatus = exports.getQueue = exports.createVisit = exports.createPatient = exports.newAppointment = exports.newInvoice = exports.newVisit = exports.newPatient = exports.getPatientById = exports.getDesk = exports.searchPatients = exports.recordAudit = void 0;
const hospitalTime_1 = require("../config/hospitalTime");
const socketHandler_1 = require("../sockets/socketHandler");
const repo_1 = require("../config/repo");
const client_1 = require("../db/client");
const httpError_1 = require("../config/httpError");
const registration_1 = require("../services/registration");
const card_1 = require("../services/card");
const patientNumber_1 = require("../services/patientNumber");
const patientDetails_1 = require("../services/patientDetails");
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
// 2. PATIENT & RECEPTION CONTROLLER
// ========================================================
const searchPatients = async (req, res) => {
    try {
        const q = String(req.query.query || '').trim();
        if (!q)
            return res.json(await repo_1.repos.patients.find({ mergedInto: null }, { by: 'registrationDate', limit: 20 }));
        const like = (0, repo_1.contains)(q);
        const any = ['patientId', 'fullName', 'phone', 'nationalId', 'email'].map(field => ({ [field]: like }));
        // A patient number, also only its last digits, puts exactly that file first.
        const [numbered, others] = await Promise.all([(0, patientNumber_1.patientsByNumber)(q), repo_1.repos.patients.find({ any, mergedInto: null }, { by: 'registrationDate', limit: 50 })]);
        return res.json([...numbered, ...others.filter(p => !numbered.some(n => n.patientId === p.patientId))]);
    }
    catch (error) {
        return res.status(500).json({ message: error.message });
    }
};
exports.searchPatients = searchPatients;
/**
 * The reception list of the last 24 hours. `waiting` are new files that nobody has sent on or booked yet.
 * `sent` are the visits that left reception. A booking that is not checked in is still on the list of bookings, so it is in neither.
 */
const getDesk = async (req, res) => {
    try {
        const since = (0, repo_1.atLeast)(new Date(Date.now() - hospitalTime_1.DAY));
        const [files, recent, expected] = await Promise.all([
            repo_1.repos.patients.find({ mergedInto: null, registrationDate: since }, { by: 'registrationDate' }),
            repo_1.repos.visits.find({ registrationDate: since, status: (0, repo_1.noneOf)(['WAITING_REGISTRATION_PAYMENT', 'REGISTERED', 'NO_SHOW']) }, { by: 'registrationDate' }),
            repo_1.repos.appointments.find({ status: 'Scheduled' })
        ]);
        const mine = { patientId: (0, repo_1.oneOf)(files.map(p => p.patientId)) };
        const [visited, booked] = await Promise.all([repo_1.repos.visits.find(mine), repo_1.repos.appointments.find(mine)]);
        const gone = new Set([...visited, ...booked].map(x => x.patientId)), notHere = new Set(expected.map(a => a.visitId).filter(Boolean));
        return res.json({ waiting: files.filter(p => !gone.has(p.patientId)), sent: recent.filter(v => !notHere.has(v.visitId)) });
    }
    catch (error) {
        return res.status(500).json({ message: error.message });
    }
};
exports.getDesk = getDesk;
const getPatientById = async (req, res) => {
    try {
        const { id } = req.params;
        const file = await repo_1.repos.patients.findOne({ any: [{ patientId: id }, { _id: id }] });
        const patient = file?.mergedInto ? await repo_1.repos.patients.findOne({ patientId: file.mergedInto }) : file;
        if (!patient)
            return res.status(404).json({ message: 'Patient not found' });
        return res.json({ patient, visits: await repo_1.repos.visits.find({ patientId: patient.patientId }, { by: 'registrationDate' }), card: await (0, card_1.cardOf)(patient.patientId) });
    }
    catch (error) {
        return res.status(500).json({ message: error.message });
    }
};
exports.getPatientById = getPatientById;
const newPatient = (data) => (0, repo_1.createNumbered)(repo_1.repos.patients, 'patientId', 'MC', 246, { ...data, registrationDate: new Date() });
exports.newPatient = newPatient;
// The token carries the last digits of the visit number, so two people waiting never share one.
const newVisit = (prefix, data) => (0, repo_1.createNumbered)(repo_1.repos.visits, 'visitId', 'VIS', 8915, (visitId) => ({
    ...data, queueToken: `${prefix}-${visitId.slice(-3)}`, registrationDate: new Date()
}));
exports.newVisit = newVisit;
const newInvoice = (data) => (0, repo_1.createNumbered)(repo_1.repos.invoices, 'invoiceId', 'INV', 982, { ...data, createdAt: new Date() });
exports.newInvoice = newInvoice;
const newAppointment = (data) => (0, repo_1.createNumbered)(repo_1.repos.appointments, 'appointmentId', 'APT', 45, { status: 'Scheduled', ...data, createdAt: new Date() }, 4);
exports.newAppointment = newAppointment;
const createPatient = async (req, res) => {
    try {
        // Only a lab test confirms a blood group.
        const { bloodGroupConfirmedAt, bloodGroupConfirmedBy, mergedInto, ...details } = req.body;
        if (!patientDetails_1.SEXES.includes(details.gender))
            return res.status(400).json({ message: 'Choose the patient’s sex.' });
        const patient = await (0, exports.newPatient)(details);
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
        const { patientId, visitType, reasonForVisit, appointmentId } = req.body;
        const department = req.body.department || 'General Medicine';
        const patient = await repo_1.repos.patients.findOne({ patientId });
        if (!patient)
            return res.status(404).json({ message: 'Patient not found' });
        // First the booking, so two desks can not start two visits for it.
        if (appointmentId && !await (0, registration_1.claimBooking)(appointmentId, patientId))
            return res.status(409).json({ message: 'This booking is not on the list any more. Check whether the patient was already sent to triage.' });
        const visit = await (0, exports.newVisit)(visitType === 'Emergency' ? 'E' : department[0].toUpperCase(), {
            patientId, patientName: patient.fullName, visitType: visitType || 'Outpatient', department,
            reasonForVisit: reasonForVisit || 'General Consultation', status: 'WAITING_TRIAGE'
        }).catch(async (err) => {
            if (appointmentId)
                await (0, registration_1.giveBookingBack)(appointmentId);
            throw err;
        });
        if (appointmentId)
            await repo_1.repos.appointments.updateOne({ appointmentId }, { visitId: visit.visitId });
        (0, socketHandler_1.emitEvent)('queue-update', { visit, message: `New patient token ${visit.queueToken} queued in ${department}` });
        await (0, exports.recordAudit)(req, 'CREATE_VISIT', `Created visit ${visit.visitId} (token ${visit.queueToken}) for ${patient.fullName}${appointmentId ? `, booking ${appointmentId} checked in` : ''}`, patientId);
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
        // Lasting details go on the patient first. If they are refused, nothing is saved and the nurse can correct them.
        const person = await repo_1.repos.patients.findOne({ patientId });
        await (0, patientDetails_1.saveDetails)(req, patientId, { ...req.body.details, ...(bloodGroup ? { bloodGroup } : {}), ...(height > 0 && person?.age >= 18 ? { heightCm: height * 100 } : {}) });
        const reading = {
            visitId, patientId, temperature, weight, height, bpSystolic, bpDiastolic, pulse, spO2, respRate, painScore, glucose, bloodGroup, bmi, notes,
            recordedBy: req.user?.name || 'Triage Nurse', createdAt: new Date()
        };
        const vitals = await repo_1.repos.vitals.updateOne({ visitId }, reading) || await repo_1.repos.vitals.create(reading);
        await repo_1.repos.visits.updateOne({ visitId }, { status: 'WAITING_DOCTOR', skippedAt: null, ...(triageLevel ? { triageLevel } : {}) });
        await (0, registration_1.cameToBooking)(visitId);
        (0, socketHandler_1.emitEvent)('queue-update', { visitId, status: 'WAITING_DOCTOR', message: `Vitals recorded for ${visitId}` });
        await (0, exports.recordAudit)(req, 'RECORD_VITALS', `Recorded vital signs and blood group (${bloodGroup || 'N/A'}) for visit ${visitId}`, patientId);
        return res.status(201).json(vitals);
    }
    catch (error) {
        if (error instanceof httpError_1.HttpError)
            return res.status(error.status).json({ message: error.message });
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
        if (!(Number(req.body.sellingPrice) > 0))
            return res.status(400).json({ message: 'Enter a selling price above 0 ETB.' });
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
        const invoice = await (0, exports.newInvoice)({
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
const NOT_BOOKED = [registration_1.AWAITING_PAYMENT, 'Cancelled'];
/** The fee of an online booking that waits for Chapa. The desk must not collect it. */
const isUnfinishedBooking = (i) => i.paymentStatus === 'UNPAID' && !!i.orderId?.startsWith('APT-');
const getInvoices = async (req, res) => {
    try {
        return res.json((await repo_1.repos.invoices.find({}, { by: 'createdAt' })).filter(i => !isUnfinishedBooking(i)));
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
        // An online booking that is not paid is not an appointment, so nobody at the hospital sees it.
        const list = await repo_1.repos.appointments.find({ status: (0, repo_1.noneOf)(NOT_BOOKED) });
        return res.json(list.sort((a, b) => `${a.date}`.localeCompare(`${b.date}`)));
    }
    catch (error) {
        return res.status(500).json({ message: error.message });
    }
};
exports.getAppointments = getAppointments;
// ========================================================
// 12. ADMIN & AUDIT LOG CONTROLLER
// ========================================================
const getAdminStats = async (req, res) => {
    try {
        const [visits, invoices, labOrders, appointments, medicines] = await Promise.all([
            repo_1.repos.visits.find({ status: (0, repo_1.not)('NO_SHOW') }), repo_1.repos.invoices.find(), repo_1.repos.labOrders.find(), repo_1.repos.appointments.find({ status: (0, repo_1.noneOf)(NOT_BOOKED) }), repo_1.repos.medicines.find()
        ]);
        const doctorsCount = await repo_1.repos.users.count({ role: 'doctor', closedAt: null });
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
            pendingPaymentsCount: invoices.filter(i => ['UNPAID', 'PARTIAL'].includes(i.paymentStatus) && !isUnfinishedBooking(i)).length,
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
