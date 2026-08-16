import mongoose, { Schema, Document } from 'mongoose';

// --------------------------------------------------------
// 1. USER MODEL
// --------------------------------------------------------
export interface IUser extends Document {
  name: string;
  email: string;
  passwordHash: string;
  role: 'super_admin' | 'admin' | 'receptionist' | 'nurse' | 'doctor' | 'lab_tech' | 'radiologist' | 'pharmacist' | 'cashier' | 'accountant' | 'patient';
  department?: string;
  phone?: string;
  avatarUrl?: string;
  createdAt: Date;
}

const UserSchema = new Schema<IUser>({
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

// --------------------------------------------------------
// 2. PATIENT MODEL
// --------------------------------------------------------
export interface IPatient extends Document {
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
  registrationDate: Date;
}

const PatientSchema = new Schema<IPatient>({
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

// --------------------------------------------------------
// 3. VISIT MODEL
// --------------------------------------------------------
export interface IVisit extends Document {
  visitId: string;
  patientId: string;
  patientName: string;
  visitType: 'Outpatient' | 'Emergency' | 'Inpatient' | 'Appointment';
  department: string;
  reasonForVisit: string;
  queueToken: string;
  status: string;
  attendingDoctorId?: string;
  attendingDoctorName?: string;
  registrationDate: Date;
  dischargeDate?: Date;
}

const VisitSchema = new Schema<IVisit>({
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

// --------------------------------------------------------
// 4. VITAL SIGNS MODEL
// --------------------------------------------------------
export interface IVitalSigns extends Document {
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
  createdAt: Date;
}

const VitalSignsSchema = new Schema<IVitalSigns>({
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

// --------------------------------------------------------
// 5. CONSULTATION MODEL
// --------------------------------------------------------
export interface IConsultation extends Document {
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
  createdAt: Date;
}

const ConsultationSchema = new Schema<IConsultation>({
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

// --------------------------------------------------------
// 6. LABORATORY ORDER MODEL
// --------------------------------------------------------
export interface ILabItem {
  testName: string;
  price: number;
  status: 'PENDING' | 'COMPLETED';
  resultValue?: string;
  referenceRange?: string;
  unit?: string;
}

export interface ILaboratoryOrder extends Document {
  orderId: string;
  visitId: string;
  patientId: string;
  patientName: string;
  doctorId: string;
  doctorName: string;
  sampleType?: string;
  suspectedDisease?: string;
  tests: ILabItem[];
  priority: 'Normal' | 'Urgent' | 'STAT';
  paymentStatus: 'UNPAID' | 'PAID' | 'EXEMPT';
  totalPrice: number;
  orderStatus: 'ORDERED' | 'IN_PROGRESS' | 'COMPLETED';
  labTechnicianName?: string;
  comments?: string;
  createdAt: Date;
  completedAt?: Date;
}

const LaboratoryOrderSchema = new Schema<ILaboratoryOrder>({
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

// --------------------------------------------------------
// 7. RADIOLOGY ORDER MODEL
// --------------------------------------------------------
export interface IRadiologyOrder extends Document {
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
  createdAt: Date;
  completedAt?: Date;
}

const RadiologyOrderSchema = new Schema<IRadiologyOrder>({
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

// --------------------------------------------------------
// 8. PRESCRIPTION MODEL
// --------------------------------------------------------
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

export interface IPrescription extends Document {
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
  createdAt: Date;
  dispensedAt?: Date;
}

const PrescriptionSchema = new Schema<IPrescription>({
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

// --------------------------------------------------------
// 9. MEDICINE & INVENTORY MODEL
// --------------------------------------------------------
export interface IMedicineBatch {
  batchNo: string;
  expiryDate: string;
  quantity: number;
}

export interface IMedicine extends Document {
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
  batches: IMedicineBatch[];
  createdAt: Date;
}

const MedicineSchema = new Schema<IMedicine>({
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

// --------------------------------------------------------
// 10. INVOICE & PAYMENT MODEL
// --------------------------------------------------------
export interface IInvoiceItem {
  description: string;
  category: 'Registration' | 'Consultation' | 'Laboratory' | 'Radiology' | 'Pharmacy' | 'Admission' | 'Other';
  quantity: number;
  unitPrice: number;
  totalPrice: number;
}

export interface IInvoice extends Document {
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
  createdAt: Date;
  paidAt?: Date;
}

const InvoiceSchema = new Schema<IInvoice>({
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

// --------------------------------------------------------
// 11. APPOINTMENT MODEL
// --------------------------------------------------------
export interface IAppointment extends Document {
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
  createdAt: Date;
}

const AppointmentSchema = new Schema<IAppointment>({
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

// --------------------------------------------------------
// 12. INPATIENT ADMISSION & WARD MODEL
// --------------------------------------------------------
export interface IAdmission extends Document {
  admissionId: string; // ADM-2026-0001
  visitId: string;
  patientId: string;
  patientName: string;
  wardName: string; // e.g. Male Medical Ward, Surgical ICU
  roomNo: string; // Room 102
  bedNo: string; // Bed 04
  dailyRate: number; // ETB per day
  admittedByDoctor: string;
  status: 'ADMITTED' | 'DISCHARGED';
  nursingNotes?: string[];
  admissionDate: Date;
  dischargeDate?: Date;
}

const AdmissionSchema = new Schema<IAdmission>({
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

// --------------------------------------------------------
// 13. NOTIFICATION MODEL
// --------------------------------------------------------
export interface INotification extends Document {
  targetRole?: string;
  targetUserId?: string;
  title: string;
  message: string;
  type: string;
  read: boolean;
  createdAt: Date;
}

const NotificationSchema = new Schema<INotification>({
  targetRole: { type: String },
  targetUserId: { type: String },
  title: { type: String, required: true },
  message: { type: String, required: true },
  type: { type: String, default: 'info' },
  read: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now }
});

// --------------------------------------------------------
// 14. AUDIT LOG MODEL
// --------------------------------------------------------
export interface IAuditLog extends Document {
  userId: string;
  userName: string;
  userRole: string;
  action: string;
  details: string;
  patientId?: string;
  ipAddress?: string;
  createdAt: Date;
}

const AuditLogSchema = new Schema<IAuditLog>({
  userId: { type: String, required: true },
  userName: { type: String, required: true },
  userRole: { type: String, required: true },
  action: { type: String, required: true },
  details: { type: String, required: true },
  patientId: { type: String },
  ipAddress: { type: String, default: '127.0.0.1' },
  createdAt: { type: Date, default: Date.now }
});

// --------------------------------------------------------
// 15. PAYROLL & EMPLOYEE COMPENSATION MODEL
// --------------------------------------------------------
export interface IPayrollRecord extends Document {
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
  paymentDate: Date;
  transactionReference: string;
  disbursedBy: string;
  notes?: string;
  createdAt: Date;
}

const PayrollRecordSchema = new Schema<IPayrollRecord>({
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

export const User = mongoose.model<IUser>('User', UserSchema);
export const Patient = mongoose.model<IPatient>('Patient', PatientSchema);
export const Visit = mongoose.model<IVisit>('Visit', VisitSchema);
export const VitalSigns = mongoose.model<IVitalSigns>('VitalSigns', VitalSignsSchema);
export const Consultation = mongoose.model<IConsultation>('Consultation', ConsultationSchema);
export const LaboratoryOrder = mongoose.model<ILaboratoryOrder>('LaboratoryOrder', LaboratoryOrderSchema);
export const RadiologyOrder = mongoose.model<IRadiologyOrder>('RadiologyOrder', RadiologyOrderSchema);
export const Prescription = mongoose.model<IPrescription>('Prescription', PrescriptionSchema);
export const Medicine = mongoose.model<IMedicine>('Medicine', MedicineSchema);
export const Invoice = mongoose.model<IInvoice>('Invoice', InvoiceSchema);
export const Appointment = mongoose.model<IAppointment>('Appointment', AppointmentSchema);
export const Admission = mongoose.model<IAdmission>('Admission', AdmissionSchema);
export const Notification = mongoose.model<INotification>('Notification', NotificationSchema);
export const AuditLog = mongoose.model<IAuditLog>('AuditLog', AuditLogSchema);
export const PayrollRecord = mongoose.model<IPayrollRecord>('PayrollRecord', PayrollRecordSchema);
