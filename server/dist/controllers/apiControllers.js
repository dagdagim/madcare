"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getPayrollSummary = exports.updatePayrollStatus = exports.disbursePayroll = exports.getPayrollRecords = exports.createUser = exports.getUsers = exports.getAuditLogs = exports.getAdminStats = exports.createPublicAppointment = exports.createAppointment = exports.getAppointments = exports.processPayment = exports.getInvoices = exports.createInvoice = exports.dischargeAdmission = exports.addNursingNote = exports.createAdmission = exports.getAdmissions = exports.restockMedicine = exports.createMedicine = exports.getMedicines = exports.dispensePrescription = exports.getPrescriptions = exports.createPrescription = exports.submitRadiologyReport = exports.payRadiologyOrder = exports.getRadiologyOrders = exports.createRadiologyOrder = exports.submitLabResults = exports.payLabOrder = exports.getLabOrders = exports.createLabOrder = exports.getConsultationByVisit = exports.createConsultation = exports.getVitalsByVisit = exports.recordVitals = exports.updateVisitStatus = exports.getQueue = exports.createVisit = exports.createPatient = exports.getPatientById = exports.searchPatients = exports.getCurrentUser = exports.login = void 0;
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const mongoose_1 = __importDefault(require("mongoose"));
const auth_1 = require("../middleware/auth");
const Schemas_1 = require("../models/Schemas");
const localStore_1 = require("../config/localStore");
const socketHandler_1 = require("../sockets/socketHandler");
const isMongoReady = () => mongoose_1.default.connection.readyState === 1;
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
        if (isMongoReady()) {
            await Schemas_1.AuditLog.create(auditData);
        }
        else {
            localStore_1.dbStore.auditLogs.unshift({ _id: 'al-' + Date.now(), ...auditData });
        }
    }
    catch (err) {
        console.error('[AuditLog] Error recording audit:', err);
    }
};
// ========================================================
// 1. AUTH CONTROLLER
// ========================================================
const login = async (req, res) => {
    try {
        const { email, password } = req.body;
        const cleanEmail = (email || '').toLowerCase().trim();
        let user = null;
        if (isMongoReady()) {
            user = await Schemas_1.User.findOne({ email: cleanEmail });
        }
        else {
            user = localStore_1.dbStore.users.find(u => u.email.toLowerCase() === cleanEmail);
        }
        if (!user) {
            return res.status(401).json({ message: 'Invalid email or password' });
        }
        const isMatch = bcryptjs_1.default.compareSync(password || '', user.passwordHash);
        if (!isMatch) {
            return res.status(401).json({ message: 'Invalid email or password' });
        }
        const userId = user._id ? user._id.toString() : user.id;
        const token = (0, auth_1.generateToken)({
            id: userId,
            name: user.name,
            email: user.email,
            role: user.role,
            department: user.department
        });
        await recordAudit({ user: { id: userId, name: user.name, email: user.email, role: user.role, department: user.department } }, 'USER_LOGIN', `User ${user.name} signed in successfully as ${user.role}`);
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
        let userClean = null;
        if (isMongoReady()) {
            const user = await Schemas_1.User.findById(req.user.id).select('-passwordHash').lean();
            if (!user)
                return res.status(404).json({ message: 'User not found' });
            userClean = { ...user, id: user._id.toString() };
        }
        else {
            const user = localStore_1.dbStore.users.find(u => u._id === req.user?.id || u.id === req.user?.id);
            if (!user)
                return res.status(404).json({ message: 'User not found' });
            const { passwordHash, ...clean } = user;
            userClean = clean;
        }
        return res.json(userClean);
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
        const { query } = req.query;
        if (isMongoReady()) {
            if (!query) {
                const patients = await Schemas_1.Patient.find().sort({ registrationDate: -1 }).limit(20).lean();
                return res.json(patients);
            }
            const q = String(query).trim();
            const regex = new RegExp(q, 'i');
            const patients = await Schemas_1.Patient.find({
                $or: [
                    { patientId: regex },
                    { fullName: regex },
                    { phone: regex },
                    { nationalId: regex },
                    { email: regex }
                ]
            }).sort({ registrationDate: -1 }).limit(50).lean();
            return res.json(patients);
        }
        else {
            if (!query)
                return res.json(localStore_1.dbStore.patients.slice(0, 10));
            const q = String(query).toLowerCase().trim();
            const results = localStore_1.dbStore.patients.filter(p => p.patientId.toLowerCase().includes(q) ||
                p.fullName.toLowerCase().includes(q) ||
                p.phone.includes(q) ||
                (p.nationalId && p.nationalId.toLowerCase().includes(q)));
            return res.json(results);
        }
    }
    catch (error) {
        return res.status(500).json({ message: error.message });
    }
};
exports.searchPatients = searchPatients;
const getPatientById = async (req, res) => {
    try {
        const { id } = req.params;
        if (isMongoReady()) {
            const isObjectId = mongoose_1.default.Types.ObjectId.isValid(id);
            const query = isObjectId ? { $or: [{ _id: id }, { patientId: id }] } : { patientId: id };
            const patient = await Schemas_1.Patient.findOne(query).lean();
            if (!patient)
                return res.status(404).json({ message: 'Patient not found' });
            const visits = await Schemas_1.Visit.find({ patientId: patient.patientId }).sort({ registrationDate: -1 }).lean();
            return res.json({ patient, visits });
        }
        else {
            const patient = localStore_1.dbStore.patients.find(p => p.patientId === id || p._id === id);
            if (!patient)
                return res.status(404).json({ message: 'Patient not found' });
            const visits = localStore_1.dbStore.visits.filter(v => v.patientId === patient.patientId);
            return res.json({ patient, visits });
        }
    }
    catch (error) {
        return res.status(500).json({ message: error.message });
    }
};
exports.getPatientById = getPatientById;
const createPatient = async (req, res) => {
    try {
        const year = new Date().getFullYear();
        if (isMongoReady()) {
            const count = await Schemas_1.Patient.countDocuments();
            const patientId = `MC-${year}-${String(count + 246).padStart(6, '0')}`;
            const patient = await Schemas_1.Patient.create({
                ...req.body,
                patientId,
                registrationDate: new Date()
            });
            await recordAudit(req, 'CREATE_PATIENT', `Registered new patient ${patient.fullName} (${patientId})`, patientId);
            return res.status(201).json(patient);
        }
        else {
            const count = localStore_1.dbStore.patients.length;
            const patientId = `MC-${year}-${String(count + 246).padStart(6, '0')}`;
            const newPatient = {
                _id: 'p-' + Date.now(),
                patientId,
                registrationDate: new Date(),
                ...req.body
            };
            localStore_1.dbStore.patients.unshift(newPatient);
            return res.status(201).json(newPatient);
        }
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
        const { patientId, visitType, department, reasonForVisit } = req.body;
        const year = new Date().getFullYear();
        if (isMongoReady()) {
            const patient = await Schemas_1.Patient.findOne({ patientId });
            if (!patient)
                return res.status(404).json({ message: 'Patient not found' });
            const count = await Schemas_1.Visit.countDocuments();
            const visitId = `VIS-${year}-${String(count + 8915).padStart(6, '0')}`;
            const prefix = visitType === 'Emergency' ? 'E' : (department || 'G').substring(0, 1).toUpperCase();
            const queueToken = `${prefix}-${String(count + 1).padStart(3, '0')}`;
            const visit = await Schemas_1.Visit.create({
                visitId,
                patientId,
                patientName: patient.fullName,
                visitType: visitType || 'Outpatient',
                department: department || 'General Medicine',
                reasonForVisit: reasonForVisit || 'General Consultation',
                queueToken,
                status: 'WAITING_TRIAGE',
                registrationDate: new Date()
            });
            (0, socketHandler_1.emitEvent)('queue-update', { visit, message: `New patient token ${queueToken} queued in ${department}` });
            await recordAudit(req, 'CREATE_VISIT', `Created visit ${visitId} (token ${queueToken}) for ${patient.fullName}`, patientId);
            return res.status(201).json(visit);
        }
        else {
            const patient = localStore_1.dbStore.patients.find(p => p.patientId === patientId);
            if (!patient)
                return res.status(404).json({ message: 'Patient not found' });
            const count = localStore_1.dbStore.visits.length;
            const visitId = `VIS-${year}-${String(count + 8915).padStart(6, '0')}`;
            const prefix = visitType === 'Emergency' ? 'E' : department.substring(0, 1).toUpperCase();
            const queueToken = `${prefix}-${String(count + 1).padStart(3, '0')}`;
            const visit = {
                _id: 'v-' + Date.now(),
                visitId,
                patientId,
                patientName: patient.fullName,
                visitType,
                department,
                reasonForVisit,
                queueToken,
                status: 'WAITING_TRIAGE',
                registrationDate: new Date()
            };
            localStore_1.dbStore.visits.unshift(visit);
            (0, socketHandler_1.emitEvent)('queue-update', { visit, message: `New patient token ${queueToken} queued in ${department}` });
            return res.status(201).json(visit);
        }
    }
    catch (error) {
        return res.status(500).json({ message: error.message });
    }
};
exports.createVisit = createVisit;
const getQueue = async (req, res) => {
    try {
        const { department, status } = req.query;
        if (isMongoReady()) {
            const filter = {};
            if (department && department !== 'All')
                filter.department = department;
            if (status && status !== 'All')
                filter.status = status;
            const visits = await Schemas_1.Visit.find(filter).sort({ registrationDate: -1 }).lean();
            return res.json(visits);
        }
        else {
            let list = [...localStore_1.dbStore.visits];
            if (department && department !== 'All')
                list = list.filter(v => v.department === department);
            if (status && status !== 'All')
                list = list.filter(v => v.status === status);
            return res.json(list);
        }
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
        if (isMongoReady()) {
            const updateData = { status };
            if (doctorName)
                updateData.attendingDoctorName = doctorName;
            if (doctorId)
                updateData.attendingDoctorId = doctorId;
            if (status === 'DISCHARGED')
                updateData.dischargeDate = new Date();
            const visit = await Schemas_1.Visit.findOneAndUpdate({ $or: [{ visitId: id }, { _id: mongoose_1.default.Types.ObjectId.isValid(id) ? id : null }] }, updateData, { new: true });
            if (!visit)
                return res.status(404).json({ message: 'Visit not found' });
            (0, socketHandler_1.emitEvent)('queue-update', { visit, message: `Patient ${visit.patientName} status changed to ${status}` });
            await recordAudit(req, 'UPDATE_VISIT_STATUS', `Visit ${visit.visitId} status changed to ${status}`, visit.patientId);
            return res.json(visit);
        }
        else {
            const visit = localStore_1.dbStore.visits.find(v => v.visitId === id || v._id === id);
            if (!visit)
                return res.status(404).json({ message: 'Visit not found' });
            visit.status = status;
            if (doctorName)
                visit.attendingDoctorName = doctorName;
            if (doctorId)
                visit.attendingDoctorId = doctorId;
            if (status === 'DISCHARGED')
                visit.dischargeDate = new Date();
            (0, socketHandler_1.emitEvent)('queue-update', { visit, message: `Patient ${visit.patientName} status changed to ${status}` });
            return res.json(visit);
        }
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
        const { visitId, patientId, temperature, weight, height, bpSystolic, bpDiastolic, pulse, spO2, respRate, painScore, glucose, bloodGroup, notes } = req.body;
        const bmi = height > 0 ? Number((weight / (height * height)).toFixed(1)) : undefined;
        if (isMongoReady()) {
            const vitals = await Schemas_1.VitalSigns.findOneAndUpdate({ visitId }, {
                visitId,
                patientId,
                temperature,
                weight,
                height,
                bpSystolic,
                bpDiastolic,
                pulse,
                spO2,
                respRate,
                painScore,
                glucose,
                bloodGroup,
                bmi,
                notes,
                recordedBy: req.user?.name || 'Triage Nurse',
                createdAt: new Date()
            }, { upsert: true, new: true });
            // Update patient's official blood group if provided by triage nurse
            if (bloodGroup && bloodGroup !== 'Pending Triage' && bloodGroup !== 'Unknown (Pending Triage)') {
                await Schemas_1.Patient.findOneAndUpdate({ patientId }, { bloodGroup });
            }
            await Schemas_1.Visit.findOneAndUpdate({ visitId }, { status: 'WAITING_DOCTOR' });
            (0, socketHandler_1.emitEvent)('queue-update', { visitId, status: 'WAITING_DOCTOR', message: `Vitals recorded for ${visitId}` });
            await recordAudit(req, 'RECORD_VITALS', `Recorded vital signs and blood group (${bloodGroup || 'N/A'}) for visit ${visitId}`, patientId);
            return res.status(201).json(vitals);
        }
        else {
            const vitals = {
                _id: 'vt-' + Date.now(),
                visitId,
                patientId,
                temperature,
                weight,
                height,
                bpSystolic,
                bpDiastolic,
                pulse,
                spO2,
                respRate,
                painScore,
                glucose,
                bloodGroup,
                bmi,
                notes,
                recordedBy: req.user?.name || 'Nurse Clara',
                createdAt: new Date()
            };
            localStore_1.dbStore.vitals.unshift(vitals);
            if (bloodGroup && bloodGroup !== 'Pending Triage' && bloodGroup !== 'Unknown (Pending Triage)') {
                const pat = localStore_1.dbStore.patients.find(p => p.patientId === patientId);
                if (pat)
                    pat.bloodGroup = bloodGroup;
            }
            const visit = localStore_1.dbStore.visits.find(v => v.visitId === visitId);
            if (visit)
                visit.status = 'WAITING_DOCTOR';
            (0, socketHandler_1.emitEvent)('queue-update', { visitId, status: 'WAITING_DOCTOR', message: `Vitals recorded for ${visitId}` });
            return res.status(201).json(vitals);
        }
    }
    catch (error) {
        return res.status(500).json({ message: error.message });
    }
};
exports.recordVitals = recordVitals;
const getVitalsByVisit = async (req, res) => {
    try {
        const { visitId } = req.params;
        if (isMongoReady()) {
            const vitals = await Schemas_1.VitalSigns.findOne({ visitId }).sort({ createdAt: -1 }).lean();
            return res.json(vitals || null);
        }
        else {
            const vitals = localStore_1.dbStore.vitals.find(v => v.visitId === visitId);
            return res.json(vitals || null);
        }
    }
    catch (error) {
        return res.status(500).json({ message: error.message });
    }
};
exports.getVitalsByVisit = getVitalsByVisit;
// ========================================================
// 5. CONSULTATION CONTROLLER
// ========================================================
const createConsultation = async (req, res) => {
    try {
        const { visitId, patientId, chiefComplaint, historyOfPresentIllness, physicalExam, primaryDiagnosis, secondaryDiagnoses, planFlags, followUpDate, notes } = req.body;
        let nextStatus = 'IN_CONSULTATION';
        if (planFlags?.requestLab)
            nextStatus = 'LAB_REQUESTED';
        else if (planFlags?.requestRadiology)
            nextStatus = 'RADIOLOGY_REQUESTED';
        else if (planFlags?.prescribeMedicine)
            nextStatus = 'PHARMACY';
        else if (planFlags?.discharge)
            nextStatus = 'DISCHARGED';
        if (isMongoReady()) {
            const consultation = await Schemas_1.Consultation.create({
                visitId,
                patientId,
                doctorId: req.user?.id || 'doc-1',
                doctorName: req.user?.name || 'Attending Doctor',
                chiefComplaint,
                historyOfPresentIllness,
                physicalExam,
                primaryDiagnosis,
                secondaryDiagnoses: secondaryDiagnoses || [],
                planFlags: planFlags || {},
                followUpDate,
                notes,
                createdAt: new Date()
            });
            await Schemas_1.Visit.findOneAndUpdate({ visitId }, { status: nextStatus, attendingDoctorName: req.user?.name || 'Attending Doctor', attendingDoctorId: req.user?.id });
            (0, socketHandler_1.emitEvent)('queue-update', { visitId, status: nextStatus, message: `Consultation saved for ${visitId}` });
            await recordAudit(req, 'CREATE_CONSULTATION', `Diagnosis: ${primaryDiagnosis} for visit ${visitId}`, patientId);
            return res.status(201).json(consultation);
        }
        else {
            const consultation = {
                _id: 'c-' + Date.now(),
                visitId,
                patientId,
                doctorId: req.user?.id || 'u-4',
                doctorName: req.user?.name || 'Dr. Samuel Miller',
                chiefComplaint,
                historyOfPresentIllness,
                physicalExam,
                primaryDiagnosis,
                secondaryDiagnoses: secondaryDiagnoses || [],
                planFlags: planFlags || {},
                followUpDate,
                notes,
                createdAt: new Date()
            };
            localStore_1.dbStore.consultations.unshift(consultation);
            const visit = localStore_1.dbStore.visits.find(v => v.visitId === visitId);
            if (visit) {
                visit.status = nextStatus;
                visit.attendingDoctorName = req.user?.name || 'Dr. Samuel Miller';
            }
            (0, socketHandler_1.emitEvent)('queue-update', { visitId, status: nextStatus, message: `Consultation saved for ${visitId}` });
            return res.status(201).json(consultation);
        }
    }
    catch (error) {
        return res.status(500).json({ message: error.message });
    }
};
exports.createConsultation = createConsultation;
const getConsultationByVisit = async (req, res) => {
    try {
        const { visitId } = req.params;
        if (isMongoReady()) {
            const c = await Schemas_1.Consultation.findOne({ visitId }).sort({ createdAt: -1 }).lean();
            return res.json(c || null);
        }
        else {
            const c = localStore_1.dbStore.consultations.find(item => item.visitId === visitId);
            return res.json(c || null);
        }
    }
    catch (error) {
        return res.status(500).json({ message: error.message });
    }
};
exports.getConsultationByVisit = getConsultationByVisit;
// ========================================================
// 6. LABORATORY CONTROLLER
// ========================================================
const createLabOrder = async (req, res) => {
    try {
        const { visitId, patientId, patientName, sampleType, suspectedDisease, tests, priority, comments } = req.body;
        const year = new Date().getFullYear();
        const totalPrice = (tests || []).reduce((acc, item) => acc + (item.price || 0), 0);
        if (isMongoReady()) {
            const count = await Schemas_1.LaboratoryOrder.countDocuments();
            const orderId = `LAB-${year}-${String(count + 322).padStart(6, '0')}`;
            const order = await Schemas_1.LaboratoryOrder.create({
                orderId,
                visitId,
                patientId,
                patientName,
                doctorId: req.user?.id || 'doc-1',
                doctorName: req.user?.name || 'Attending Doctor',
                sampleType: sampleType || 'Blood',
                suspectedDisease: suspectedDisease || 'Clinical Investigation',
                tests: tests || [],
                priority: priority || 'Normal',
                paymentStatus: 'UNPAID',
                totalPrice,
                orderStatus: 'ORDERED',
                comments,
                createdAt: new Date()
            });
            // Auto-create unpaid Billing invoice for laboratory tests
            const invCount = await Schemas_1.Invoice.countDocuments();
            const invoiceId = `INV-${year}-${String(invCount + 982).padStart(6, '0')}`;
            await Schemas_1.Invoice.create({
                invoiceId,
                visitId,
                patientId,
                patientName,
                items: (tests || []).map((t) => ({
                    description: `Laboratory: ${t.testName} (${sampleType || 'Blood'}${suspectedDisease ? ` - ${suspectedDisease}` : ''})`,
                    category: 'Laboratory',
                    quantity: 1,
                    unitPrice: t.price || 0,
                    totalPrice: t.price || 0
                })),
                subtotal: totalPrice,
                insuranceCoveragePercent: 0,
                insuranceAmount: 0,
                patientAmount: totalPrice,
                paidAmount: 0,
                paymentStatus: 'UNPAID',
                createdAt: new Date()
            });
            (0, socketHandler_1.emitEvent)('lab-order-new', { order, message: `New lab order ${orderId} (${sampleType || 'Blood'} - ${suspectedDisease || 'Investigation'}) created for ${patientName}` }, 'lab-room');
            await recordAudit(req, 'CREATE_LAB_ORDER', `Created lab order ${orderId} for ${patientName} (Target: ${suspectedDisease || 'General'}, Specimen: ${sampleType || 'Blood'})`, patientId);
            return res.status(201).json(order);
        }
        else {
            const count = localStore_1.dbStore.labOrders.length;
            const orderId = `LAB-${year}-${String(count + 322).padStart(6, '0')}`;
            const order = {
                _id: 'lab-' + Date.now(),
                orderId,
                visitId,
                patientId,
                patientName,
                doctorId: req.user?.id || 'u-4',
                doctorName: req.user?.name || 'Dr. Samuel Miller',
                sampleType: sampleType || 'Blood',
                suspectedDisease: suspectedDisease || 'Clinical Investigation',
                tests,
                priority: priority || 'Normal',
                paymentStatus: 'UNPAID',
                totalPrice,
                orderStatus: 'ORDERED',
                comments,
                createdAt: new Date()
            };
            localStore_1.dbStore.labOrders.unshift(order);
            const invCount = localStore_1.dbStore.invoices.length;
            const invoiceId = `INV-${year}-${String(invCount + 982).padStart(6, '0')}`;
            localStore_1.dbStore.invoices.unshift({
                _id: 'inv-' + Date.now(),
                invoiceId,
                visitId,
                patientId,
                patientName,
                items: (tests || []).map((t) => ({
                    description: `Laboratory: ${t.testName} (${sampleType || 'Blood'})`,
                    category: 'Laboratory',
                    quantity: 1,
                    unitPrice: t.price || 0,
                    totalPrice: t.price || 0
                })),
                subtotal: totalPrice,
                insuranceCoveragePercent: 0,
                insuranceAmount: 0,
                patientAmount: totalPrice,
                paidAmount: 0,
                paymentStatus: 'UNPAID',
                createdAt: new Date()
            });
            (0, socketHandler_1.emitEvent)('lab-order-new', { order, message: `New lab order ${orderId} created for ${patientName}` }, 'lab-room');
            return res.status(201).json(order);
        }
    }
    catch (error) {
        return res.status(500).json({ message: error.message });
    }
};
exports.createLabOrder = createLabOrder;
const getLabOrders = async (req, res) => {
    try {
        if (isMongoReady()) {
            const orders = await Schemas_1.LaboratoryOrder.find().sort({ createdAt: -1 }).lean();
            return res.json(orders);
        }
        else {
            return res.json(localStore_1.dbStore.labOrders);
        }
    }
    catch (error) {
        return res.status(500).json({ message: error.message });
    }
};
exports.getLabOrders = getLabOrders;
const payLabOrder = async (req, res) => {
    try {
        const { id } = req.params;
        const { paymentMethod = 'Cash' } = req.body;
        const year = new Date().getFullYear();
        if (isMongoReady()) {
            const order = await Schemas_1.LaboratoryOrder.findOne({
                $or: [{ orderId: id }, { _id: mongoose_1.default.Types.ObjectId.isValid(id) ? id : null }]
            });
            if (!order)
                return res.status(404).json({ message: 'Lab order not found' });
            order.paymentStatus = 'PAID';
            order.orderStatus = 'IN_PROGRESS';
            await order.save();
            // Update linked invoice if exists
            const invoice = await Schemas_1.Invoice.findOne({ visitId: order.visitId, paymentStatus: 'UNPAID' });
            if (invoice) {
                invoice.paymentStatus = 'PAID';
                invoice.paidAmount = invoice.patientAmount;
                invoice.paymentMethod = paymentMethod;
                invoice.receiptId = `REC-${year}-${String(Math.floor(Math.random() * 90000) + 10000)}`;
                invoice.paidAt = new Date();
                invoice.cashierName = req.user?.name || 'Lab Cashier Counter';
                await invoice.save();
            }
            (0, socketHandler_1.emitEvent)('queue-update', { visitId: order.visitId, message: `Lab payment verified for ${order.patientName}. Examination can begin.` });
            await recordAudit(req, 'PAY_LAB_ORDER', `Verified payment for Lab Order ${order.orderId} via ${paymentMethod}`, order.patientId);
            return res.json(order);
        }
        else {
            const order = localStore_1.dbStore.labOrders.find(o => o.orderId === id || o._id === id);
            if (!order)
                return res.status(404).json({ message: 'Lab order not found' });
            order.paymentStatus = 'PAID';
            order.orderStatus = 'IN_PROGRESS';
            const invoice = localStore_1.dbStore.invoices.find(i => i.visitId === order.visitId);
            if (invoice) {
                invoice.paymentStatus = 'PAID';
                invoice.paidAmount = invoice.patientAmount;
                invoice.paymentMethod = paymentMethod;
                invoice.receiptId = `REC-${year}-${String(Math.floor(Math.random() * 90000) + 10000)}`;
            }
            (0, socketHandler_1.emitEvent)('queue-update', { visitId: order.visitId, message: `Lab payment verified for ${order.patientName}` });
            return res.json(order);
        }
    }
    catch (error) {
        return res.status(500).json({ message: error.message });
    }
};
exports.payLabOrder = payLabOrder;
const submitLabResults = async (req, res) => {
    try {
        const { id } = req.params;
        const { tests, comments } = req.body;
        if (isMongoReady()) {
            const order = await Schemas_1.LaboratoryOrder.findOneAndUpdate({ $or: [{ orderId: id }, { _id: mongoose_1.default.Types.ObjectId.isValid(id) ? id : null }] }, {
                tests,
                orderStatus: 'COMPLETED',
                labTechnicianName: req.user?.name || 'Lab Technician',
                completedAt: new Date(),
                ...(comments ? { comments } : {})
            }, { new: true });
            if (!order)
                return res.status(404).json({ message: 'Lab order not found' });
            await Schemas_1.Visit.findOneAndUpdate({ visitId: order.visitId }, { status: 'DOCTOR_REVIEW' });
            (0, socketHandler_1.emitEvent)('lab-result-ready', { orderId: order.orderId, patientName: order.patientName }, 'doctor-room');
            await recordAudit(req, 'SUBMIT_LAB_RESULTS', `Submitted results for lab order ${order.orderId}`, order.patientId);
            return res.json(order);
        }
        else {
            const order = localStore_1.dbStore.labOrders.find(o => o.orderId === id);
            if (!order)
                return res.status(404).json({ message: 'Lab order not found' });
            order.tests = tests;
            order.orderStatus = 'COMPLETED';
            order.labTechnicianName = req.user?.name || 'Lab Tech';
            order.completedAt = new Date();
            if (comments)
                order.comments = comments;
            const visit = localStore_1.dbStore.visits.find(v => v.visitId === order.visitId);
            if (visit)
                visit.status = 'DOCTOR_REVIEW';
            (0, socketHandler_1.emitEvent)('lab-result-ready', { orderId: id, patientName: order.patientName }, 'doctor-room');
            return res.json(order);
        }
    }
    catch (error) {
        return res.status(500).json({ message: error.message });
    }
};
exports.submitLabResults = submitLabResults;
// ========================================================
// 7. RADIOLOGY CONTROLLER
// ========================================================
const createRadiologyOrder = async (req, res) => {
    try {
        const { visitId, patientId, patientName, modality, bodyPart, price = 400 } = req.body;
        const year = new Date().getFullYear();
        if (isMongoReady()) {
            const count = await Schemas_1.RadiologyOrder.countDocuments();
            const orderId = `RAD-${year}-${String(count + 110).padStart(6, '0')}`;
            const order = await Schemas_1.RadiologyOrder.create({
                orderId,
                visitId,
                patientId,
                patientName,
                doctorId: req.user?.id || 'doc-1',
                doctorName: req.user?.name || 'Attending Doctor',
                modality,
                bodyPart,
                price,
                paymentStatus: 'UNPAID',
                orderStatus: 'ORDERED',
                createdAt: new Date()
            });
            // Update visit status
            if (visitId) {
                await Schemas_1.Visit.findOneAndUpdate({ visitId }, { status: 'RADIOLOGY_REQUESTED' });
            }
            // Auto-create Billing invoice for Radiology scan
            if (price > 0) {
                const invCount = await Schemas_1.Invoice.countDocuments();
                const invoiceId = `INV-${year}-${String(invCount + 982).padStart(6, '0')}`;
                await Schemas_1.Invoice.create({
                    invoiceId,
                    visitId: visitId || `VIS-${patientId}`,
                    patientId,
                    patientName,
                    items: [{
                            description: `Radiology: ${modality} (${bodyPart})`,
                            category: 'Radiology',
                            quantity: 1,
                            unitPrice: price,
                            totalPrice: price
                        }],
                    subtotal: price,
                    insuranceCoveragePercent: 0,
                    insuranceAmount: 0,
                    patientAmount: price,
                    paidAmount: 0,
                    paymentStatus: 'UNPAID',
                    createdAt: new Date()
                });
            }
            (0, socketHandler_1.emitEvent)('radiology-order-new', { order, message: `New radiology scan ${orderId} (${modality}) requested for ${patientName}` }, 'radiology-room');
            (0, socketHandler_1.emitEvent)('queue-update', { visitId, status: 'RADIOLOGY_REQUESTED', message: `Radiology scan (${modality}) ordered for ${patientName}` });
            await recordAudit(req, 'CREATE_RADIOLOGY_ORDER', `Requested ${modality} (${bodyPart}) for ${patientName}`, patientId);
            return res.status(201).json(order);
        }
        else {
            const count = localStore_1.dbStore.radiologyOrders.length;
            const orderId = `RAD-${year}-${String(count + 110).padStart(6, '0')}`;
            const order = {
                _id: 'rad-' + Date.now(),
                orderId,
                visitId,
                patientId,
                patientName,
                doctorId: req.user?.id || 'u-4',
                doctorName: req.user?.name || 'Dr. Samuel Miller',
                modality,
                bodyPart,
                price,
                paymentStatus: 'UNPAID',
                orderStatus: 'ORDERED',
                createdAt: new Date()
            };
            localStore_1.dbStore.radiologyOrders.unshift(order);
            const targetVisit = localStore_1.dbStore.visits.find(v => v.visitId === visitId);
            if (targetVisit)
                targetVisit.status = 'RADIOLOGY_REQUESTED';
            if (price > 0) {
                localStore_1.dbStore.invoices.unshift({
                    _id: 'inv-' + Date.now(),
                    invoiceId: `INV-${year}-${String(localStore_1.dbStore.invoices.length + 982).padStart(6, '0')}`,
                    visitId: visitId || `VIS-${patientId}`,
                    patientId,
                    patientName,
                    items: [{
                            description: `Radiology: ${modality} (${bodyPart})`,
                            category: 'Radiology',
                            quantity: 1,
                            unitPrice: price,
                            totalPrice: price
                        }],
                    subtotal: price,
                    insuranceCoveragePercent: 0,
                    insuranceAmount: 0,
                    patientAmount: price,
                    paidAmount: 0,
                    paymentStatus: 'UNPAID',
                    createdAt: new Date()
                });
            }
            (0, socketHandler_1.emitEvent)('radiology-order-new', { order, message: `New radiology scan ${orderId} (${modality}) requested for ${patientName}` }, 'radiology-room');
            (0, socketHandler_1.emitEvent)('queue-update', { visitId, status: 'RADIOLOGY_REQUESTED', message: `Radiology scan (${modality}) ordered for ${patientName}` });
            return res.status(201).json(order);
        }
    }
    catch (error) {
        return res.status(500).json({ message: error.message });
    }
};
exports.createRadiologyOrder = createRadiologyOrder;
const getRadiologyOrders = async (req, res) => {
    try {
        if (isMongoReady()) {
            const orders = await Schemas_1.RadiologyOrder.find().sort({ createdAt: -1 }).lean();
            return res.json(orders);
        }
        else {
            return res.json(localStore_1.dbStore.radiologyOrders);
        }
    }
    catch (error) {
        return res.status(500).json({ message: error.message });
    }
};
exports.getRadiologyOrders = getRadiologyOrders;
const payRadiologyOrder = async (req, res) => {
    try {
        const { id } = req.params;
        const { paymentMethod = 'Cash' } = req.body;
        const year = new Date().getFullYear();
        if (isMongoReady()) {
            const order = await Schemas_1.RadiologyOrder.findOne({
                $or: [{ orderId: id }, { _id: mongoose_1.default.Types.ObjectId.isValid(id) ? id : null }]
            });
            if (!order)
                return res.status(404).json({ message: 'Radiology order not found' });
            order.paymentStatus = 'PAID';
            order.orderStatus = 'IN_PROGRESS';
            await order.save();
            // Update linked invoice if exists
            const invoice = await Schemas_1.Invoice.findOne({ visitId: order.visitId, paymentStatus: 'UNPAID' });
            if (invoice) {
                invoice.paymentStatus = 'PAID';
                invoice.paidAmount = invoice.patientAmount;
                invoice.paymentMethod = paymentMethod;
                invoice.receiptId = `REC-${year}-${String(Math.floor(Math.random() * 90000) + 10000)}`;
                invoice.paidAt = new Date();
                invoice.cashierName = req.user?.name || 'Radiology Cashier Counter';
                await invoice.save();
            }
            (0, socketHandler_1.emitEvent)('radiology-payment-confirmed', { orderId: order.orderId, patientName: order.patientName }, 'radiology-room');
            (0, socketHandler_1.emitEvent)('queue-update', { visitId: order.visitId, message: `Radiology payment verified for ${order.patientName}. Imaging scan can begin.` });
            await recordAudit(req, 'PAY_RADIOLOGY_ORDER', `Verified payment for Radiology Order ${order.orderId} via ${paymentMethod}`, order.patientId);
            return res.json(order);
        }
        else {
            const order = localStore_1.dbStore.radiologyOrders.find(o => o.orderId === id || o._id === id);
            if (!order)
                return res.status(404).json({ message: 'Radiology order not found' });
            order.paymentStatus = 'PAID';
            order.orderStatus = 'IN_PROGRESS';
            const invoice = localStore_1.dbStore.invoices.find(i => i.visitId === order.visitId);
            if (invoice) {
                invoice.paymentStatus = 'PAID';
                invoice.paidAmount = invoice.patientAmount;
                invoice.paymentMethod = paymentMethod;
                invoice.receiptId = `REC-${year}-${String(Math.floor(Math.random() * 90000) + 10000)}`;
            }
            (0, socketHandler_1.emitEvent)('radiology-payment-confirmed', { orderId: order.orderId, patientName: order.patientName }, 'radiology-room');
            (0, socketHandler_1.emitEvent)('queue-update', { visitId: order.visitId, message: `Radiology payment verified for ${order.patientName}` });
            return res.json(order);
        }
    }
    catch (error) {
        return res.status(500).json({ message: error.message });
    }
};
exports.payRadiologyOrder = payRadiologyOrder;
const submitRadiologyReport = async (req, res) => {
    try {
        const { id } = req.params;
        const { findings, impression, imageUrl } = req.body;
        if (isMongoReady()) {
            const order = await Schemas_1.RadiologyOrder.findOneAndUpdate({ $or: [{ orderId: id }, { _id: mongoose_1.default.Types.ObjectId.isValid(id) ? id : null }] }, {
                findings,
                impression,
                ...(imageUrl ? { imageUrl } : {}),
                orderStatus: 'COMPLETED',
                radiologistName: req.user?.name || 'Radiologist',
                completedAt: new Date()
            }, { new: true });
            if (!order)
                return res.status(404).json({ message: 'Radiology order not found' });
            await Schemas_1.Visit.findOneAndUpdate({ visitId: order.visitId }, { status: 'DOCTOR_REVIEW' });
            (0, socketHandler_1.emitEvent)('radiology-result-ready', { orderId: order.orderId, patientName: order.patientName }, 'doctor-room');
            (0, socketHandler_1.emitEvent)('queue-update', { visitId: order.visitId, status: 'DOCTOR_REVIEW', message: `Radiology report completed for ${order.patientName}` });
            await recordAudit(req, 'SUBMIT_RADIOLOGY_REPORT', `Completed report for scan ${order.orderId}`, order.patientId);
            return res.json(order);
        }
        else {
            const order = localStore_1.dbStore.radiologyOrders.find(o => o.orderId === id);
            if (!order)
                return res.status(404).json({ message: 'Radiology order not found' });
            order.findings = findings;
            order.impression = impression;
            if (imageUrl)
                order.imageUrl = imageUrl;
            order.orderStatus = 'COMPLETED';
            order.radiologistName = req.user?.name || 'Dr. Marcus Radiology';
            order.completedAt = new Date();
            const visit = localStore_1.dbStore.visits.find(v => v.visitId === order.visitId);
            if (visit)
                visit.status = 'DOCTOR_REVIEW';
            (0, socketHandler_1.emitEvent)('radiology-result-ready', { orderId: order.orderId, patientName: order.patientName }, 'doctor-room');
            (0, socketHandler_1.emitEvent)('queue-update', { visitId: order.visitId, status: 'DOCTOR_REVIEW', message: `Radiology report completed for ${order.patientName}` });
            return res.json(order);
        }
    }
    catch (error) {
        return res.status(500).json({ message: error.message });
    }
};
exports.submitRadiologyReport = submitRadiologyReport;
// ========================================================
// 8. PHARMACY & INVENTORY CONTROLLER
// ========================================================
const createPrescription = async (req, res) => {
    try {
        const { visitId, patientId, patientName, items } = req.body;
        const year = new Date().getFullYear();
        const totalPrice = (items || []).reduce((acc, item) => acc + (item.quantity * item.unitPrice), 0);
        if (isMongoReady()) {
            const count = await Schemas_1.Prescription.countDocuments();
            const prescriptionId = `RX-${year}-${String(count + 822).padStart(6, '0')}`;
            const prescription = await Schemas_1.Prescription.create({
                prescriptionId,
                visitId,
                patientId,
                patientName,
                doctorId: req.user?.id || 'doc-1',
                doctorName: req.user?.name || 'Attending Doctor',
                items: items || [],
                totalPrice,
                status: 'PENDING',
                paymentStatus: 'UNPAID',
                createdAt: new Date()
            });
            // Update visit status to PHARMACY
            if (visitId) {
                await Schemas_1.Visit.findOneAndUpdate({ visitId }, { status: 'PHARMACY' });
            }
            // Auto-create Billing invoice for medications
            if (totalPrice > 0) {
                const invCount = await Schemas_1.Invoice.countDocuments();
                const invoiceId = `INV-${year}-${String(invCount + 982).padStart(6, '0')}`;
                await Schemas_1.Invoice.create({
                    invoiceId,
                    visitId: visitId || `VIS-${patientId}`,
                    patientId,
                    patientName,
                    items: (items || []).map((i) => ({
                        description: `Medication: ${i.medicineName} (${i.quantity}x @ ${i.unitPrice} ETB) - ${i.dose}, ${i.frequency}`,
                        category: 'Pharmacy',
                        quantity: i.quantity,
                        unitPrice: i.unitPrice,
                        totalPrice: i.quantity * i.unitPrice
                    })),
                    subtotal: totalPrice,
                    insuranceCoveragePercent: 0,
                    insuranceAmount: 0,
                    patientAmount: totalPrice,
                    paidAmount: 0,
                    paymentStatus: 'UNPAID',
                    createdAt: new Date()
                });
            }
            (0, socketHandler_1.emitEvent)('pharmacy-rx-new', { prescription }, 'pharmacy-room');
            (0, socketHandler_1.emitEvent)('queue-update', { visitId, status: 'PHARMACY', message: `Prescription issued for ${patientName}` });
            await recordAudit(req, 'CREATE_PRESCRIPTION', `Prescribed Rx ${prescriptionId} for ${patientName} (${items?.length || 0} medicines, ${totalPrice} ETB)`, patientId);
            return res.status(201).json(prescription);
        }
        else {
            const count = localStore_1.dbStore.prescriptions.length;
            const prescriptionId = `RX-${year}-${String(count + 822).padStart(6, '0')}`;
            const prescription = {
                _id: 'rx-' + Date.now(),
                prescriptionId,
                visitId,
                patientId,
                patientName,
                doctorId: req.user?.id || 'u-4',
                doctorName: req.user?.name || 'Dr. Samuel Miller',
                items,
                totalPrice,
                status: 'PENDING',
                paymentStatus: 'UNPAID',
                createdAt: new Date()
            };
            localStore_1.dbStore.prescriptions.unshift(prescription);
            const targetVisit = localStore_1.dbStore.visits.find(v => v.visitId === visitId);
            if (targetVisit)
                targetVisit.status = 'PHARMACY';
            if (totalPrice > 0) {
                localStore_1.dbStore.invoices.unshift({
                    _id: 'inv-' + Date.now(),
                    invoiceId: `INV-${year}-${String(localStore_1.dbStore.invoices.length + 982).padStart(6, '0')}`,
                    visitId: visitId || `VIS-${patientId}`,
                    patientId,
                    patientName,
                    items: (items || []).map((i) => ({
                        description: `Medication: ${i.medicineName} (${i.quantity}x)`,
                        category: 'Pharmacy',
                        quantity: i.quantity,
                        unitPrice: i.unitPrice,
                        totalPrice: i.quantity * i.unitPrice
                    })),
                    subtotal: totalPrice,
                    insuranceCoveragePercent: 0,
                    insuranceAmount: 0,
                    patientAmount: totalPrice,
                    paidAmount: 0,
                    paymentStatus: 'UNPAID',
                    createdAt: new Date()
                });
            }
            (0, socketHandler_1.emitEvent)('pharmacy-rx-new', { prescription }, 'pharmacy-room');
            (0, socketHandler_1.emitEvent)('queue-update', { visitId, status: 'PHARMACY', message: `Prescription issued for ${patientName}` });
            return res.status(201).json(prescription);
        }
    }
    catch (error) {
        return res.status(500).json({ message: error.message });
    }
};
exports.createPrescription = createPrescription;
const getPrescriptions = async (req, res) => {
    try {
        if (isMongoReady()) {
            const rxList = await Schemas_1.Prescription.find().sort({ createdAt: -1 }).lean();
            return res.json(rxList);
        }
        else {
            return res.json(localStore_1.dbStore.prescriptions);
        }
    }
    catch (error) {
        return res.status(500).json({ message: error.message });
    }
};
exports.getPrescriptions = getPrescriptions;
const dispensePrescription = async (req, res) => {
    try {
        const { id } = req.params;
        if (isMongoReady()) {
            const rx = await Schemas_1.Prescription.findOne({
                $or: [{ prescriptionId: id }, { _id: mongoose_1.default.Types.ObjectId.isValid(id) ? id : null }]
            });
            if (!rx)
                return res.status(404).json({ message: 'Prescription not found' });
            // Deduct inventory
            for (const item of rx.items) {
                await Schemas_1.Medicine.findOneAndUpdate({ name: new RegExp(`^${item.medicineName}$`, 'i') }, { $inc: { stockQuantity: -item.quantity } });
            }
            rx.status = 'DISPENSED';
            rx.pharmacistName = req.user?.name || 'Pharmacist';
            rx.dispensedAt = new Date();
            await rx.save();
            await Schemas_1.Visit.findOneAndUpdate({ visitId: rx.visitId }, { status: 'DISCHARGED' });
            await recordAudit(req, 'DISPENSE_PRESCRIPTION', `Dispensed prescription ${rx.prescriptionId}`, rx.patientId);
            return res.json(rx);
        }
        else {
            const rx = localStore_1.dbStore.prescriptions.find(r => r.prescriptionId === id);
            if (!rx)
                return res.status(404).json({ message: 'Prescription not found' });
            for (const item of rx.items) {
                const med = localStore_1.dbStore.medicines.find(m => m.name.toLowerCase() === item.medicineName.toLowerCase());
                if (med)
                    med.stockQuantity = Math.max(0, med.stockQuantity - item.quantity);
            }
            rx.status = 'DISPENSED';
            rx.pharmacistName = req.user?.name || 'Pharmacist';
            rx.dispensedAt = new Date();
            const visit = localStore_1.dbStore.visits.find(v => v.visitId === rx.visitId);
            if (visit)
                visit.status = 'DISCHARGED';
            return res.json(rx);
        }
    }
    catch (error) {
        return res.status(500).json({ message: error.message });
    }
};
exports.dispensePrescription = dispensePrescription;
const getMedicines = async (req, res) => {
    try {
        if (isMongoReady()) {
            const meds = await Schemas_1.Medicine.find().sort({ name: 1 }).lean();
            return res.json(meds);
        }
        else {
            return res.json(localStore_1.dbStore.medicines);
        }
    }
    catch (error) {
        return res.status(500).json({ message: error.message });
    }
};
exports.getMedicines = getMedicines;
const createMedicine = async (req, res) => {
    try {
        if (isMongoReady()) {
            const med = await Schemas_1.Medicine.create(req.body);
            await recordAudit(req, 'CREATE_MEDICINE', `Added medicine ${med.name} into stock`);
            return res.status(201).json(med);
        }
        else {
            const med = {
                _id: 'm-' + Date.now(),
                createdAt: new Date(),
                ...req.body
            };
            localStore_1.dbStore.medicines.unshift(med);
            return res.status(201).json(med);
        }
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
        if (isMongoReady()) {
            const updateObj = { $inc: { stockQuantity: qty } };
            if (batchNo && expiryDate) {
                updateObj.$push = { batches: { batchNo, expiryDate, quantity: qty } };
            }
            const med = await Schemas_1.Medicine.findByIdAndUpdate(id, updateObj, { new: true });
            if (!med)
                return res.status(404).json({ message: 'Medicine not found' });
            await recordAudit(req, 'RESTOCK_MEDICINE', `Restocked +${qty} units of ${med.name}`);
            return res.json(med);
        }
        else {
            const med = localStore_1.dbStore.medicines.find(m => m._id === id || m.name === id);
            if (!med)
                return res.status(404).json({ message: 'Medicine not found' });
            med.stockQuantity = (med.stockQuantity || 0) + qty;
            return res.json(med);
        }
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
        if (isMongoReady()) {
            const admissions = await Schemas_1.Admission.find().sort({ admissionDate: -1 }).lean();
            return res.json(admissions);
        }
        else {
            return res.json(localStore_1.dbStore.admissions);
        }
    }
    catch (error) {
        return res.status(500).json({ message: error.message });
    }
};
exports.getAdmissions = getAdmissions;
const createAdmission = async (req, res) => {
    try {
        const { visitId, patientId, patientName, wardName, roomNo, bedNo, dailyRate } = req.body;
        const year = new Date().getFullYear();
        if (isMongoReady()) {
            const count = await Schemas_1.Admission.countDocuments();
            const admissionId = `ADM-${year}-${String(count + 1).padStart(4, '0')}`;
            const admission = await Schemas_1.Admission.create({
                admissionId,
                visitId,
                patientId,
                patientName,
                wardName: wardName || 'General Ward',
                roomNo: roomNo || 'Room 101',
                bedNo: bedNo || 'Bed 01',
                dailyRate: dailyRate || 500,
                admittedByDoctor: req.user?.name || 'Admitting Doctor',
                status: 'ADMITTED',
                nursingNotes: ['Patient admitted to ward for continuous inpatient care.'],
                admissionDate: new Date()
            });
            await Schemas_1.Visit.findOneAndUpdate({ visitId }, { status: 'ADMITTED', visitType: 'Inpatient' });
            await recordAudit(req, 'ADMIT_PATIENT', `Admitted ${patientName} to ${wardName} (Bed ${bedNo})`, patientId);
            return res.status(201).json(admission);
        }
        else {
            const count = localStore_1.dbStore.admissions.length;
            const admissionId = `ADM-${year}-${String(count + 1).padStart(4, '0')}`;
            const admission = {
                _id: 'adm-' + Date.now(),
                admissionId,
                visitId,
                patientId,
                patientName,
                wardName: wardName || 'General Male Ward',
                roomNo: roomNo || 'Room 101',
                bedNo: bedNo || 'Bed 01',
                dailyRate: dailyRate || 500,
                admittedByDoctor: req.user?.name || 'Dr. Samuel Miller',
                status: 'ADMITTED',
                nursingNotes: ['Patient admitted to ward for continuous clinical monitoring.'],
                admissionDate: new Date()
            };
            localStore_1.dbStore.admissions.unshift(admission);
            const visit = localStore_1.dbStore.visits.find(v => v.visitId === visitId);
            if (visit) {
                visit.status = 'ADMITTED';
                visit.visitType = 'Inpatient';
            }
            return res.status(201).json(admission);
        }
    }
    catch (error) {
        return res.status(500).json({ message: error.message });
    }
};
exports.createAdmission = createAdmission;
const addNursingNote = async (req, res) => {
    try {
        const { id } = req.params;
        const { note } = req.body;
        const noteEntry = `[${new Date().toLocaleTimeString()}] ${note}`;
        if (isMongoReady()) {
            const adm = await Schemas_1.Admission.findOneAndUpdate({ $or: [{ admissionId: id }, { _id: mongoose_1.default.Types.ObjectId.isValid(id) ? id : null }] }, { $push: { nursingNotes: noteEntry } }, { new: true });
            if (!adm)
                return res.status(404).json({ message: 'Admission not found' });
            return res.json(adm);
        }
        else {
            const adm = localStore_1.dbStore.admissions.find(a => a.admissionId === id || a._id === id);
            if (!adm)
                return res.status(404).json({ message: 'Admission not found' });
            if (!adm.nursingNotes)
                adm.nursingNotes = [];
            adm.nursingNotes.push(noteEntry);
            return res.json(adm);
        }
    }
    catch (error) {
        return res.status(500).json({ message: error.message });
    }
};
exports.addNursingNote = addNursingNote;
const dischargeAdmission = async (req, res) => {
    try {
        const { id } = req.params;
        if (isMongoReady()) {
            const adm = await Schemas_1.Admission.findOneAndUpdate({ $or: [{ admissionId: id }, { _id: mongoose_1.default.Types.ObjectId.isValid(id) ? id : null }] }, { status: 'DISCHARGED', dischargeDate: new Date() }, { new: true });
            if (!adm)
                return res.status(404).json({ message: 'Admission not found' });
            await Schemas_1.Visit.findOneAndUpdate({ visitId: adm.visitId }, { status: 'DISCHARGED' });
            await recordAudit(req, 'DISCHARGE_PATIENT', `Discharged patient ${adm.patientName} from ward`, adm.patientId);
            return res.json(adm);
        }
        else {
            const adm = localStore_1.dbStore.admissions.find(a => a.admissionId === id || a._id === id);
            if (!adm)
                return res.status(404).json({ message: 'Admission not found' });
            adm.status = 'DISCHARGED';
            adm.dischargeDate = new Date();
            const visit = localStore_1.dbStore.visits.find(v => v.visitId === adm.visitId);
            if (visit)
                visit.status = 'DISCHARGED';
            return res.json(adm);
        }
    }
    catch (error) {
        return res.status(500).json({ message: error.message });
    }
};
exports.dischargeAdmission = dischargeAdmission;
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
        if (isMongoReady()) {
            const count = await Schemas_1.Invoice.countDocuments();
            const invoiceId = `INV-${year}-${String(count + 982).padStart(6, '0')}`;
            const invoice = await Schemas_1.Invoice.create({
                invoiceId,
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
                paidAt: isPaid ? new Date() : undefined,
                createdAt: new Date()
            });
            await recordAudit(req, 'CREATE_INVOICE', `Generated invoice ${invoiceId} for ${patientName} ($${patientAmount}) - Status: ${actualStatus}`, patientId);
            return res.status(201).json(invoice);
        }
        else {
            const count = localStore_1.dbStore.invoices.length;
            const invoiceId = `INV-${year}-${String(count + 982).padStart(6, '0')}`;
            const invoice = {
                _id: 'inv-' + Date.now(),
                invoiceId,
                receiptId,
                visitId: visitId || `REG-${patientId}`,
                patientId,
                patientName,
                items,
                subtotal,
                insuranceCoveragePercent: coverage,
                insuranceAmount,
                patientAmount,
                paidAmount: actualPaidAmount,
                paymentStatus: actualStatus,
                paymentMethod: paymentMethod || (isPaid ? 'Cash' : undefined),
                cashierName: isPaid ? (req.user?.name || 'Counter Desk') : undefined,
                paidAt: isPaid ? new Date() : undefined,
                createdAt: new Date()
            };
            localStore_1.dbStore.invoices.unshift(invoice);
            return res.status(201).json(invoice);
        }
    }
    catch (error) {
        return res.status(500).json({ message: error.message });
    }
};
exports.createInvoice = createInvoice;
const getInvoices = async (req, res) => {
    try {
        if (isMongoReady()) {
            const invoices = await Schemas_1.Invoice.find().sort({ createdAt: -1 }).lean();
            return res.json(invoices);
        }
        else {
            return res.json(localStore_1.dbStore.invoices);
        }
    }
    catch (error) {
        return res.status(500).json({ message: error.message });
    }
};
exports.getInvoices = getInvoices;
const processPayment = async (req, res) => {
    try {
        const { id } = req.params;
        const { paymentMethod, paidAmount } = req.body;
        const year = new Date().getFullYear();
        const cleanPatientId = id.replace('INV-', '');
        if (isMongoReady()) {
            let invoice = await Schemas_1.Invoice.findOne({
                $or: [
                    { invoiceId: id },
                    { _id: mongoose_1.default.Types.ObjectId.isValid(id) ? id : null },
                    { patientId: id },
                    { patientId: cleanPatientId }
                ]
            });
            // Auto-create Registration Invoice if not yet created
            if (!invoice) {
                const patient = await Schemas_1.Patient.findOne({ patientId: cleanPatientId });
                const invCount = await Schemas_1.Invoice.countDocuments();
                const invoiceId = `INV-${year}-${String(invCount + 1042).padStart(6, '0')}`;
                invoice = await Schemas_1.Invoice.create({
                    invoiceId,
                    patientId: cleanPatientId,
                    patientName: patient?.fullName || 'Walk-In Patient',
                    department: 'General Medicine',
                    subtotal: Number(paidAmount) || 100,
                    totalAmount: Number(paidAmount) || 100,
                    patientAmount: Number(paidAmount) || 100,
                    insuranceCoveragePercent: 0,
                    insuranceAmount: 0,
                    paidAmount: 0,
                    paymentStatus: 'UNPAID',
                    items: [{
                            description: 'Patient Outpatient Registration & Card Fee',
                            quantity: 1,
                            unitPrice: Number(paidAmount) || 100,
                            totalPrice: Number(paidAmount) || 100,
                            category: 'Registration'
                        }],
                    createdAt: new Date()
                });
            }
            const newTotalPaid = (invoice.paidAmount || 0) + Number(paidAmount);
            invoice.paidAmount = newTotalPaid;
            invoice.paymentMethod = paymentMethod || 'Cash';
            invoice.cashierName = req.user?.name || 'Cashier Desk';
            invoice.paidAt = new Date();
            if (newTotalPaid >= invoice.patientAmount) {
                invoice.paymentStatus = 'PAID';
                const invCount = await Schemas_1.Invoice.countDocuments();
                invoice.receiptId = `REC-${year}-${String(invCount + 982).padStart(6, '0')}`;
            }
            else {
                invoice.paymentStatus = 'PARTIAL';
            }
            await invoice.save();
            // Update connected orders payment status and notify lab and pharmacy rooms in real-time
            if (invoice.paymentStatus === 'PAID') {
                await Schemas_1.LaboratoryOrder.updateMany({ $or: [{ visitId: invoice.visitId }, { patientId: invoice.patientId }] }, { paymentStatus: 'PAID', orderStatus: 'IN_PROGRESS' });
                await Schemas_1.RadiologyOrder.updateMany({ $or: [{ visitId: invoice.visitId }, { patientId: invoice.patientId }] }, { paymentStatus: 'PAID' });
                await Schemas_1.Prescription.updateMany({ $or: [{ visitId: invoice.visitId }, { patientId: invoice.patientId }] }, { paymentStatus: 'PAID' });
                (0, socketHandler_1.emitEvent)('lab-payment-confirmed', {
                    visitId: invoice.visitId,
                    patientId: invoice.patientId,
                    patientName: invoice.patientName,
                    invoiceId: invoice.invoiceId,
                    amountPaid: paidAmount,
                    message: `Laboratory payment verified at Reception/Billing for ${invoice.patientName}. Examination unlocked!`
                }, 'lab-room');
                (0, socketHandler_1.emitEvent)('pharmacy-rx-paid', {
                    visitId: invoice.visitId,
                    patientId: invoice.patientId,
                    patientName: invoice.patientName,
                    invoiceId: invoice.invoiceId,
                    message: `Medication bill settled for ${invoice.patientName}. Ready for dispensing!`
                }, 'pharmacy-room');
                // Registration Payment Handler -> Unlocks Nurse Triage for Examination
                const hasReg = invoice.items?.some((it) => it.category === 'Registration' || it.description?.toLowerCase().includes('registration') || it.description?.toLowerCase().includes('card fee'));
                if (hasReg || invoice.visitId) {
                    await Schemas_1.Visit.updateMany({ $or: [{ visitId: invoice.visitId }, { patientId: invoice.patientId, status: 'WAITING_REGISTRATION_PAYMENT' }] }, { status: 'WAITING_TRIAGE' });
                    await Schemas_1.Appointment.updateMany({ patientId: invoice.patientId, status: 'Scheduled' }, { status: 'Checked-In' });
                    (0, socketHandler_1.emitEvent)('triage-unlocked', {
                        patientId: invoice.patientId,
                        patientName: invoice.patientName,
                        message: `🩺 Registration & Card Fee paid for ${invoice.patientName}. Patient unlocked and queued to Nurse Triage for examination!`
                    });
                }
                (0, socketHandler_1.emitEvent)('queue-update', {
                    visitId: invoice.visitId,
                    status: 'PAID',
                    message: `Bill settled for ${invoice.patientName}. Queued to station.`
                });
            }
            await recordAudit(req, 'PROCESS_PAYMENT', `Received payment ${paidAmount} ETB via ${paymentMethod} for ${invoice.invoiceId}`, invoice.patientId);
            return res.json(invoice);
        }
        else {
            let invoice = localStore_1.dbStore.invoices.find(i => i.invoiceId === id ||
                i.patientId === id ||
                i.patientId === cleanPatientId ||
                i.invoiceId === `INV-${cleanPatientId}`);
            // Auto-create registration invoice in memory if not yet created
            if (!invoice) {
                const patient = localStore_1.dbStore.patients.find(p => p.patientId === cleanPatientId || p.patientId === id);
                const invoiceId = `INV-${year}-${String(localStore_1.dbStore.invoices.length + 1042).padStart(6, '0')}`;
                invoice = {
                    _id: 'inv-' + Date.now(),
                    invoiceId,
                    patientId: cleanPatientId,
                    patientName: patient?.fullName || 'Walk-In Patient',
                    department: 'General Medicine',
                    subtotal: Number(paidAmount) || 100,
                    totalAmount: Number(paidAmount) || 100,
                    patientAmount: Number(paidAmount) || 100,
                    insuranceCoveragePercent: 0,
                    insuranceAmount: 0,
                    paidAmount: 0,
                    paymentStatus: 'UNPAID',
                    items: [{
                            description: 'Patient Outpatient Registration & Card Fee',
                            quantity: 1,
                            unitPrice: Number(paidAmount) || 100,
                            totalPrice: Number(paidAmount) || 100,
                            category: 'Registration'
                        }],
                    createdAt: new Date()
                };
                localStore_1.dbStore.invoices.unshift(invoice);
            }
            const totalPaid = (invoice.paidAmount || 0) + Number(paidAmount);
            invoice.paidAmount = totalPaid;
            invoice.paymentMethod = paymentMethod || 'Telebirr';
            invoice.cashierName = req.user?.name || 'Reception / Cashier Desk';
            invoice.paidAt = new Date();
            if (totalPaid >= invoice.patientAmount) {
                invoice.paymentStatus = 'PAID';
                invoice.receiptId = `REC-${year}-${String(localStore_1.dbStore.invoices.length + 982).padStart(6, '0')}`;
                localStore_1.dbStore.labOrders.forEach(l => {
                    if (l.visitId === invoice.visitId || l.patientId === invoice.patientId) {
                        l.paymentStatus = 'PAID';
                        l.orderStatus = 'IN_PROGRESS';
                    }
                });
                localStore_1.dbStore.radiologyOrders.forEach(r => {
                    if (r.visitId === invoice.visitId || r.patientId === invoice.patientId) {
                        r.paymentStatus = 'PAID';
                    }
                });
                localStore_1.dbStore.prescriptions.forEach(p => {
                    if (p.visitId === invoice.visitId || p.patientId === invoice.patientId) {
                        p.paymentStatus = 'PAID';
                    }
                });
                // Registration Payment Handler -> Unlocks Nurse Triage for Examination
                const hasReg = invoice.items?.some((it) => it.category === 'Registration' || it.description?.toLowerCase().includes('registration') || it.description?.toLowerCase().includes('card fee'));
                if (hasReg || invoice.visitId || invoice.patientId) {
                    localStore_1.dbStore.visits.forEach(v => {
                        if (v.visitId === invoice.visitId || (v.patientId === invoice.patientId && v.status === 'WAITING_REGISTRATION_PAYMENT')) {
                            v.status = 'WAITING_TRIAGE';
                        }
                    });
                    localStore_1.dbStore.appointments.forEach(a => {
                        if (a.patientId === invoice.patientId && a.status === 'Scheduled') {
                            a.status = 'Checked-In';
                        }
                    });
                    (0, socketHandler_1.emitEvent)('triage-unlocked', {
                        patientId: invoice.patientId,
                        patientName: invoice.patientName,
                        message: `🩺 Registration & Card Fee paid for ${invoice.patientName}. Patient unlocked and queued to Nurse Triage for examination!`
                    });
                }
                (0, socketHandler_1.emitEvent)('lab-payment-confirmed', {
                    visitId: invoice.visitId,
                    patientName: invoice.patientName,
                    message: `Payment confirmed for ${invoice.patientName}`
                }, 'lab-room');
                (0, socketHandler_1.emitEvent)('pharmacy-rx-paid', {
                    visitId: invoice.visitId,
                    patientName: invoice.patientName,
                    message: `Medication payment confirmed for ${invoice.patientName}`
                }, 'pharmacy-room');
                (0, socketHandler_1.emitEvent)('queue-update', {
                    visitId: invoice.visitId,
                    status: 'PAID',
                    message: `Bill settled for ${invoice.patientName}. Queued to station.`
                });
            }
            else {
                invoice.paymentStatus = 'PARTIAL';
            }
            return res.json(invoice);
        }
    }
    catch (error) {
        return res.status(500).json({ message: error.message });
    }
};
exports.processPayment = processPayment;
// ========================================================
// 11. APPOINTMENTS CONTROLLER
// ========================================================
const getAppointments = async (req, res) => {
    try {
        if (isMongoReady()) {
            const appointments = await Schemas_1.Appointment.find().sort({ date: 1, timeSlot: 1 }).lean();
            return res.json(appointments);
        }
        else {
            return res.json(localStore_1.dbStore.appointments);
        }
    }
    catch (error) {
        return res.status(500).json({ message: error.message });
    }
};
exports.getAppointments = getAppointments;
const createAppointment = async (req, res) => {
    try {
        const year = new Date().getFullYear();
        if (isMongoReady()) {
            const count = await Schemas_1.Appointment.countDocuments();
            const appointmentId = `APT-${year}-${String(count + 45).padStart(4, '0')}`;
            const appointment = await Schemas_1.Appointment.create({
                appointmentId,
                status: 'Scheduled',
                createdAt: new Date(),
                ...req.body
            });
            (0, socketHandler_1.emitEvent)('appointment-booked', {
                appointment,
                message: `📅 New Appointment: ${req.body.patientName} (${req.body.department || 'General'}) on ${req.body.date}`
            });
            (0, socketHandler_1.emitEvent)('queue-update', { type: 'appointment', data: appointment });
            await recordAudit(req, 'CREATE_APPOINTMENT', `Scheduled appointment ${appointmentId} on ${req.body.date}`, req.body.patientId);
            return res.status(201).json(appointment);
        }
        else {
            const count = localStore_1.dbStore.appointments.length;
            const appointmentId = `APT-${year}-${String(count + 45).padStart(4, '0')}`;
            const apt = {
                _id: 'apt-' + Date.now(),
                appointmentId,
                status: 'Scheduled',
                createdAt: new Date(),
                ...req.body
            };
            localStore_1.dbStore.appointments.unshift(apt);
            (0, socketHandler_1.emitEvent)('appointment-booked', {
                appointment: apt,
                message: `📅 New Appointment: ${req.body.patientName} (${req.body.department || 'General'}) on ${req.body.date}`
            });
            (0, socketHandler_1.emitEvent)('queue-update', { type: 'appointment', data: apt });
            return res.status(201).json(apt);
        }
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
        let patientId = req.body.patientId;
        if (isMongoReady()) {
            if (!patientId) {
                const existing = await Schemas_1.Patient.findOne({ phone: patientPhone });
                if (existing) {
                    patientId = existing.patientId;
                }
                else {
                    const pCount = await Schemas_1.Patient.countDocuments();
                    patientId = `MC-${year}-${String(pCount + 246).padStart(6, '0')}`;
                    await Schemas_1.Patient.create({
                        patientId,
                        fullName: patientName,
                        phone: patientPhone,
                        email: patientEmail || '',
                        gender: gender || 'Other',
                        age: Number(age) || 30,
                        dob: '1995-01-01',
                        emergencyContactName: 'Self',
                        emergencyContactPhone: patientPhone,
                        bloodGroup: 'Pending Triage',
                        allergies: [],
                        chronicConditions: []
                    });
                }
            }
            const count = await Schemas_1.Appointment.countDocuments();
            const appointmentId = `APT-${year}-${String(count + 46).padStart(4, '0')}`;
            const appointment = await Schemas_1.Appointment.create({
                appointmentId,
                patientId,
                patientName,
                patientPhone,
                patientEmail,
                doctorId: req.body.doctorId || 'doc-1',
                doctorName: doctorName || 'Attending Physician',
                department: department || 'General Medicine',
                date: date || new Date().toISOString().split('T')[0],
                timeSlot: timeSlot || '09:00 AM',
                reason: reason || 'Online Consultation Booking',
                status: 'Scheduled',
                createdAt: new Date()
            });
            // 1. Create linked Visit in WAITING_REGISTRATION_PAYMENT
            const vCount = await Schemas_1.Visit.countDocuments();
            const visitId = `VIS-${year}-${String(vCount + 8920).padStart(6, '0')}`;
            const queueToken = `A-${String(vCount + 1).padStart(3, '0')}`;
            const visit = await Schemas_1.Visit.create({
                visitId,
                patientId,
                patientName,
                visitType: 'Appointment',
                department: department || 'General Medicine',
                reasonForVisit: reason || 'Online Consultation Booking',
                queueToken,
                status: 'WAITING_REGISTRATION_PAYMENT',
                registrationDate: new Date()
            });
            // 2. Create Registration Fee Invoice (100 ETB)
            const invCount = await Schemas_1.Invoice.countDocuments();
            const invoiceId = `INV-${year}-${String(invCount + 1042).padStart(6, '0')}`;
            const invoice = await Schemas_1.Invoice.create({
                invoiceId,
                visitId,
                patientId,
                patientName,
                department: department || 'General Medicine',
                doctorName: doctorName || 'Attending Physician',
                subtotal: 100,
                insuranceCoveragePercent: 0,
                totalAmount: 100,
                patientAmount: 100,
                insuranceAmount: 0,
                paidAmount: 0,
                paymentStatus: 'UNPAID',
                paymentMethod: 'Unpaid',
                items: [
                    {
                        description: `Hospital Outpatient Registration & Card Fee (${department || 'General'})`,
                        quantity: 1,
                        unitPrice: 100,
                        totalPrice: 100,
                        category: 'Registration'
                    }
                ],
                createdAt: new Date()
            });
            (0, socketHandler_1.emitEvent)('appointment-booked', {
                appointment,
                visit,
                invoice,
                message: `📅 New Online Appointment: ${patientName} (${department}) - Registration Fee Pending`
            });
            (0, socketHandler_1.emitEvent)('queue-update', { type: 'appointment', data: appointment, visit, invoice });
            return res.status(201).json({ ...appointment.toObject(), visitId, invoiceId });
        }
        else {
            if (!patientId) {
                const existing = localStore_1.dbStore.patients.find(p => p.phone === patientPhone);
                if (existing) {
                    patientId = existing.patientId;
                }
                else {
                    const pCount = localStore_1.dbStore.patients.length;
                    patientId = `MC-${year}-${String(pCount + 246).padStart(6, '0')}`;
                    localStore_1.dbStore.patients.unshift({
                        _id: 'p-' + Date.now(),
                        patientId,
                        fullName: patientName,
                        phone: patientPhone,
                        email: patientEmail || '',
                        gender: gender || 'Other',
                        age: Number(age) || 30,
                        dob: '1995-01-01',
                        emergencyContactName: 'Self',
                        emergencyContactPhone: patientPhone,
                        bloodGroup: 'Pending Triage',
                        allergies: [],
                        chronicConditions: []
                    });
                }
            }
            const count = localStore_1.dbStore.appointments.length;
            const appointmentId = `APT-${year}-${String(count + 46).padStart(4, '0')}`;
            const apt = {
                _id: 'apt-' + Date.now(),
                appointmentId,
                patientId,
                patientName,
                patientPhone,
                patientEmail,
                doctorId: req.body.doctorId || 'doc-1',
                doctorName: doctorName || 'Attending Physician',
                department: department || 'General Medicine',
                date: date || new Date().toISOString().split('T')[0],
                timeSlot: timeSlot || '09:00 AM',
                reason: reason || 'Online Consultation Booking',
                status: 'Scheduled',
                createdAt: new Date()
            };
            localStore_1.dbStore.appointments.unshift(apt);
            const vCount = localStore_1.dbStore.visits.length;
            const visitId = `VIS-${year}-${String(vCount + 8920).padStart(6, '0')}`;
            const queueToken = `A-${String(vCount + 1).padStart(3, '0')}`;
            const visit = {
                _id: 'v-' + Date.now(),
                visitId,
                patientId,
                patientName,
                visitType: 'Appointment',
                department: department || 'General Medicine',
                reasonForVisit: reason || 'Online Consultation Booking',
                queueToken,
                status: 'WAITING_REGISTRATION_PAYMENT',
                registrationDate: new Date()
            };
            localStore_1.dbStore.visits.unshift(visit);
            const invCount = localStore_1.dbStore.invoices.length;
            const invoiceId = `INV-${year}-${String(invCount + 1042).padStart(6, '0')}`;
            const invoice = {
                _id: 'inv-' + Date.now(),
                invoiceId,
                visitId,
                patientId,
                patientName,
                department: department || 'General Medicine',
                doctorName: doctorName || 'Attending Physician',
                subtotal: 100,
                insuranceCoveragePercent: 0,
                totalAmount: 100,
                patientAmount: 100,
                insuranceAmount: 0,
                paidAmount: 0,
                paymentStatus: 'UNPAID',
                paymentMethod: 'Unpaid',
                items: [
                    {
                        description: `Hospital Outpatient Registration & Card Fee (${department || 'General'})`,
                        quantity: 1,
                        unitPrice: 100,
                        totalPrice: 100,
                        category: 'Registration'
                    }
                ],
                createdAt: new Date()
            };
            localStore_1.dbStore.invoices.unshift(invoice);
            (0, socketHandler_1.emitEvent)('appointment-booked', {
                appointment: apt,
                visit,
                invoice,
                message: `📅 New Online Appointment: ${patientName} (${department}) - Registration Fee Pending`
            });
            (0, socketHandler_1.emitEvent)('queue-update', { type: 'appointment', data: apt, visit, invoice });
            return res.status(201).json({ ...apt, visitId, invoiceId });
        }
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
        if (isMongoReady()) {
            const [totalPatientsToday, invoices, doctorsCount, labTestsToday, appointmentsToday, medicines] = await Promise.all([
                Schemas_1.Visit.countDocuments(),
                Schemas_1.Invoice.find().select('paidAmount paymentStatus').lean(),
                Schemas_1.User.countDocuments({ role: 'doctor' }),
                Schemas_1.LaboratoryOrder.countDocuments(),
                Schemas_1.Appointment.countDocuments(),
                Schemas_1.Medicine.find().select('stockQuantity minStockLevel').lean()
            ]);
            const todayRevenue = invoices.reduce((acc, inv) => acc + (inv.paidAmount || 0), 0);
            const pendingPaymentsCount = invoices.filter(i => i.paymentStatus === 'UNPAID').length;
            const lowStockMedicinesCount = medicines.filter(m => m.stockQuantity <= m.minStockLevel).length;
            const visitTrends = [
                { day: 'Mon', visits: 42 },
                { day: 'Tue', visits: 56 },
                { day: 'Wed', visits: 68 },
                { day: 'Thu', visits: 52 },
                { day: 'Fri', visits: 74 },
                { day: 'Sat', visits: 38 },
                { day: 'Sun', visits: 24 }
            ];
            const departmentDistribution = [
                { name: 'General Medicine', value: 45 },
                { name: 'Pediatrics', value: 20 },
                { name: 'Emergency', value: 15 },
                { name: 'Surgery', value: 10 },
                { name: 'Gynecology', value: 10 }
            ];
            return res.json({
                totalPatientsToday,
                todayRevenue,
                pendingPaymentsCount,
                doctorsCount,
                labTestsToday,
                appointmentsToday,
                lowStockMedicinesCount,
                visitTrends,
                departmentDistribution
            });
        }
        else {
            const totalPatientsToday = localStore_1.dbStore.visits.length;
            const todayRevenue = localStore_1.dbStore.invoices.reduce((acc, inv) => acc + (inv.paidAmount || 0), 0);
            const pendingPaymentsCount = localStore_1.dbStore.invoices.filter(i => i.paymentStatus === 'UNPAID').length;
            const doctorsCount = localStore_1.dbStore.users.filter(u => u.role === 'doctor').length;
            const labTestsToday = localStore_1.dbStore.labOrders.length;
            const appointmentsToday = localStore_1.dbStore.appointments.length;
            const lowStockMedicinesCount = localStore_1.dbStore.medicines.filter(m => m.stockQuantity <= m.minStockLevel).length;
            const visitTrends = [
                { day: 'Mon', visits: 42 },
                { day: 'Tue', visits: 56 },
                { day: 'Wed', visits: 68 },
                { day: 'Thu', visits: 52 },
                { day: 'Fri', visits: 74 },
                { day: 'Sat', visits: 38 },
                { day: 'Sun', visits: 24 }
            ];
            const departmentDistribution = [
                { name: 'General Medicine', value: 45 },
                { name: 'Pediatrics', value: 20 },
                { name: 'Emergency', value: 15 },
                { name: 'Surgery', value: 10 },
                { name: 'Gynecology', value: 10 }
            ];
            return res.json({
                totalPatientsToday,
                todayRevenue,
                pendingPaymentsCount,
                doctorsCount,
                labTestsToday,
                appointmentsToday,
                lowStockMedicinesCount,
                visitTrends,
                departmentDistribution
            });
        }
    }
    catch (error) {
        return res.status(500).json({ message: error.message });
    }
};
exports.getAdminStats = getAdminStats;
const getAuditLogs = async (req, res) => {
    try {
        if (isMongoReady()) {
            const logs = await Schemas_1.AuditLog.find().sort({ createdAt: -1 }).limit(100).lean();
            return res.json(logs);
        }
        else {
            return res.json(localStore_1.dbStore.auditLogs);
        }
    }
    catch (error) {
        return res.status(500).json({ message: error.message });
    }
};
exports.getAuditLogs = getAuditLogs;
const getUsers = async (req, res) => {
    try {
        if (isMongoReady()) {
            const users = await Schemas_1.User.find().select('-passwordHash').sort({ createdAt: -1 }).lean();
            return res.json(users.map(u => ({ ...u, id: u._id.toString() })));
        }
        else {
            const usersClean = localStore_1.dbStore.users.map(({ passwordHash, ...u }) => u);
            return res.json(usersClean);
        }
    }
    catch (error) {
        return res.status(500).json({ message: error.message });
    }
};
exports.getUsers = getUsers;
const createUser = async (req, res) => {
    try {
        const { name, email, password, role, department, phone } = req.body;
        const salt = bcryptjs_1.default.genSaltSync(10);
        const passwordHash = bcryptjs_1.default.hashSync(password || 'password123', salt);
        if (isMongoReady()) {
            const existing = await Schemas_1.User.findOne({ email: email.toLowerCase().trim() });
            if (existing) {
                return res.status(400).json({ message: 'User with this email already exists' });
            }
            const user = await Schemas_1.User.create({
                name,
                email: email.toLowerCase().trim(),
                passwordHash,
                role,
                department,
                phone,
                createdAt: new Date()
            });
            await recordAudit(req, 'CREATE_USER', `Created staff account for ${name} (${role})`);
            const userClean = user.toObject();
            delete userClean.passwordHash;
            return res.status(201).json({ ...userClean, id: user._id.toString() });
        }
        else {
            const newUser = {
                _id: 'u-' + Date.now(),
                name,
                email: email.toLowerCase().trim(),
                passwordHash,
                role,
                department,
                phone,
                createdAt: new Date()
            };
            localStore_1.dbStore.users.unshift(newUser);
            const { passwordHash: ph, ...userClean } = newUser;
            return res.status(201).json(userClean);
        }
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
        if (isMongoReady()) {
            const filter = {};
            if (month && month !== 'ALL')
                filter.month = month;
            if (department && department !== 'ALL')
                filter.department = department;
            if (status && status !== 'ALL')
                filter.paymentStatus = status;
            let records = await Schemas_1.PayrollRecord.find(filter).sort({ paymentDate: -1, createdAt: -1 }).lean();
            if (search) {
                const q = String(search).toLowerCase();
                records = records.filter(r => r.employeeName.toLowerCase().includes(q) ||
                    r.employeeEmail.toLowerCase().includes(q) ||
                    r.payrollId.toLowerCase().includes(q) ||
                    r.transactionReference.toLowerCase().includes(q));
            }
            return res.json(records);
        }
        else {
            let records = [...localStore_1.dbStore.payroll];
            if (month && month !== 'ALL')
                records = records.filter(r => r.month === month);
            if (department && department !== 'ALL')
                records = records.filter(r => r.department === department);
            if (status && status !== 'ALL')
                records = records.filter(r => r.paymentStatus === status);
            if (search) {
                const q = String(search).toLowerCase();
                records = records.filter(r => r.employeeName.toLowerCase().includes(q) ||
                    r.employeeEmail.toLowerCase().includes(q) ||
                    r.payrollId.toLowerCase().includes(q) ||
                    r.transactionReference.toLowerCase().includes(q));
            }
            return res.json(records);
        }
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
        const payrollCount = isMongoReady() ? await Schemas_1.PayrollRecord.countDocuments() : localStore_1.dbStore.payroll.length;
        const payrollId = `PAY-2026-${String(payrollCount + 1).padStart(4, '0')}`;
        const transactionReference = `${paymentMethod.includes('Telebirr') ? 'TEL' : 'CBE'}-TX-${Math.floor(1000000 + Math.random() * 9000000)}`;
        const disbursedBy = req.user?.name || 'Dr. Samuel Vance (Admin)';
        const payload = {
            payrollId,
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
        if (isMongoReady()) {
            const record = await Schemas_1.PayrollRecord.create(payload);
            await recordAudit(req, 'DISBURSE_PAYROLL', `Disbursed ${netSalary} ETB salary to ${employeeName} (${role}) for ${month} via ${paymentMethod}`);
            (0, socketHandler_1.emitEvent)('payroll-disbursed', record);
            return res.status(201).json(record);
        }
        else {
            const record = { _id: 'pay-' + Date.now(), ...payload };
            localStore_1.dbStore.payroll.unshift(record);
            await recordAudit(req, 'DISBURSE_PAYROLL', `Disbursed ${netSalary} ETB salary to ${employeeName} (${role}) for ${month} via ${paymentMethod}`);
            (0, socketHandler_1.emitEvent)('payroll-disbursed', record);
            return res.status(201).json(record);
        }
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
        if (isMongoReady()) {
            const record = await Schemas_1.PayrollRecord.findOneAndUpdate({ $or: [{ _id: id }, { payrollId: id }] }, { paymentStatus, paymentDate: paymentStatus === 'PAID' ? new Date() : undefined }, { new: true });
            if (!record)
                return res.status(404).json({ message: 'Payroll record not found' });
            await recordAudit(req, 'UPDATE_PAYROLL_STATUS', `Updated payroll status for ${record.payrollId} to ${paymentStatus}`);
            return res.json(record);
        }
        else {
            const record = localStore_1.dbStore.payroll.find(r => r._id === id || r.payrollId === id);
            if (!record)
                return res.status(404).json({ message: 'Payroll record not found' });
            record.paymentStatus = paymentStatus;
            if (paymentStatus === 'PAID')
                record.paymentDate = new Date();
            await recordAudit(req, 'UPDATE_PAYROLL_STATUS', `Updated payroll status for ${record.payrollId} to ${paymentStatus}`);
            return res.json(record);
        }
    }
    catch (error) {
        return res.status(500).json({ message: error.message });
    }
};
exports.updatePayrollStatus = updatePayrollStatus;
const getPayrollSummary = async (req, res) => {
    try {
        let allRecords = [];
        if (isMongoReady()) {
            allRecords = await Schemas_1.PayrollRecord.find().lean();
        }
        else {
            allRecords = localStore_1.dbStore.payroll;
        }
        const currentMonth = 'August 2026';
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
