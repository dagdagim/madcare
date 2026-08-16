"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.PayrollRecord = exports.AuditLog = exports.Notification = exports.Admission = exports.Appointment = exports.Invoice = exports.Medicine = exports.Prescription = exports.RadiologyOrder = exports.LaboratoryOrder = exports.Consultation = exports.VitalSigns = exports.Visit = exports.Patient = exports.User = void 0;
const mongoose_1 = __importStar(require("mongoose"));
const UserSchema = new mongoose_1.Schema({
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true, index: true },
    passwordHash: { type: String, required: true },
    role: {
        type: String,
        required: true,
        enum: ['super_admin', 'admin', 'receptionist', 'nurse', 'doctor', 'lab_tech', 'radiologist', 'pharmacist', 'cashier', 'accountant', 'patient']
    },
    department: { type: String },
    phone: { type: String },
    avatarUrl: { type: String },
    createdAt: { type: Date, default: Date.now }
});
const PatientSchema = new mongoose_1.Schema({
    patientId: { type: String, required: true, unique: true, index: true },
    fullName: { type: String, required: true, index: true },
    dob: { type: String, required: true },
    age: { type: Number, required: true },
    gender: { type: String, required: true, enum: ['Male', 'Female', 'Other'] },
    phone: { type: String, required: true, index: true },
    email: { type: String },
    address: { type: String },
    emergencyContactName: { type: String, default: 'N/A' },
    emergencyContactPhone: { type: String, default: 'N/A' },
    nationalId: { type: String, index: true },
    bloodGroup: { type: String, default: 'Unknown' },
    allergies: [{ type: String }],
    chronicConditions: [{ type: String }],
    previousSurgeries: [{ type: String }],
    familyHistory: [{ type: String }],
    insuranceProvider: { type: String },
    insurancePolicyNumber: { type: String },
    insuranceCoveragePercent: { type: Number, default: 0 },
    registrationDate: { type: Date, default: Date.now }
});
const VisitSchema = new mongoose_1.Schema({
    visitId: { type: String, required: true, unique: true, index: true },
    patientId: { type: String, required: true, index: true },
    patientName: { type: String, required: true },
    visitType: { type: String, required: true, enum: ['Outpatient', 'Emergency', 'Inpatient', 'Appointment', 'Referral'], default: 'Outpatient' },
    department: { type: String, required: true },
    reasonForVisit: { type: String, required: true },
    queueToken: { type: String, required: true },
    status: { type: String, required: true, default: 'WAITING_TRIAGE' },
    attendingDoctorId: { type: String },
    attendingDoctorName: { type: String },
    registrationDate: { type: Date, default: Date.now },
    dischargeDate: { type: Date }
});
const VitalSignsSchema = new mongoose_1.Schema({
    visitId: { type: String, required: true, index: true },
    patientId: { type: String, required: true, index: true },
    temperature: { type: Number, required: true },
    weight: { type: Number, required: true },
    height: { type: Number, required: true },
    bpSystolic: { type: Number, required: true },
    bpDiastolic: { type: Number, required: true },
    pulse: { type: Number, required: true },
    spO2: { type: Number, required: true },
    respRate: { type: Number, default: 16 },
    painScore: { type: Number, required: true, default: 0 },
    glucose: { type: Number },
    bloodGroup: { type: String },
    bmi: { type: Number, required: true },
    notes: { type: String },
    recordedBy: { type: String, required: true },
    createdAt: { type: Date, default: Date.now }
});
const ConsultationSchema = new mongoose_1.Schema({
    visitId: { type: String, required: true, index: true },
    patientId: { type: String, required: true, index: true },
    doctorId: { type: String, required: true },
    doctorName: { type: String, required: true },
    chiefComplaint: { type: String, required: true },
    historyOfPresentIllness: { type: String, required: true },
    physicalExam: { type: String, required: true },
    primaryDiagnosis: { type: String, required: true },
    secondaryDiagnoses: [{ type: String }],
    planFlags: {
        requestLab: { type: Boolean, default: false },
        requestRadiology: { type: Boolean, default: false },
        prescribeMedicine: { type: Boolean, default: false },
        scheduleFollowUp: { type: Boolean, default: false },
        discharge: { type: Boolean, default: false }
    },
    followUpDate: { type: String },
    notes: { type: String },
    createdAt: { type: Date, default: Date.now }
});
const LaboratoryOrderSchema = new mongoose_1.Schema({
    orderId: { type: String, required: true, unique: true, index: true },
    visitId: { type: String, required: true, index: true },
    patientId: { type: String, required: true, index: true },
    patientName: { type: String, required: true },
    doctorId: { type: String, required: true },
    doctorName: { type: String, required: true },
    sampleType: { type: String, default: 'Blood' },
    suspectedDisease: { type: String },
    tests: [{
            testName: { type: String, required: true },
            price: { type: Number, required: true },
            status: { type: String, default: 'PENDING' },
            resultValue: { type: String },
            referenceRange: { type: String },
            unit: { type: String }
        }],
    priority: { type: String, enum: ['Normal', 'Urgent', 'STAT'], default: 'Normal' },
    paymentStatus: { type: String, enum: ['UNPAID', 'PAID', 'EXEMPT'], default: 'UNPAID' },
    totalPrice: { type: Number, required: true },
    orderStatus: { type: String, enum: ['ORDERED', 'IN_PROGRESS', 'COMPLETED'], default: 'ORDERED' },
    labTechnicianName: { type: String },
    comments: { type: String },
    createdAt: { type: Date, default: Date.now },
    completedAt: { type: Date }
});
const RadiologyOrderSchema = new mongoose_1.Schema({
    orderId: { type: String, required: true, unique: true, index: true },
    visitId: { type: String, required: true, index: true },
    patientId: { type: String, required: true, index: true },
    patientName: { type: String, required: true },
    doctorId: { type: String, required: true },
    doctorName: { type: String, required: true },
    modality: { type: String, required: true, enum: ['X-Ray', 'Ultrasound', 'CT Scan', 'MRI', 'ECG'] },
    bodyPart: { type: String, required: true },
    price: { type: Number, required: true },
    paymentStatus: { type: String, enum: ['UNPAID', 'PAID', 'EXEMPT'], default: 'UNPAID' },
    orderStatus: { type: String, enum: ['ORDERED', 'IN_PROGRESS', 'COMPLETED'], default: 'ORDERED' },
    findings: { type: String },
    impression: { type: String },
    radiologistName: { type: String },
    imageUrl: { type: String },
    createdAt: { type: Date, default: Date.now },
    completedAt: { type: Date }
});
const PrescriptionSchema = new mongoose_1.Schema({
    prescriptionId: { type: String, required: true, unique: true, index: true },
    visitId: { type: String, required: true, index: true },
    patientId: { type: String, required: true, index: true },
    patientName: { type: String, required: true },
    doctorId: { type: String, required: true },
    doctorName: { type: String, required: true },
    items: [{
            medicineName: { type: String, required: true },
            dose: { type: String, required: true },
            frequency: { type: String, required: true },
            durationDays: { type: Number, required: true },
            quantity: { type: Number, required: true },
            unitPrice: { type: Number, required: true, default: 0 },
            instructions: { type: String, required: true },
            dispensed: { type: Boolean, default: false }
        }],
    status: { type: String, enum: ['PENDING', 'DISPENSED'], default: 'PENDING' },
    paymentStatus: { type: String, enum: ['UNPAID', 'PAID'], default: 'UNPAID' },
    totalPrice: { type: Number, required: true },
    pharmacistName: { type: String },
    createdAt: { type: Date, default: Date.now },
    dispensedAt: { type: Date }
});
const MedicineSchema = new mongoose_1.Schema({
    name: { type: String, required: true, unique: true, index: true },
    category: { type: String, required: true },
    dosageForm: { type: String, required: true },
    strength: { type: String, required: true },
    stockQuantity: { type: Number, required: true, default: 0 },
    minStockLevel: { type: Number, required: true, default: 20 },
    purchasePrice: { type: Number, required: true },
    sellingPrice: { type: Number, required: true },
    location: { type: String, default: 'Main Pharmacy' },
    supplier: { type: String, default: 'Standard Pharma' },
    batches: [{
            batchNo: { type: String, required: true },
            expiryDate: { type: String, required: true },
            quantity: { type: Number, required: true }
        }],
    createdAt: { type: Date, default: Date.now }
});
const InvoiceSchema = new mongoose_1.Schema({
    invoiceId: { type: String, required: true, unique: true, index: true },
    receiptId: { type: String },
    visitId: { type: String, index: true },
    patientId: { type: String, required: true, index: true },
    patientName: { type: String, required: true },
    items: [{
            description: { type: String, required: true },
            category: { type: String, required: true },
            quantity: { type: Number, required: true, default: 1 },
            unitPrice: { type: Number, required: true },
            totalPrice: { type: Number, required: true }
        }],
    subtotal: { type: Number, required: true },
    insuranceCoveragePercent: { type: Number, default: 0 },
    insuranceAmount: { type: Number, default: 0 },
    patientAmount: { type: Number, required: true },
    paidAmount: { type: Number, default: 0 },
    paymentStatus: { type: String, enum: ['UNPAID', 'PARTIAL', 'PAID'], default: 'UNPAID' },
    paymentMethod: { type: String },
    cashierName: { type: String },
    createdAt: { type: Date, default: Date.now },
    paidAt: { type: Date }
});
const AppointmentSchema = new mongoose_1.Schema({
    appointmentId: { type: String, required: true, unique: true, index: true },
    patientId: { type: String, required: true, index: true },
    patientName: { type: String, required: true },
    doctorId: { type: String, default: 'doc-1' },
    doctorName: { type: String, default: 'Attending Physician' },
    department: { type: String, required: true },
    date: { type: String, required: true },
    timeSlot: { type: String, required: true },
    reason: { type: String, required: true },
    status: { type: String, default: 'Scheduled' },
    createdAt: { type: Date, default: Date.now }
});
const AdmissionSchema = new mongoose_1.Schema({
    admissionId: { type: String, required: true, unique: true, index: true },
    visitId: { type: String, required: true, index: true },
    patientId: { type: String, required: true, index: true },
    patientName: { type: String, required: true },
    wardName: { type: String, required: true },
    roomNo: { type: String, required: true },
    bedNo: { type: String, required: true },
    dailyRate: { type: Number, required: true, default: 500 },
    admittedByDoctor: { type: String, required: true },
    status: { type: String, enum: ['ADMITTED', 'DISCHARGED'], default: 'ADMITTED' },
    nursingNotes: [{ type: String }],
    admissionDate: { type: Date, default: Date.now },
    dischargeDate: { type: Date }
});
const NotificationSchema = new mongoose_1.Schema({
    targetRole: { type: String },
    targetUserId: { type: String },
    title: { type: String, required: true },
    message: { type: String, required: true },
    type: { type: String, default: 'info' },
    read: { type: Boolean, default: false },
    createdAt: { type: Date, default: Date.now }
});
const AuditLogSchema = new mongoose_1.Schema({
    userId: { type: String, required: true },
    userName: { type: String, required: true },
    userRole: { type: String, required: true },
    action: { type: String, required: true },
    details: { type: String, required: true },
    patientId: { type: String },
    ipAddress: { type: String, default: '127.0.0.1' },
    createdAt: { type: Date, default: Date.now }
});
const PayrollRecordSchema = new mongoose_1.Schema({
    payrollId: { type: String, required: true, unique: true, index: true },
    employeeId: { type: String, required: true, index: true },
    employeeName: { type: String, required: true },
    employeeEmail: { type: String, required: true },
    role: { type: String, required: true },
    department: { type: String, required: true },
    month: { type: String, required: true },
    baseSalary: { type: Number, required: true },
    allowances: { type: Number, default: 0 },
    bonus: { type: Number, default: 0 },
    deductions: { type: Number, default: 0 },
    netSalary: { type: Number, required: true },
    paymentMethod: { type: String, default: 'Bank Transfer (CBE)' },
    paymentStatus: { type: String, enum: ['PAID', 'PENDING', 'PROCESSING'], default: 'PAID' },
    paymentDate: { type: Date, default: Date.now },
    transactionReference: { type: String, required: true },
    disbursedBy: { type: String, required: true },
    notes: { type: String },
    createdAt: { type: Date, default: Date.now }
});
exports.User = mongoose_1.default.model('User', UserSchema);
exports.Patient = mongoose_1.default.model('Patient', PatientSchema);
exports.Visit = mongoose_1.default.model('Visit', VisitSchema);
exports.VitalSigns = mongoose_1.default.model('VitalSigns', VitalSignsSchema);
exports.Consultation = mongoose_1.default.model('Consultation', ConsultationSchema);
exports.LaboratoryOrder = mongoose_1.default.model('LaboratoryOrder', LaboratoryOrderSchema);
exports.RadiologyOrder = mongoose_1.default.model('RadiologyOrder', RadiologyOrderSchema);
exports.Prescription = mongoose_1.default.model('Prescription', PrescriptionSchema);
exports.Medicine = mongoose_1.default.model('Medicine', MedicineSchema);
exports.Invoice = mongoose_1.default.model('Invoice', InvoiceSchema);
exports.Appointment = mongoose_1.default.model('Appointment', AppointmentSchema);
exports.Admission = mongoose_1.default.model('Admission', AdmissionSchema);
exports.Notification = mongoose_1.default.model('Notification', NotificationSchema);
exports.AuditLog = mongoose_1.default.model('AuditLog', AuditLogSchema);
exports.PayrollRecord = mongoose_1.default.model('PayrollRecord', PayrollRecordSchema);
