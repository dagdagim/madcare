import { Response } from 'express';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { AuthRequest, generateToken } from '../middleware/auth';
import {
  User,
  Patient,
  Visit,
  VitalSigns,
  Consultation,
  LaboratoryOrder,
  RadiologyOrder,
  Prescription,
  Medicine,
  Invoice,
  Appointment,
  Admission,
  AuditLog,
  PayrollRecord
} from '../models/Schemas';
import { dbStore } from '../config/localStore';
import { emitEvent } from '../sockets/socketHandler';

const isMongoReady = () => mongoose.connection.readyState === 1;

// Helper to log audit
const recordAudit = async (req: AuthRequest, action: string, details: string, patientId?: string) => {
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
      await AuditLog.create(auditData);
    } else {
      dbStore.auditLogs.unshift({ _id: 'al-' + Date.now(), ...auditData });
    }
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
    const cleanEmail = (email || '').toLowerCase().trim();

    let user: any = null;
    if (isMongoReady()) {
      user = await User.findOne({ email: cleanEmail });
    } else {
      user = dbStore.users.find(u => u.email.toLowerCase() === cleanEmail);
    }

    if (!user) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    const isMatch = bcrypt.compareSync(password || '', user.passwordHash);
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    const userId = user._id ? user._id.toString() : user.id;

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

    let userClean: any = null;
    if (isMongoReady()) {
      const user = await User.findById(req.user.id).select('-passwordHash').lean();
      if (!user) return res.status(404).json({ message: 'User not found' });
      userClean = { ...user, id: user._id.toString() };
    } else {
      const user = dbStore.users.find(u => u._id === req.user?.id || u.id === req.user?.id);
      if (!user) return res.status(404).json({ message: 'User not found' });
      const { passwordHash, ...clean } = user;
      userClean = clean;
    }

    return res.json(userClean);
  } catch (error: any) {
    return res.status(500).json({ message: error.message });
  }
};

// ========================================================
// 2. PATIENT & RECEPTION CONTROLLER
// ========================================================
export const searchPatients = async (req: AuthRequest, res: Response) => {
  try {
    const { query } = req.query;

    if (isMongoReady()) {
      if (!query) {
        const patients = await Patient.find().sort({ registrationDate: -1 }).limit(20).lean();
        return res.json(patients);
      }
      const q = String(query).trim();
      const regex = new RegExp(q, 'i');
      const patients = await Patient.find({
        $or: [
          { patientId: regex },
          { fullName: regex },
          { phone: regex },
          { nationalId: regex },
          { email: regex }
        ]
      }).sort({ registrationDate: -1 }).limit(50).lean();
      return res.json(patients);
    } else {
      if (!query) return res.json(dbStore.patients.slice(0, 10));
      const q = String(query).toLowerCase().trim();
      const results = dbStore.patients.filter(p =>
        p.patientId.toLowerCase().includes(q) ||
        p.fullName.toLowerCase().includes(q) ||
        p.phone.includes(q) ||
        (p.nationalId && p.nationalId.toLowerCase().includes(q))
      );
      return res.json(results);
    }
  } catch (error: any) {
    return res.status(500).json({ message: error.message });
  }
};

export const getPatientById = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;

    if (isMongoReady()) {
      const isObjectId = mongoose.Types.ObjectId.isValid(id);
      const query = isObjectId ? { $or: [{ _id: id }, { patientId: id }] } : { patientId: id };
      const patient = await Patient.findOne(query).lean();
      if (!patient) return res.status(404).json({ message: 'Patient not found' });

      const visits = await Visit.find({ patientId: patient.patientId }).sort({ registrationDate: -1 }).lean();
      return res.json({ patient, visits });
    } else {
      const patient = dbStore.patients.find(p => p.patientId === id || p._id === id);
      if (!patient) return res.status(404).json({ message: 'Patient not found' });
      const visits = dbStore.visits.filter(v => v.patientId === patient.patientId);
      return res.json({ patient, visits });
    }
  } catch (error: any) {
    return res.status(500).json({ message: error.message });
  }
};

export const createPatient = async (req: AuthRequest, res: Response) => {
  try {
    const year = new Date().getFullYear();

    if (isMongoReady()) {
      const count = await Patient.countDocuments();
      const patientId = `MC-${year}-${String(count + 246).padStart(6, '0')}`;
      const patient = await Patient.create({
        ...req.body,
        patientId,
        registrationDate: new Date()
      });

      await recordAudit(req, 'CREATE_PATIENT', `Registered new patient ${patient.fullName} (${patientId})`, patientId);

      return res.status(201).json(patient);
    } else {
      const count = dbStore.patients.length;
      const patientId = `MC-${year}-${String(count + 246).padStart(6, '0')}`;
      const newPatient = {
        _id: 'p-' + Date.now(),
        patientId,
        registrationDate: new Date(),
        ...req.body
      };
      dbStore.patients.unshift(newPatient);
      return res.status(201).json(newPatient);
    }
  } catch (error: any) {
    return res.status(500).json({ message: error.message });
  }
};

// ========================================================
// 3. VISIT & QUEUE CONTROLLER
// ========================================================
export const createVisit = async (req: AuthRequest, res: Response) => {
  try {
    const { patientId, visitType, department, reasonForVisit } = req.body;
    const year = new Date().getFullYear();

    if (isMongoReady()) {
      const patient = await Patient.findOne({ patientId });
      if (!patient) return res.status(404).json({ message: 'Patient not found' });

      const count = await Visit.countDocuments();
      const visitId = `VIS-${year}-${String(count + 8915).padStart(6, '0')}`;
      const prefix = visitType === 'Emergency' ? 'E' : (department || 'G').substring(0, 1).toUpperCase();
      const queueToken = `${prefix}-${String(count + 1).padStart(3, '0')}`;

      const visit = await Visit.create({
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

      emitEvent('queue-update', { visit, message: `New patient token ${queueToken} queued in ${department}` });
      await recordAudit(req, 'CREATE_VISIT', `Created visit ${visitId} (token ${queueToken}) for ${patient.fullName}`, patientId);

      return res.status(201).json(visit);
    } else {
      const patient = dbStore.patients.find(p => p.patientId === patientId);
      if (!patient) return res.status(404).json({ message: 'Patient not found' });

      const count = dbStore.visits.length;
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

      dbStore.visits.unshift(visit);
      emitEvent('queue-update', { visit, message: `New patient token ${queueToken} queued in ${department}` });
      return res.status(201).json(visit);
    }
  } catch (error: any) {
    return res.status(500).json({ message: error.message });
  }
};

export const getQueue = async (req: AuthRequest, res: Response) => {
  try {
    const { department, status } = req.query;

    if (isMongoReady()) {
      const filter: any = {};
      if (department && department !== 'All') filter.department = department;
      if (status && status !== 'All') filter.status = status;

      const visits = await Visit.find(filter).sort({ registrationDate: -1 }).lean();
      return res.json(visits);
    } else {
      let list = [...dbStore.visits];
      if (department && department !== 'All') list = list.filter(v => v.department === department);
      if (status && status !== 'All') list = list.filter(v => v.status === status);
      return res.json(list);
    }
  } catch (error: any) {
    return res.status(500).json({ message: error.message });
  }
};

export const updateVisitStatus = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { status, doctorName, doctorId } = req.body;

    if (isMongoReady()) {
      const updateData: any = { status };
      if (doctorName) updateData.attendingDoctorName = doctorName;
      if (doctorId) updateData.attendingDoctorId = doctorId;
      if (status === 'DISCHARGED') updateData.dischargeDate = new Date();

      const visit = await Visit.findOneAndUpdate(
        { $or: [{ visitId: id }, { _id: mongoose.Types.ObjectId.isValid(id) ? id : null }] },
        updateData,
        { new: true }
      );

      if (!visit) return res.status(404).json({ message: 'Visit not found' });

      emitEvent('queue-update', { visit, message: `Patient ${visit.patientName} status changed to ${status}` });
      await recordAudit(req, 'UPDATE_VISIT_STATUS', `Visit ${visit.visitId} status changed to ${status}`, visit.patientId);

      return res.json(visit);
    } else {
      const visit = dbStore.visits.find(v => v.visitId === id || v._id === id);
      if (!visit) return res.status(404).json({ message: 'Visit not found' });

      visit.status = status;
      if (doctorName) visit.attendingDoctorName = doctorName;
      if (doctorId) visit.attendingDoctorId = doctorId;
      if (status === 'DISCHARGED') visit.dischargeDate = new Date();

      emitEvent('queue-update', { visit, message: `Patient ${visit.patientName} status changed to ${status}` });
      return res.json(visit);
    }
  } catch (error: any) {
    return res.status(500).json({ message: error.message });
  }
};

// ========================================================
// 4. TRIAGE / VITAL SIGNS CONTROLLER
// ========================================================
export const recordVitals = async (req: AuthRequest, res: Response) => {
  try {
    const { visitId, patientId, temperature, weight, height, bpSystolic, bpDiastolic, pulse, spO2, respRate, painScore, glucose, bloodGroup, notes } = req.body;
    const bmi = height > 0 ? Number((weight / (height * height)).toFixed(1)) : undefined;

    if (isMongoReady()) {
      const vitals = await VitalSigns.findOneAndUpdate(
        { visitId },
        {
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
        },
        { upsert: true, new: true }
      );

      // Update patient's official blood group if provided by triage nurse
      if (bloodGroup && bloodGroup !== 'Pending Triage' && bloodGroup !== 'Unknown (Pending Triage)') {
        await Patient.findOneAndUpdate({ patientId }, { bloodGroup });
      }

      await Visit.findOneAndUpdate({ visitId }, { status: 'WAITING_DOCTOR' });
      emitEvent('queue-update', { visitId, status: 'WAITING_DOCTOR', message: `Vitals recorded for ${visitId}` });
      await recordAudit(req, 'RECORD_VITALS', `Recorded vital signs and blood group (${bloodGroup || 'N/A'}) for visit ${visitId}`, patientId);

      return res.status(201).json(vitals);
    } else {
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

      dbStore.vitals.unshift(vitals);

      if (bloodGroup && bloodGroup !== 'Pending Triage' && bloodGroup !== 'Unknown (Pending Triage)') {
        const pat = dbStore.patients.find(p => p.patientId === patientId);
        if (pat) pat.bloodGroup = bloodGroup;
      }

      const visit = dbStore.visits.find(v => v.visitId === visitId);
      if (visit) visit.status = 'WAITING_DOCTOR';

      emitEvent('queue-update', { visitId, status: 'WAITING_DOCTOR', message: `Vitals recorded for ${visitId}` });
      return res.status(201).json(vitals);
    }
  } catch (error: any) {
    return res.status(500).json({ message: error.message });
  }
};

export const getVitalsByVisit = async (req: AuthRequest, res: Response) => {
  try {
    const { visitId } = req.params;

    if (isMongoReady()) {
      const vitals = await VitalSigns.findOne({ visitId }).sort({ createdAt: -1 }).lean();
      return res.json(vitals || null);
    } else {
      const vitals = dbStore.vitals.find(v => v.visitId === visitId);
      return res.json(vitals || null);
    }
  } catch (error: any) {
    return res.status(500).json({ message: error.message });
  }
};

// ========================================================
// 5. CONSULTATION CONTROLLER
// ========================================================
export const createConsultation = async (req: AuthRequest, res: Response) => {
  try {
    const { visitId, patientId, chiefComplaint, historyOfPresentIllness, physicalExam, primaryDiagnosis, secondaryDiagnoses, planFlags, followUpDate, notes } = req.body;

    let nextStatus = 'IN_CONSULTATION';
    if (planFlags?.requestLab) nextStatus = 'LAB_REQUESTED';
    else if (planFlags?.requestRadiology) nextStatus = 'RADIOLOGY_REQUESTED';
    else if (planFlags?.prescribeMedicine) nextStatus = 'PHARMACY';
    else if (planFlags?.discharge) nextStatus = 'DISCHARGED';

    if (isMongoReady()) {
      const consultation = await Consultation.create({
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

      await Visit.findOneAndUpdate(
        { visitId },
        { status: nextStatus, attendingDoctorName: req.user?.name || 'Attending Doctor', attendingDoctorId: req.user?.id }
      );

      emitEvent('queue-update', { visitId, status: nextStatus, message: `Consultation saved for ${visitId}` });
      await recordAudit(req, 'CREATE_CONSULTATION', `Diagnosis: ${primaryDiagnosis} for visit ${visitId}`, patientId);

      return res.status(201).json(consultation);
    } else {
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

      dbStore.consultations.unshift(consultation);
      const visit = dbStore.visits.find(v => v.visitId === visitId);
      if (visit) {
        visit.status = nextStatus;
        visit.attendingDoctorName = req.user?.name || 'Dr. Samuel Miller';
      }

      emitEvent('queue-update', { visitId, status: nextStatus, message: `Consultation saved for ${visitId}` });
      return res.status(201).json(consultation);
    }
  } catch (error: any) {
    return res.status(500).json({ message: error.message });
  }
};

export const getConsultationByVisit = async (req: AuthRequest, res: Response) => {
  try {
    const { visitId } = req.params;

    if (isMongoReady()) {
      const c = await Consultation.findOne({ visitId }).sort({ createdAt: -1 }).lean();
      return res.json(c || null);
    } else {
      const c = dbStore.consultations.find(item => item.visitId === visitId);
      return res.json(c || null);
    }
  } catch (error: any) {
    return res.status(500).json({ message: error.message });
  }
};

// ========================================================
// 6. LABORATORY CONTROLLER
// ========================================================
export const createLabOrder = async (req: AuthRequest, res: Response) => {
  try {
    const { visitId, patientId, patientName, sampleType, suspectedDisease, tests, priority, comments } = req.body;
    const year = new Date().getFullYear();
    const totalPrice = (tests || []).reduce((acc: number, item: any) => acc + (item.price || 0), 0);

    if (isMongoReady()) {
      const count = await LaboratoryOrder.countDocuments();
      const orderId = `LAB-${year}-${String(count + 322).padStart(6, '0')}`;

      const order = await LaboratoryOrder.create({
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
      const invCount = await Invoice.countDocuments();
      const invoiceId = `INV-${year}-${String(invCount + 982).padStart(6, '0')}`;
      await Invoice.create({
        invoiceId,
        visitId,
        patientId,
        patientName,
        items: (tests || []).map((t: any) => ({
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

      emitEvent('lab-order-new', { order, message: `New lab order ${orderId} (${sampleType || 'Blood'} - ${suspectedDisease || 'Investigation'}) created for ${patientName}` }, 'lab-room');
      await recordAudit(req, 'CREATE_LAB_ORDER', `Created lab order ${orderId} for ${patientName} (Target: ${suspectedDisease || 'General'}, Specimen: ${sampleType || 'Blood'})`, patientId);

      return res.status(201).json(order);
    } else {
      const count = dbStore.labOrders.length;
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

      dbStore.labOrders.unshift(order);

      const invCount = dbStore.invoices.length;
      const invoiceId = `INV-${year}-${String(invCount + 982).padStart(6, '0')}`;
      dbStore.invoices.unshift({
        _id: 'inv-' + Date.now(),
        invoiceId,
        visitId,
        patientId,
        patientName,
        items: (tests || []).map((t: any) => ({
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

      emitEvent('lab-order-new', { order, message: `New lab order ${orderId} created for ${patientName}` }, 'lab-room');
      return res.status(201).json(order);
    }
  } catch (error: any) {
    return res.status(500).json({ message: error.message });
  }
};

export const getLabOrders = async (req: AuthRequest, res: Response) => {
  try {
    if (isMongoReady()) {
      const orders = await LaboratoryOrder.find().sort({ createdAt: -1 }).lean();
      return res.json(orders);
    } else {
      return res.json(dbStore.labOrders);
    }
  } catch (error: any) {
    return res.status(500).json({ message: error.message });
  }
};

export const payLabOrder = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { paymentMethod = 'Cash' } = req.body;
    const year = new Date().getFullYear();

    if (isMongoReady()) {
      const order = await LaboratoryOrder.findOne({
        $or: [{ orderId: id }, { _id: mongoose.Types.ObjectId.isValid(id) ? id : null }]
      });

      if (!order) return res.status(404).json({ message: 'Lab order not found' });

      order.paymentStatus = 'PAID';
      order.orderStatus = 'IN_PROGRESS';
      await order.save();

      // Update linked invoice if exists
      const invoice = await Invoice.findOne({ visitId: order.visitId, paymentStatus: 'UNPAID' });
      if (invoice) {
        invoice.paymentStatus = 'PAID';
        invoice.paidAmount = invoice.patientAmount;
        invoice.paymentMethod = paymentMethod;
        invoice.receiptId = `REC-${year}-${String(Math.floor(Math.random() * 90000) + 10000)}`;
        invoice.paidAt = new Date();
        invoice.cashierName = req.user?.name || 'Lab Cashier Counter';
        await invoice.save();
      }

      emitEvent('queue-update', { visitId: order.visitId, message: `Lab payment verified for ${order.patientName}. Examination can begin.` });
      await recordAudit(req, 'PAY_LAB_ORDER', `Verified payment for Lab Order ${order.orderId} via ${paymentMethod}`, order.patientId);

      return res.json(order);
    } else {
      const order = dbStore.labOrders.find(o => o.orderId === id || o._id === id);
      if (!order) return res.status(404).json({ message: 'Lab order not found' });

      order.paymentStatus = 'PAID';
      order.orderStatus = 'IN_PROGRESS';

      const invoice = dbStore.invoices.find(i => i.visitId === order.visitId);
      if (invoice) {
        invoice.paymentStatus = 'PAID';
        invoice.paidAmount = invoice.patientAmount;
        invoice.paymentMethod = paymentMethod;
        invoice.receiptId = `REC-${year}-${String(Math.floor(Math.random() * 90000) + 10000)}`;
      }

      emitEvent('queue-update', { visitId: order.visitId, message: `Lab payment verified for ${order.patientName}` });
      return res.json(order);
    }
  } catch (error: any) {
    return res.status(500).json({ message: error.message });
  }
};

export const submitLabResults = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { tests, comments } = req.body;

    if (isMongoReady()) {
      const order = await LaboratoryOrder.findOneAndUpdate(
        { $or: [{ orderId: id }, { _id: mongoose.Types.ObjectId.isValid(id) ? id : null }] },
        {
          tests,
          orderStatus: 'COMPLETED',
          labTechnicianName: req.user?.name || 'Lab Technician',
          completedAt: new Date(),
          ...(comments ? { comments } : {})
        },
        { new: true }
      );

      if (!order) return res.status(404).json({ message: 'Lab order not found' });

      await Visit.findOneAndUpdate({ visitId: order.visitId }, { status: 'DOCTOR_REVIEW' });
      emitEvent('lab-result-ready', { orderId: order.orderId, patientName: order.patientName }, 'doctor-room');
      await recordAudit(req, 'SUBMIT_LAB_RESULTS', `Submitted results for lab order ${order.orderId}`, order.patientId);

      return res.json(order);
    } else {
      const order = dbStore.labOrders.find(o => o.orderId === id);
      if (!order) return res.status(404).json({ message: 'Lab order not found' });

      order.tests = tests;
      order.orderStatus = 'COMPLETED';
      order.labTechnicianName = req.user?.name || 'Lab Tech';
      order.completedAt = new Date();
      if (comments) order.comments = comments;

      const visit = dbStore.visits.find(v => v.visitId === order.visitId);
      if (visit) visit.status = 'DOCTOR_REVIEW';

      emitEvent('lab-result-ready', { orderId: id, patientName: order.patientName }, 'doctor-room');
      return res.json(order);
    }
  } catch (error: any) {
    return res.status(500).json({ message: error.message });
  }
};

// ========================================================
// 7. RADIOLOGY CONTROLLER
// ========================================================
export const createRadiologyOrder = async (req: AuthRequest, res: Response) => {
  try {
    const { visitId, patientId, patientName, modality, bodyPart, price = 400 } = req.body;
    const year = new Date().getFullYear();

    if (isMongoReady()) {
      const count = await RadiologyOrder.countDocuments();
      const orderId = `RAD-${year}-${String(count + 110).padStart(6, '0')}`;

      const order = await RadiologyOrder.create({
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
        await Visit.findOneAndUpdate({ visitId }, { status: 'RADIOLOGY_REQUESTED' });
      }

      // Auto-create Billing invoice for Radiology scan
      if (price > 0) {
        const invCount = await Invoice.countDocuments();
        const invoiceId = `INV-${year}-${String(invCount + 982).padStart(6, '0')}`;
        await Invoice.create({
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

      emitEvent('radiology-order-new', { order, message: `New radiology scan ${orderId} (${modality}) requested for ${patientName}` }, 'radiology-room');
      emitEvent('queue-update', { visitId, status: 'RADIOLOGY_REQUESTED', message: `Radiology scan (${modality}) ordered for ${patientName}` });
      await recordAudit(req, 'CREATE_RADIOLOGY_ORDER', `Requested ${modality} (${bodyPart}) for ${patientName}`, patientId);
      return res.status(201).json(order);
    } else {
      const count = dbStore.radiologyOrders.length;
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
        paymentStatus: 'UNPAID' as const,
        orderStatus: 'ORDERED' as const,
        createdAt: new Date()
      };

      dbStore.radiologyOrders.unshift(order);
      const targetVisit = dbStore.visits.find(v => v.visitId === visitId);
      if (targetVisit) targetVisit.status = 'RADIOLOGY_REQUESTED';

      if (price > 0) {
        dbStore.invoices.unshift({
          _id: 'inv-' + Date.now(),
          invoiceId: `INV-${year}-${String(dbStore.invoices.length + 982).padStart(6, '0')}`,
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

      emitEvent('radiology-order-new', { order, message: `New radiology scan ${orderId} (${modality}) requested for ${patientName}` }, 'radiology-room');
      emitEvent('queue-update', { visitId, status: 'RADIOLOGY_REQUESTED', message: `Radiology scan (${modality}) ordered for ${patientName}` });
      return res.status(201).json(order);
    }
  } catch (error: any) {
    return res.status(500).json({ message: error.message });
  }
};

export const getRadiologyOrders = async (req: AuthRequest, res: Response) => {
  try {
    if (isMongoReady()) {
      const orders = await RadiologyOrder.find().sort({ createdAt: -1 }).lean();
      return res.json(orders);
    } else {
      return res.json(dbStore.radiologyOrders);
    }
  } catch (error: any) {
    return res.status(500).json({ message: error.message });
  }
};

export const payRadiologyOrder = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { paymentMethod = 'Cash' } = req.body;
    const year = new Date().getFullYear();

    if (isMongoReady()) {
      const order = await RadiologyOrder.findOne({
        $or: [{ orderId: id }, { _id: mongoose.Types.ObjectId.isValid(id) ? id : null }]
      });

      if (!order) return res.status(404).json({ message: 'Radiology order not found' });

      order.paymentStatus = 'PAID';
      order.orderStatus = 'IN_PROGRESS';
      await order.save();

      // Update linked invoice if exists
      const invoice = await Invoice.findOne({ visitId: order.visitId, paymentStatus: 'UNPAID' });
      if (invoice) {
        invoice.paymentStatus = 'PAID';
        invoice.paidAmount = invoice.patientAmount;
        invoice.paymentMethod = paymentMethod;
        invoice.receiptId = `REC-${year}-${String(Math.floor(Math.random() * 90000) + 10000)}`;
        invoice.paidAt = new Date();
        invoice.cashierName = req.user?.name || 'Radiology Cashier Counter';
        await invoice.save();
      }

      emitEvent('radiology-payment-confirmed', { orderId: order.orderId, patientName: order.patientName }, 'radiology-room');
      emitEvent('queue-update', { visitId: order.visitId, message: `Radiology payment verified for ${order.patientName}. Imaging scan can begin.` });
      await recordAudit(req, 'PAY_RADIOLOGY_ORDER', `Verified payment for Radiology Order ${order.orderId} via ${paymentMethod}`, order.patientId);

      return res.json(order);
    } else {
      const order = dbStore.radiologyOrders.find(o => o.orderId === id || o._id === id);
      if (!order) return res.status(404).json({ message: 'Radiology order not found' });

      order.paymentStatus = 'PAID';
      order.orderStatus = 'IN_PROGRESS';

      const invoice = dbStore.invoices.find(i => i.visitId === order.visitId);
      if (invoice) {
        invoice.paymentStatus = 'PAID';
        invoice.paidAmount = invoice.patientAmount;
        invoice.paymentMethod = paymentMethod;
        invoice.receiptId = `REC-${year}-${String(Math.floor(Math.random() * 90000) + 10000)}`;
      }

      emitEvent('radiology-payment-confirmed', { orderId: order.orderId, patientName: order.patientName }, 'radiology-room');
      emitEvent('queue-update', { visitId: order.visitId, message: `Radiology payment verified for ${order.patientName}` });
      return res.json(order);
    }
  } catch (error: any) {
    return res.status(500).json({ message: error.message });
  }
};

export const submitRadiologyReport = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { findings, impression, imageUrl } = req.body;

    if (isMongoReady()) {
      const order = await RadiologyOrder.findOneAndUpdate(
        { $or: [{ orderId: id }, { _id: mongoose.Types.ObjectId.isValid(id) ? id : null }] },
        {
          findings,
          impression,
          ...(imageUrl ? { imageUrl } : {}),
          orderStatus: 'COMPLETED',
          radiologistName: req.user?.name || 'Radiologist',
          completedAt: new Date()
        },
        { new: true }
      );

      if (!order) return res.status(404).json({ message: 'Radiology order not found' });

      await Visit.findOneAndUpdate({ visitId: order.visitId }, { status: 'DOCTOR_REVIEW' });
      emitEvent('radiology-result-ready', { orderId: order.orderId, patientName: order.patientName }, 'doctor-room');
      emitEvent('queue-update', { visitId: order.visitId, status: 'DOCTOR_REVIEW', message: `Radiology report completed for ${order.patientName}` });
      await recordAudit(req, 'SUBMIT_RADIOLOGY_REPORT', `Completed report for scan ${order.orderId}`, order.patientId);
      return res.json(order);
    } else {
      const order = dbStore.radiologyOrders.find(o => o.orderId === id);
      if (!order) return res.status(404).json({ message: 'Radiology order not found' });

      order.findings = findings;
      order.impression = impression;
      if (imageUrl) order.imageUrl = imageUrl;
      order.orderStatus = 'COMPLETED';
      order.radiologistName = req.user?.name || 'Dr. Marcus Radiology';
      order.completedAt = new Date();

      const visit = dbStore.visits.find(v => v.visitId === order.visitId);
      if (visit) visit.status = 'DOCTOR_REVIEW';

      emitEvent('radiology-result-ready', { orderId: order.orderId, patientName: order.patientName }, 'doctor-room');
      emitEvent('queue-update', { visitId: order.visitId, status: 'DOCTOR_REVIEW', message: `Radiology report completed for ${order.patientName}` });
      return res.json(order);
    }
  } catch (error: any) {
    return res.status(500).json({ message: error.message });
  }
};

// ========================================================
// 8. PHARMACY & INVENTORY CONTROLLER
// ========================================================
export const createPrescription = async (req: AuthRequest, res: Response) => {
  try {
    const { visitId, patientId, patientName, items } = req.body;
    const year = new Date().getFullYear();
    const totalPrice = (items || []).reduce((acc: number, item: any) => acc + (item.quantity * item.unitPrice), 0);

    if (isMongoReady()) {
      const count = await Prescription.countDocuments();
      const prescriptionId = `RX-${year}-${String(count + 822).padStart(6, '0')}`;

      const prescription = await Prescription.create({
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
        await Visit.findOneAndUpdate({ visitId }, { status: 'PHARMACY' });
      }

      // Auto-create Billing invoice for medications
      if (totalPrice > 0) {
        const invCount = await Invoice.countDocuments();
        const invoiceId = `INV-${year}-${String(invCount + 982).padStart(6, '0')}`;
        await Invoice.create({
          invoiceId,
          visitId: visitId || `VIS-${patientId}`,
          patientId,
          patientName,
          items: (items || []).map((i: any) => ({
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

      emitEvent('pharmacy-rx-new', { prescription }, 'pharmacy-room');
      emitEvent('queue-update', { visitId, status: 'PHARMACY', message: `Prescription issued for ${patientName}` });
      await recordAudit(req, 'CREATE_PRESCRIPTION', `Prescribed Rx ${prescriptionId} for ${patientName} (${items?.length || 0} medicines, ${totalPrice} ETB)`, patientId);

      return res.status(201).json(prescription);
    } else {
      const count = dbStore.prescriptions.length;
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
        status: 'PENDING' as const,
        paymentStatus: 'UNPAID' as const,
        createdAt: new Date()
      };

      dbStore.prescriptions.unshift(prescription);
      const targetVisit = dbStore.visits.find(v => v.visitId === visitId);
      if (targetVisit) targetVisit.status = 'PHARMACY';

      if (totalPrice > 0) {
        dbStore.invoices.unshift({
          _id: 'inv-' + Date.now(),
          invoiceId: `INV-${year}-${String(dbStore.invoices.length + 982).padStart(6, '0')}`,
          visitId: visitId || `VIS-${patientId}`,
          patientId,
          patientName,
          items: (items || []).map((i: any) => ({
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

      emitEvent('pharmacy-rx-new', { prescription }, 'pharmacy-room');
      emitEvent('queue-update', { visitId, status: 'PHARMACY', message: `Prescription issued for ${patientName}` });
      return res.status(201).json(prescription);
    }
  } catch (error: any) {
    return res.status(500).json({ message: error.message });
  }
};

export const getPrescriptions = async (req: AuthRequest, res: Response) => {
  try {
    if (isMongoReady()) {
      const rxList = await Prescription.find().sort({ createdAt: -1 }).lean();
      return res.json(rxList);
    } else {
      return res.json(dbStore.prescriptions);
    }
  } catch (error: any) {
    return res.status(500).json({ message: error.message });
  }
};

export const dispensePrescription = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;

    if (isMongoReady()) {
      const rx = await Prescription.findOne({
        $or: [{ prescriptionId: id }, { _id: mongoose.Types.ObjectId.isValid(id) ? id : null }]
      });
      if (!rx) return res.status(404).json({ message: 'Prescription not found' });

      // Deduct inventory
      for (const item of rx.items) {
        await Medicine.findOneAndUpdate(
          { name: new RegExp(`^${item.medicineName}$`, 'i') },
          { $inc: { stockQuantity: -item.quantity } }
        );
      }

      rx.status = 'DISPENSED';
      rx.pharmacistName = req.user?.name || 'Pharmacist';
      rx.dispensedAt = new Date();
      await rx.save();

      await Visit.findOneAndUpdate({ visitId: rx.visitId }, { status: 'DISCHARGED' });
      await recordAudit(req, 'DISPENSE_PRESCRIPTION', `Dispensed prescription ${rx.prescriptionId}`, rx.patientId);

      return res.json(rx);
    } else {
      const rx = dbStore.prescriptions.find(r => r.prescriptionId === id);
      if (!rx) return res.status(404).json({ message: 'Prescription not found' });

      for (const item of rx.items) {
        const med = dbStore.medicines.find(m => m.name.toLowerCase() === item.medicineName.toLowerCase());
        if (med) med.stockQuantity = Math.max(0, med.stockQuantity - item.quantity);
      }

      rx.status = 'DISPENSED';
      rx.pharmacistName = req.user?.name || 'Pharmacist';
      rx.dispensedAt = new Date();

      const visit = dbStore.visits.find(v => v.visitId === rx.visitId);
      if (visit) visit.status = 'DISCHARGED';

      return res.json(rx);
    }
  } catch (error: any) {
    return res.status(500).json({ message: error.message });
  }
};

export const getMedicines = async (req: AuthRequest, res: Response) => {
  try {
    if (isMongoReady()) {
      const meds = await Medicine.find().sort({ name: 1 }).lean();
      return res.json(meds);
    } else {
      return res.json(dbStore.medicines);
    }
  } catch (error: any) {
    return res.status(500).json({ message: error.message });
  }
};

export const createMedicine = async (req: AuthRequest, res: Response) => {
  try {
    if (isMongoReady()) {
      const med = await Medicine.create(req.body);
      await recordAudit(req, 'CREATE_MEDICINE', `Added medicine ${med.name} into stock`);
      return res.status(201).json(med);
    } else {
      const med = {
        _id: 'm-' + Date.now(),
        createdAt: new Date(),
        ...req.body
      };
      dbStore.medicines.unshift(med);
      return res.status(201).json(med);
    }
  } catch (error: any) {
    return res.status(500).json({ message: error.message });
  }
};

export const restockMedicine = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { quantityToAdd, batchNo, expiryDate } = req.body;
    const qty = Number(quantityToAdd || 0);

    if (isMongoReady()) {
      const updateObj: any = { $inc: { stockQuantity: qty } };
      if (batchNo && expiryDate) {
        updateObj.$push = { batches: { batchNo, expiryDate, quantity: qty } };
      }
      const med = await Medicine.findByIdAndUpdate(id, updateObj, { new: true });
      if (!med) return res.status(404).json({ message: 'Medicine not found' });
      await recordAudit(req, 'RESTOCK_MEDICINE', `Restocked +${qty} units of ${med.name}`);
      return res.json(med);
    } else {
      const med = dbStore.medicines.find(m => m._id === id || m.name === id);
      if (!med) return res.status(404).json({ message: 'Medicine not found' });
      med.stockQuantity = (med.stockQuantity || 0) + qty;
      return res.json(med);
    }
  } catch (error: any) {
    return res.status(500).json({ message: error.message });
  }
};

// ========================================================
// 9. INPATIENT & WARD CONTROLLER
// ========================================================
export const getAdmissions = async (req: AuthRequest, res: Response) => {
  try {
    if (isMongoReady()) {
      const admissions = await Admission.find().sort({ admissionDate: -1 }).lean();
      return res.json(admissions);
    } else {
      return res.json(dbStore.admissions);
    }
  } catch (error: any) {
    return res.status(500).json({ message: error.message });
  }
};

export const createAdmission = async (req: AuthRequest, res: Response) => {
  try {
    const { visitId, patientId, patientName, wardName, roomNo, bedNo, dailyRate } = req.body;
    const year = new Date().getFullYear();

    if (isMongoReady()) {
      const count = await Admission.countDocuments();
      const admissionId = `ADM-${year}-${String(count + 1).padStart(4, '0')}`;

      const admission = await Admission.create({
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

      await Visit.findOneAndUpdate({ visitId }, { status: 'ADMITTED', visitType: 'Inpatient' });
      await recordAudit(req, 'ADMIT_PATIENT', `Admitted ${patientName} to ${wardName} (Bed ${bedNo})`, patientId);

      return res.status(201).json(admission);
    } else {
      const count = dbStore.admissions.length;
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

      dbStore.admissions.unshift(admission);
      const visit = dbStore.visits.find(v => v.visitId === visitId);
      if (visit) {
        visit.status = 'ADMITTED';
        visit.visitType = 'Inpatient';
      }

      return res.status(201).json(admission);
    }
  } catch (error: any) {
    return res.status(500).json({ message: error.message });
  }
};

export const addNursingNote = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { note } = req.body;
    const noteEntry = `[${new Date().toLocaleTimeString()}] ${note}`;

    if (isMongoReady()) {
      const adm = await Admission.findOneAndUpdate(
        { $or: [{ admissionId: id }, { _id: mongoose.Types.ObjectId.isValid(id) ? id : null }] },
        { $push: { nursingNotes: noteEntry } },
        { new: true }
      );
      if (!adm) return res.status(404).json({ message: 'Admission not found' });

      return res.json(adm);
    } else {
      const adm = dbStore.admissions.find(a => a.admissionId === id || a._id === id);
      if (!adm) return res.status(404).json({ message: 'Admission not found' });

      if (!adm.nursingNotes) adm.nursingNotes = [];
      adm.nursingNotes.push(noteEntry);

      return res.json(adm);
    }
  } catch (error: any) {
    return res.status(500).json({ message: error.message });
  }
};

export const dischargeAdmission = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;

    if (isMongoReady()) {
      const adm = await Admission.findOneAndUpdate(
        { $or: [{ admissionId: id }, { _id: mongoose.Types.ObjectId.isValid(id) ? id : null }] },
        { status: 'DISCHARGED', dischargeDate: new Date() },
        { new: true }
      );
      if (!adm) return res.status(404).json({ message: 'Admission not found' });

      await Visit.findOneAndUpdate({ visitId: adm.visitId }, { status: 'DISCHARGED' });
      await recordAudit(req, 'DISCHARGE_PATIENT', `Discharged patient ${adm.patientName} from ward`, adm.patientId);

      return res.json(adm);
    } else {
      const adm = dbStore.admissions.find(a => a.admissionId === id || a._id === id);
      if (!adm) return res.status(404).json({ message: 'Admission not found' });

      adm.status = 'DISCHARGED';
      adm.dischargeDate = new Date();

      const visit = dbStore.visits.find(v => v.visitId === adm.visitId);
      if (visit) visit.status = 'DISCHARGED';

      return res.json(adm);
    }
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

    if (isMongoReady()) {
      const count = await Invoice.countDocuments();
      const invoiceId = `INV-${year}-${String(count + 982).padStart(6, '0')}`;

      const invoice = await Invoice.create({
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
    } else {
      const count = dbStore.invoices.length;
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

      dbStore.invoices.unshift(invoice);
      return res.status(201).json(invoice);
    }
  } catch (error: any) {
    return res.status(500).json({ message: error.message });
  }
};

export const getInvoices = async (req: AuthRequest, res: Response) => {
  try {
    if (isMongoReady()) {
      const invoices = await Invoice.find().sort({ createdAt: -1 }).lean();
      return res.json(invoices);
    } else {
      return res.json(dbStore.invoices);
    }
  } catch (error: any) {
    return res.status(500).json({ message: error.message });
  }
};

export const processPayment = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { paymentMethod, paidAmount } = req.body;
    const year = new Date().getFullYear();
    const cleanPatientId = id.replace('INV-', '');

    if (isMongoReady()) {
      let invoice = await Invoice.findOne({
        $or: [
          { invoiceId: id },
          { _id: mongoose.Types.ObjectId.isValid(id) ? id : null },
          { patientId: id },
          { patientId: cleanPatientId }
        ]
      });

      // Auto-create Registration Invoice if not yet created
      if (!invoice) {
        const patient = await Patient.findOne({ patientId: cleanPatientId });
        const invCount = await Invoice.countDocuments();
        const invoiceId = `INV-${year}-${String(invCount + 1042).padStart(6, '0')}`;
        invoice = await Invoice.create({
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
        const invCount = await Invoice.countDocuments();
        invoice.receiptId = `REC-${year}-${String(invCount + 982).padStart(6, '0')}`;
      } else {
        invoice.paymentStatus = 'PARTIAL';
      }

      await invoice.save();

      // Update connected orders payment status and notify lab and pharmacy rooms in real-time
      if (invoice.paymentStatus === 'PAID') {
        await LaboratoryOrder.updateMany(
          { $or: [{ visitId: invoice.visitId }, { patientId: invoice.patientId }] },
          { paymentStatus: 'PAID', orderStatus: 'IN_PROGRESS' }
        );
        await RadiologyOrder.updateMany(
          { $or: [{ visitId: invoice.visitId }, { patientId: invoice.patientId }] },
          { paymentStatus: 'PAID' }
        );
        await Prescription.updateMany(
          { $or: [{ visitId: invoice.visitId }, { patientId: invoice.patientId }] },
          { paymentStatus: 'PAID' }
        );

        emitEvent('lab-payment-confirmed', {
          visitId: invoice.visitId,
          patientId: invoice.patientId,
          patientName: invoice.patientName,
          invoiceId: invoice.invoiceId,
          amountPaid: paidAmount,
          message: `Laboratory payment verified at Reception/Billing for ${invoice.patientName}. Examination unlocked!`
        }, 'lab-room');

        emitEvent('pharmacy-rx-paid', {
          visitId: invoice.visitId,
          patientId: invoice.patientId,
          patientName: invoice.patientName,
          invoiceId: invoice.invoiceId,
          message: `Medication bill settled for ${invoice.patientName}. Ready for dispensing!`
        }, 'pharmacy-room');

        // Registration Payment Handler -> Unlocks Nurse Triage for Examination
        const hasReg = invoice.items?.some((it: any) => it.category === 'Registration' || it.description?.toLowerCase().includes('registration') || it.description?.toLowerCase().includes('card fee'));
        if (hasReg || invoice.visitId) {
          await Visit.updateMany(
            { $or: [{ visitId: invoice.visitId }, { patientId: invoice.patientId, status: 'WAITING_REGISTRATION_PAYMENT' }] },
            { status: 'WAITING_TRIAGE' }
          );
          await Appointment.updateMany(
            { patientId: invoice.patientId, status: 'Scheduled' },
            { status: 'Checked-In' }
          );
          emitEvent('triage-unlocked', {
            patientId: invoice.patientId,
            patientName: invoice.patientName,
            message: `🩺 Registration & Card Fee paid for ${invoice.patientName}. Patient unlocked and queued to Nurse Triage for examination!`
          });
        }

        emitEvent('queue-update', {
          visitId: invoice.visitId,
          status: 'PAID',
          message: `Bill settled for ${invoice.patientName}. Queued to station.`
        });
      }

      await recordAudit(req, 'PROCESS_PAYMENT', `Received payment ${paidAmount} ETB via ${paymentMethod} for ${invoice.invoiceId}`, invoice.patientId);

      return res.json(invoice);
    } else {
      let invoice = dbStore.invoices.find(i => 
        i.invoiceId === id || 
        i.patientId === id || 
        i.patientId === cleanPatientId || 
        i.invoiceId === `INV-${cleanPatientId}`
      );

      // Auto-create registration invoice in memory if not yet created
      if (!invoice) {
        const patient = dbStore.patients.find(p => p.patientId === cleanPatientId || p.patientId === id);
        const invoiceId = `INV-${year}-${String(dbStore.invoices.length + 1042).padStart(6, '0')}`;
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
        dbStore.invoices.unshift(invoice);
      }

      const totalPaid = (invoice.paidAmount || 0) + Number(paidAmount);
      invoice.paidAmount = totalPaid;
      invoice.paymentMethod = paymentMethod || 'Telebirr';
      invoice.cashierName = req.user?.name || 'Reception / Cashier Desk';
      invoice.paidAt = new Date();

      if (totalPaid >= invoice.patientAmount) {
        invoice.paymentStatus = 'PAID';
        invoice.receiptId = `REC-${year}-${String(dbStore.invoices.length + 982).padStart(6, '0')}`;
        dbStore.labOrders.forEach(l => {
          if (l.visitId === invoice.visitId || l.patientId === invoice.patientId) {
            l.paymentStatus = 'PAID';
            l.orderStatus = 'IN_PROGRESS';
          }
        });
        dbStore.radiologyOrders.forEach(r => {
          if (r.visitId === invoice.visitId || r.patientId === invoice.patientId) {
            r.paymentStatus = 'PAID';
          }
        });
        dbStore.prescriptions.forEach(p => {
          if (p.visitId === invoice.visitId || p.patientId === invoice.patientId) {
            p.paymentStatus = 'PAID';
          }
        });

        // Registration Payment Handler -> Unlocks Nurse Triage for Examination
        const hasReg = invoice.items?.some((it: any) => it.category === 'Registration' || it.description?.toLowerCase().includes('registration') || it.description?.toLowerCase().includes('card fee'));
        if (hasReg || invoice.visitId || invoice.patientId) {
          dbStore.visits.forEach(v => {
            if (v.visitId === invoice.visitId || (v.patientId === invoice.patientId && v.status === 'WAITING_REGISTRATION_PAYMENT')) {
              v.status = 'WAITING_TRIAGE';
            }
          });
          dbStore.appointments.forEach(a => {
            if (a.patientId === invoice.patientId && a.status === 'Scheduled') {
              a.status = 'Checked-In';
            }
          });
          emitEvent('triage-unlocked', {
            patientId: invoice.patientId,
            patientName: invoice.patientName,
            message: `🩺 Registration & Card Fee paid for ${invoice.patientName}. Patient unlocked and queued to Nurse Triage for examination!`
          });
        }

        emitEvent('lab-payment-confirmed', {
          visitId: invoice.visitId,
          patientName: invoice.patientName,
          message: `Payment confirmed for ${invoice.patientName}`
        }, 'lab-room');

        emitEvent('pharmacy-rx-paid', {
          visitId: invoice.visitId,
          patientName: invoice.patientName,
          message: `Medication payment confirmed for ${invoice.patientName}`
        }, 'pharmacy-room');

        emitEvent('queue-update', {
          visitId: invoice.visitId,
          status: 'PAID',
          message: `Bill settled for ${invoice.patientName}. Queued to station.`
        });
      } else {
        invoice.paymentStatus = 'PARTIAL';
      }

      return res.json(invoice);
    }
  } catch (error: any) {
    return res.status(500).json({ message: error.message });
  }
};

// ========================================================
// 11. APPOINTMENTS CONTROLLER
// ========================================================
export const getAppointments = async (req: AuthRequest, res: Response) => {
  try {
    if (isMongoReady()) {
      const appointments = await Appointment.find().sort({ date: 1, timeSlot: 1 }).lean();
      return res.json(appointments);
    } else {
      return res.json(dbStore.appointments);
    }
  } catch (error: any) {
    return res.status(500).json({ message: error.message });
  }
};

export const createAppointment = async (req: AuthRequest, res: Response) => {
  try {
    const year = new Date().getFullYear();

    if (isMongoReady()) {
      const count = await Appointment.countDocuments();
      const appointmentId = `APT-${year}-${String(count + 45).padStart(4, '0')}`;

      const appointment = await Appointment.create({
        appointmentId,
        status: 'Scheduled',
        createdAt: new Date(),
        ...req.body
      });

      emitEvent('appointment-booked', {
        appointment,
        message: `📅 New Appointment: ${req.body.patientName} (${req.body.department || 'General'}) on ${req.body.date}`
      });
      emitEvent('queue-update', { type: 'appointment', data: appointment });

      await recordAudit(req, 'CREATE_APPOINTMENT', `Scheduled appointment ${appointmentId} on ${req.body.date}`, req.body.patientId);
      return res.status(201).json(appointment);
    } else {
      const count = dbStore.appointments.length;
      const appointmentId = `APT-${year}-${String(count + 45).padStart(4, '0')}`;
      const apt = {
        _id: 'apt-' + Date.now(),
        appointmentId,
        status: 'Scheduled',
        createdAt: new Date(),
        ...req.body
      };
      dbStore.appointments.unshift(apt);

      emitEvent('appointment-booked', {
        appointment: apt,
        message: `📅 New Appointment: ${req.body.patientName} (${req.body.department || 'General'}) on ${req.body.date}`
      });
      emitEvent('queue-update', { type: 'appointment', data: apt });

      return res.status(201).json(apt);
    }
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

    let patientId = req.body.patientId;

    if (isMongoReady()) {
      if (!patientId) {
        const existing = await Patient.findOne({ phone: patientPhone });
        if (existing) {
          patientId = existing.patientId;
        } else {
          const pCount = await Patient.countDocuments();
          patientId = `MC-${year}-${String(pCount + 246).padStart(6, '0')}`;
          await Patient.create({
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

      const count = await Appointment.countDocuments();
      const appointmentId = `APT-${year}-${String(count + 46).padStart(4, '0')}`;

      const appointment = await Appointment.create({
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
      const vCount = await Visit.countDocuments();
      const visitId = `VIS-${year}-${String(vCount + 8920).padStart(6, '0')}`;
      const queueToken = `A-${String(vCount + 1).padStart(3, '0')}`;
      const visit = await Visit.create({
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
      const invCount = await Invoice.countDocuments();
      const invoiceId = `INV-${year}-${String(invCount + 1042).padStart(6, '0')}`;
      const invoice = await Invoice.create({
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

      emitEvent('appointment-booked', {
        appointment,
        visit,
        invoice,
        message: `📅 New Online Appointment: ${patientName} (${department}) - Registration Fee Pending`
      });
      emitEvent('queue-update', { type: 'appointment', data: appointment, visit, invoice });

      return res.status(201).json({ ...appointment.toObject(), visitId, invoiceId });
    } else {
      if (!patientId) {
        const existing = dbStore.patients.find(p => p.phone === patientPhone);
        if (existing) {
          patientId = existing.patientId;
        } else {
          const pCount = dbStore.patients.length;
          patientId = `MC-${year}-${String(pCount + 246).padStart(6, '0')}`;
          dbStore.patients.unshift({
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

      const count = dbStore.appointments.length;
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
      dbStore.appointments.unshift(apt);

      const vCount = dbStore.visits.length;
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
      dbStore.visits.unshift(visit);

      const invCount = dbStore.invoices.length;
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
      dbStore.invoices.unshift(invoice);

      emitEvent('appointment-booked', {
        appointment: apt,
        visit,
        invoice,
        message: `📅 New Online Appointment: ${patientName} (${department}) - Registration Fee Pending`
      });
      emitEvent('queue-update', { type: 'appointment', data: apt, visit, invoice });

      return res.status(201).json({ ...apt, visitId, invoiceId });
    }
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
    if (isMongoReady()) {
      const [
        totalPatientsToday,
        invoices,
        doctorsCount,
        labTestsToday,
        appointmentsToday,
        medicines
      ] = await Promise.all([
        Visit.countDocuments(),
        Invoice.find().select('paidAmount paymentStatus').lean(),
        User.countDocuments({ role: 'doctor' }),
        LaboratoryOrder.countDocuments(),
        Appointment.countDocuments(),
        Medicine.find().select('stockQuantity minStockLevel').lean()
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
    } else {
      const totalPatientsToday = dbStore.visits.length;
      const todayRevenue = dbStore.invoices.reduce((acc, inv) => acc + (inv.paidAmount || 0), 0);
      const pendingPaymentsCount = dbStore.invoices.filter(i => i.paymentStatus === 'UNPAID').length;
      const doctorsCount = dbStore.users.filter(u => u.role === 'doctor').length;
      const labTestsToday = dbStore.labOrders.length;
      const appointmentsToday = dbStore.appointments.length;
      const lowStockMedicinesCount = dbStore.medicines.filter(m => m.stockQuantity <= m.minStockLevel).length;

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
  } catch (error: any) {
    return res.status(500).json({ message: error.message });
  }
};

export const getAuditLogs = async (req: AuthRequest, res: Response) => {
  try {
    if (isMongoReady()) {
      const logs = await AuditLog.find().sort({ createdAt: -1 }).limit(100).lean();
      return res.json(logs);
    } else {
      return res.json(dbStore.auditLogs);
    }
  } catch (error: any) {
    return res.status(500).json({ message: error.message });
  }
};

export const getUsers = async (req: AuthRequest, res: Response) => {
  try {
    if (isMongoReady()) {
      const users = await User.find().select('-passwordHash').sort({ createdAt: -1 }).lean();
      return res.json(users.map(u => ({ ...u, id: u._id.toString() })));
    } else {
      const usersClean = dbStore.users.map(({ passwordHash, ...u }) => u);
      return res.json(usersClean);
    }
  } catch (error: any) {
    return res.status(500).json({ message: error.message });
  }
};

export const createUser = async (req: AuthRequest, res: Response) => {
  try {
    const { name, email, password, role, department, phone } = req.body;
    const salt = bcrypt.genSaltSync(10);
    const passwordHash = bcrypt.hashSync(password || 'password123', salt);

    if (isMongoReady()) {
      const existing = await User.findOne({ email: email.toLowerCase().trim() });
      if (existing) {
        return res.status(400).json({ message: 'User with this email already exists' });
      }

      const user = await User.create({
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
      delete (userClean as any).passwordHash;
      return res.status(201).json({ ...userClean, id: user._id.toString() });
    } else {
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

      dbStore.users.unshift(newUser);
      const { passwordHash: ph, ...userClean } = newUser;
      return res.status(201).json(userClean);
    }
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

    if (isMongoReady()) {
      const filter: any = {};
      if (month && month !== 'ALL') filter.month = month;
      if (department && department !== 'ALL') filter.department = department;
      if (status && status !== 'ALL') filter.paymentStatus = status;

      let records = await PayrollRecord.find(filter).sort({ paymentDate: -1, createdAt: -1 }).lean();

      if (search) {
        const q = String(search).toLowerCase();
        records = records.filter(r => 
          r.employeeName.toLowerCase().includes(q) ||
          r.employeeEmail.toLowerCase().includes(q) ||
          r.payrollId.toLowerCase().includes(q) ||
          r.transactionReference.toLowerCase().includes(q)
        );
      }

      return res.json(records);
    } else {
      let records = [...dbStore.payroll];
      if (month && month !== 'ALL') records = records.filter(r => r.month === month);
      if (department && department !== 'ALL') records = records.filter(r => r.department === department);
      if (status && status !== 'ALL') records = records.filter(r => r.paymentStatus === status);

      if (search) {
        const q = String(search).toLowerCase();
        records = records.filter(r => 
          r.employeeName.toLowerCase().includes(q) ||
          r.employeeEmail.toLowerCase().includes(q) ||
          r.payrollId.toLowerCase().includes(q) ||
          r.transactionReference.toLowerCase().includes(q)
        );
      }

      return res.json(records);
    }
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

    const payrollCount = isMongoReady() ? await PayrollRecord.countDocuments() : dbStore.payroll.length;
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
      const record = await PayrollRecord.create(payload);
      await recordAudit(req, 'DISBURSE_PAYROLL', `Disbursed ${netSalary} ETB salary to ${employeeName} (${role}) for ${month} via ${paymentMethod}`);
      emitEvent('payroll-disbursed', record);
      return res.status(201).json(record);
    } else {
      const record = { _id: 'pay-' + Date.now(), ...payload };
      dbStore.payroll.unshift(record);
      await recordAudit(req, 'DISBURSE_PAYROLL', `Disbursed ${netSalary} ETB salary to ${employeeName} (${role}) for ${month} via ${paymentMethod}`);
      emitEvent('payroll-disbursed', record);
      return res.status(201).json(record);
    }
  } catch (error: any) {
    return res.status(500).json({ message: error.message });
  }
};

export const updatePayrollStatus = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { paymentStatus } = req.body;

    if (isMongoReady()) {
      const record = await PayrollRecord.findOneAndUpdate(
        { $or: [{ _id: id }, { payrollId: id }] },
        { paymentStatus, paymentDate: paymentStatus === 'PAID' ? new Date() : undefined },
        { new: true }
      );
      if (!record) return res.status(404).json({ message: 'Payroll record not found' });
      await recordAudit(req, 'UPDATE_PAYROLL_STATUS', `Updated payroll status for ${record.payrollId} to ${paymentStatus}`);
      return res.json(record);
    } else {
      const record = dbStore.payroll.find(r => r._id === id || r.payrollId === id);
      if (!record) return res.status(404).json({ message: 'Payroll record not found' });
      record.paymentStatus = paymentStatus;
      if (paymentStatus === 'PAID') record.paymentDate = new Date();
      await recordAudit(req, 'UPDATE_PAYROLL_STATUS', `Updated payroll status for ${record.payrollId} to ${paymentStatus}`);
      return res.json(record);
    }
  } catch (error: any) {
    return res.status(500).json({ message: error.message });
  }
};

export const getPayrollSummary = async (req: AuthRequest, res: Response) => {
  try {
    let allRecords: any[] = [];
    if (isMongoReady()) {
      allRecords = await PayrollRecord.find().lean();
    } else {
      allRecords = dbStore.payroll;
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
  } catch (error: any) {
    return res.status(500).json({ message: error.message });
  }
};
