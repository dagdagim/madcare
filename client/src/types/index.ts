export interface IUser {
  _id?: string;
  id: string;
  name: string;
  email: string;
  role: 'super_admin' | 'admin' | 'receptionist' | 'nurse' | 'doctor' | 'lab_tech' | 'radiologist' | 'pharmacist' | 'cashier' | 'accountant' | 'patient';
  department?: string;
  phone?: string;
  avatarUrl?: string;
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
  allergies: string[];
  chronicConditions: string[];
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
  visitType: 'Outpatient' | 'Emergency' | 'Inpatient';
  department: string;
  reasonForVisit: string;
  queueToken: string;
  status: string;
  attendingDoctorId?: string;
  attendingDoctorName?: string;
  registrationDate: string;
  dischargeDate?: string;
}
export type Visit = IVisit;

export interface IVitalSigns {
  _id: string;
  visitId: string;
  patientId: string;
  temperature: number;
  weight: number;
  height: number;
  bpSystolic: number;
  bpDiastolic: number;
  pulse: number;
  spO2: number;
  respRate?: number;
  painScore: number;
  glucose?: number;
  bloodGroup?: string;
  bmi: number;
  notes?: string;
  recordedBy: string;
  createdAt: string;
}
export type VitalSigns = IVitalSigns;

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
  followUpDate?: string;
  notes?: string;
  createdAt: string;
}
export type Consultation = IConsultation;

export interface ILabTestItem {
  testName: string;
  price: number;
  status: 'PENDING' | 'COMPLETED';
  resultValue?: string;
  referenceRange?: string;
  unit?: string;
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
}
export type PrescriptionItem = IPrescriptionItem;

export interface IPrescription {
  _id: string;
  prescriptionId: string;
  visitId: string;
  patientId: string;
  patientName: string;
  doctorId: string;
  doctorName: string;
  items: IPrescriptionItem[];
  status: 'PENDING' | 'DISPENSED';
  paymentStatus: 'UNPAID' | 'PAID';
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
  patientId: string;
  patientName: string;
  items: IInvoiceItem[];
  subtotal: number;
  insuranceCoveragePercent: number;
  insuranceAmount: number;
  patientAmount: number;
  paidAmount: number;
  paymentStatus: 'UNPAID' | 'PARTIAL' | 'PAID';
  paymentMethod?: string;
  cashierName?: string;
  createdAt: string;
  paidAt?: string;
}
export type Invoice = IInvoice;

export interface IAppointment {
  _id: string;
  appointmentId: string;
  patientId: string;
  patientName: string;
  doctorId: string;
  doctorName: string;
  department: string;
  date: string;
  timeSlot: string;
  reason: string;
  status: string;
  createdAt: string;
}
export type Appointment = IAppointment;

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

