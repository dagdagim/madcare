export interface IUser {
  _id?: string;
  id: string;
  name: string;
  email: string;
  role: 'super_admin' | 'admin' | 'receptionist' | 'nurse' | 'doctor' | 'lab_tech' | 'radiologist' | 'pharmacist' | 'cashier' | 'accountant' | 'patient';
  department?: string;
  phone?: string;
  avatarUrl?: string;
  /** Someone else knows the password, so the person chooses a new one first. */
  mustChangePassword?: boolean;
  closedAt?: string;
}
export type User = IUser;
export type Role = IUser['role'];

export interface IPatient {
  _id: string;
  patientId: string;
  fullName: string;
  dob: string;
  age: number;
  gender: 'Male' | 'Female' | 'Other';
  phone: string;
  email?: string;
  address?: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
  nationalId?: string;
  bloodGroup?: string;
  bloodGroupConfirmedAt?: string | null;
  bloodGroupConfirmedBy?: string | null;
  heightCm?: number | null;
  allergies: string[];
  chronicConditions: string[];
  longTermMedicines?: string[];
  previousSurgeries?: string[];
  familyHistory?: string[];
  insuranceProvider?: string;
  insurancePolicyNumber?: string;
  insuranceCoveragePercent?: number;
  registrationDate: string;
}
export type Patient = IPatient;

export interface IVisit {
  _id: string;
  visitId: string;
  patientId: string;
  patientName: string;
  visitType: 'Outpatient' | 'Emergency' | 'Inpatient' | 'Appointment' | 'Referral';
  department: string;
  reasonForVisit: string;
  queueToken: string;
  status: string;
  attendingDoctorId?: string;
  attendingDoctorName?: string;
  triageLevel?: string;
  calledTo?: string;
  calledAt?: string;
  skippedAt?: string | null;
  registrationDate: string;
  dischargeDate?: string;
}
export type Visit = IVisit;

export interface IVitalSigns {
  _id: string;
  visitId: string;
  patientId: string;
  temperature: number;
  weight?: number;
  height?: number;
  bpSystolic: number;
  bpDiastolic: number;
  pulse: number;
  spO2: number;
  respRate?: number;
  painScore: number;
  glucose?: number;
  bloodGroup?: string;
  bmi?: number;
  triageLevel?: string;
  notes?: string;
  recordedBy: string;
  createdAt: string;
}
export type VitalSigns = IVitalSigns;

export interface IDiagnosis {
  code?: string;
  name: string;
  type: 'primary' | 'secondary';
  certainty: 'confirmed' | 'suspected';
}

export interface ITreatment {
  treatmentId?: string;
  name: string;
  details?: string;
  status?: 'PENDING' | 'DONE';
  doneBy?: string;
  doneAt?: string;
}

export interface IConsultation {
  _id: string;
  visitId: string;
  patientId: string;
  doctorId: string;
  doctorName: string;
  chiefComplaint: string;
  historyOfPresentIllness: string;
  physicalExam: string;
  primaryDiagnosis: string;
  secondaryDiagnoses: string[];
  planFlags: {
    requestLab: boolean;
    requestRadiology: boolean;
    prescribeMedicine: boolean;
    scheduleFollowUp: boolean;
    discharge: boolean;
  };
  diagnoses?: IDiagnosis[];
  assessment?: string;
  treatments?: ITreatment[];
  advice?: string;
  returnPrecautions?: string;
  referral?: string;
  status?: 'DRAFT' | 'SIGNED';
  signedAt?: string;
  followUpDate?: string;
  notes?: string;
  createdAt: string;
}
export type Consultation = IConsultation;

export interface IAnalyte { name: string; value: string; unit: string; range: string; flag: string }
export interface IAnalyteReference { name: string; unit: string; range: string; rangeMale?: string; criticalBelow?: number; criticalAbove?: number; choices?: string[]; normal?: string[]; abnormal?: string; words?: boolean; suggestions?: string[]; when?: { name: string; is: string }; required?: boolean }

export interface ILabTestItem {
  testName: string;
  price: number;
  status: 'PENDING' | 'COMPLETED';
  resultValue?: string;
  referenceRange?: string;
  unit?: string;
  flag?: string;
  analytes?: IAnalyte[];
}
export type LabTestItem = ILabTestItem;

export interface ILaboratoryOrder {
  _id: string;
  orderId: string;
  visitId: string;
  patientId: string;
  patientName: string;
  doctorId: string;
  doctorName: string;
  sampleType?: string;
  suspectedDisease?: string;
  tests: ILabTestItem[];
  priority: 'Normal' | 'Urgent' | 'STAT';
  paymentStatus: 'UNPAID' | 'PAID' | 'EXEMPT';
  totalPrice: number;
  orderStatus: 'ORDERED' | 'IN_PROGRESS' | 'COMPLETED';
  labTechnicianName?: string;
  critical?: string[];
  acknowledgedBy?: string;
  acknowledgedAt?: string;
  comments?: string;
  createdAt: string;
  completedAt?: string;
}
export type LaboratoryOrder = ILaboratoryOrder;

export interface IRadiologyOrder {
  _id: string;
  orderId: string;
  visitId: string;
  patientId: string;
  patientName: string;
  doctorId: string;
  doctorName: string;
  modality: 'X-Ray' | 'Ultrasound' | 'CT Scan' | 'MRI' | 'ECG';
  bodyPart: string;
  indication?: string;
  price: number;
  paymentStatus: 'UNPAID' | 'PAID' | 'EXEMPT';
  orderStatus: 'ORDERED' | 'IN_PROGRESS' | 'COMPLETED';
  findings?: string;
  impression?: string;
  radiologistName?: string;
  imageUrl?: string;
  createdAt: string;
  completedAt?: string;
}
export type RadiologyOrder = IRadiologyOrder;

export interface IPrescriptionItem {
  medicineName: string;
  dose: string;
  frequency: string;
  durationDays: number;
  quantity: number;
  unitPrice: number;
  instructions: string;
  dispensed?: boolean;
  form?: string;
  route?: string;
  doseAmount?: number;
  doseUnit?: string;
  frequencyCode?: string;
  prn?: boolean;
  fulfilment?: 'HOSPITAL' | 'EXTERNAL';
  inStock?: number;
}
export type PrescriptionItem = IPrescriptionItem;

export interface ISafetyAlert {
  severity: 'high' | 'caution';
  type: string;
  medicines: string[];
  message: string;
}

export interface IPrescription {
  _id: string;
  prescriptionId: string;
  visitId: string;
  patientId: string;
  patientName: string;
  doctorId: string;
  doctorName: string;
  items: IPrescriptionItem[];
  status: 'PENDING' | 'DISPENSED' | 'CANCELLED';
  paymentStatus: 'UNPAID' | 'PAID' | 'EXEMPT';
  diagnosis?: string;
  notesToPharmacist?: string;
  safetyAlerts?: ISafetyAlert[];
  overrideReason?: string;
  cancelReason?: string;
  totalPrice: number;
  pharmacistName?: string;
  createdAt: string;
  dispensedAt?: string;
}
export type Prescription = IPrescription;

export interface IMedicine {
  _id: string;
  name: string;
  category: string;
  dosageForm: string;
  strength: string;
  stockQuantity: number;
  minStockLevel: number;
  purchasePrice: number;
  sellingPrice: number;
  location: string;
  supplier: string;
  batches: Array<{
    batchNo: string;
    expiryDate: string;
    quantity: number;
  }>;
  createdAt?: string;
}
export type Medicine = IMedicine;

export interface IInvoiceItem {
  description: string;
  category: 'Registration' | 'Consultation' | 'Laboratory' | 'Radiology' | 'Pharmacy' | 'Admission' | 'Other';
  quantity: number;
  unitPrice: number;
  totalPrice: number;
}
export type InvoiceItem = IInvoiceItem;

export interface IInvoice {
  _id: string;
  invoiceId: string;
  receiptId?: string;
  visitId?: string;
  orderId?: string;
  patientId: string;
  patientName: string;
  items: IInvoiceItem[];
  subtotal: number;
  insuranceCoveragePercent: number;
  insuranceAmount: number;
  patientAmount: number;
  paidAmount: number;
  paymentStatus: 'UNPAID' | 'PARTIAL' | 'PAID' | 'CANCELLED';
  paymentMethod?: string;
  cashierName?: string;
  createdAt: string;
  paidAt?: string;
}
export type Invoice = IInvoice;

export interface IChapaPayment {
  txRef: string;
  invoiceId: string;
  amount: number;
  checkoutUrl?: string;
  status: 'PENDING' | 'PAID' | 'CANCELLED' | 'REVIEW' | 'REFUNDED';
  note?: string;
  reference?: string;
  paidAt?: string;
  patientName?: string;
}
export interface IChapa { ready: boolean; test: boolean; problem?: string; waiting: { invoiceId: string; amount: number }[]; review: IChapaPayment[] }
export interface IChapaResult { payment: IChapaPayment; invoice: IInvoice; lastTryFailed: boolean }

export interface IAppointment {
  _id: string;
  appointmentId: string;
  visitId?: string;
  patientId: string;
  patientName: string;
  doctorId: string;
  doctorName: string;
  department: string;
  date: string;
  timeSlot: string;
  reason: string;
  status: string;
  /** Booked online and confirmed with a code. */
  returning?: boolean;
  /** No fee was asked, because the card is paid until this day. */
  cardUntil?: string;
  /** This older file may be the same person. Reception decides. */
  possiblePatientId?: string;
  createdAt: string;
}
/** The last paid card fee and the last day it covers. */
export interface ICard { paidOn: string; until: string }
export interface IFoundFile { patientId: string; fullName: string; phone: string; cardUntil?: string }
export type Appointment = IAppointment;
/** What the desk gets back when it also asked for the registration fee. */
export interface IBookedWithFee extends IAppointment { invoice?: IInvoice; payment?: IChapaPayment | null; problem?: string; test?: boolean }
/** An online booking before its fee is paid. The appointment number comes with the payment. */
export interface IPublicBooking { txRef: string; checkoutUrl: string; amount: number; status: IChapaPayment['status']; test: boolean; minutesToPay: number }
/** A returning patient with a valid card is booked at once. */
export interface IBookedFree { status: 'BOOKED'; appointmentId: string; date: string; timeSlot: string; texted: boolean; cardUntil: string }
export interface IPublicPayment { status: IChapaPayment['status']; failed?: boolean; amount?: number; appointmentId?: string; date?: string; timeSlot?: string; texted?: boolean; cardUntil?: string }
export interface IBookingState { open: boolean; test: boolean; fee: number; minutesToPay: number; codes?: boolean; cardMonths?: number }

export interface IAdmission {
  _id: string;
  admissionId: string;
  visitId: string;
  patientId: string;
  patientName: string;
  wardName: string;
  roomNo: string;
  bedNo: string;
  dailyRate: number;
  admittedByDoctor: string;
  status: 'ADMITTED' | 'DISCHARGED';
  nursingNotes?: string[];
  admissionDate: string;
  dischargeDate?: string;
  outcome?: Outcome;
  dischargeDiagnosis?: string;
}
export type Admission = IAdmission;

export interface INotification {
  _id: string;
  title: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'danger';
  read: boolean;
  createdAt: string;
}
export type Notification = INotification;

export interface IAuditLog {
  _id: string;
  userId: string;
  userName: string;
  userRole: string;
  action: string;
  details: string;
  patientId?: string;
  ipAddress?: string;
  createdAt: string;
}
export type AuditLog = IAuditLog;

export interface IAdminStats {
  totalPatientsToday: number;
  todayRevenue: number;
  pendingPaymentsCount: number;
  doctorsCount: number;
  labTestsToday: number;
  appointmentsToday: number;
  lowStockMedicinesCount: number;
  visitTrends: Array<{ day: string; visits: number }>;
  departmentDistribution: Array<{ name: string; value: number }>;
  databaseConnected?: boolean;
}
export type AdminStats = IAdminStats;

export interface IPayrollRecord {
  _id: string;
  payrollId: string;
  employeeId: string;
  employeeName: string;
  employeeEmail: string;
  role: string;
  department: string;
  month: string;
  baseSalary: number;
  allowances: number;
  bonus: number;
  deductions: number;
  netSalary: number;
  paymentMethod: string;
  paymentStatus: 'PAID' | 'PENDING' | 'PROCESSING';
  paymentDate: string;
  transactionReference: string;
  disbursedBy: string;
  notes?: string;
  createdAt: string;
}
export type PayrollRecord = IPayrollRecord;

export interface IPayrollSummary {
  currentMonth: string;
  totalBudget: number;
  totalPaid: number;
  totalPending: number;
  employeesPaidCount: number;
  totalRecordsCount: number;
}
export type PayrollSummary = IPayrollSummary;


export interface IPatientChart {
  patient: IPatient;
  visits: IVisit[];
  vitals: IVitalSigns[];
  notes: IConsultation[];
  labOrders: ILaboratoryOrder[];
  radiologyOrders: IRadiologyOrder[];
  prescriptions: IPrescription[];
  appointments: IAppointment[];
}
export type PatientChart = IPatientChart;

export interface IPendingTreatment {
  visitId: string;
  patientId: string;
  patientName?: string;
  queueToken?: string;
  doctorName: string;
  diagnosis: string;
  allergies: string[];
  treatments: ITreatment[];
}
export type PendingTreatment = IPendingTreatment;
export type SafetyAlert = ISafetyAlert;

export type Outcome = 'IMPROVED' | 'REFERRED' | 'DIED' | 'ABSCONDED' | 'LAMA';
export type DoseStatus = 'GIVEN' | 'MISSED' | 'REFUSED';

export interface IDoseRecord {
  status: DoseStatus;
  reason?: string;
  recordedBy: string;
  recordedAt: string;
  corrections?: Array<{ status: DoseStatus; reason?: string; recordedBy: string; recordedAt: string; correctedBy: string; correctedAt: string }>;
}
export interface IDose { orderNo: string; scheduledFor: string; state: DoseStatus | 'DUE' | 'LATE' | 'UPCOMING'; record?: IDoseRecord }
export interface IDueDose extends IDose {
  admissionId: string; patientName: string; wardName: string; roomNo: string; bedNo: string; medicineName: string; dose: string; route: string; instructions?: string; allergies: string[];
}
export interface IWardMedicineDraft {
  medicineName: string; dose: string; doseAmount: number; doseUnit: string; route: string; frequency: string; frequencyCode: string; prn: boolean;
  instructions: string; durationDays?: number; times?: string[]; overrideReason?: string;
}
export interface IWardMedicine extends IWardMedicineDraft {
  orderNo: string; admissionId: string; times: string[]; startAt: string; endAt?: string; status: 'ACTIVE' | 'STOPPED'; orderedBy: string;
  stoppedAt?: string; stoppedBy?: string; stopReason?: string; safetyAlerts?: ISafetyAlert[]; doses: IDose[]; lastGivenAt?: string;
}
export interface IRoomCall { token: string; room: string; calledAt: string }
export interface IPatientDetails { gender?: string; bloodGroup?: string; heightCm?: number; allergies?: string[]; chronicConditions?: string[]; longTermMedicines?: string[] }
export interface IDisplay { calls: IRoomCall[]; now: string; onScreen: number; waiting: { triage: number; doctor: number; pharmacy: number } }
export interface IPatientNumber { ready: boolean; test: boolean; phoneOk: boolean; text: string; waiting?: IWaiting | null; last: { status: string; at: string } | null }
/** The number the waiting-room screen shows for the visit that is open now. */
export interface IWaiting { token: string; department: string; doctor?: string; since: string }
export interface IReminders {
  provider: string; test: boolean; known: boolean; missing: string[]; ready: boolean; date: string; sendsFrom: number; sendsUntil: number; example: string;
  appointments: Array<{ appointmentId: string; patientName: string; timeSlot: string; phone: string; phoneOk: boolean; status: string | null; error?: string }>;
}
export type Cells = Record<string, number>;
export interface IDiagnosisCount { code: string; name: string; cells: Cells; suspected: number; total: number }
export interface IMinistryReport {
  from: string; to: string; days: number; ageGroups: string[]; generatedAt: string; complete: boolean;
  visits: { new: Cells; repeat: Cells; total: number; emergency: number; unsigned: number };
  outpatientDiagnoses: IDiagnosisCount[]; inpatientDiagnoses: IDiagnosisCount[]; causesOfDeath: IDiagnosisCount[];
  inpatients: {
    admitted: number; admittedCells: Cells; discharged: number; outcomes: Cells; deaths: number; deathCells: Cells; stillIn: number;
    beds: number; bedDays: number; averageStay: number | null; occupancy: number | null; turnover: number;
  };
  laboratory: Array<{ name: string; done: number; abnormal: number }>;
  imaging: Array<{ name: string; done: number }>;
}
