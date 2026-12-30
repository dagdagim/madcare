import { Response } from 'express';
import bcrypt from 'bcryptjs';
import { AuthRequest, generateToken } from '../middleware/auth';
import { addDays, localDate } from '../config/hospitalTime';
import { emitEvent } from '../sockets/socketHandler';
import { append, contains, createNumbered, plus, repos } from '../config/repo';
import { isDatabaseUp, isDemo } from '../db/client';

const withoutPassword = ({ passwordHash, ...user }: any) => ({ ...user, id: user._id });

// Helper to log audit
export const recordAudit = async (req: AuthRequest, action: string, details: string, patientId?: string) => {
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
    await repos.auditLogs.create(auditData);
  } catch (err) {
    console.error('[AuditLog] Error recording audit:', err);
  }
};

// ========================================================
// 1. AUTH CONTROLLER
// ========================================================
export const login = async (req: AuthRequest, res: Response) => {
  try {
    const { email, password } = req.body;
    const cleanEmail = String(email || '').toLowerCase().trim();

    const user = await repos.users.findOne({ email: cleanEmail });
    if (!user) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    const isMatch = bcrypt.compareSync(String(password || ''), user.passwordHash);
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    const userId = user._id;

    const token = generateToken({
      id: userId,
      name: user.name,
      email: user.email,
      role: user.role,
      department: user.department
    });

    await recordAudit(
      { user: { id: userId, name: user.name, email: user.email, role: user.role, department: user.department } } as any,
      'USER_LOGIN',
      `User ${user.name} signed in successfully as ${user.role}`
    );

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
  } catch (error: any) {
    console.error('Login error:', error);
    return res.status(500).json({ message: error.message || 'Server login error' });
  }
};

export const getCurrentUser = async (req: AuthRequest, res: Response) => {
  try {
    if (!req.user) return res.status(401).json({ message: 'Not authenticated' });
    const user = await repos.users.findOne({ _id: req.user.id });
    if (!user) return res.status(404).json({ message: 'User not found' });
    return res.json(withoutPassword(user));
  } catch (error: any) {
    return res.status(500).json({ message: error.message });
  }
};

// ========================================================
// 2. PATIENT & RECEPTION CONTROLLER
// ========================================================
export const searchPatients = async (req: AuthRequest, res: Response) => {
  try {
    const q = String(req.query.query || '').trim();
    if (!q) return res.json(await repos.patients.find({}, { by: 'registrationDate', limit: 20 }));
    const like = contains(q);
    const any = ['patientId', 'fullName', 'phone', 'nationalId', 'email'].map(field => ({ [field]: like }));
    return res.json(await repos.patients.find({ any }, { by: 'registrationDate', limit: 50 }));
  } catch (error: any) {
    return res.status(500).json({ message: error.message });
  }
};

export const getPatientById = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const patient = await repos.patients.findOne({ any: [{ patientId: id }, { _id: id }] });
    if (!patient) return res.status(404).json({ message: 'Patient not found' });
    return res.json({ patient, visits: await repos.visits.find({ patientId: patient.patientId }, { by: 'registrationDate' }) });
  } catch (error: any) {
    return res.status(500).json({ message: error.message });
  }
};

const newPatient = (data: any) => createNumbered(repos.patients, 'patientId', 'MC', 246, { ...data, registrationDate: new Date() });

// The token carries the last digits of the visit number, so two people waiting never share one.
const newVisit = (prefix: string, data: any) => createNumbered(repos.visits, 'visitId', 'VIS', 8915, (visitId: string) => ({
  ...data, queueToken: `${prefix}-${visitId.slice(-3)}`, registrationDate: new Date()
}));

const newInvoice = (data: any) => createNumbered(repos.invoices, 'invoiceId', 'INV', 982, { ...data, createdAt: new Date() });
const newAppointment = (data: any) => createNumbered(repos.appointments, 'appointmentId', 'APT', 45, { status: 'Scheduled', ...data, createdAt: new Date() }, 4);

export const createPatient = async (req: AuthRequest, res: Response) => {
  try {
    const patient = await newPatient(req.body);
    await recordAudit(req, 'CREATE_PATIENT', `Registered new patient ${patient.fullName} (${patient.patientId})`, patient.patientId);
    return res.status(201).json(patient);
  } catch (error: any) {
    return res.status(500).json({ message: error.message });
  }
};

// ========================================================
// 3. VISIT & QUEUE CONTROLLER
// ========================================================
export const createVisit = async (req: AuthRequest, res: Response) => {
  try {
    const { patientId, visitType, reasonForVisit } = req.body;
    const department = req.body.department || 'General Medicine';
    const patient = await repos.patients.findOne({ patientId });
    if (!patient) return res.status(404).json({ message: 'Patient not found' });

    const visit = await newVisit(visitType === 'Emergency' ? 'E' : department[0].toUpperCase(), {
      patientId, patientName: patient.fullName, visitType: visitType || 'Outpatient', department,
      reasonForVisit: reasonForVisit || 'General Consultation', status: 'WAITING_TRIAGE'
    });

    emitEvent('queue-update', { visit, message: `New patient token ${visit.queueToken} queued in ${department}` });
    await recordAudit(req, 'CREATE_VISIT', `Created visit ${visit.visitId} (token ${visit.queueToken}) for ${patient.fullName}`, patientId);
    return res.status(201).json(visit);
  } catch (error: any) {
    return res.status(500).json({ message: error.message });
  }
};

export const getQueue = async (req: AuthRequest, res: Response) => {
  try {
    const { department, status } = req.query;
    const filter: any = {};
    if (department && department !== 'All') filter.department = department;
    if (status && status !== 'All') filter.status = status;
    return res.json(await repos.visits.find(filter, { by: 'registrationDate' }));
  } catch (error: any) {
    return res.status(500).json({ message: error.message });
  }
};

export const updateVisitStatus = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { status, doctorName, doctorId } = req.body;
    const visit = await repos.visits.updateOne({ any: [{ visitId: id }, { _id: id }] }, {
      status,
      ...(doctorName ? { attendingDoctorName: doctorName } : {}),
      ...(doctorId ? { attendingDoctorId: doctorId } : {}),
      ...(status === 'DISCHARGED' ? { dischargeDate: new Date() } : {})
    });
    if (!visit) return res.status(404).json({ message: 'Visit not found' });

    emitEvent('queue-update', { visit, message: `Patient ${visit.patientName} status changed to ${status}` });
    await recordAudit(req, 'UPDATE_VISIT_STATUS', `Visit ${visit.visitId} status changed to ${status}`, visit.patientId);
    return res.json(visit);
  } catch (error: any) {
    return res.status(500).json({ message: error.message });
  }
};

// ========================================================
// 4. TRIAGE / VITAL SIGNS CONTROLLER
// ========================================================
export const recordVitals = async (req: AuthRequest, res: Response) => {
  try {
    const { visitId, patientId, temperature, weight, height, bpSystolic, bpDiastolic, pulse, spO2, respRate, painScore, glucose, bloodGroup, notes, triageLevel } = req.body;
    const bmi = height > 0 && weight > 0 ? Number((weight / (height * height)).toFixed(1)) : undefined;
    const reading = {
      visitId, patientId, temperature, weight, height, bpSystolic, bpDiastolic, pulse, spO2, respRate, painScore, glucose, bloodGroup, bmi, notes,
      recordedBy: req.user?.name || 'Triage Nurse', createdAt: new Date()
    };
    const vitals = await repos.vitals.updateOne({ visitId }, reading) || await repos.vitals.create(reading);

    // Update the patient's blood group if the triage nurse entered one
    if (bloodGroup && !/pending|unknown/i.test(bloodGroup)) await repos.patients.updateOne({ patientId }, { bloodGroup });

    await repos.visits.updateOne({ visitId }, { status: 'WAITING_DOCTOR', ...(triageLevel ? { triageLevel } : {}) });
    emitEvent('queue-update', { visitId, status: 'WAITING_DOCTOR', message: `Vitals recorded for ${visitId}` });
    await recordAudit(req, 'RECORD_VITALS', `Recorded vital signs and blood group (${bloodGroup || 'N/A'}) for visit ${visitId}`, patientId);
    return res.status(201).json(vitals);
  } catch (error: any) {
    return res.status(500).json({ message: error.message });
  }
};

export const getVitalsByVisit = async (req: AuthRequest, res: Response) => {
  try {
    return res.json(await repos.vitals.findOne({ visitId: req.params.visitId }));
  } catch (error: any) {
    return res.status(500).json({ message: error.message });
  }
};

// ========================================================
// 5. CONSULTATION CONTROLLER
// ========================================================
export const getConsultationByVisit = async (req: AuthRequest, res: Response) => {
  try {
    return res.json(await repos.consultations.findOne({ visitId: req.params.visitId }));
  } catch (error: any) {
    return res.status(500).json({ message: error.message });
  }
};

// ========================================================
// 6. LABORATORY CONTROLLER
// ========================================================
export const getLabOrders = async (req: AuthRequest, res: Response) => {
  try {
    return res.json(await repos.labOrders.find({}, { by: 'createdAt' }));
  } catch (error: any) {
    return res.status(500).json({ message: error.message });
  }
};

// ========================================================
// 7. RADIOLOGY CONTROLLER
// ========================================================
export const getRadiologyOrders = async (req: AuthRequest, res: Response) => {
  try {
    return res.json(await repos.radiologyOrders.find({}, { by: 'createdAt' }));
  } catch (error: any) {
    return res.status(500).json({ message: error.message });
  }
};

// ========================================================
// 8. PHARMACY & INVENTORY CONTROLLER
// ========================================================
export const getPrescriptions = async (req: AuthRequest, res: Response) => {
  try {
    return res.json(await repos.prescriptions.find({}, { by: 'createdAt' }));
  } catch (error: any) {
    return res.status(500).json({ message: error.message });
  }
};

export const getMedicines = async (req: AuthRequest, res: Response) => {
  try {
    const medicines = await repos.medicines.find();
    return res.json(medicines.sort((a, b) => a.name.localeCompare(b.name)));
  } catch (error: any) {
    return res.status(500).json({ message: error.message });
  }
};

export const createMedicine = async (req: AuthRequest, res: Response) => {
  try {
    const med = await repos.medicines.create(req.body);
    await recordAudit(req, 'CREATE_MEDICINE', `Added medicine ${med.name} into stock`);
    return res.status(201).json(med);
  } catch (error: any) {
    return res.status(500).json({ message: error.message });
  }
};

export const restockMedicine = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { quantityToAdd, batchNo, expiryDate } = req.body;
    const qty = Number(quantityToAdd || 0);
    const med = await repos.medicines.updateOne({ any: [{ _id: id }, { name: id }] }, {
      stockQuantity: plus(qty),
      ...(batchNo && expiryDate ? { batches: append({ batchNo, expiryDate, quantity: qty }) } : {})
    });
    if (!med) return res.status(404).json({ message: 'Medicine not found' });
    await recordAudit(req, 'RESTOCK_MEDICINE', `Restocked +${qty} units of ${med.name}`);
    return res.json(med);
  } catch (error: any) {
    return res.status(500).json({ message: error.message });
  }
};

// ========================================================
// 9. INPATIENT & WARD CONTROLLER
// ========================================================
export const getAdmissions = async (req: AuthRequest, res: Response) => {
  try {
    return res.json(await repos.admissions.find({}, { by: 'admissionDate' }));
  } catch (error: any) {
    return res.status(500).json({ message: error.message });
  }
};

export const addNursingNote = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const noteEntry = `[${new Date().toLocaleTimeString('en-GB', { timeZone: 'Africa/Addis_Ababa', hour: '2-digit', minute: '2-digit' })}] ${req.body.note}`;
    const adm = await repos.admissions.updateOne({ any: [{ admissionId: id }, { _id: id }] }, { nursingNotes: append(noteEntry) });
    if (!adm) return res.status(404).json({ message: 'Admission not found' });
    return res.json(adm);
  } catch (error: any) {
    return res.status(500).json({ message: error.message });
  }
};

// ========================================================
// 10. BILLING & FINANCE CONTROLLER
// ========================================================
export const createInvoice = async (req: AuthRequest, res: Response) => {
  try {
    const { visitId, patientId, patientName, items, insuranceCoveragePercent, paymentStatus, paymentMethod, paidAmount } = req.body;
    const year = new Date().getFullYear();

    const subtotal = (items || []).reduce((acc: number, item: any) => acc + (item.totalPrice || item.price || 0), 0);
    const coverage = Number(insuranceCoveragePercent || 0);
    const insuranceAmount = Number((subtotal * (coverage / 100)).toFixed(2));
    const patientAmount = Number((subtotal - insuranceAmount).toFixed(2));

    const isPaid = paymentStatus === 'PAID';
    const actualPaidAmount = paidAmount !== undefined ? Number(paidAmount) : (isPaid ? patientAmount : 0);
    const actualStatus = paymentStatus || (actualPaidAmount >= patientAmount && patientAmount > 0 ? 'PAID' : 'UNPAID');
    const receiptId = isPaid || actualPaidAmount > 0 ? `REC-${year}-${String(Math.floor(Math.random() * 90000) + 10000)}` : undefined;

    const invoice = await newInvoice({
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

    await recordAudit(req, 'CREATE_INVOICE', `Generated invoice ${invoice.invoiceId} for ${patientName} (ETB ${patientAmount}) - Status: ${actualStatus}`, patientId);
    return res.status(201).json(invoice);
  } catch (error: any) {
    return res.status(500).json({ message: error.message });
  }
};

export const getInvoices = async (req: AuthRequest, res: Response) => {
  try {
    return res.json(await repos.invoices.find({}, { by: 'createdAt' }));
  } catch (error: any) {
    return res.status(500).json({ message: error.message });
  }
};

// ========================================================
// 11. APPOINTMENTS CONTROLLER
// ========================================================
export const getAppointments = async (req: AuthRequest, res: Response) => {
  try {
    const list = await repos.appointments.find();
    return res.json(list.sort((a, b) => `${a.date}`.localeCompare(`${b.date}`)));
  } catch (error: any) {
    return res.status(500).json({ message: error.message });
  }
};

export const createAppointment = async (req: AuthRequest, res: Response) => {
  try {
    const appointment = await newAppointment(req.body);
    emitEvent('appointment-booked', {
      appointment,
      message: `New Appointment: ${req.body.patientName} (${req.body.department || 'General'}) on ${req.body.date}`
    });
    emitEvent('queue-update', { type: 'appointment', data: appointment });

    await recordAudit(req, 'CREATE_APPOINTMENT', `Scheduled appointment ${appointment.appointmentId} on ${req.body.date}`, req.body.patientId);
    return res.status(201).json(appointment);
  } catch (error: any) {
    return res.status(500).json({ message: error.message });
  }
};

export const createPublicAppointment = async (req: any, res: Response) => {
  try {
    const year = new Date().getFullYear();
    const {
      patientName,
      patientPhone,
      patientEmail,
      gender,
      age,
      department,
      doctorName,
      date,
      timeSlot,
      reason
    } = req.body;

    if (!patientName || !patientPhone) {
      return res.status(400).json({ message: 'Patient full name and phone number are required.' });
    }

    const dept = department || 'General Medicine';
    const doctor = doctorName || 'Attending Physician';
    const why = reason || 'Online Consultation Booking';
    const years = Number(age) || 30;

    const patientId = req.body.patientId
      || (await repos.patients.findOne({ phone: patientPhone }))?.patientId
      || (await newPatient({
        fullName: patientName, phone: patientPhone, email: patientEmail || '', gender: gender || 'Other',
        age: years, dob: `${year - years}-01-01`, emergencyContactName: 'Self', emergencyContactPhone: patientPhone,
        bloodGroup: 'Pending Triage', allergies: [], chronicConditions: []
      })).patientId;

    const appointment = await newAppointment({
      patientId, patientName, patientPhone, patientEmail, doctorId: req.body.doctorId || 'doc-1', doctorName: doctor,
      department: dept, date: date || localDate(), timeSlot: timeSlot || '09:00 AM', reason: why
    });

    // The visit waits for the 100 ETB registration fee before it joins the triage queue.
    const visit = await newVisit('A', {
      patientId, patientName, visitType: 'Appointment', department: dept, reasonForVisit: why, status: 'WAITING_REGISTRATION_PAYMENT'
    });
    const invoice = await newInvoice({
      visitId: visit.visitId, patientId, patientName, department: dept, doctorName: doctor,
      subtotal: 100, insuranceCoveragePercent: 0, totalAmount: 100, patientAmount: 100, insuranceAmount: 0, paidAmount: 0,
      paymentStatus: 'UNPAID', paymentMethod: 'Unpaid',
      items: [{ description: `Hospital Outpatient Registration & Card Fee (${department || 'General'})`, quantity: 1, unitPrice: 100, totalPrice: 100, category: 'Registration' }]
    });

    emitEvent('appointment-booked', { appointment, visit, invoice, message: `New Online Appointment: ${patientName} (${dept}) - Registration Fee Pending` });
    emitEvent('queue-update', { type: 'appointment', data: appointment, visit, invoice });
    return res.status(201).json({ ...appointment, visitId: visit.visitId, invoiceId: invoice.invoiceId });
  } catch (error: any) {
    console.error('createPublicAppointment error:', error);
    return res.status(500).json({ message: error.message });
  }
};

// ========================================================
// 12. ADMIN & AUDIT LOG CONTROLLER
// ========================================================
export const getAdminStats = async (req: AuthRequest, res: Response) => {
  try {
    const [visits, invoices, labOrders, appointments, medicines] = await Promise.all([
      repos.visits.find(), repos.invoices.find(), repos.labOrders.find(), repos.appointments.find(), repos.medicines.find()
    ]);
    const doctorsCount = await repos.users.count({ role: 'doctor' });

    // Days start at midnight in the hospital, not on the server.
    const today = localDate();
    const isToday = (date: any) => !!date && localDate(date) === today;

    const visitTrends = Array.from({ length: 7 }, (_, i) => {
      const date = addDays(today, i - 6);
      return {
        day: new Date(`${date}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' }),
        visits: visits.filter(v => localDate(v.registrationDate) === date).length
      };
    });
    const byDepartment = new Map<string, number>();
    visits.forEach(v => byDepartment.set(v.department, (byDepartment.get(v.department) || 0) + 1));

    return res.json({
      totalPatientsToday: visits.filter(v => isToday(v.registrationDate)).length,
      todayRevenue: invoices.filter(i => isToday(i.paidAt)).reduce((sum, i) => sum + (i.paidAmount || 0), 0),
      pendingPaymentsCount: invoices.filter(i => ['UNPAID', 'PARTIAL'].includes(i.paymentStatus)).length,
      databaseConnected: !isDemo() && await isDatabaseUp(),
      doctorsCount,
      labTestsToday: labOrders.filter(o => isToday(o.createdAt)).length,
      appointmentsToday: appointments.filter(a => a.date === today).length,
      lowStockMedicinesCount: medicines.filter(m => m.stockQuantity <= m.minStockLevel).length,
      visitTrends,
      departmentDistribution: [...byDepartment].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value)
    });
  } catch (error: any) {
    return res.status(500).json({ message: error.message });
  }
};

export const getAuditLogs = async (req: AuthRequest, res: Response) => {
  try {
    return res.json(await repos.auditLogs.find({}, { by: 'createdAt', limit: 100 }));
  } catch (error: any) {
    return res.status(500).json({ message: error.message });
  }
};

export const getUsers = async (req: AuthRequest, res: Response) => {
  try {
    return res.json((await repos.users.find({}, { by: 'createdAt' })).map(withoutPassword));
  } catch (error: any) {
    return res.status(500).json({ message: error.message });
  }
};

export const createUser = async (req: AuthRequest, res: Response) => {
  try {
    const { name, email, password, role, department, phone } = req.body;
    if (!name || !email || String(password || '').length < 8) {
      return res.status(400).json({ message: 'Enter a name, an email and a password of at least 8 characters.' });
    }
    const cleanEmail = String(email).toLowerCase().trim();
    if (await repos.users.findOne({ email: cleanEmail })) return res.status(400).json({ message: 'User with this email already exists' });

    const user = await repos.users.create({ name, email: cleanEmail, passwordHash: bcrypt.hashSync(String(password), bcrypt.genSaltSync(10)), role, department, phone });
    await recordAudit(req, 'CREATE_USER', `Created staff account for ${name} (${role})`);
    return res.status(201).json(withoutPassword(user));
  } catch (error: any) {
    return res.status(500).json({ message: error.message });
  }
};

// ========================================================
// 12. PAYROLL & EMPLOYEE COMPENSATION CONTROLLERS
// ========================================================
export const getPayrollRecords = async (req: AuthRequest, res: Response) => {
  try {
    const { month, department, status, search } = req.query;
    const filter: any = {};
    if (month && month !== 'ALL') filter.month = month;
    if (department && department !== 'ALL') filter.department = department;
    if (status && status !== 'ALL') filter.paymentStatus = status;
    if (search) filter.any = ['employeeName', 'employeeEmail', 'payrollId', 'transactionReference'].map(field => ({ [field]: contains(String(search)) }));
    return res.json(await repos.payroll.find(filter, { by: 'paymentDate' }));
  } catch (error: any) {
    return res.status(500).json({ message: error.message });
  }
};

export const disbursePayroll = async (req: AuthRequest, res: Response) => {
  try {
    const {
      employeeId,
      employeeName,
      employeeEmail,
      role,
      department,
      month,
      baseSalary,
      allowances = 0,
      bonus = 0,
      deductions = 0,
      paymentMethod = 'Bank Transfer (CBE)',
      notes
    } = req.body;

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

    const record = await createNumbered(repos.payroll, 'payrollId', 'PAY', 1, payload, 4);
    await recordAudit(req, 'DISBURSE_PAYROLL', `Disbursed ${netSalary} ETB salary to ${employeeName} (${role}) for ${month} via ${paymentMethod}`);
    emitEvent('payroll-disbursed', record, 'admin-room');
    return res.status(201).json(record);
  } catch (error: any) {
    return res.status(500).json({ message: error.message });
  }
};

export const updatePayrollStatus = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { paymentStatus } = req.body;
    const record = await repos.payroll.updateOne({ any: [{ _id: id }, { payrollId: id }] }, { paymentStatus, ...(paymentStatus === 'PAID' ? { paymentDate: new Date() } : {}) });
    if (!record) return res.status(404).json({ message: 'Payroll record not found' });
    await recordAudit(req, 'UPDATE_PAYROLL_STATUS', `Updated payroll status for ${record.payrollId} to ${paymentStatus}`);
    return res.json(record);
  } catch (error: any) {
    return res.status(500).json({ message: error.message });
  }
};

export const getPayrollSummary = async (req: AuthRequest, res: Response) => {
  try {
    const allRecords = await repos.payroll.find();

    const currentMonth = new Date(`${localDate()}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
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
  } catch (error: any) {
    return res.status(500).json({ message: error.message });
  }
};
