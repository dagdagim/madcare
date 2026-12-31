"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SHAPES = exports.payrollRecords = exports.auditLogs = exports.notifications = exports.smsMessages = exports.doseRecords = exports.medicationOrders = exports.admissions = exports.appointments = exports.chapaPayments = exports.invoices = exports.medicines = exports.prescriptions = exports.radiologyOrders = exports.laboratoryOrders = exports.consultations = exports.vitalSigns = exports.visits = exports.patients = exports.users = void 0;
const drizzle_orm_1 = require("drizzle-orm");
const pg_core_1 = require("drizzle-orm/pg-core");
const zod_1 = require("zod");
// Column names are written in snake_case by Drizzle (see `casing` in client.ts and drizzle.config.ts).
// After a change here, run `npm run db:generate` and commit the new file in /drizzle.
/** `_id` keeps the ids that records had in MongoDB, because other records and sign-ins point at them. */
const base = () => ({
    _id: (0, pg_core_1.text)('id').primaryKey().default((0, drizzle_orm_1.sql) `gen_random_uuid()::text`),
    /** The order in which records were added. */
    seq: (0, pg_core_1.bigint)({ mode: 'number' }).generatedAlwaysAsIdentity()
});
const money = () => (0, pg_core_1.numeric)({ precision: 14, scale: 2, mode: 'number' });
const count = () => (0, pg_core_1.numeric)({ precision: 14, scale: 2, mode: 'number' });
const moment = () => (0, pg_core_1.timestamp)({ withTimezone: true, precision: 3, mode: 'date' });
const created = () => moment().notNull().defaultNow();
const list = () => (0, pg_core_1.text)().array().notNull().default((0, drizzle_orm_1.sql) `'{}'::text[]`);
const oneOf = (name, column, values) => (0, pg_core_1.check)(name, (0, drizzle_orm_1.sql) `${column} in (${drizzle_orm_1.sql.raw(values.map(v => `'${v}'`).join(', '))})`);
const patientRef = () => (0, pg_core_1.text)().notNull().references(() => exports.patients.patientId);
const visitRef = () => (0, pg_core_1.text)().notNull().references(() => exports.visits.visitId);
exports.users = (0, pg_core_1.pgTable)('users', {
    ...base(),
    name: (0, pg_core_1.text)().notNull(),
    email: (0, pg_core_1.text)().notNull().unique(),
    passwordHash: (0, pg_core_1.text)().notNull(),
    role: (0, pg_core_1.text)().notNull(),
    department: (0, pg_core_1.text)(),
    phone: (0, pg_core_1.text)(),
    avatarUrl: (0, pg_core_1.text)(),
    /** The account has a password that someone else knows, so nothing opens until its owner chooses a new one. */
    mustChangePassword: (0, pg_core_1.boolean)().notNull().default(false),
    /** Goes up when the password changes or the account is closed. Sign-ins that carry an older number stop working. */
    signInVersion: (0, pg_core_1.bigint)({ mode: 'number' }).notNull().default(0),
    closedAt: moment(),
    createdAt: created()
}, t => [oneOf('users_role_known', t.role, ['super_admin', 'admin', 'receptionist', 'nurse', 'doctor', 'lab_tech', 'radiologist', 'pharmacist', 'cashier', 'accountant', 'patient'])]);
exports.patients = (0, pg_core_1.pgTable)('patients', {
    ...base(),
    patientId: (0, pg_core_1.text)().notNull().unique(),
    fullName: (0, pg_core_1.text)().notNull(),
    dob: (0, pg_core_1.text)().notNull(),
    age: (0, pg_core_1.doublePrecision)().notNull(),
    gender: (0, pg_core_1.text)().notNull(),
    phone: (0, pg_core_1.text)().notNull(),
    email: (0, pg_core_1.text)(),
    address: (0, pg_core_1.text)(),
    emergencyContactName: (0, pg_core_1.text)().notNull().default('N/A'),
    emergencyContactPhone: (0, pg_core_1.text)().notNull().default('N/A'),
    nationalId: (0, pg_core_1.text)(),
    /** This file was opened twice for one person. Its number is never given to anyone else and leads to the file named here. */
    mergedInto: (0, pg_core_1.text)(),
    bloodGroup: (0, pg_core_1.text)().notNull().default('Unknown'),
    /** Set when our own lab tested the group. After that only a doctor or the lab can change it. */
    bloodGroupConfirmedAt: moment(),
    bloodGroupConfirmedBy: (0, pg_core_1.text)(),
    heightCm: (0, pg_core_1.doublePrecision)(),
    allergies: list(),
    chronicConditions: list(),
    longTermMedicines: list(),
    previousSurgeries: list(),
    familyHistory: list(),
    insuranceProvider: (0, pg_core_1.text)(),
    insurancePolicyNumber: (0, pg_core_1.text)(),
    insuranceCoveragePercent: (0, pg_core_1.doublePrecision)().notNull().default(0),
    registrationDate: created()
}, t => [(0, pg_core_1.index)().on(t.phone), (0, pg_core_1.index)().on(t.email), oneOf('patients_gender_known', t.gender, ['Male', 'Female', 'Other'])]);
exports.visits = (0, pg_core_1.pgTable)('visits', {
    ...base(),
    visitId: (0, pg_core_1.text)().notNull().unique(),
    patientId: patientRef(),
    patientName: (0, pg_core_1.text)().notNull(),
    visitType: (0, pg_core_1.text)().notNull().default('Outpatient'),
    department: (0, pg_core_1.text)().notNull(),
    reasonForVisit: (0, pg_core_1.text)().notNull(),
    queueToken: (0, pg_core_1.text)().notNull(),
    status: (0, pg_core_1.text)().notNull().default('WAITING_TRIAGE'),
    attendingDoctorId: (0, pg_core_1.text)(),
    attendingDoctorName: (0, pg_core_1.text)(),
    triageLevel: (0, pg_core_1.text)(),
    calledTo: (0, pg_core_1.text)(),
    calledAt: moment(),
    /** The patient did not come when called. They stay in the queue, behind the people who were already waiting. */
    skippedAt: moment(),
    registrationDate: created(),
    dischargeDate: moment()
}, t => [
    (0, pg_core_1.index)().on(t.patientId), (0, pg_core_1.index)().on(t.status), (0, pg_core_1.index)().on(t.registrationDate),
    oneOf('visits_type_known', t.visitType, ['Outpatient', 'Emergency', 'Inpatient', 'Appointment', 'Referral']),
    oneOf('visits_triage_known', t.triageLevel, ['Emergency', 'Very urgent', 'Urgent', 'Routine'])
]);
exports.vitalSigns = (0, pg_core_1.pgTable)('vital_signs', {
    ...base(),
    visitId: visitRef(),
    patientId: patientRef(),
    temperature: (0, pg_core_1.doublePrecision)().notNull(),
    weight: (0, pg_core_1.doublePrecision)(),
    height: (0, pg_core_1.doublePrecision)(),
    bpSystolic: (0, pg_core_1.doublePrecision)().notNull(),
    bpDiastolic: (0, pg_core_1.doublePrecision)().notNull(),
    pulse: (0, pg_core_1.doublePrecision)().notNull(),
    spO2: (0, pg_core_1.doublePrecision)('sp_o2').notNull(),
    respRate: (0, pg_core_1.doublePrecision)(),
    painScore: (0, pg_core_1.doublePrecision)().notNull().default(0),
    glucose: (0, pg_core_1.doublePrecision)(),
    bloodGroup: (0, pg_core_1.text)(),
    bmi: (0, pg_core_1.doublePrecision)(),
    notes: (0, pg_core_1.text)(),
    recordedBy: (0, pg_core_1.text)().notNull(),
    createdAt: created()
}, t => [(0, pg_core_1.index)().on(t.visitId), (0, pg_core_1.index)().on(t.patientId)]);
exports.consultations = (0, pg_core_1.pgTable)('consultations', {
    ...base(),
    visitId: visitRef(),
    patientId: patientRef(),
    doctorId: (0, pg_core_1.text)().notNull(),
    doctorName: (0, pg_core_1.text)().notNull(),
    chiefComplaint: (0, pg_core_1.text)().notNull().default(''),
    historyOfPresentIllness: (0, pg_core_1.text)().notNull().default(''),
    physicalExam: (0, pg_core_1.text)().notNull().default(''),
    primaryDiagnosis: (0, pg_core_1.text)().notNull().default(''),
    secondaryDiagnoses: list(),
    diagnoses: (0, pg_core_1.jsonb)().notNull().default([]),
    assessment: (0, pg_core_1.text)(),
    treatments: (0, pg_core_1.jsonb)().notNull().default([]),
    advice: (0, pg_core_1.text)(),
    returnPrecautions: (0, pg_core_1.text)(),
    referral: (0, pg_core_1.text)(),
    status: (0, pg_core_1.text)().notNull().default('DRAFT'),
    signedAt: moment(),
    planFlags: (0, pg_core_1.jsonb)().notNull().default({}),
    followUpDate: (0, pg_core_1.text)(),
    notes: (0, pg_core_1.text)(),
    createdAt: created()
}, t => [(0, pg_core_1.index)().on(t.visitId), (0, pg_core_1.index)().on(t.patientId), oneOf('consultations_status_known', t.status, ['DRAFT', 'SIGNED'])]);
const PAYMENT = ['UNPAID', 'PAID', 'EXEMPT'];
const ORDER = ['ORDERED', 'IN_PROGRESS', 'COMPLETED'];
exports.laboratoryOrders = (0, pg_core_1.pgTable)('laboratory_orders', {
    ...base(),
    orderId: (0, pg_core_1.text)().notNull().unique(),
    visitId: visitRef(),
    patientId: patientRef(),
    patientName: (0, pg_core_1.text)().notNull(),
    doctorId: (0, pg_core_1.text)().notNull(),
    doctorName: (0, pg_core_1.text)().notNull(),
    sampleType: (0, pg_core_1.text)().notNull().default('Blood'),
    suspectedDisease: (0, pg_core_1.text)(),
    tests: (0, pg_core_1.jsonb)().notNull().default([]),
    critical: list(),
    acknowledgedBy: (0, pg_core_1.text)(),
    acknowledgedAt: moment(),
    priority: (0, pg_core_1.text)().notNull().default('Normal'),
    paymentStatus: (0, pg_core_1.text)().notNull().default('UNPAID'),
    totalPrice: money().notNull(),
    orderStatus: (0, pg_core_1.text)().notNull().default('ORDERED'),
    labTechnicianName: (0, pg_core_1.text)(),
    comments: (0, pg_core_1.text)(),
    createdAt: created(),
    completedAt: moment()
}, t => [
    (0, pg_core_1.index)().on(t.visitId), (0, pg_core_1.index)().on(t.patientId), (0, pg_core_1.index)().on(t.orderStatus),
    oneOf('laboratory_priority_known', t.priority, ['Normal', 'Urgent', 'STAT']), oneOf('laboratory_payment_known', t.paymentStatus, PAYMENT), oneOf('laboratory_status_known', t.orderStatus, ORDER)
]);
exports.radiologyOrders = (0, pg_core_1.pgTable)('radiology_orders', {
    ...base(),
    orderId: (0, pg_core_1.text)().notNull().unique(),
    visitId: visitRef(),
    patientId: patientRef(),
    patientName: (0, pg_core_1.text)().notNull(),
    doctorId: (0, pg_core_1.text)().notNull(),
    doctorName: (0, pg_core_1.text)().notNull(),
    modality: (0, pg_core_1.text)().notNull(),
    bodyPart: (0, pg_core_1.text)().notNull(),
    indication: (0, pg_core_1.text)(),
    price: money().notNull(),
    paymentStatus: (0, pg_core_1.text)().notNull().default('UNPAID'),
    orderStatus: (0, pg_core_1.text)().notNull().default('ORDERED'),
    findings: (0, pg_core_1.text)(),
    impression: (0, pg_core_1.text)(),
    radiologistName: (0, pg_core_1.text)(),
    imageUrl: (0, pg_core_1.text)(),
    createdAt: created(),
    completedAt: moment()
}, t => [
    (0, pg_core_1.index)().on(t.visitId), (0, pg_core_1.index)().on(t.patientId),
    oneOf('radiology_modality_known', t.modality, ['X-Ray', 'Ultrasound', 'CT Scan', 'MRI', 'ECG']), oneOf('radiology_payment_known', t.paymentStatus, PAYMENT), oneOf('radiology_status_known', t.orderStatus, ORDER)
]);
exports.prescriptions = (0, pg_core_1.pgTable)('prescriptions', {
    ...base(),
    prescriptionId: (0, pg_core_1.text)().notNull().unique(),
    visitId: visitRef(),
    patientId: patientRef(),
    patientName: (0, pg_core_1.text)().notNull(),
    doctorId: (0, pg_core_1.text)().notNull(),
    doctorName: (0, pg_core_1.text)().notNull(),
    items: (0, pg_core_1.jsonb)().notNull().default([]),
    diagnosis: (0, pg_core_1.text)(),
    notesToPharmacist: (0, pg_core_1.text)(),
    safetyAlerts: (0, pg_core_1.jsonb)().notNull().default([]),
    overrideReason: (0, pg_core_1.text)(),
    cancelReason: (0, pg_core_1.text)(),
    status: (0, pg_core_1.text)().notNull().default('PENDING'),
    paymentStatus: (0, pg_core_1.text)().notNull().default('UNPAID'),
    totalPrice: money().notNull(),
    pharmacistName: (0, pg_core_1.text)(),
    createdAt: created(),
    dispensedAt: moment()
}, t => [
    (0, pg_core_1.index)().on(t.visitId), (0, pg_core_1.index)().on(t.patientId), (0, pg_core_1.index)().on(t.status),
    oneOf('prescriptions_status_known', t.status, ['PENDING', 'DISPENSED', 'CANCELLED']), oneOf('prescriptions_payment_known', t.paymentStatus, PAYMENT)
]);
exports.medicines = (0, pg_core_1.pgTable)('medicines', {
    ...base(),
    name: (0, pg_core_1.text)().notNull().unique(),
    category: (0, pg_core_1.text)().notNull(),
    dosageForm: (0, pg_core_1.text)().notNull(),
    strength: (0, pg_core_1.text)().notNull(),
    stockQuantity: count().notNull().default(0),
    minStockLevel: count().notNull().default(20),
    purchasePrice: money().notNull(),
    sellingPrice: money().notNull(),
    location: (0, pg_core_1.text)().notNull().default('Main Pharmacy'),
    supplier: (0, pg_core_1.text)().notNull().default('Standard Pharma'),
    batches: (0, pg_core_1.jsonb)().notNull().default([]),
    createdAt: created()
}, t => [(0, pg_core_1.check)('medicines_stock_not_negative', (0, drizzle_orm_1.sql) `${t.stockQuantity} >= 0`)]);
exports.invoices = (0, pg_core_1.pgTable)('invoices', {
    ...base(),
    invoiceId: (0, pg_core_1.text)().notNull().unique(),
    receiptId: (0, pg_core_1.text)(),
    /** Not a link: a card fee can be billed before there is a visit. */
    visitId: (0, pg_core_1.text)(),
    /** The lab, radiology or prescription order that this bill pays for. */
    orderId: (0, pg_core_1.text)(),
    patientId: patientRef(),
    patientName: (0, pg_core_1.text)().notNull(),
    items: (0, pg_core_1.jsonb)().notNull().default([]),
    subtotal: money().notNull(),
    insuranceCoveragePercent: (0, pg_core_1.doublePrecision)().notNull().default(0),
    insuranceAmount: money().notNull().default(0),
    patientAmount: money().notNull(),
    paidAmount: money().notNull().default(0),
    paymentStatus: (0, pg_core_1.text)().notNull().default('UNPAID'),
    paymentMethod: (0, pg_core_1.text)(),
    cashierName: (0, pg_core_1.text)(),
    createdAt: created(),
    paidAt: moment()
}, t => [
    (0, pg_core_1.index)().on(t.visitId), (0, pg_core_1.index)().on(t.orderId), (0, pg_core_1.index)().on(t.patientId), (0, pg_core_1.index)().on(t.paymentStatus), (0, pg_core_1.index)().on(t.paidAt),
    oneOf('invoices_payment_known', t.paymentStatus, ['UNPAID', 'PARTIAL', 'PAID', 'CANCELLED'])
]);
/** Payments made on Chapa's page. A row is kept for every link, so money can always be traced to a bill. */
exports.chapaPayments = (0, pg_core_1.pgTable)('chapa_payments', {
    ...base(),
    txRef: (0, pg_core_1.text)().notNull().unique(),
    invoiceId: (0, pg_core_1.text)().notNull().references(() => exports.invoices.invoiceId),
    amount: money().notNull(),
    checkoutUrl: (0, pg_core_1.text)(),
    /** REVIEW: Chapa has the money but the bill could not take it, so a person must give it back. */
    status: (0, pg_core_1.text)().notNull().default('PENDING'),
    note: (0, pg_core_1.text)(),
    /** Chapa's own number for the payment. */
    reference: (0, pg_core_1.text)(),
    startedBy: (0, pg_core_1.text)().notNull(),
    refundedBy: (0, pg_core_1.text)(),
    createdAt: created(),
    checkedAt: moment(),
    paidAt: moment()
}, t => [
    (0, pg_core_1.index)().on(t.invoiceId), (0, pg_core_1.index)().on(t.status),
    // Two open links for one bill could be paid twice.
    (0, pg_core_1.uniqueIndex)('chapa_payments_one_open').on(t.invoiceId).where((0, drizzle_orm_1.sql) `${t.status} = 'PENDING'`),
    oneOf('chapa_payments_status_known', t.status, ['PENDING', 'PAID', 'CANCELLED', 'REVIEW', 'REFUNDED'])
]);
exports.appointments = (0, pg_core_1.pgTable)('appointments', {
    ...base(),
    appointmentId: (0, pg_core_1.text)().notNull().unique(),
    /** The visit that waits for this appointment. Empty for a follow-up without a registration fee. */
    visitId: (0, pg_core_1.text)().references(() => exports.visits.visitId),
    patientId: patientRef(),
    patientName: (0, pg_core_1.text)().notNull(),
    doctorId: (0, pg_core_1.text)().notNull().default('doc-1'),
    doctorName: (0, pg_core_1.text)().notNull().default('Attending Physician'),
    department: (0, pg_core_1.text)().notNull(),
    date: (0, pg_core_1.text)().notNull(),
    timeSlot: (0, pg_core_1.text)().notNull(),
    reason: (0, pg_core_1.text)().notNull(),
    status: (0, pg_core_1.text)().notNull().default('Scheduled'),
    /** Booked online by someone who proved with a code that this is their file. */
    returning: (0, pg_core_1.boolean)(),
    /** No fee was asked, because the card is paid until this day. */
    cardUntil: (0, pg_core_1.text)(),
    /** Booked online without a code, and this older file may be the same person. Reception decides. */
    possiblePatientId: (0, pg_core_1.text)().references(() => exports.patients.patientId),
    reminderStatus: (0, pg_core_1.text)(),
    reminderAt: moment(),
    reminderAttempts: (0, pg_core_1.doublePrecision)(),
    createdAt: created()
}, t => [(0, pg_core_1.index)().on(t.patientId), (0, pg_core_1.index)().on(t.date), (0, pg_core_1.index)().on(t.visitId)]);
exports.admissions = (0, pg_core_1.pgTable)('admissions', {
    ...base(),
    admissionId: (0, pg_core_1.text)().notNull().unique(),
    visitId: visitRef(),
    patientId: patientRef(),
    patientName: (0, pg_core_1.text)().notNull(),
    wardName: (0, pg_core_1.text)().notNull(),
    roomNo: (0, pg_core_1.text)().notNull(),
    bedNo: (0, pg_core_1.text)().notNull(),
    dailyRate: money().notNull().default(500),
    admittedByDoctor: (0, pg_core_1.text)().notNull(),
    status: (0, pg_core_1.text)().notNull().default('ADMITTED'),
    nursingNotes: list(),
    outcome: (0, pg_core_1.text)(),
    dischargeDiagnosis: (0, pg_core_1.text)(),
    dischargeDiagnosisCode: (0, pg_core_1.text)(),
    admissionDate: created(),
    dischargeDate: moment()
}, t => [
    (0, pg_core_1.index)().on(t.visitId), (0, pg_core_1.index)().on(t.patientId), (0, pg_core_1.index)().on(t.status),
    oneOf('admissions_status_known', t.status, ['ADMITTED', 'DISCHARGED']), oneOf('admissions_outcome_known', t.outcome, ['IMPROVED', 'REFERRED', 'DIED', 'ABSCONDED', 'LAMA'])
]);
exports.medicationOrders = (0, pg_core_1.pgTable)('medication_orders', {
    ...base(),
    orderNo: (0, pg_core_1.text)().notNull().unique(),
    admissionId: (0, pg_core_1.text)().notNull().references(() => exports.admissions.admissionId),
    patientId: patientRef(),
    patientName: (0, pg_core_1.text)().notNull(),
    medicineName: (0, pg_core_1.text)().notNull(),
    dose: (0, pg_core_1.text)().notNull(),
    doseAmount: (0, pg_core_1.doublePrecision)(),
    doseUnit: (0, pg_core_1.text)(),
    route: (0, pg_core_1.text)().notNull(),
    frequency: (0, pg_core_1.text)().notNull(),
    frequencyCode: (0, pg_core_1.text)().notNull(),
    times: list(),
    prn: (0, pg_core_1.boolean)().notNull().default(false),
    instructions: (0, pg_core_1.text)().notNull().default(''),
    startAt: moment().notNull(),
    endAt: moment(),
    status: (0, pg_core_1.text)().notNull().default('ACTIVE'),
    stoppedAt: moment(),
    stoppedBy: (0, pg_core_1.text)(),
    stopReason: (0, pg_core_1.text)(),
    orderedById: (0, pg_core_1.text)().notNull(),
    orderedBy: (0, pg_core_1.text)().notNull(),
    safetyAlerts: (0, pg_core_1.jsonb)().notNull().default([]),
    overrideReason: (0, pg_core_1.text)(),
    createdAt: created()
}, t => [(0, pg_core_1.index)().on(t.admissionId), (0, pg_core_1.index)().on(t.patientId), oneOf('medication_orders_status_known', t.status, ['ACTIVE', 'STOPPED'])]);
exports.doseRecords = (0, pg_core_1.pgTable)('dose_records', {
    ...base(),
    /** One record for each due time, so two nurses cannot both give the same dose. */
    doseKey: (0, pg_core_1.text)().notNull().unique(),
    orderNo: (0, pg_core_1.text)().notNull().references(() => exports.medicationOrders.orderNo),
    admissionId: (0, pg_core_1.text)().notNull().references(() => exports.admissions.admissionId),
    patientId: patientRef(),
    scheduledFor: moment().notNull(),
    status: (0, pg_core_1.text)().notNull(),
    recordedAt: moment().notNull(),
    recordedBy: (0, pg_core_1.text)().notNull(),
    recordedById: (0, pg_core_1.text)().notNull(),
    reason: (0, pg_core_1.text)(),
    corrections: (0, pg_core_1.jsonb)().notNull().default([])
}, t => [(0, pg_core_1.index)().on(t.orderNo), (0, pg_core_1.index)().on(t.admissionId), (0, pg_core_1.index)().on(t.patientId), oneOf('dose_records_status_known', t.status, ['GIVEN', 'MISSED', 'REFUSED'])]);
exports.smsMessages = (0, pg_core_1.pgTable)('sms_messages', {
    ...base(),
    to: (0, pg_core_1.text)().notNull(),
    text: (0, pg_core_1.text)().notNull(),
    purpose: (0, pg_core_1.text)().notNull(),
    patientId: (0, pg_core_1.text)().references(() => exports.patients.patientId),
    appointmentId: (0, pg_core_1.text)().references(() => exports.appointments.appointmentId),
    provider: (0, pg_core_1.text)().notNull(),
    status: (0, pg_core_1.text)().notNull(),
    error: (0, pg_core_1.text)(),
    createdAt: created()
}, t => [(0, pg_core_1.index)().on(t.patientId), (0, pg_core_1.index)().on(t.appointmentId), oneOf('sms_messages_status_known', t.status, ['SENT', 'TEST', 'FAILED'])]);
exports.notifications = (0, pg_core_1.pgTable)('notifications', {
    ...base(),
    targetRole: (0, pg_core_1.text)(),
    targetUserId: (0, pg_core_1.text)(),
    title: (0, pg_core_1.text)().notNull(),
    message: (0, pg_core_1.text)().notNull(),
    type: (0, pg_core_1.text)().notNull().default('info'),
    read: (0, pg_core_1.boolean)().notNull().default(false),
    createdAt: created()
});
/** No links to other tables: the log must keep its lines whatever happens to the records. */
exports.auditLogs = (0, pg_core_1.pgTable)('audit_logs', {
    ...base(),
    userId: (0, pg_core_1.text)().notNull(),
    userName: (0, pg_core_1.text)().notNull(),
    userRole: (0, pg_core_1.text)().notNull(),
    action: (0, pg_core_1.text)().notNull(),
    details: (0, pg_core_1.text)().notNull(),
    patientId: (0, pg_core_1.text)(),
    ipAddress: (0, pg_core_1.text)().notNull().default('127.0.0.1'),
    createdAt: created()
}, t => [(0, pg_core_1.index)().on(t.createdAt)]);
exports.payrollRecords = (0, pg_core_1.pgTable)('payroll_records', {
    ...base(),
    payrollId: (0, pg_core_1.text)().notNull().unique(),
    employeeId: (0, pg_core_1.text)().notNull(),
    employeeName: (0, pg_core_1.text)().notNull(),
    employeeEmail: (0, pg_core_1.text)().notNull(),
    role: (0, pg_core_1.text)().notNull(),
    department: (0, pg_core_1.text)().notNull(),
    month: (0, pg_core_1.text)().notNull(),
    baseSalary: money().notNull(),
    allowances: money().notNull().default(0),
    bonus: money().notNull().default(0),
    deductions: money().notNull().default(0),
    netSalary: money().notNull(),
    paymentMethod: (0, pg_core_1.text)().notNull().default('Bank Transfer (CBE)'),
    paymentStatus: (0, pg_core_1.text)().notNull().default('PAID'),
    paymentDate: created(),
    transactionReference: (0, pg_core_1.text)().notNull().default(''),
    disbursedBy: (0, pg_core_1.text)().notNull(),
    notes: (0, pg_core_1.text)(),
    createdAt: created()
}, t => [(0, pg_core_1.index)().on(t.employeeId), oneOf('payroll_payment_known', t.paymentStatus, ['PAID', 'PENDING', 'PROCESSING'])]);
// ---------------------------------------------------------------------------------------------
// The lists inside a record, such as the lines of a bill. Each is saved in one JSON column, because
// a list is always read and written together with its record. These shapes check it before saving:
// they fill in defaults, turn "12" into 12 and drop fields that are not known.
// ---------------------------------------------------------------------------------------------
const empty = (v) => (v === null || v === '' ? undefined : v);
const str = zod_1.z.preprocess(v => v ?? undefined, zod_1.z.coerce.string().optional());
const need = zod_1.z.preprocess(v => v ?? undefined, zod_1.z.union([zod_1.z.string(), zod_1.z.number()]).transform(String));
const num = zod_1.z.preprocess(empty, zod_1.z.coerce.number().optional());
const needNum = zod_1.z.preprocess(empty, zod_1.z.coerce.number());
const flag = zod_1.z.preprocess(v => v ?? false, zod_1.z.coerce.boolean());
const when = zod_1.z.preprocess(empty, zod_1.z.coerce.date().optional());
const or = (fallback) => zod_1.z.preprocess(v => v ?? fallback, zod_1.z.coerce.string());
const many = (shape) => zod_1.z.preprocess(v => v ?? [], zod_1.z.array(shape));
const safetyAlerts = many(zod_1.z.object({ severity: str, type: str, medicines: many(zod_1.z.string()), message: str }));
exports.SHAPES = {
    consultations: {
        diagnoses: many(zod_1.z.object({ code: str, name: need, type: or('primary').pipe(zod_1.z.enum(['primary', 'secondary'])), certainty: or('confirmed').pipe(zod_1.z.enum(['confirmed', 'suspected'])) })),
        treatments: many(zod_1.z.object({ treatmentId: need, name: need, details: str, status: or('PENDING').pipe(zod_1.z.enum(['PENDING', 'DONE'])), doneBy: str, doneAt: when })),
        planFlags: zod_1.z.preprocess(v => v ?? {}, zod_1.z.object({ requestLab: flag, requestRadiology: flag, prescribeMedicine: flag, scheduleFollowUp: flag, discharge: flag }))
    },
    laboratory_orders: {
        tests: many(zod_1.z.object({
            testName: need, price: needNum, status: or('PENDING'), resultValue: str, referenceRange: str, unit: str, flag: str,
            analytes: many(zod_1.z.object({ name: str, value: str, unit: str, range: str, flag: str }))
        }))
    },
    prescriptions: {
        items: many(zod_1.z.object({
            medicineName: need, dose: need, frequency: need, durationDays: needNum, quantity: needNum, unitPrice: zod_1.z.preprocess(v => v ?? 0, zod_1.z.coerce.number()), instructions: or(''),
            dispensed: flag, form: str, route: str, doseAmount: num, doseUnit: str, frequencyCode: str, prn: flag, fulfilment: or('HOSPITAL').pipe(zod_1.z.enum(['HOSPITAL', 'EXTERNAL']))
        })),
        safetyAlerts
    },
    medicines: { batches: many(zod_1.z.object({ batchNo: need, expiryDate: need, quantity: needNum })) },
    invoices: { items: many(zod_1.z.object({ description: need, category: need, quantity: zod_1.z.preprocess(v => v ?? 1, zod_1.z.coerce.number()), unitPrice: needNum, totalPrice: needNum })) },
    medication_orders: { safetyAlerts },
    dose_records: { corrections: many(zod_1.z.object({ status: str, reason: str, recordedBy: str, recordedAt: when, correctedBy: str, correctedAt: when })) }
};
