"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.seedDatabase = void 0;
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const repo_1 = require("../config/repo");
const addAll = async (repo, rows) => {
    const added = [];
    for (const row of rows)
        added.push(await repo.create(row));
    return added;
};
/** Demo staff all use the same known password, so this must never run on a live database. */
const seedDatabase = async () => {
    try {
        const existingUsers = await repo_1.repos.users.count();
        if (existingUsers > 0) {
            console.log('[Seeder] Database already contains data. Skipping seeding.');
            return;
        }
        console.log('[Seeder] Seeding initial hospital data...');
        const salt = await bcryptjs_1.default.genSalt(10);
        const passwordHash = await bcryptjs_1.default.hash('password123', salt);
        // 1. Users
        const users = await addAll(repo_1.repos.users, [
            { name: 'Dr. Samuel Vance (Admin)', email: 'admin@medcare.com', passwordHash, role: 'super_admin', department: 'Administration' },
            { name: 'Card Room Receptionist', email: 'receptionist@medcare.com', passwordHash, role: 'receptionist', department: 'Reception' },
            { name: 'Nurse Clara Barton', email: 'nurse@medcare.com', passwordHash, role: 'nurse', department: 'Triage / Outpatient' },
            { name: 'Dr. Samuel Miller', email: 'doctor@medcare.com', passwordHash, role: 'doctor', department: 'General Medicine' },
            { name: 'Dr. Elizabeth Hayes', email: 'doctor2@medcare.com', passwordHash, role: 'doctor', department: 'Pediatrics' },
            { name: 'Lab Tech Robert Ford', email: 'lab@medcare.com', passwordHash, role: 'lab_tech', department: 'Laboratory' },
            { name: 'Dr. Marcus Radiology', email: 'radiology@medcare.com', passwordHash, role: 'radiologist', department: 'Radiology' },
            { name: 'Pharm. Sophia Lin', email: 'pharmacy@medcare.com', passwordHash, role: 'pharmacist', department: 'Pharmacy' },
            { name: 'Cashier David Miller', email: 'cashier@medcare.com', passwordHash, role: 'cashier', department: 'Finance' },
            { name: 'Helen Vance (Patient)', email: 'patient@medcare.com', passwordHash, role: 'patient' }
        ]);
        // 2. Patients
        const p1 = await repo_1.repos.patients.create({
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
            insuranceCoveragePercent: 80
        });
        const p2 = await repo_1.repos.patients.create({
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
            previousSurgeries: [],
            familyHistory: ['Hypertension (Father)'],
            insuranceProvider: 'Meditrust Health',
            insurancePolicyNumber: 'MH-44019-B',
            insuranceCoveragePercent: 70
        });
        const p3 = await repo_1.repos.patients.create({
            patientId: 'MC-2026-000247',
            fullName: 'Sarah Jenkins',
            dob: '1991-03-08',
            age: 35,
            gender: 'Female',
            phone: '+251 913 456 789',
            email: 'sjenkins@outlook.com',
            address: 'CMC Village, House #88, Addis Ababa',
            emergencyContactName: 'Michael Jenkins',
            emergencyContactPhone: '+251 914 556 778',
            nationalId: 'ET-910308-C',
            bloodGroup: 'B+',
            allergies: ['Aspirin'],
            chronicConditions: ['Asthma'],
            previousSurgeries: [],
            familyHistory: ['Asthma (Brother)'],
            insuranceProvider: 'Direct Payment',
            insuranceCoveragePercent: 0
        });
        // 3. Visits & Queue
        const v1 = await repo_1.repos.visits.create({
            visitId: 'VIS-2026-008912',
            patientId: p1.patientId,
            patientName: p1.fullName,
            visitType: 'Outpatient',
            department: 'General Medicine',
            reasonForVisit: 'High fever, sore throat, and severe migraine for 2 days',
            queueToken: 'A-024',
            status: 'IN_CONSULTATION',
            attendingDoctorId: users[3]._id,
            attendingDoctorName: 'Dr. Samuel Miller'
        });
        const v2 = await repo_1.repos.visits.create({
            visitId: 'VIS-2026-008913',
            patientId: p2.patientId,
            patientName: p2.fullName,
            visitType: 'Outpatient',
            department: 'General Medicine',
            reasonForVisit: 'Routine blood pressure checkup and persistent epigastric pain',
            queueToken: 'A-025',
            status: 'WAITING_TRIAGE',
            registrationDate: new Date(Date.now() - 30 * 60 * 1000)
        });
        const v3 = await repo_1.repos.visits.create({
            visitId: 'VIS-2026-008914',
            patientId: p3.patientId,
            patientName: p3.fullName,
            visitType: 'Emergency',
            department: 'Emergency',
            reasonForVisit: 'Acute shortness of breath and wheezing episode',
            queueToken: 'E-001',
            status: 'WAITING_DOCTOR',
            registrationDate: new Date(Date.now() - 15 * 60 * 1000)
        });
        // 4. Vital Signs for Visit 1 (Helen Vance)
        await repo_1.repos.vitals.create({
            visitId: v1.visitId,
            patientId: p1.patientId,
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
            notes: 'Patient looks flushed and complains of chills. Mild throat redness observed.',
            recordedBy: 'Nurse Clara Barton'
        });
        // Vitals for Visit 3 (Sarah Jenkins)
        await repo_1.repos.vitals.create({
            visitId: v3.visitId,
            patientId: p3.patientId,
            temperature: 37.1,
            weight: 64,
            height: 1.68,
            bpSystolic: 128,
            bpDiastolic: 82,
            pulse: 104,
            spO2: 93,
            respRate: 24,
            painScore: 3,
            glucose: 98,
            bmi: 22.7,
            notes: 'Moderate respiratory distress. Auscultation reveals bilateral expiratory wheezes.',
            recordedBy: 'Nurse Clara Barton'
        });
        // 5. Consultations
        await repo_1.repos.consultations.create({
            visitId: v1.visitId,
            patientId: p1.patientId,
            doctorId: users[3]._id,
            doctorName: 'Dr. Samuel Miller',
            chiefComplaint: 'Fever (38.7°C) and throat discomfort for 48 hours',
            historyOfPresentIllness: 'Onset was sudden with rigors and malaise. No cough or dyspnea. Has taken OTC paracetamol with mild temporary relief.',
            physicalExam: 'Pharyngeal erythema with tonsillar enlargement (Grade 2). Bilateral tender anterior cervical lymphadenopathy.',
            primaryDiagnosis: 'Acute Pharyngitis / Upper Respiratory Infection',
            secondaryDiagnoses: ['Pyrexia of unknown origin', 'Gastritis flare'],
            planFlags: {
                requestLab: true,
                requestRadiology: false,
                prescribeMedicine: true,
                scheduleFollowUp: true,
                discharge: false
            },
            followUpDate: '2026-08-20',
            notes: 'Requested CBC and Rapid Strep Test. Prescribed non-penicillin antimicrobial regimen due to penicillin allergy.'
        });
        // 6. Laboratory Orders
        await repo_1.repos.labOrders.create({
            orderId: 'LAB-2026-00321',
            visitId: v1.visitId,
            patientId: p1.patientId,
            patientName: p1.fullName,
            doctorId: users[3]._id,
            doctorName: 'Dr. Samuel Miller',
            tests: [
                { testName: 'Complete Blood Count (CBC)', price: 250, status: 'COMPLETED', resultValue: 'WBC: 11,200 /µL (Elevated), Hb: 13.5 g/dL, Platelets: 240,000 /µL', referenceRange: '4,000 - 10,000 /µL', unit: '/µL' },
                { testName: 'Fasting Blood Glucose', price: 100, status: 'COMPLETED', resultValue: '98 mg/dL', referenceRange: '70 - 99 mg/dL', unit: 'mg/dL' },
                { testName: 'Urinalysis (Routine)', price: 150, status: 'PENDING', referenceRange: 'Clear / Negative' }
            ],
            priority: 'Normal',
            paymentStatus: 'PAID',
            totalPrice: 500,
            orderStatus: 'IN_PROGRESS',
            labTechnicianName: 'Lab Tech Robert Ford',
            comments: 'CBC shows mild leukocytosis consistent with acute infection.'
        });
        // 7. Radiology Orders
        await repo_1.repos.radiologyOrders.create({
            orderId: 'RAD-2026-00109',
            visitId: v3.visitId,
            patientId: p3.patientId,
            patientName: p3.fullName,
            doctorId: users[3]._id,
            doctorName: 'Dr. Samuel Miller',
            modality: 'X-Ray',
            bodyPart: 'Chest PA View',
            price: 450,
            paymentStatus: 'PAID',
            orderStatus: 'COMPLETED',
            findings: 'Lungs show clear lung fields without focal consolidation, pneumothorax, or pleural effusion. Cardiomediastinal silhouette is within normal limits.',
            impression: 'No acute parenchymal infiltrate. Consistent with bronchial asthma spasm.',
            radiologistName: 'Dr. Marcus Radiology',
            imageUrl: 'https://images.unsplash.com/photo-1516549655169-df83a0774514?auto=format&fit=crop&w=800&q=80'
        });
        // 8. Pharmacy Inventory
        await addAll(repo_1.repos.medicines, [
            {
                name: 'Paracetamol 500mg',
                category: 'Analgesics / Antipyretics',
                dosageForm: 'Tablet',
                strength: '500mg',
                stockQuantity: 450,
                minStockLevel: 50,
                purchasePrice: 10,
                sellingPrice: 20,
                location: 'Shelf A-12',
                supplier: 'EPHARM Ethiopia',
                batches: [{ batchNo: 'B-2026-09', expiryDate: '2027-12-31', quantity: 450 }]
            },
            {
                name: 'Amoxicillin 500mg',
                category: 'Antibiotics',
                dosageForm: 'Capsule',
                strength: '500mg',
                stockQuantity: 14, // LOW STOCK WARNING!
                minStockLevel: 50,
                purchasePrice: 25,
                sellingPrice: 45,
                location: 'Shelf B-04',
                supplier: 'Kadisco Pharma',
                batches: [{ batchNo: 'B-2026-04', expiryDate: '2026-09-15', quantity: 14 }]
            },
            {
                name: 'Erythromycin 250mg',
                category: 'Macrolide Antibiotics',
                dosageForm: 'Tablet',
                strength: '250mg',
                stockQuantity: 120,
                minStockLevel: 30,
                purchasePrice: 30,
                sellingPrice: 55,
                location: 'Shelf B-08',
                supplier: 'Medtech Ethiopia',
                batches: [{ batchNo: 'B-2026-11', expiryDate: '2028-05-20', quantity: 120 }]
            },
            {
                name: 'Omeprazole 20mg',
                category: 'Proton Pump Inhibitor',
                dosageForm: 'Capsule',
                strength: '20mg',
                stockQuantity: 210,
                minStockLevel: 40,
                purchasePrice: 15,
                sellingPrice: 35,
                location: 'Shelf C-01',
                supplier: 'EPHARM Ethiopia',
                batches: [{ batchNo: 'B-2026-15', expiryDate: '2027-08-10', quantity: 210 }]
            },
            {
                name: 'Salbutamol Inhaler 100mcg',
                category: 'Bronchodilators',
                dosageForm: 'Inhaler',
                strength: '100mcg',
                stockQuantity: 8, // EXPIRING SOON & LOW STOCK!
                minStockLevel: 25,
                purchasePrice: 120,
                sellingPrice: 220,
                location: 'Shelf D-02',
                supplier: 'GSK Import',
                batches: [{ batchNo: 'B-2026-01', expiryDate: '2026-08-30', quantity: 8 }]
            }
        ]);
        // 9. Prescriptions
        await repo_1.repos.prescriptions.create({
            prescriptionId: 'RX-2026-00821',
            visitId: v1.visitId,
            patientId: p1.patientId,
            patientName: p1.fullName,
            doctorId: users[3]._id,
            doctorName: 'Dr. Samuel Miller',
            items: [
                { medicineName: 'Paracetamol 500mg', dose: '1 tablet', frequency: '3 times/day', durationDays: 5, quantity: 15, unitPrice: 20, instructions: 'Take after meals for fever' },
                { medicineName: 'Erythromycin 250mg', dose: '1 tablet', frequency: '4 times/day', durationDays: 7, quantity: 28, unitPrice: 55, instructions: 'Complete full course. Take 1 hr before meals.' }
            ],
            status: 'PENDING',
            paymentStatus: 'UNPAID',
            totalPrice: 1840
        });
        // 10. Invoices & Receipts
        await repo_1.repos.invoices.create({
            invoiceId: 'INV-2026-00981',
            receiptId: 'REC-2026-000981',
            visitId: v1.visitId,
            patientId: p1.patientId,
            patientName: p1.fullName,
            items: [
                { description: 'General Consultation Fee', category: 'Consultation', quantity: 1, unitPrice: 300, totalPrice: 300 },
                { description: 'Laboratory Investigation (CBC, Glucose, Urinalysis)', category: 'Laboratory', quantity: 1, unitPrice: 500, totalPrice: 500 }
            ],
            subtotal: 800,
            insuranceCoveragePercent: 80,
            insuranceAmount: 640,
            patientAmount: 160,
            paidAmount: 160,
            paymentStatus: 'PAID',
            paymentMethod: 'Insurance',
            cashierName: 'Cashier David Miller',
            paidAt: new Date()
        });
        // 11. Appointments
        await repo_1.repos.appointments.create({
            appointmentId: 'APT-2026-0044',
            patientId: p1.patientId,
            patientName: p1.fullName,
            doctorId: users[3]._id,
            doctorName: 'Dr. Samuel Miller',
            department: 'General Medicine',
            date: '2026-08-20',
            timeSlot: '10:30 AM',
            reason: 'Follow-up consultation for upper respiratory infection',
            status: 'Scheduled'
        });
        // 12. Notifications
        await addAll(repo_1.repos.notifications, [
            { title: 'New Lab Results Available', message: 'Laboratory results for Helen Vance (MC-2026-000245) have been submitted.', type: 'info' },
            { title: 'Low Stock Alert', message: 'Salbutamol Inhaler (8 units) and Amoxicillin 500mg (14 units) are below minimum threshold.', type: 'warning' },
            { title: 'Emergency Triage Request', message: 'Emergency patient Sarah Jenkins (E-001) checked in with acute shortness of breath.', type: 'danger' }
        ]);
        // 13. Audit Log
        await repo_1.repos.auditLogs.create({
            userId: users[3]._id,
            userName: 'Dr. Samuel Miller',
            userRole: 'doctor',
            action: 'CONSULTATION_CREATED',
            details: 'Created consultation and requested laboratory order LAB-2026-00321',
            patientId: p1.patientId
        });
        console.log('[Seeder] Database seeded successfully with multi-department clinical records!');
    }
    catch (error) {
        console.error('[Seeder] Error seeding database:', error);
    }
};
exports.seedDatabase = seedDatabase;
