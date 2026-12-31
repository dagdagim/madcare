"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.recordDose = exports.getDueDoses = exports.getWardMedicines = exports.stopWardMedicine = exports.orderWardMedicine = exports.previewWardMedicine = exports.dischargeAdmission = exports.createAdmission = exports.OUTCOMES = void 0;
const repo_1 = require("../config/repo");
const registration_1 = require("../services/registration");
const hospitalTime_1 = require("../config/hospitalTime");
const wardSchedule_1 = require("../services/wardSchedule");
const prescriptionSafety_1 = require("../services/prescriptionSafety");
const socketHandler_1 = require("../sockets/socketHandler");
const apiControllers_1 = require("./apiControllers");
const clinicalControllers_1 = require("./clinicalControllers");
const HOUR = 3600000;
exports.OUTCOMES = {
    IMPROVED: 'Improved', REFERRED: 'Referred to another hospital', DIED: 'Died', ABSCONDED: 'Left without telling staff', LAMA: 'Left against medical advice'
};
const doseKey = (orderNo, when) => `${orderNo}|${when.toISOString()}`;
const changed = (admissionId) => ['nurse-room', 'doctor-room'].forEach(room => (0, socketHandler_1.emitEvent)('ward-update', { admissionId }, room));
// --------------------------------------------------------
// Admission and discharge
// --------------------------------------------------------
exports.createAdmission = (0, clinicalControllers_1.handler)(async (req, res) => {
    const { patientId } = req.body;
    const patient = await repo_1.repos.patients.findOne({ patientId });
    if (!patient)
        throw new clinicalControllers_1.HttpError(404, 'Patient not found');
    const wardName = (0, clinicalControllers_1.text)(req.body.wardName), roomNo = (0, clinicalControllers_1.text)(req.body.roomNo), bedNo = (0, clinicalControllers_1.text)(req.body.bedNo);
    if (!wardName || !roomNo || !bedNo)
        throw new clinicalControllers_1.HttpError(400, 'Choose a ward, room and bed.');
    if (await repo_1.repos.admissions.findOne({ patientId, status: 'ADMITTED' }))
        throw new clinicalControllers_1.HttpError(409, `${patient.fullName} is already admitted.`);
    if (await repo_1.repos.admissions.findOne({ wardName, roomNo, bedNo, status: 'ADMITTED' }))
        throw new clinicalControllers_1.HttpError(409, `${bedNo} in ${roomNo}, ${wardName} is occupied. Choose another bed.`);
    const visit = await repo_1.repos.visits.findOne({ patientId, status: (0, repo_1.noneOf)(registration_1.CLOSED_VISIT) }) || await (0, repo_1.createNumbered)(repo_1.repos.visits, 'visitId', 'VIS', 8915, {
        patientId, patientName: patient.fullName, visitType: 'Inpatient', department: wardName,
        reasonForVisit: 'Direct admission', queueToken: 'IP', status: 'ADMITTED', registrationDate: new Date()
    });
    const admission = await (0, repo_1.createNumbered)(repo_1.repos.admissions, 'admissionId', 'ADM', 1, {
        visitId: visit.visitId, patientId, patientName: patient.fullName, wardName, roomNo, bedNo, dailyRate: Math.max(0, Number(req.body.dailyRate) || 0),
        admittedByDoctor: req.user.name, status: 'ADMITTED', nursingNotes: [], admissionDate: new Date()
    }, 4);
    await repo_1.repos.visits.updateOne({ visitId: visit.visitId }, { status: 'ADMITTED', visitType: 'Inpatient' });
    (0, socketHandler_1.emitEvent)('queue-update', { visitId: visit.visitId, status: 'ADMITTED', message: `${patient.fullName} was admitted to ${wardName}` });
    changed(admission.admissionId);
    await (0, apiControllers_1.recordAudit)(req, 'ADMIT_PATIENT', `Admitted ${patient.fullName} to ${wardName} (${roomNo}, ${bedNo})`, patientId);
    return res.status(201).json(admission);
});
exports.dischargeAdmission = (0, clinicalControllers_1.handler)(async (req, res) => {
    const admission = await (0, clinicalControllers_1.findBy)(repo_1.repos.admissions, 'admissionId', req.params.id, 'Admission');
    if (admission.status !== 'ADMITTED')
        throw new clinicalControllers_1.HttpError(409, 'This patient is already discharged.');
    const { outcome } = req.body;
    if (!exports.OUTCOMES[outcome])
        throw new clinicalControllers_1.HttpError(400, 'Choose how the stay ended.');
    const diagnosis = (0, clinicalControllers_1.text)(req.body.diagnosis);
    if (!diagnosis)
        throw new clinicalControllers_1.HttpError(400, 'Enter the discharge diagnosis.');
    const now = new Date();
    const updated = await repo_1.repos.admissions.updateOne({ admissionId: admission.admissionId }, {
        status: 'DISCHARGED', dischargeDate: now, outcome, dischargeDiagnosis: diagnosis, dischargeDiagnosisCode: (0, clinicalControllers_1.text)(req.body.diagnosisCode)
    });
    await repo_1.repos.medicationOrders.updateMany({ admissionId: admission.admissionId, status: 'ACTIVE' }, { status: 'STOPPED', stoppedAt: now, stoppedBy: req.user.name, stopReason: 'Discharged from the ward' });
    await repo_1.repos.visits.updateOne({ visitId: admission.visitId }, { status: 'DISCHARGED', dischargeDate: now });
    (0, socketHandler_1.emitEvent)('queue-update', { visitId: admission.visitId, status: 'DISCHARGED', message: `${admission.patientName} left ${admission.wardName}` });
    changed(admission.admissionId);
    await (0, apiControllers_1.recordAudit)(req, 'DISCHARGE_PATIENT', `Discharged ${admission.patientName} from ${admission.wardName}: ${exports.OUTCOMES[outcome]}`, admission.patientId);
    return res.json(updated);
});
// --------------------------------------------------------
// Ward medicines
// --------------------------------------------------------
const inWard = async (id) => {
    const admission = await (0, clinicalControllers_1.findBy)(repo_1.repos.admissions, 'admissionId', id, 'Admission');
    if (admission.status !== 'ADMITTED')
        throw new clinicalControllers_1.HttpError(409, 'This patient has left the ward.');
    return admission;
};
const review = async (admission, items) => {
    const patient = await repo_1.repos.patients.findOne({ patientId: admission.patientId });
    if (!patient)
        throw new clinicalControllers_1.HttpError(404, 'Patient not found');
    const now = Date.now();
    const onWard = (await repo_1.repos.medicationOrders.find({ admissionId: admission.admissionId, status: 'ACTIVE' })).filter(o => !o.endAt || new Date(o.endAt).getTime() > now).map(o => o.medicineName);
    const current = [...new Set([...onWard, ...await (0, clinicalControllers_1.activeMedicines)(admission.patientId)])];
    return { alerts: (0, prescriptionSafety_1.checkPrescription)(items, patient, current), current };
};
const readOrder = (body) => ({
    medicineName: (0, clinicalControllers_1.text)(body.medicineName), dose: (0, clinicalControllers_1.text)(body.dose), doseAmount: Number(body.doseAmount) || undefined, doseUnit: (0, clinicalControllers_1.text)(body.doseUnit), route: (0, clinicalControllers_1.text)(body.route),
    frequency: (0, clinicalControllers_1.text)(body.frequency), frequencyCode: (0, clinicalControllers_1.text)(body.frequencyCode), prn: !!body.prn, instructions: (0, clinicalControllers_1.text)(body.instructions), durationDays: Math.max(0, Number(body.durationDays) || 0)
});
exports.previewWardMedicine = (0, clinicalControllers_1.handler)(async (req, res) => {
    const { alerts, current } = await review(await inWard(req.params.id), [readOrder(req.body)]);
    return res.json({ alerts, current });
});
exports.orderWardMedicine = (0, clinicalControllers_1.handler)(async (req, res) => {
    const admission = await inWard(req.params.id);
    const { durationDays, ...order } = readOrder(req.body);
    const missing = [!order.medicineName && 'medicine', !order.doseAmount && 'dose', !order.route && 'route', !wardSchedule_1.DOSE_TIMES[order.frequencyCode] && 'how often'].filter(Boolean);
    if (missing.length)
        throw new clinicalControllers_1.HttpError(400, `Add ${missing.join(', ')}.`);
    const usual = wardSchedule_1.DOSE_TIMES[order.frequencyCode];
    const times = order.prn ? [] : [...new Set((Array.isArray(req.body.times) ? req.body.times : usual).map(String))].sort();
    if (times.some(t => !/^([01]\d|2[0-3]):[0-5]\d$/.test(t)))
        throw new clinicalControllers_1.HttpError(400, 'Dose times must look like 08:00.');
    if (!order.prn && times.length !== usual.length)
        throw new clinicalControllers_1.HttpError(400, `This medicine needs ${usual.length} dose time${usual.length === 1 ? '' : 's'} a day.`);
    const { alerts } = await review(admission, [{ ...order, durationDays }]);
    const overrideReason = (0, clinicalControllers_1.text)(req.body.overrideReason);
    if (alerts.some(a => a.severity === 'high') && overrideReason.length < 5)
        throw new clinicalControllers_1.HttpError(422, 'Change the medicine or write why it is safe to continue.', { alerts });
    const startAt = new Date();
    const saved = await (0, repo_1.createNumbered)(repo_1.repos.medicationOrders, 'orderNo', 'MED', 1, {
        ...order, times, admissionId: admission.admissionId, patientId: admission.patientId, patientName: admission.patientName,
        startAt, endAt: (0, wardSchedule_1.endOf)(startAt, order.frequencyCode === 'STAT' ? 1 : durationDays), status: 'ACTIVE',
        orderedById: req.user.id, orderedBy: req.user.name, safetyAlerts: alerts, overrideReason, createdAt: startAt
    });
    changed(admission.admissionId);
    await (0, apiControllers_1.recordAudit)(req, 'ORDER_WARD_MEDICINE', `Ordered ${order.medicineName} (${order.dose}, ${order.frequency}) for ${admission.patientName}${overrideReason ? `. Safety alert overridden: ${overrideReason}` : ''}`, admission.patientId);
    return res.status(201).json(saved);
});
exports.stopWardMedicine = (0, clinicalControllers_1.handler)(async (req, res) => {
    const order = await (0, clinicalControllers_1.findBy)(repo_1.repos.medicationOrders, 'orderNo', req.params.orderNo, 'Medicine order');
    if (order.status !== 'ACTIVE')
        throw new clinicalControllers_1.HttpError(409, 'This medicine is already stopped.');
    const reason = (0, clinicalControllers_1.text)(req.body.reason);
    if (!reason)
        throw new clinicalControllers_1.HttpError(400, 'Write why the medicine is stopped.');
    const saved = await repo_1.repos.medicationOrders.updateOne({ orderNo: order.orderNo }, { status: 'STOPPED', stoppedAt: new Date(), stoppedBy: req.user.name, stopReason: reason });
    changed(order.admissionId);
    await (0, apiControllers_1.recordAudit)(req, 'STOP_WARD_MEDICINE', `Stopped ${order.medicineName} for ${order.patientName}: ${reason}`, order.patientId);
    return res.json(saved);
});
const stateOf = (when, record, now) => record ? record.status : when.getTime() + wardSchedule_1.LATE_AFTER < now ? 'LATE' : when.getTime() - wardSchedule_1.EARLY_BY <= now ? 'DUE' : 'UPCOMING';
/** Each scheduled dose with what happened to it, plus the "when needed" doses that were given. */
const dosesOf = (order, records, from, to) => {
    const now = Date.now();
    const mine = new Map(records.filter(r => r.orderNo === order.orderNo).map(r => [r.doseKey, r]));
    const planned = (0, wardSchedule_1.dueTimes)(order, from, to).map(when => {
        const record = mine.get(doseKey(order.orderNo, when));
        mine.delete(doseKey(order.orderNo, when));
        return { orderNo: order.orderNo, scheduledFor: when, state: stateOf(when, record, now), record };
    });
    const extra = [...mine.values()].filter(r => new Date(r.scheduledFor) >= from && new Date(r.scheduledFor) < to).map(record => ({ orderNo: order.orderNo, scheduledFor: new Date(record.scheduledFor), state: record.status, record }));
    return [...planned, ...extra].sort((a, b) => a.scheduledFor.getTime() - b.scheduledFor.getTime());
};
exports.getWardMedicines = (0, clinicalControllers_1.handler)(async (req, res) => {
    const admission = await (0, clinicalControllers_1.findBy)(repo_1.repos.admissions, 'admissionId', req.params.id, 'Admission');
    const from = new Date(String(req.query.from)), to = new Date(String(req.query.to));
    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || to <= from || to.getTime() - from.getTime() > 31 * hospitalTime_1.DAY)
        throw new clinicalControllers_1.HttpError(400, 'Choose a period of up to 31 days.');
    const [orders, records, patient] = await Promise.all([
        repo_1.repos.medicationOrders.find({ admissionId: admission.admissionId }), repo_1.repos.doseRecords.find({ admissionId: admission.admissionId }), repo_1.repos.patients.findOne({ patientId: admission.patientId })
    ]);
    return res.json({
        allergies: patient?.allergies || [],
        orders: orders.map(o => ({
            ...o, doses: dosesOf(o, records, from, to),
            lastGivenAt: records.filter(r => r.orderNo === o.orderNo && r.status === 'GIVEN').map(r => new Date(r.recordedAt)).sort((a, b) => b.getTime() - a.getTime())[0]
        }))
    });
});
/** Doses that need a nurse now, across every ward. */
exports.getDueDoses = (0, clinicalControllers_1.handler)(async (_req, res) => {
    const admissions = await repo_1.repos.admissions.find({ status: 'ADMITTED' });
    const ids = admissions.map(a => a.admissionId);
    const now = Date.now();
    const from = new Date(now - hospitalTime_1.DAY), to = new Date(now + wardSchedule_1.EARLY_BY);
    const [orders, records, patients] = await Promise.all([
        repo_1.repos.medicationOrders.find({ admissionId: (0, repo_1.oneOf)(ids), status: 'ACTIVE' }), repo_1.repos.doseRecords.find({ admissionId: (0, repo_1.oneOf)(ids), scheduledFor: (0, repo_1.atLeast)(from) }), repo_1.repos.patients.find({ patientId: (0, repo_1.oneOf)(admissions.map(a => a.patientId)) })
    ]);
    const due = orders.flatMap(o => dosesOf(o, records, from, to).filter(d => !d.record).map(d => {
        const a = admissions.find(x => x.admissionId === o.admissionId);
        return {
            ...d, admissionId: a.admissionId, patientName: a.patientName, wardName: a.wardName, roomNo: a.roomNo, bedNo: a.bedNo, medicineName: o.medicineName, dose: o.dose, route: o.route,
            instructions: o.instructions, allergies: patients.find(p => p.patientId === a.patientId)?.allergies || []
        };
    }));
    return res.json(due.sort((a, b) => a.scheduledFor.getTime() - b.scheduledFor.getTime()));
});
exports.recordDose = (0, clinicalControllers_1.handler)(async (req, res) => {
    const order = await (0, clinicalControllers_1.findBy)(repo_1.repos.medicationOrders, 'orderNo', req.params.orderNo, 'Medicine order');
    await inWard(order.admissionId);
    const status = req.body.status, reason = (0, clinicalControllers_1.text)(req.body.reason), now = new Date();
    if (!['GIVEN', 'MISSED', 'REFUSED'].includes(status))
        throw new clinicalControllers_1.HttpError(400, 'Choose given, missed or refused.');
    if (status !== 'GIVEN' && reason.length < 3)
        throw new clinicalControllers_1.HttpError(400, 'Write why the dose was not taken.');
    const scheduledFor = order.prn && !req.body.scheduledFor ? now : new Date(req.body.scheduledFor);
    if (Number.isNaN(scheduledFor.getTime()))
        throw new clinicalControllers_1.HttpError(400, 'Choose which dose this is.');
    const key = doseKey(order.orderNo, scheduledFor);
    const existing = await repo_1.repos.doseRecords.findOne({ doseKey: key });
    const by = { recordedBy: req.user.name, recordedById: req.user.id };
    if (existing) {
        if (!req.body.correct)
            throw new clinicalControllers_1.HttpError(409, `Already recorded as ${existing.status.toLowerCase()} by ${existing.recordedBy}.`);
        if (reason.length < 3)
            throw new clinicalControllers_1.HttpError(400, 'Write why the record is corrected.');
        const saved = await repo_1.repos.doseRecords.updateOne({ doseKey: key }, {
            status, reason, recordedAt: now, ...by,
            corrections: [...(existing.corrections || []), { status: existing.status, reason: existing.reason, recordedBy: existing.recordedBy, recordedAt: existing.recordedAt, correctedBy: req.user.name, correctedAt: now }]
        });
        changed(order.admissionId);
        await (0, apiControllers_1.recordAudit)(req, 'CORRECT_DOSE', `Corrected ${order.medicineName} for ${order.patientName} from ${existing.status} to ${status}: ${reason}`, order.patientId);
        return res.json(saved);
    }
    if (order.status !== 'ACTIVE')
        throw new clinicalControllers_1.HttpError(409, `${order.medicineName} was stopped by ${order.stoppedBy}.`);
    if (order.prn) {
        if (order.endAt && now >= new Date(order.endAt))
            throw new clinicalControllers_1.HttpError(409, 'This order has ended. Ask the doctor for a new one.');
        const last = (await repo_1.repos.doseRecords.find({ orderNo: order.orderNo, status: 'GIVEN' })).map(r => new Date(r.recordedAt).getTime()).sort((a, b) => b - a)[0];
        const gap = (wardSchedule_1.MIN_GAP_HOURS[order.frequencyCode] || 0) * HOUR;
        if (status === 'GIVEN' && last && now.getTime() - last < gap)
            throw new clinicalControllers_1.HttpError(409, `Too soon. The last dose was ${Math.floor((now.getTime() - last) / 60000)} minutes ago, and this medicine needs ${wardSchedule_1.MIN_GAP_HOURS[order.frequencyCode]} hours between doses.`);
    }
    else {
        const real = (0, wardSchedule_1.dueTimes)(order, scheduledFor, new Date(scheduledFor.getTime() + 1)).length > 0;
        if (!real)
            throw new clinicalControllers_1.HttpError(400, 'No dose is planned at that time.');
        if (scheduledFor.getTime() - wardSchedule_1.EARLY_BY > now.getTime())
            throw new clinicalControllers_1.HttpError(409, 'Too early. A dose can be recorded from one hour before it is due.');
    }
    let saved;
    try {
        // Memory mode has no unique index, so look again immediately before writing.
        if (await repo_1.repos.doseRecords.findOne({ doseKey: key }))
            throw { code: 'DUPLICATE' };
        saved = await repo_1.repos.doseRecords.create({ doseKey: key, orderNo: order.orderNo, admissionId: order.admissionId, patientId: order.patientId, scheduledFor, status, reason, recordedAt: now, ...by, corrections: [] });
    }
    catch (err) {
        if (err?.code === 'DUPLICATE')
            throw new clinicalControllers_1.HttpError(409, 'Another nurse has just recorded this dose.');
        throw err;
    }
    changed(order.admissionId);
    await (0, apiControllers_1.recordAudit)(req, `DOSE_${status}`, `${order.medicineName} ${order.dose} for ${order.patientName}: ${status.toLowerCase()}${reason ? ` (${reason})` : ''}`, order.patientId);
    return res.status(201).json(saved);
});
