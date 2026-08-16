"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.dbStore = void 0;
const bcryptjs_1 = __importDefault(require("bcryptjs"));
// Synchronous fast mock storage ensuring 100% instant API responses
class FastStore {
    users = [];
    patients = [];
    visits = [];
    vitals = [];
    consultations = [];
    labOrders = [];
    radiologyOrders = [];
    prescriptions = [];
    medicines = [];
    invoices = [];
    appointments = [];
    admissions = [];
    notifications = [];
    auditLogs = [];
    payroll = [];
    constructor() {
        this.initSeed();
    }
    initSeed() {
        const salt = bcryptjs_1.default.genSaltSync(10);
        const passwordHash = bcryptjs_1.default.hashSync('password123', salt);
        // 1. Seed Users
        this.users = [
            { _id: 'u-1', id: 'u-1', name: 'Dr. Samuel Vance (Admin)', email: 'admin@medcare.com', passwordHash, role: 'super_admin', department: 'Administration' },
            { _id: 'u-2', id: 'u-2', name: 'Card Room Receptionist', email: 'receptionist@medcare.com', passwordHash, role: 'receptionist', department: 'Reception' },
            { _id: 'u-3', id: 'u-3', name: 'Nurse Clara Barton', email: 'nurse@medcare.com', passwordHash, role: 'nurse', department: 'Triage / Outpatient' },
            { _id: 'u-4', id: 'u-4', name: 'Dr. Samuel Miller', email: 'doctor@medcare.com', passwordHash, role: 'doctor', department: 'General Medicine' },
            { _id: 'u-5', id: 'u-5', name: 'Lab Tech Robert Ford', email: 'lab@medcare.com', passwordHash, role: 'lab_tech', department: 'Laboratory' },
            { _id: 'u-6', id: 'u-6', name: 'Dr. Marcus Radiology', email: 'radiology@medcare.com', passwordHash, role: 'radiologist', department: 'Radiology' },
            { _id: 'u-7', id: 'u-7', name: 'Pharm. Sophia Lin', email: 'pharmacy@medcare.com', passwordHash, role: 'pharmacist', department: 'Pharmacy' },
            { _id: 'u-8', id: 'u-8', name: 'Cashier David Miller', email: 'cashier@medcare.com', passwordHash, role: 'cashier', department: 'Finance' },
            { _id: 'u-9', id: 'u-9', name: 'Helen Vance (Patient)', email: 'patient@medcare.com', passwordHash, role: 'patient' }
        ];
        // 2. Seed Patients
        this.patients = [
            {
                _id: 'p-1',
                patientId: 'MC-2026-000245',
                fullName: 'Helen Vance',
                dob: '1998-05-14',
                age: 28,
                gender: 'Female',
                phone: '+251 911 234 567',
                email: 'patient@medcare.com',
                address: 'Bole Subcity, House #402, Addis Ababa',
                emergencyContactName: 'Arthur Vance (Spouse)',
                emergencyContactPhone: '+251 922 887 654',
                nationalId: 'ET-990812-A',
                bloodGroup: 'O+',
                allergies: ['Penicillin', 'Sulfa drugs'],
                chronicConditions: ['Gastritis', 'Migraine'],
                previousSurgeries: ['Appendectomy (2021)'],
                familyHistory: ['Type 2 Diabetes (Mother)'],
                insuranceProvider: 'Ethiopian Insurance Corp',
                insurancePolicyNumber: 'EIC-99201-A',
                insuranceCoveragePercent: 80,
                registrationDate: new Date()
            },
            {
                _id: 'p-2',
                patientId: 'MC-2026-000246',
                fullName: 'Marcus Brody',
                dob: '1984-11-20',
                age: 42,
                gender: 'Male',
                phone: '+251 912 345 678',
                email: 'mbrody@gmail.com',
                address: 'Kazanchis, House #112, Addis Ababa',
                emergencyContactName: 'Laura Brody',
                emergencyContactPhone: '+251 911 009 887',
                nationalId: 'ET-841120-B',
                bloodGroup: 'A+',
                allergies: ['None'],
                chronicConditions: ['Hypertension'],
                insuranceProvider: 'Meditrust Health',
                insuranceCoveragePercent: 70,
                registrationDate: new Date()
            }
        ];
        // 3. Seed Visits
        this.visits = [
            {
                _id: 'v-1',
                visitId: 'VIS-2026-008912',
                patientId: 'MC-2026-000245',
                patientName: 'Helen Vance',
                visitType: 'Outpatient',
                department: 'General Medicine',
                reasonForVisit: 'High fever, sore throat, and severe migraine for 2 days',
                queueToken: 'A-024',
                status: 'IN_CONSULTATION',
                attendingDoctorId: 'u-4',
                attendingDoctorName: 'Dr. Samuel Miller',
                registrationDate: new Date()
            },
            {
                _id: 'v-2',
                visitId: 'VIS-2026-008913',
                patientId: 'MC-2026-000246',
                patientName: 'Marcus Brody',
                visitType: 'Inpatient',
                department: 'Surgical ICU',
                reasonForVisit: 'Post-operative monitoring after hernia repair',
                queueToken: 'E-002',
                status: 'ADMITTED',
                attendingDoctorId: 'u-4',
                attendingDoctorName: 'Dr. Samuel Miller',
                registrationDate: new Date(Date.now() - 24 * 3600 * 1000)
            }
        ];
        // 4. Seed Vitals
        this.vitals = [
            {
                _id: 'vt-1',
                visitId: 'VIS-2026-008912',
                patientId: 'MC-2026-000245',
                temperature: 38.7,
                weight: 72,
                height: 1.75,
                bpSystolic: 135,
                bpDiastolic: 85,
                pulse: 96,
                spO2: 97,
                respRate: 18,
                painScore: 5,
                glucose: 105,
                bmi: 23.5,
                notes: 'Flushed face and throat discomfort.',
                recordedBy: 'Nurse Clara Barton',
                createdAt: new Date()
            }
        ];
        // 5. Seed Consultations
        this.consultations = [
            {
                _id: 'c-1',
                visitId: 'VIS-2026-008912',
                patientId: 'MC-2026-000245',
                doctorId: 'u-4',
                doctorName: 'Dr. Samuel Miller',
                chiefComplaint: 'Fever and throat pain for 48 hrs',
                historyOfPresentIllness: 'Sudden onset fever with rigors.',
                physicalExam: 'Pharyngeal erythema with Grade 2 tonsillar swelling.',
                primaryDiagnosis: 'Acute Pharyngitis / Upper Respiratory Infection',
                secondaryDiagnoses: ['Pyrexia of unknown origin'],
                planFlags: { requestLab: true, requestRadiology: false, prescribeMedicine: true, scheduleFollowUp: true, discharge: false },
                followUpDate: '2026-08-20',
                createdAt: new Date()
            }
        ];
        // 6. Seed Lab Orders
        this.labOrders = [
            {
                _id: 'lab-1',
                orderId: 'LAB-2026-00321',
                visitId: 'VIS-2026-008912',
                patientId: 'MC-2026-000245',
                patientName: 'Helen Vance',
                doctorId: 'u-4',
                doctorName: 'Dr. Samuel Miller',
                tests: [
                    { testName: 'Complete Blood Count (CBC)', price: 250, status: 'COMPLETED', resultValue: 'WBC: 11,200 /µL (Elevated), Hb: 13.5 g/dL', referenceRange: '4,000 - 10,000 /µL', unit: '/µL' },
                    { testName: 'Fasting Blood Glucose', price: 100, status: 'COMPLETED', resultValue: '98 mg/dL', referenceRange: '70 - 99 mg/dL', unit: 'mg/dL' }
                ],
                priority: 'Normal',
                paymentStatus: 'PAID',
                totalPrice: 350,
                orderStatus: 'IN_PROGRESS',
                labTechnicianName: 'Lab Tech Robert Ford',
                createdAt: new Date()
            }
        ];
        // 7. Seed Radiology Orders
        this.radiologyOrders = [
            {
                _id: 'rad-1',
                orderId: 'RAD-2026-00109',
                visitId: 'VIS-2026-008912',
                patientId: 'MC-2026-000245',
                patientName: 'Helen Vance',
                doctorId: 'u-4',
                doctorName: 'Dr. Samuel Miller',
                modality: 'X-Ray',
                bodyPart: 'Chest PA View',
                price: 450,
                paymentStatus: 'PAID',
                orderStatus: 'COMPLETED',
                findings: 'Clear lung fields without focal consolidation.',
                impression: 'Normal Chest PA View',
                radiologistName: 'Dr. Marcus Radiology',
                imageUrl: 'https://images.unsplash.com/photo-1516549655169-df83a0774514?auto=format&fit=crop&w=800&q=80',
                createdAt: new Date()
            }
        ];
        // 8. Seed Medicines
        this.medicines = [
            { _id: 'm-1', name: 'Paracetamol 500mg', category: 'Analgesics', dosageForm: 'Tablet', strength: '500mg', stockQuantity: 450, minStockLevel: 50, purchasePrice: 10, sellingPrice: 20, location: 'Shelf A-12', supplier: 'EPHARM', batches: [] },
            { _id: 'm-2', name: 'Amoxicillin 500mg', category: 'Antibiotics', dosageForm: 'Capsule', strength: '500mg', stockQuantity: 14, minStockLevel: 50, purchasePrice: 25, sellingPrice: 45, location: 'Shelf B-04', supplier: 'Kadisco', batches: [] },
            { _id: 'm-3', name: 'Erythromycin 250mg', category: 'Antibiotics', dosageForm: 'Tablet', strength: '250mg', stockQuantity: 120, minStockLevel: 30, purchasePrice: 30, sellingPrice: 55, location: 'Shelf B-08', supplier: 'Medtech', batches: [] }
        ];
        // 9. Seed Prescriptions
        this.prescriptions = [
            {
                _id: 'rx-1',
                prescriptionId: 'RX-2026-00821',
                visitId: 'VIS-2026-008912',
                patientId: 'MC-2026-000245',
                patientName: 'Helen Vance',
                doctorId: 'u-4',
                doctorName: 'Dr. Samuel Miller',
                items: [
                    { medicineName: 'Paracetamol 500mg', dose: '1 tablet', frequency: '3 times/day', durationDays: 5, quantity: 15, unitPrice: 20, instructions: 'Take after meals' },
                    { medicineName: 'Erythromycin 250mg', dose: '1 tablet', frequency: '4 times/day', durationDays: 7, quantity: 28, unitPrice: 55, instructions: 'Take 1 hr before meals' }
                ],
                status: 'PENDING',
                paymentStatus: 'UNPAID',
                totalPrice: 1840,
                createdAt: new Date()
            }
        ];
        // 10. Seed Inpatient Admissions
        this.admissions = [
            {
                _id: 'adm-1',
                admissionId: 'ADM-2026-0001',
                visitId: 'VIS-2026-008913',
                patientId: 'MC-2026-000246',
                patientName: 'Marcus Brody',
                wardName: 'General Male Ward',
                roomNo: 'Room 204',
                bedNo: 'Bed 02',
                dailyRate: 600,
                admittedByDoctor: 'Dr. Samuel Miller',
                status: 'ADMITTED',
                nursingNotes: [
                    'Post-op vitals stable. IV fluids running at 80 ml/hr.',
                    'Pain controlled with IV analgesics. Patient resting comfortably.'
                ],
                admissionDate: new Date(Date.now() - 24 * 3600 * 1000)
            }
        ];
        // 11. Seed Invoices
        this.invoices = [
            {
                _id: 'inv-1',
                invoiceId: 'INV-2026-00981',
                receiptId: 'REC-2026-000981',
                visitId: 'VIS-2026-008912',
                patientId: 'MC-2026-000245',
                patientName: 'Helen Vance',
                items: [
                    { description: 'General Consultation Fee', category: 'Consultation', quantity: 1, unitPrice: 300, totalPrice: 300 },
                    { description: 'Laboratory Panel (CBC, Glucose)', category: 'Laboratory', quantity: 1, unitPrice: 350, totalPrice: 350 }
                ],
                subtotal: 650,
                insuranceCoveragePercent: 80,
                insuranceAmount: 520,
                patientAmount: 130,
                paidAmount: 130,
                paymentStatus: 'PAID',
                paymentMethod: 'Insurance',
                cashierName: 'Cashier David Miller',
                createdAt: new Date(),
                paidAt: new Date()
            }
        ];
        // 12. Seed Appointments
        this.appointments = [
            {
                _id: 'apt-1',
                appointmentId: 'APT-2026-0044',
                patientId: 'MC-2026-000245',
                patientName: 'Helen Vance',
                doctorId: 'u-4',
                doctorName: 'Dr. Samuel Miller',
                department: 'General Medicine',
                date: '2026-08-20',
                timeSlot: '10:30 AM',
                reason: 'Follow-up consultation',
                status: 'Scheduled',
                createdAt: new Date()
            }
        ];
        // 13. Seed Notifications
        this.notifications = [
            { _id: 'n-1', title: 'New Lab Results Available', message: 'Laboratory results for Helen Vance are ready.', type: 'info', read: false, createdAt: new Date() },
            { _id: 'n-2', title: 'Low Stock Alert', message: 'Amoxicillin 500mg (14 units left) is below safety threshold.', type: 'warning', read: false, createdAt: new Date() }
        ];
        // 14. Seed Audit Logs
        this.auditLogs = [
            { _id: 'al-1', userId: 'u-4', userName: 'Dr. Samuel Miller', userRole: 'doctor', action: 'CONSULTATION_CREATED', details: 'Saved consultation for Helen Vance', patientId: 'MC-2026-000245', createdAt: new Date() }
        ];
        // 15. Seed Payroll Records (August 2026)
        this.payroll = [
            {
                _id: 'pay-1',
                payrollId: 'PAY-2026-0001',
                employeeId: 'u-4',
                employeeName: 'Dr. Samuel Miller',
                employeeEmail: 'doctor@medcare.com',
                role: 'doctor',
                department: 'General Medicine',
                month: 'August 2026',
                baseSalary: 28000,
                allowances: 4500,
                bonus: 3000,
                deductions: 2500,
                netSalary: 33000,
                paymentMethod: 'Bank Transfer (CBE)',
                paymentStatus: 'PAID',
                paymentDate: new Date(),
                transactionReference: 'CBE-TX-8839201',
                disbursedBy: 'Dr. Samuel Vance (Admin)',
                notes: 'Monthly standard salary with overtime clinical allowance',
                createdAt: new Date()
            },
            {
                _id: 'pay-2',
                payrollId: 'PAY-2026-0002',
                employeeId: 'u-3',
                employeeName: 'Nurse Clara Barton',
                employeeEmail: 'nurse@medcare.com',
                role: 'nurse',
                department: 'Triage / Outpatient',
                month: 'August 2026',
                baseSalary: 15500,
                allowances: 2500,
                bonus: 1500,
                deductions: 1200,
                netSalary: 18300,
                paymentMethod: 'Telebirr Direct',
                paymentStatus: 'PAID',
                paymentDate: new Date(),
                transactionReference: 'TEL-TX-4491028',
                disbursedBy: 'Dr. Samuel Vance (Admin)',
                notes: 'Monthly salary including night triage differential',
                createdAt: new Date()
            },
            {
                _id: 'pay-3',
                payrollId: 'PAY-2026-0003',
                employeeId: 'u-5',
                employeeName: 'Lab Tech Robert Ford',
                employeeEmail: 'lab@medcare.com',
                role: 'lab_tech',
                department: 'Laboratory',
                month: 'August 2026',
                baseSalary: 16500,
                allowances: 2000,
                bonus: 1000,
                deductions: 1300,
                netSalary: 18200,
                paymentMethod: 'Bank Transfer (CBE)',
                paymentStatus: 'PAID',
                paymentDate: new Date(),
                transactionReference: 'CBE-TX-9901842',
                disbursedBy: 'Dr. Samuel Vance (Admin)',
                notes: 'Diagnostic pathology station compensation',
                createdAt: new Date()
            },
            {
                _id: 'pay-4',
                payrollId: 'PAY-2026-0004',
                employeeId: 'u-7',
                employeeName: 'Pharm. Sophia Lin',
                employeeEmail: 'pharmacy@medcare.com',
                role: 'pharmacist',
                department: 'Pharmacy',
                month: 'August 2026',
                baseSalary: 17000,
                allowances: 2500,
                bonus: 1200,
                deductions: 1400,
                netSalary: 19300,
                paymentMethod: 'Bank Transfer (CBE)',
                paymentStatus: 'PAID',
                paymentDate: new Date(),
                transactionReference: 'CBE-TX-3382910',
                disbursedBy: 'Dr. Samuel Vance (Admin)',
                notes: 'Pharmacy department head compensation',
                createdAt: new Date()
            },
            {
                _id: 'pay-5',
                payrollId: 'PAY-2026-0005',
                employeeId: 'u-2',
                employeeName: 'Card Room Receptionist',
                employeeEmail: 'receptionist@medcare.com',
                role: 'receptionist',
                department: 'Reception',
                month: 'August 2026',
                baseSalary: 12500,
                allowances: 1800,
                bonus: 800,
                deductions: 900,
                netSalary: 14200,
                paymentMethod: 'Telebirr Direct',
                paymentStatus: 'PAID',
                paymentDate: new Date(),
                transactionReference: 'TEL-TX-7719203',
                disbursedBy: 'Dr. Samuel Vance (Admin)',
                notes: 'Reception desk shift allowance included',
                createdAt: new Date()
            }
        ];
    }
}
exports.dbStore = new FastStore();
