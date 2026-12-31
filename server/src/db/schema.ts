import { sql } from 'drizzle-orm';
import { AnyPgColumn, bigint, boolean, check, doublePrecision, index, jsonb, numeric, pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { z } from 'zod';

// Column names are written in snake_case by Drizzle (see `casing` in client.ts and drizzle.config.ts).
// After a change here, run `npm run db:generate` and commit the new file in /drizzle.

/** `_id` keeps the ids that records had in MongoDB, because other records and sign-ins point at them. */
const base = () => ({
  _id: text('id').primaryKey().default(sql`gen_random_uuid()::text`),
  /** The order in which records were added. */
  seq: bigint({ mode: 'number' }).generatedAlwaysAsIdentity()
});
const money = () => numeric({ precision: 14, scale: 2, mode: 'number' });
const count = () => numeric({ precision: 14, scale: 2, mode: 'number' });
const moment = () => timestamp({ withTimezone: true, precision: 3, mode: 'date' });
const created = () => moment().notNull().defaultNow();
const list = () => text().array().notNull().default(sql`'{}'::text[]`);
const oneOf = (name: string, column: AnyPgColumn, values: string[]) => check(name, sql`${column} in (${sql.raw(values.map(v => `'${v}'`).join(', '))})`);

const patientRef = () => text().notNull().references(() => patients.patientId);
const visitRef = () => text().notNull().references(() => visits.visitId);

export const users = pgTable('users', {
  ...base(),
  name: text().notNull(),
  email: text().notNull().unique(),
  passwordHash: text().notNull(),
  role: text().notNull(),
  department: text(),
  phone: text(),
  avatarUrl: text(),
  /** The account has a password that someone else knows, so nothing opens until its owner chooses a new one. */
  mustChangePassword: boolean().notNull().default(false),
  /** Goes up when the password changes or the account is closed. Sign-ins that carry an older number stop working. */
  signInVersion: bigint({ mode: 'number' }).notNull().default(0),
  closedAt: moment(),
  createdAt: created()
}, t => [oneOf('users_role_known', t.role, ['super_admin', 'admin', 'receptionist', 'nurse', 'doctor', 'lab_tech', 'radiologist', 'pharmacist', 'cashier', 'accountant', 'patient'])]);

export const patients = pgTable('patients', {
  ...base(),
  patientId: text().notNull().unique(),
  fullName: text().notNull(),
  dob: text().notNull(),
  age: doublePrecision().notNull(),
  gender: text().notNull(),
  phone: text().notNull(),
  email: text(),
  address: text(),
  emergencyContactName: text().notNull().default('N/A'),
  emergencyContactPhone: text().notNull().default('N/A'),
  nationalId: text(),
  /** This file was opened twice for one person. Its number is never given to anyone else and leads to the file named here. */
  mergedInto: text(),
  bloodGroup: text().notNull().default('Unknown'),
  /** Set when our own lab tested the group. After that only a doctor or the lab can change it. */
  bloodGroupConfirmedAt: moment(),
  bloodGroupConfirmedBy: text(),
  heightCm: doublePrecision(),
  allergies: list(),
  chronicConditions: list(),
  longTermMedicines: list(),
  previousSurgeries: list(),
  familyHistory: list(),
  insuranceProvider: text(),
  insurancePolicyNumber: text(),
  insuranceCoveragePercent: doublePrecision().notNull().default(0),
  registrationDate: created()
}, t => [index().on(t.phone), index().on(t.email), oneOf('patients_gender_known', t.gender, ['Male', 'Female', 'Other'])]);

export const visits = pgTable('visits', {
  ...base(),
  visitId: text().notNull().unique(),
  patientId: patientRef(),
  patientName: text().notNull(),
  visitType: text().notNull().default('Outpatient'),
  department: text().notNull(),
  reasonForVisit: text().notNull(),
  queueToken: text().notNull(),
  status: text().notNull().default('WAITING_TRIAGE'),
  attendingDoctorId: text(),
  attendingDoctorName: text(),
  triageLevel: text(),
  calledTo: text(),
  calledAt: moment(),
  /** The patient did not come when called. They stay in the queue, behind the people who were already waiting. */
  skippedAt: moment(),
  registrationDate: created(),
  dischargeDate: moment()
}, t => [
  index().on(t.patientId), index().on(t.status), index().on(t.registrationDate),
  oneOf('visits_type_known', t.visitType, ['Outpatient', 'Emergency', 'Inpatient', 'Appointment', 'Referral']),
  oneOf('visits_triage_known', t.triageLevel, ['Emergency', 'Very urgent', 'Urgent', 'Routine'])
]);

export const vitalSigns = pgTable('vital_signs', {
  ...base(),
  visitId: visitRef(),
  patientId: patientRef(),
  temperature: doublePrecision().notNull(),
  weight: doublePrecision(),
  height: doublePrecision(),
  bpSystolic: doublePrecision().notNull(),
  bpDiastolic: doublePrecision().notNull(),
  pulse: doublePrecision().notNull(),
  spO2: doublePrecision('sp_o2').notNull(),
  respRate: doublePrecision(),
  painScore: doublePrecision().notNull().default(0),
  glucose: doublePrecision(),
  bloodGroup: text(),
  bmi: doublePrecision(),
  notes: text(),
  recordedBy: text().notNull(),
  createdAt: created()
}, t => [index().on(t.visitId), index().on(t.patientId)]);

export const consultations = pgTable('consultations', {
  ...base(),
  visitId: visitRef(),
  patientId: patientRef(),
  doctorId: text().notNull(),
  doctorName: text().notNull(),
  chiefComplaint: text().notNull().default(''),
  historyOfPresentIllness: text().notNull().default(''),
  physicalExam: text().notNull().default(''),
  primaryDiagnosis: text().notNull().default(''),
  secondaryDiagnoses: list(),
  diagnoses: jsonb().notNull().default([]),
  assessment: text(),
  treatments: jsonb().notNull().default([]),
  advice: text(),
  returnPrecautions: text(),
  referral: text(),
  status: text().notNull().default('DRAFT'),
  signedAt: moment(),
  planFlags: jsonb().notNull().default({}),
  followUpDate: text(),
  notes: text(),
  createdAt: created()
}, t => [index().on(t.visitId), index().on(t.patientId), oneOf('consultations_status_known', t.status, ['DRAFT', 'SIGNED'])]);

const PAYMENT = ['UNPAID', 'PAID', 'EXEMPT'];
const ORDER = ['ORDERED', 'IN_PROGRESS', 'COMPLETED'];

export const laboratoryOrders = pgTable('laboratory_orders', {
  ...base(),
  orderId: text().notNull().unique(),
  visitId: visitRef(),
  patientId: patientRef(),
  patientName: text().notNull(),
  doctorId: text().notNull(),
  doctorName: text().notNull(),
  sampleType: text().notNull().default('Blood'),
  suspectedDisease: text(),
  tests: jsonb().notNull().default([]),
  critical: list(),
  acknowledgedBy: text(),
  acknowledgedAt: moment(),
  priority: text().notNull().default('Normal'),
  paymentStatus: text().notNull().default('UNPAID'),
  totalPrice: money().notNull(),
  orderStatus: text().notNull().default('ORDERED'),
  labTechnicianName: text(),
  comments: text(),
  createdAt: created(),
  completedAt: moment()
}, t => [
  index().on(t.visitId), index().on(t.patientId), index().on(t.orderStatus),
  oneOf('laboratory_priority_known', t.priority, ['Normal', 'Urgent', 'STAT']), oneOf('laboratory_payment_known', t.paymentStatus, PAYMENT), oneOf('laboratory_status_known', t.orderStatus, ORDER)
]);

export const radiologyOrders = pgTable('radiology_orders', {
  ...base(),
  orderId: text().notNull().unique(),
  visitId: visitRef(),
  patientId: patientRef(),
  patientName: text().notNull(),
  doctorId: text().notNull(),
  doctorName: text().notNull(),
  modality: text().notNull(),
  bodyPart: text().notNull(),
  indication: text(),
  price: money().notNull(),
  paymentStatus: text().notNull().default('UNPAID'),
  orderStatus: text().notNull().default('ORDERED'),
  findings: text(),
  impression: text(),
  radiologistName: text(),
  imageUrl: text(),
  createdAt: created(),
  completedAt: moment()
}, t => [
  index().on(t.visitId), index().on(t.patientId),
  oneOf('radiology_modality_known', t.modality, ['X-Ray', 'Ultrasound', 'CT Scan', 'MRI', 'ECG']), oneOf('radiology_payment_known', t.paymentStatus, PAYMENT), oneOf('radiology_status_known', t.orderStatus, ORDER)
]);

export const prescriptions = pgTable('prescriptions', {
  ...base(),
  prescriptionId: text().notNull().unique(),
  visitId: visitRef(),
  patientId: patientRef(),
  patientName: text().notNull(),
  doctorId: text().notNull(),
  doctorName: text().notNull(),
  items: jsonb().notNull().default([]),
  diagnosis: text(),
  notesToPharmacist: text(),
  safetyAlerts: jsonb().notNull().default([]),
  overrideReason: text(),
  cancelReason: text(),
  status: text().notNull().default('PENDING'),
  paymentStatus: text().notNull().default('UNPAID'),
  totalPrice: money().notNull(),
  pharmacistName: text(),
  createdAt: created(),
  dispensedAt: moment()
}, t => [
  index().on(t.visitId), index().on(t.patientId), index().on(t.status),
  oneOf('prescriptions_status_known', t.status, ['PENDING', 'DISPENSED', 'CANCELLED']), oneOf('prescriptions_payment_known', t.paymentStatus, PAYMENT)
]);

export const medicines = pgTable('medicines', {
  ...base(),
  name: text().notNull().unique(),
  category: text().notNull(),
  dosageForm: text().notNull(),
  strength: text().notNull(),
  stockQuantity: count().notNull().default(0),
  minStockLevel: count().notNull().default(20),
  purchasePrice: money().notNull(),
  sellingPrice: money().notNull(),
  location: text().notNull().default('Main Pharmacy'),
  supplier: text().notNull().default('Standard Pharma'),
  batches: jsonb().notNull().default([]),
  createdAt: created()
}, t => [check('medicines_stock_not_negative', sql`${t.stockQuantity} >= 0`)]);

export const invoices = pgTable('invoices', {
  ...base(),
  invoiceId: text().notNull().unique(),
  receiptId: text(),
  /** Not a link: a card fee can be billed before there is a visit. */
  visitId: text(),
  /** The lab, radiology or prescription order that this bill pays for. */
  orderId: text(),
  patientId: patientRef(),
  patientName: text().notNull(),
  items: jsonb().notNull().default([]),
  subtotal: money().notNull(),
  insuranceCoveragePercent: doublePrecision().notNull().default(0),
  insuranceAmount: money().notNull().default(0),
  patientAmount: money().notNull(),
  paidAmount: money().notNull().default(0),
  paymentStatus: text().notNull().default('UNPAID'),
  paymentMethod: text(),
  cashierName: text(),
  createdAt: created(),
  paidAt: moment()
}, t => [
  index().on(t.visitId), index().on(t.orderId), index().on(t.patientId), index().on(t.paymentStatus), index().on(t.paidAt),
  oneOf('invoices_payment_known', t.paymentStatus, ['UNPAID', 'PARTIAL', 'PAID', 'CANCELLED'])
]);

/** Payments made on Chapa's page. A row is kept for every link, so money can always be traced to a bill. */
export const chapaPayments = pgTable('chapa_payments', {
  ...base(),
  txRef: text().notNull().unique(),
  invoiceId: text().notNull().references(() => invoices.invoiceId),
  amount: money().notNull(),
  checkoutUrl: text(),
  /** REVIEW: Chapa has the money but the bill could not take it, so a person must give it back. */
  status: text().notNull().default('PENDING'),
  note: text(),
  /** Chapa's own number for the payment. */
  reference: text(),
  startedBy: text().notNull(),
  refundedBy: text(),
  createdAt: created(),
  checkedAt: moment(),
  paidAt: moment()
}, t => [
  index().on(t.invoiceId), index().on(t.status),
  // Two open links for one bill could be paid twice.
  uniqueIndex('chapa_payments_one_open').on(t.invoiceId).where(sql`${t.status} = 'PENDING'`),
  oneOf('chapa_payments_status_known', t.status, ['PENDING', 'PAID', 'CANCELLED', 'REVIEW', 'REFUNDED'])
]);

export const appointments = pgTable('appointments', {
  ...base(),
  appointmentId: text().notNull().unique(),
  /** The visit that waits for this appointment. Empty for a follow-up without a registration fee. */
  visitId: text().references(() => visits.visitId),
  patientId: patientRef(),
  patientName: text().notNull(),
  doctorId: text().notNull().default('doc-1'),
  doctorName: text().notNull().default('Attending Physician'),
  department: text().notNull(),
  date: text().notNull(),
  timeSlot: text().notNull(),
  reason: text().notNull(),
  status: text().notNull().default('Scheduled'),
  /** Booked online by someone who proved with a code that this is their file. */
  returning: boolean(),
  /** No fee was asked, because the card is paid until this day. */
  cardUntil: text(),
  /** Booked online without a code, and this older file may be the same person. Reception decides. */
  possiblePatientId: text().references(() => patients.patientId),
  reminderStatus: text(),
  reminderAt: moment(),
  reminderAttempts: doublePrecision(),
  createdAt: created()
}, t => [index().on(t.patientId), index().on(t.date), index().on(t.visitId)]);

export const admissions = pgTable('admissions', {
  ...base(),
  admissionId: text().notNull().unique(),
  visitId: visitRef(),
  patientId: patientRef(),
  patientName: text().notNull(),
  wardName: text().notNull(),
  roomNo: text().notNull(),
  bedNo: text().notNull(),
  dailyRate: money().notNull().default(500),
  admittedByDoctor: text().notNull(),
  status: text().notNull().default('ADMITTED'),
  nursingNotes: list(),
  outcome: text(),
  dischargeDiagnosis: text(),
  dischargeDiagnosisCode: text(),
  admissionDate: created(),
  dischargeDate: moment()
}, t => [
  index().on(t.visitId), index().on(t.patientId), index().on(t.status),
  oneOf('admissions_status_known', t.status, ['ADMITTED', 'DISCHARGED']), oneOf('admissions_outcome_known', t.outcome, ['IMPROVED', 'REFERRED', 'DIED', 'ABSCONDED', 'LAMA'])
]);

export const medicationOrders = pgTable('medication_orders', {
  ...base(),
  orderNo: text().notNull().unique(),
  admissionId: text().notNull().references(() => admissions.admissionId),
  patientId: patientRef(),
  patientName: text().notNull(),
  medicineName: text().notNull(),
  dose: text().notNull(),
  doseAmount: doublePrecision(),
  doseUnit: text(),
  route: text().notNull(),
  frequency: text().notNull(),
  frequencyCode: text().notNull(),
  times: list(),
  prn: boolean().notNull().default(false),
  instructions: text().notNull().default(''),
  startAt: moment().notNull(),
  endAt: moment(),
  status: text().notNull().default('ACTIVE'),
  stoppedAt: moment(),
  stoppedBy: text(),
  stopReason: text(),
  orderedById: text().notNull(),
  orderedBy: text().notNull(),
  safetyAlerts: jsonb().notNull().default([]),
  overrideReason: text(),
  createdAt: created()
}, t => [index().on(t.admissionId), index().on(t.patientId), oneOf('medication_orders_status_known', t.status, ['ACTIVE', 'STOPPED'])]);

export const doseRecords = pgTable('dose_records', {
  ...base(),
  /** One record for each due time, so two nurses cannot both give the same dose. */
  doseKey: text().notNull().unique(),
  orderNo: text().notNull().references(() => medicationOrders.orderNo),
  admissionId: text().notNull().references(() => admissions.admissionId),
  patientId: patientRef(),
  scheduledFor: moment().notNull(),
  status: text().notNull(),
  recordedAt: moment().notNull(),
  recordedBy: text().notNull(),
  recordedById: text().notNull(),
  reason: text(),
  corrections: jsonb().notNull().default([])
}, t => [index().on(t.orderNo), index().on(t.admissionId), index().on(t.patientId), oneOf('dose_records_status_known', t.status, ['GIVEN', 'MISSED', 'REFUSED'])]);

export const smsMessages = pgTable('sms_messages', {
  ...base(),
  to: text().notNull(),
  text: text().notNull(),
  purpose: text().notNull(),
  patientId: text().references(() => patients.patientId),
  appointmentId: text().references(() => appointments.appointmentId),
  provider: text().notNull(),
  status: text().notNull(),
  error: text(),
  createdAt: created()
}, t => [index().on(t.patientId), index().on(t.appointmentId), oneOf('sms_messages_status_known', t.status, ['SENT', 'TEST', 'FAILED'])]);

export const notifications = pgTable('notifications', {
  ...base(),
  targetRole: text(),
  targetUserId: text(),
  title: text().notNull(),
  message: text().notNull(),
  type: text().notNull().default('info'),
  read: boolean().notNull().default(false),
  createdAt: created()
});

/** No links to other tables: the log must keep its lines whatever happens to the records. */
export const auditLogs = pgTable('audit_logs', {
  ...base(),
  userId: text().notNull(),
  userName: text().notNull(),
  userRole: text().notNull(),
  action: text().notNull(),
  details: text().notNull(),
  patientId: text(),
  ipAddress: text().notNull().default('127.0.0.1'),
  createdAt: created()
}, t => [index().on(t.createdAt)]);

export const payrollRecords = pgTable('payroll_records', {
  ...base(),
  payrollId: text().notNull().unique(),
  employeeId: text().notNull(),
  employeeName: text().notNull(),
  employeeEmail: text().notNull(),
  role: text().notNull(),
  department: text().notNull(),
  month: text().notNull(),
  baseSalary: money().notNull(),
  allowances: money().notNull().default(0),
  bonus: money().notNull().default(0),
  deductions: money().notNull().default(0),
  netSalary: money().notNull(),
  paymentMethod: text().notNull().default('Bank Transfer (CBE)'),
  paymentStatus: text().notNull().default('PAID'),
  paymentDate: created(),
  transactionReference: text().notNull().default(''),
  disbursedBy: text().notNull(),
  notes: text(),
  createdAt: created()
}, t => [index().on(t.employeeId), oneOf('payroll_payment_known', t.paymentStatus, ['PAID', 'PENDING', 'PROCESSING'])]);

// ---------------------------------------------------------------------------------------------
// The lists inside a record, such as the lines of a bill. Each is saved in one JSON column, because
// a list is always read and written together with its record. These shapes check it before saving:
// they fill in defaults, turn "12" into 12 and drop fields that are not known.
// ---------------------------------------------------------------------------------------------
const empty = (v: unknown) => (v === null || v === '' ? undefined : v);
const str = z.preprocess(v => v ?? undefined, z.coerce.string().optional());
const need = z.preprocess(v => v ?? undefined, z.union([z.string(), z.number()]).transform(String));
const num = z.preprocess(empty, z.coerce.number().optional());
const needNum = z.preprocess(empty, z.coerce.number());
const flag = z.preprocess(v => v ?? false, z.coerce.boolean());
const when = z.preprocess(empty, z.coerce.date().optional());
const or = (fallback: string) => z.preprocess(v => v ?? fallback, z.coerce.string());
const many = <T extends z.ZodType>(shape: T) => z.preprocess(v => v ?? [], z.array(shape));

const safetyAlerts = many(z.object({ severity: str, type: str, medicines: many(z.string()), message: str }));

export const SHAPES: Record<string, Record<string, z.ZodType>> = {
  consultations: {
    diagnoses: many(z.object({ code: str, name: need, type: or('primary').pipe(z.enum(['primary', 'secondary'])), certainty: or('confirmed').pipe(z.enum(['confirmed', 'suspected'])) })),
    treatments: many(z.object({ treatmentId: need, name: need, details: str, status: or('PENDING').pipe(z.enum(['PENDING', 'DONE'])), doneBy: str, doneAt: when })),
    planFlags: z.preprocess(v => v ?? {}, z.object({ requestLab: flag, requestRadiology: flag, prescribeMedicine: flag, scheduleFollowUp: flag, discharge: flag }))
  },
  laboratory_orders: {
    tests: many(z.object({
      testName: need, price: needNum, status: or('PENDING'), resultValue: str, referenceRange: str, unit: str, flag: str,
      analytes: many(z.object({ name: str, value: str, unit: str, range: str, flag: str }))
    }))
  },
  prescriptions: {
    items: many(z.object({
      medicineName: need, dose: need, frequency: need, durationDays: needNum, quantity: needNum, unitPrice: z.preprocess(v => v ?? 0, z.coerce.number()), instructions: or(''),
      dispensed: flag, form: str, route: str, doseAmount: num, doseUnit: str, frequencyCode: str, prn: flag, fulfilment: or('HOSPITAL').pipe(z.enum(['HOSPITAL', 'EXTERNAL']))
    })),
    safetyAlerts
  },
  medicines: { batches: many(z.object({ batchNo: need, expiryDate: need, quantity: needNum })) },
  invoices: { items: many(z.object({ description: need, category: need, quantity: z.preprocess(v => v ?? 1, z.coerce.number()), unitPrice: needNum, totalPrice: needNum })) },
  medication_orders: { safetyAlerts },
  dose_records: { corrections: many(z.object({ status: str, reason: str, recordedBy: str, recordedAt: when, correctedBy: str, correctedAt: when })) }
};
