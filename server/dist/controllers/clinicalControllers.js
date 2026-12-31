"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.payRadiologyOrder = exports.payLabOrder = exports.processPayment = exports.releasePaidServices = exports.dispensePrescription = exports.cancelPrescription = exports.createPrescription = exports.giveFromStock = exports.correctStock = exports.setMedicinePrice = exports.previewPrescription = exports.activeMedicines = exports.submitRadiologyReport = exports.acknowledgeCritical = exports.getCriticalResults = exports.getLabReference = exports.submitLabResults = exports.createRadiologyOrder = exports.createLabOrder = exports.getMyChart = exports.getPatientChart = exports.completeTreatment = exports.getPendingTreatments = exports.completeVisit = exports.saveVisitNote = exports.findBy = exports.text = exports.handler = exports.HttpError = void 0;
const drizzle_orm_1 = require("drizzle-orm");
const repo_1 = require("../config/repo");
const client_1 = require("../db/client");
const schema_1 = require("../db/schema");
const prescriptionSafety_1 = require("../services/prescriptionSafety");
const labReference_1 = require("../services/labReference");
const chapa_1 = require("../services/chapa");
const registration_1 = require("../services/registration");
const patientDetails_1 = require("../services/patientDetails");
const sexCheck_1 = require("../services/sexCheck");
const httpError_1 = require("../config/httpError");
Object.defineProperty(exports, "HttpError", { enumerable: true, get: function () { return httpError_1.HttpError; } });
const socketHandler_1 = require("../sockets/socketHandler");
const apiControllers_1 = require("./apiControllers");
const handler = (fn) => async (req, res) => {
    try {
        return await fn(req, res);
    }
    catch (err) {
        if (err instanceof httpError_1.HttpError)
            return res.status(err.status).json({ message: err.message, ...err.extra });
        console.error(`[${req.method} ${req.path}]`, err);
        return res.status(500).json({ message: err.message || 'Server error' });
    }
};
exports.handler = handler;
const text = (value) => (typeof value === 'string' ? value.trim() : '');
exports.text = text;
const findBy = async (repo, field, id, label) => {
    const doc = await repo.findOne({ any: [{ [field]: id }, { _id: id }] });
    if (!doc)
        throw new httpError_1.HttpError(404, `${label} not found`);
    return doc;
};
exports.findBy = findBy;
const refuseWrongSex = async (patientId, names) => {
    const problem = (0, sexCheck_1.wrongSexTests)(names, (await repo_1.repos.patients.findOne({ patientId }))?.gender);
    if (problem)
        throw new httpError_1.HttpError(409, problem);
};
const getOpenVisit = async (visitId) => {
    const visit = await repo_1.repos.visits.findOne({ visitId });
    if (!visit)
        throw new httpError_1.HttpError(404, 'Visit not found');
    if (registration_1.CLOSED_VISIT.includes(visit.status))
        throw new httpError_1.HttpError(409, 'This visit is already finished. Start a new visit first.');
    return visit;
};
/** Moves an outpatient along the pathway. Ward patients stay ADMITTED and finished visits stay finished. */
const moveVisit = async (visitId, status, message) => {
    const visit = await repo_1.repos.visits.findOne({ visitId });
    if (visit && !['ADMITTED', ...registration_1.CLOSED_VISIT].includes(visit.status)) {
        await repo_1.repos.visits.updateOne({ visitId }, { status, skippedAt: null });
    }
    (0, socketHandler_1.emitEvent)('queue-update', { visitId, status, message });
};
// --------------------------------------------------------
// Visit note (SOAP) and treatment plan
// --------------------------------------------------------
const NOTE_FIELDS = ['chiefComplaint', 'historyOfPresentIllness', 'physicalExam', 'assessment', 'advice', 'returnPrecautions', 'referral', 'followUpDate', 'notes'];
exports.saveVisitNote = (0, exports.handler)(async (req, res) => {
    const visit = await getOpenVisit(req.params.visitId);
    const existing = await repo_1.repos.consultations.findOne({ visitId: visit.visitId });
    const changes = {};
    for (const field of NOTE_FIELDS)
        if (typeof req.body[field] === 'string')
            changes[field] = req.body[field].trim();
    if (Array.isArray(req.body.diagnoses)) {
        const diagnoses = req.body.diagnoses
            .filter((d) => (0, exports.text)(d?.name))
            .map((d) => ({
            code: (0, exports.text)(d.code),
            name: (0, exports.text)(d.name),
            type: d.type === 'secondary' ? 'secondary' : 'primary',
            certainty: d.certainty === 'suspected' ? 'suspected' : 'confirmed'
        }));
        const firstPrimary = Math.max(0, diagnoses.findIndex((d) => d.type === 'primary'));
        diagnoses.forEach((d, i) => { d.type = i === firstPrimary ? 'primary' : 'secondary'; });
        changes.diagnoses = diagnoses;
        changes.primaryDiagnosis = diagnoses.find((d) => d.type === 'primary')?.name || '';
        changes.secondaryDiagnoses = diagnoses.filter((d) => d.type === 'secondary').map((d) => d.name);
    }
    if (Array.isArray(req.body.treatments)) {
        // Treatments a nurse has already given cannot be edited or removed from the note.
        const done = (existing?.treatments || []).filter((t) => t.status === 'DONE');
        const pending = req.body.treatments
            .filter((t) => (0, exports.text)(t?.name) && !done.some((d) => d.treatmentId === t.treatmentId))
            .map((t, i) => ({
            treatmentId: (0, exports.text)(t.treatmentId) || `T${Date.now()}${i}`,
            name: (0, exports.text)(t.name),
            details: (0, exports.text)(t.details),
            status: 'PENDING'
        }));
        changes.treatments = [...done, ...pending];
    }
    const author = { doctorId: req.user.id, doctorName: req.user.name };
    const note = existing
        ? await repo_1.repos.consultations.updateOne({ visitId: visit.visitId }, { ...changes, ...author })
        : await repo_1.repos.consultations.create({ visitId: visit.visitId, patientId: visit.patientId, status: 'DRAFT', treatments: [], diagnoses: [], ...changes, ...author, createdAt: new Date() });
    const visitChanges = { attendingDoctorId: author.doctorId, attendingDoctorName: author.doctorName };
    if (['WAITING_DOCTOR', 'TRIAGE_COMPLETED'].includes(visit.status))
        visitChanges.status = 'IN_CONSULTATION';
    await repo_1.repos.visits.updateOne({ visitId: visit.visitId }, visitChanges);
    if (visitChanges.status)
        (0, socketHandler_1.emitEvent)('queue-update', { visitId: visit.visitId, status: visitChanges.status, message: `${visit.patientName} is with ${author.doctorName}` });
    if (changes.treatments)
        (0, socketHandler_1.emitEvent)('treatment-update', { visitId: visit.visitId }, 'nurse-room');
    if (!existing)
        await (0, apiControllers_1.recordAudit)(req, 'CREATE_CONSULTATION', `Started visit note for ${visit.visitId}`, visit.patientId);
    return res.json(note);
});
/** Signs the note and sends the patient to their next stop. */
exports.completeVisit = (0, exports.handler)(async (req, res) => {
    const visit = await getOpenVisit(req.params.visitId);
    const { visitId, patientId, patientName } = visit;
    const note = await repo_1.repos.consultations.findOne({ visitId });
    const missing = [];
    if (!note?.chiefComplaint)
        missing.push('chief complaint');
    if (!note?.primaryDiagnosis)
        missing.push('a diagnosis');
    if (missing.length)
        throw new httpError_1.HttpError(400, `Add ${missing.join(' and ')} before finishing the visit.`);
    const [labs, scans, prescriptions] = await Promise.all([
        repo_1.repos.labOrders.find({ visitId, orderStatus: (0, repo_1.not)('COMPLETED') }),
        repo_1.repos.radiologyOrders.find({ visitId, orderStatus: (0, repo_1.not)('COMPLETED') }),
        repo_1.repos.prescriptions.find({ visitId, status: 'PENDING' })
    ]);
    const openTreatments = (note.treatments || []).filter((t) => t.status === 'PENDING');
    const open = [
        ...labs.map(o => `lab order ${o.orderId}`),
        ...scans.map(o => `${o.modality} order ${o.orderId}`),
        ...openTreatments.map((t) => `treatment "${t.name}"`)
    ];
    if (open.length && !req.body.finishWithOpenOrders) {
        throw new httpError_1.HttpError(409, `Still open: ${open.join(', ')}.`, { openOrders: open });
    }
    // A date typed into the note becomes a real booking, once.
    if (note.followUpDate) {
        const booked = await repo_1.repos.appointments.findOne({ patientId, date: note.followUpDate, doctorId: note.doctorId });
        if (!booked) {
            await (0, repo_1.createNumbered)(repo_1.repos.appointments, 'appointmentId', 'APT', 45, {
                patientId, patientName, doctorId: note.doctorId, doctorName: note.doctorName, department: visit.department,
                date: note.followUpDate, timeSlot: '09:00 AM', reason: `Follow-up: ${note.primaryDiagnosis}`, status: 'Scheduled', createdAt: new Date()
            }, 4);
            (0, socketHandler_1.emitEvent)('appointment-booked', { message: `Follow-up booked for ${patientName} on ${note.followUpDate}` });
        }
    }
    await repo_1.repos.consultations.updateOne({ visitId }, { status: 'SIGNED', signedAt: new Date() });
    let updated = visit;
    if (visit.status !== 'ADMITTED') {
        const status = prescriptions.length ? 'PHARMACY' : 'DISCHARGED';
        updated = await repo_1.repos.visits.updateOne({ visitId }, { status, ...(status === 'DISCHARGED' ? { dischargeDate: new Date() } : {}) });
        (0, socketHandler_1.emitEvent)('queue-update', { visitId, status, message: status === 'PHARMACY' ? `${patientName} is going to the pharmacy` : `Visit finished for ${patientName}` });
    }
    await (0, apiControllers_1.recordAudit)(req, 'SIGN_CONSULTATION', `Signed visit note ${visitId}: ${note.primaryDiagnosis}`, patientId);
    return res.json({ visit: updated, note: await repo_1.repos.consultations.findOne({ visitId }) });
});
exports.getPendingTreatments = (0, exports.handler)(async (_req, res) => {
    const notes = await repo_1.repos.consultations.find();
    const withOpen = notes.filter(n => (n.treatments || []).some((t) => t.status === 'PENDING'));
    const visits = await repo_1.repos.visits.find({ visitId: (0, repo_1.oneOf)(withOpen.map(n => n.visitId)) });
    const patients = await repo_1.repos.patients.find({ patientId: (0, repo_1.oneOf)(withOpen.map(n => n.patientId)) });
    return res.json(withOpen.map(n => {
        const visit = visits.find(v => v.visitId === n.visitId);
        return {
            visitId: n.visitId, patientId: n.patientId, patientName: visit?.patientName, queueToken: visit?.queueToken,
            doctorName: n.doctorName, diagnosis: n.primaryDiagnosis, treatments: n.treatments,
            allergies: patients.find(p => p.patientId === n.patientId)?.allergies || []
        };
    }));
});
exports.completeTreatment = (0, exports.handler)(async (req, res) => {
    const { visitId, treatmentId } = req.params;
    const note = await repo_1.repos.consultations.findOne({ visitId });
    const target = note?.treatments?.find((t) => t.treatmentId === treatmentId);
    if (!target)
        throw new httpError_1.HttpError(404, 'Treatment not found');
    if (target.status === 'DONE')
        throw new httpError_1.HttpError(409, `Already given by ${target.doneBy}.`);
    const treatments = note.treatments.map((t) => t.treatmentId === treatmentId ? { ...t, status: 'DONE', doneBy: req.user.name, doneAt: new Date() } : t);
    const updated = await repo_1.repos.consultations.updateOne({ visitId }, { treatments });
    (0, socketHandler_1.emitEvent)('treatment-update', { visitId }, 'doctor-room');
    (0, socketHandler_1.emitEvent)('treatment-update', { visitId }, 'nurse-room');
    await (0, apiControllers_1.recordAudit)(req, 'GIVE_TREATMENT', `Gave "${target.name}" for visit ${visitId}`, note.patientId);
    return res.json(updated);
});
/** Everything a clinician needs on one screen. */
exports.getPatientChart = (0, exports.handler)(async (req, res) => {
    const patient = await repo_1.repos.patients.findOne({ patientId: req.params.id });
    if (!patient)
        throw new httpError_1.HttpError(404, 'Patient not found');
    return res.json(await buildChart(patient));
});
const buildChart = async (patient) => {
    const filter = { patientId: patient.patientId };
    const [visits, vitals, notes, labOrders, radiologyOrders, prescriptions, appointments] = await Promise.all([
        repo_1.repos.visits.find(filter), repo_1.repos.vitals.find(filter), repo_1.repos.consultations.find(filter), repo_1.repos.labOrders.find(filter),
        repo_1.repos.radiologyOrders.find(filter), repo_1.repos.prescriptions.find(filter), repo_1.repos.appointments.find(filter)
    ]);
    return { patient, visits, vitals, notes, labOrders, radiologyOrders, prescriptions, appointments };
};
/** A patient account sees only the file registered with the same email address. */
exports.getMyChart = (0, exports.handler)(async (req, res) => {
    const patient = await repo_1.repos.patients.findOne({ email: req.user.email });
    if (!patient)
        throw new httpError_1.HttpError(404, 'No patient file is linked to this account. Ask reception to add your email address to your file.');
    const chart = await buildChart(patient);
    // Draft notes and results still in progress are not final, so they are not shown to patients.
    return res.json({
        ...chart,
        notes: chart.notes.filter(n => n.status !== 'DRAFT'),
        labOrders: chart.labOrders.map(o => (o.orderStatus === 'COMPLETED' ? o : { ...o, tests: o.tests.map((t) => ({ testName: t.testName, price: t.price, status: t.status })) }))
    });
});
// --------------------------------------------------------
// Orders and the invoice that belongs to each one
// --------------------------------------------------------
const createOrderInvoice = async (order, items) => {
    const subtotal = items.reduce((sum, i) => sum + i.totalPrice, 0);
    if (subtotal <= 0)
        return null;
    return (0, repo_1.createNumbered)(repo_1.repos.invoices, 'invoiceId', 'INV', 982, {
        orderId: order.orderId, visitId: order.visitId, patientId: order.patientId, patientName: order.patientName,
        items, subtotal, insuranceCoveragePercent: 0, insuranceAmount: 0, patientAmount: subtotal, paidAmount: 0,
        paymentStatus: 'UNPAID', createdAt: new Date()
    });
};
/** One order at a time for each visit, so two sends at the same moment do not both miss the other one. */
const ordering = new Map();
const inTurn = async (visitId, work) => {
    const mine = (ordering.get(visitId) || Promise.resolve()).catch(() => undefined).then(work);
    ordering.set(visitId, mine);
    try {
        return await mine;
    }
    finally {
        if (ordering.get(visitId) === mine)
            ordering.delete(visitId);
    }
};
const PRIORITY = ['Normal', 'Urgent', 'STAT'];
const labLines = (tests) => tests.map(t => ({ description: `Laboratory: ${t.testName}`, category: 'Laboratory', quantity: 1, unitPrice: t.price, totalPrice: t.price }));
const together = (first, second, mark) => [...new Set([...(0, exports.text)(first).split(mark), ...(0, exports.text)(second).split(mark)].map(t => t.trim()).filter(Boolean))].join(mark);
/** Puts more tests on an order that is not paid yet, and on its bill. Null when there is none, or when it was paid just now. */
const addToUnpaidOrder = async (orders, wanted) => {
    for (const order of orders.filter(o => o.paymentStatus === 'UNPAID' && o.orderStatus === 'ORDERED')) {
        const bill = await repo_1.repos.invoices.findOne({ orderId: order.orderId, paymentStatus: (0, repo_1.oneOf)(['UNPAID', 'PARTIAL']) });
        // An open link asks for the old amount, so it is closed first.
        if (!bill || await (0, chapa_1.closeChapaLink)(bill.invoiceId) === 'PAID')
            continue;
        const items = [...bill.items, ...labLines(wanted.tests)];
        const subtotal = Number(items.reduce((sum, i) => sum + i.totalPrice, 0).toFixed(2));
        const insuranceAmount = Number((subtotal * (bill.insuranceCoveragePercent || 0) / 100).toFixed(2));
        const tests = [...order.tests, ...wanted.tests];
        // The order and its bill change together or not at all, and only while nobody has paid in between.
        const saved = await (0, client_1.db)().transaction(async (tx) => {
            const [changed] = await tx.update(schema_1.invoices).set((0, repo_1.toRow)(schema_1.invoices, { items, subtotal, insuranceAmount, patientAmount: Number((subtotal - insuranceAmount).toFixed(2)) }, true))
                .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.invoices.invoiceId, bill.invoiceId), (0, drizzle_orm_1.eq)(schema_1.invoices.paidAmount, bill.paidAmount || 0), (0, drizzle_orm_1.eq)(schema_1.invoices.paymentStatus, bill.paymentStatus))).returning();
            if (!changed)
                return false;
            await tx.update(schema_1.laboratoryOrders).set((0, repo_1.toRow)(schema_1.laboratoryOrders, {
                tests, totalPrice: Number(tests.reduce((sum, t) => sum + t.price, 0).toFixed(2)),
                sampleType: together(order.sampleType, wanted.sampleType, ', '), comments: together(order.comments, wanted.comments, '; '), suspectedDisease: together(order.suspectedDisease, wanted.suspectedDisease, '; '),
                priority: PRIORITY[Math.max(PRIORITY.indexOf(order.priority), PRIORITY.indexOf(wanted.priority))]
            }, true)).where((0, drizzle_orm_1.eq)(schema_1.laboratoryOrders.orderId, order.orderId));
            return true;
        });
        if (saved)
            return repo_1.repos.labOrders.findOne({ orderId: order.orderId });
    }
    return null;
};
const sameTest = (a, b) => a.toLowerCase() === b.toLowerCase();
exports.createLabOrder = (0, exports.handler)(async (req, res) => {
    const { visitId, sampleType, suspectedDisease, priority, comments } = req.body;
    const visit = await getOpenVisit(visitId);
    const tests = (req.body.tests || []).filter((t) => (0, exports.text)(t?.testName)).map((t) => ({ testName: (0, exports.text)(t.testName), price: Math.max(0, Number(t.price) || 0), status: 'PENDING' }))
        .filter((t, i, all) => all.findIndex(x => sameTest(x.testName, t.testName)) === i);
    if (!tests.length)
        throw new httpError_1.HttpError(400, 'Choose at least one test.');
    await refuseWrongSex(visit.patientId, tests.map(t => t.testName));
    const { order, added } = await inTurn(visit.visitId, async () => {
        const open = await repo_1.repos.labOrders.find({ visitId: visit.visitId, orderStatus: (0, repo_1.not)('COMPLETED') });
        const twice = tests.flatMap(t => open.filter(o => o.tests.some((x) => sameTest(x.testName, t.testName))).slice(0, 1).map(o => ({ testName: t.testName, orderId: o.orderId })));
        if (twice.length) {
            throw new httpError_1.HttpError(409, `Already ordered in this visit and not finished: ${twice.map(t => `${t.testName} (${t.orderId})`).join(', ')}. Nothing was sent. Take ${twice.length > 1 ? 'them' : 'it'} off the list and send again.`, { alreadyOrdered: twice });
        }
        const totalPrice = tests.reduce((sum, t) => sum + t.price, 0);
        const wanted = { sampleType: (0, exports.text)(sampleType) || 'Blood', suspectedDisease: (0, exports.text)(suspectedDisease), tests, priority: priority || 'Normal', comments: (0, exports.text)(comments) };
        const joined = await addToUnpaidOrder(open, wanted);
        if (joined)
            return { order: joined, added: true };
        const created = await (0, repo_1.createNumbered)(repo_1.repos.labOrders, 'orderId', 'LAB', 322, {
            visitId: visit.visitId, patientId: visit.patientId, patientName: visit.patientName, doctorId: req.user.id, doctorName: req.user.name,
            ...wanted, paymentStatus: totalPrice ? 'UNPAID' : 'EXEMPT', totalPrice, orderStatus: 'ORDERED', createdAt: new Date()
        });
        await createOrderInvoice(created, labLines(tests));
        return { order: created, added: false };
    });
    await moveVisit(visit.visitId, 'LAB_REQUESTED', `Lab tests ordered for ${visit.patientName}`);
    (0, socketHandler_1.emitEvent)('lab-order-new', { order, added, message: added ? `Tests added to lab order ${order.orderId} for ${visit.patientName}` : `${order.priority === 'Normal' ? 'New' : order.priority} lab order ${order.orderId} for ${visit.patientName}` }, 'lab-room');
    if (added)
        await (0, apiControllers_1.recordAudit)(req, 'ADD_LAB_TESTS', `Added ${tests.map(t => t.testName).join(', ')} to lab order ${order.orderId} for ${visit.patientName}`, visit.patientId);
    else
        await (0, apiControllers_1.recordAudit)(req, 'CREATE_LAB_ORDER', `Created lab order ${order.orderId} for ${visit.patientName}`, visit.patientId);
    return res.status(added ? 200 : 201).json(order);
});
exports.createRadiologyOrder = (0, exports.handler)(async (req, res) => {
    const { visitId, modality, bodyPart, indication } = req.body;
    const visit = await getOpenVisit(visitId);
    if (!(0, exports.text)(modality) || !(0, exports.text)(bodyPart))
        throw new httpError_1.HttpError(400, 'Choose the scan type and body area.');
    await refuseWrongSex(visit.patientId, [(0, exports.text)(bodyPart)]);
    const price = Math.max(0, Number(req.body.price) || 0);
    const order = await (0, repo_1.createNumbered)(repo_1.repos.radiologyOrders, 'orderId', 'RAD', 110, {
        visitId, patientId: visit.patientId, patientName: visit.patientName, doctorId: req.user.id, doctorName: req.user.name,
        modality, bodyPart: (0, exports.text)(bodyPart), indication: (0, exports.text)(indication), price,
        paymentStatus: price ? 'UNPAID' : 'EXEMPT', orderStatus: 'ORDERED', createdAt: new Date()
    });
    await createOrderInvoice(order, [{ description: `Radiology: ${modality} (${(0, exports.text)(bodyPart)})`, category: 'Radiology', quantity: 1, unitPrice: price, totalPrice: price }]);
    await moveVisit(visitId, 'RADIOLOGY_REQUESTED', `${modality} ordered for ${visit.patientName}`);
    (0, socketHandler_1.emitEvent)('radiology-order-new', { order, message: `New ${modality} order ${order.orderId} for ${visit.patientName}` }, 'radiology-room');
    await (0, apiControllers_1.recordAudit)(req, 'CREATE_RADIOLOGY_ORDER', `Requested ${modality} (${bodyPart}) for ${visit.patientName}`, visit.patientId);
    return res.status(201).json(order);
});
exports.submitLabResults = (0, exports.handler)(async (req, res) => {
    const order = await (0, exports.findBy)(repo_1.repos.labOrders, 'orderId', req.params.id, 'Lab order');
    if (order.paymentStatus === 'UNPAID')
        throw new httpError_1.HttpError(402, 'The lab fee has not been paid yet.');
    if (order.orderStatus === 'COMPLETED')
        throw new httpError_1.HttpError(409, 'These results were already sent.');
    const results = req.body.tests || [];
    const patient = await repo_1.repos.patients.findOne({ patientId: order.patientId });
    const critical = [];
    const wrong = [];
    const tests = order.tests.map((t) => {
        const r = results.find(x => x.testName === t.testName) || {};
        const reference = (0, labReference_1.analytesFor)(t.testName);
        // Flags come from the numbers, not from the browser. The lab's own range is used when it was changed.
        const typed = (Array.isArray(r.analytes) ? r.analytes : []).filter((a) => (0, exports.text)(a?.value));
        const asked = (0, labReference_1.askedFor)(reference, name => (0, exports.text)(typed.find((a) => a.name === name)?.value));
        const sent = typed.filter((a) => asked.some(x => x.name === a.name) || !reference.some(x => x.name === a.name));
        if (sent.length)
            asked.filter(x => x.required && !sent.some((a) => a.name === x.name)).forEach(x => wrong.push(`${t.testName}: ${x.name}`));
        const analytes = sent.map((a) => {
            const known = reference.find(x => x.name === a.name);
            const value = (0, exports.text)(a.value);
            if (known?.choices && !known.choices.includes(value))
                wrong.push(`${t.testName}: ${known.name}`);
            const range = known && (known.choices || known.words || !known.range) ? known.range : (0, exports.text)(a.range);
            const flag = (0, labReference_1.readingFor)(value, range, known);
            const unit = known?.unit ?? (0, exports.text)(a.unit);
            if (flag.startsWith('Critical'))
                critical.push(`${a.name} ${value} ${unit}`.trim());
            return { name: (0, exports.text)(a.name), value, unit, range, flag };
        });
        if (analytes.length) {
            const flags = analytes.map((a) => a.flag);
            const fine = (f) => f === 'Normal' || f === 'Negative';
            // Words and answers without a normal one, such as a blood group, cannot make a test normal or abnormal.
            const read = analytes.filter((a) => a.flag || !reference.some(x => x.name === a.name && (x.choices || x.words))).map((a) => a.flag);
            const worst = flags.find((f) => f.startsWith('Critical')) || flags.find((f) => f && !fine(f))
                || (!read.length || !read.every(Boolean) ? '' : read.every((f) => f === 'Negative') ? 'Negative' : 'Normal');
            return { testName: t.testName, price: t.price, status: 'COMPLETED', analytes, flag: worst, resultValue: analytes.map((a) => `${a.name === 'Result' ? '' : `${a.name} `}${a.value}${a.unit ? ` ${a.unit}` : ''}`).join(', '), referenceRange: '', unit: '' };
        }
        // A test with a list of answers is never saved as free text.
        const value = reference.some(x => x.choices) ? '' : (0, exports.text)(r.resultValue), range = (0, exports.text)(r.referenceRange ?? t.referenceRange);
        // A single number is only checked against critical limits when the test measures one thing.
        const flag = (0, labReference_1.flagFor)(value, range, reference.length === 1 ? reference[0] : {}) || (0, exports.text)(r.flag);
        if (flag.startsWith('Critical'))
            critical.push(`${t.testName} ${value}`);
        return { testName: t.testName, price: t.price, status: 'COMPLETED', resultValue: value, flag, referenceRange: range, unit: r.unit ?? t.unit };
    });
    const empty = tests.filter((t) => !t.resultValue).map((t) => t.testName);
    if (empty.length)
        throw new httpError_1.HttpError(400, `Enter a result for: ${empty.join(', ')}.`);
    if (wrong.length)
        throw new httpError_1.HttpError(400, `Choose an answer for: ${wrong.join(', ')}.`);
    for (const t of tests.filter((x) => /blood group/i.test(x.testName) && x.analytes?.length)) {
        const warning = patient && await (0, patientDetails_1.confirmBloodGroup)(req, patient, t.analytes[0].value);
        if (!warning)
            continue;
        t.flag = t.analytes[0].flag = 'Does not match';
        critical.push(warning);
    }
    const updated = await repo_1.repos.labOrders.updateOne({ orderId: order.orderId }, {
        tests, critical, orderStatus: 'COMPLETED', labTechnicianName: req.user.name, completedAt: new Date(), ...((0, exports.text)(req.body.comments) ? { comments: (0, exports.text)(req.body.comments) } : {})
    });
    await moveVisit(order.visitId, 'DOCTOR_REVIEW', `Lab results ready for ${order.patientName}`);
    (0, socketHandler_1.emitEvent)('lab-result-ready', { orderId: order.orderId, patientName: order.patientName }, 'doctor-room');
    if (critical.length) {
        (0, socketHandler_1.emitEvent)('lab-critical', { orderId: order.orderId, visitId: order.visitId, patientName: order.patientName, critical }, `user:${order.doctorId}`);
        await (0, apiControllers_1.recordAudit)(req, 'CRITICAL_RESULT', `Critical result for ${patient?.fullName || order.patientName} sent to ${order.doctorName}: ${critical.join(', ')}`, order.patientId);
    }
    await (0, apiControllers_1.recordAudit)(req, 'SUBMIT_LAB_RESULTS', `Submitted results for lab order ${order.orderId}`, order.patientId);
    return res.json(updated);
});
/** The lab's reference list, so the entry form and the server flag results the same way. */
exports.getLabReference = (0, exports.handler)(async (req, res) => {
    const names = String(req.query.tests || '').split('|').filter(Boolean);
    return res.json(Object.fromEntries(names.map(n => [n, (0, labReference_1.analytesFor)(n)])));
});
/** Critical results stay on the ordering doctor's screen until a doctor confirms they have seen them. */
exports.getCriticalResults = (0, exports.handler)(async (req, res) => {
    const mine = req.user.role === 'doctor' ? { doctorId: req.user.id } : {};
    const orders = await repo_1.repos.labOrders.find({ ...mine, orderStatus: 'COMPLETED' });
    return res.json(orders.filter(o => o.critical?.length && !o.acknowledgedAt));
});
exports.acknowledgeCritical = (0, exports.handler)(async (req, res) => {
    const order = await (0, exports.findBy)(repo_1.repos.labOrders, 'orderId', req.params.id, 'Lab order');
    if (!order.critical?.length)
        throw new httpError_1.HttpError(400, 'This result has no critical value.');
    if (order.acknowledgedAt)
        return res.json(order);
    const updated = await repo_1.repos.labOrders.updateOne({ orderId: order.orderId }, { acknowledgedBy: req.user.name, acknowledgedAt: new Date() });
    (0, socketHandler_1.emitEvent)('lab-critical-seen', { orderId: order.orderId, by: req.user.name });
    await (0, apiControllers_1.recordAudit)(req, 'SEE_CRITICAL_RESULT', `Confirmed critical result ${order.orderId}: ${order.critical.join(', ')}`, order.patientId);
    return res.json(updated);
});
exports.submitRadiologyReport = (0, exports.handler)(async (req, res) => {
    const order = await (0, exports.findBy)(repo_1.repos.radiologyOrders, 'orderId', req.params.id, 'Radiology order');
    if (order.paymentStatus === 'UNPAID')
        throw new httpError_1.HttpError(402, 'The scan fee has not been paid yet.');
    const findings = (0, exports.text)(req.body.findings);
    const impression = (0, exports.text)(req.body.impression);
    if (!findings || !impression)
        throw new httpError_1.HttpError(400, 'Write both the findings and the impression.');
    const updated = await repo_1.repos.radiologyOrders.updateOne({ orderId: order.orderId }, {
        findings, impression, ...((0, exports.text)(req.body.imageUrl) ? { imageUrl: (0, exports.text)(req.body.imageUrl) } : {}),
        orderStatus: 'COMPLETED', radiologistName: req.user.name, completedAt: new Date()
    });
    await moveVisit(order.visitId, 'DOCTOR_REVIEW', `${order.modality} report ready for ${order.patientName}`);
    (0, socketHandler_1.emitEvent)('radiology-result-ready', { orderId: order.orderId, patientName: order.patientName }, 'doctor-room');
    await (0, apiControllers_1.recordAudit)(req, 'SUBMIT_RADIOLOGY_REPORT', `Completed report for scan ${order.orderId}`, order.patientId);
    return res.json(updated);
});
// --------------------------------------------------------
// Prescriptions
// --------------------------------------------------------
const findMedicine = (medicines, name) => {
    const wanted = name.trim().toLowerCase();
    return medicines.find(m => m.name.trim().toLowerCase() === wanted);
};
/** Medicines from earlier prescriptions whose course has not ended yet, and the ones the patient always takes. */
const activeMedicines = async (patientId) => {
    const previous = await repo_1.repos.prescriptions.find({ patientId, status: (0, repo_1.not)('CANCELLED') });
    const names = previous.flatMap(rx => (rx.items || [])
        .filter((i) => new Date(rx.createdAt).getTime() + (Number(i.durationDays) || 0) * 86400000 > Date.now())
        .map((i) => i.medicineName));
    const always = (await repo_1.repos.patients.findOne({ patientId }))?.longTermMedicines || [];
    return [...new Set([...names, ...always])];
};
exports.activeMedicines = activeMedicines;
const reviewItems = async (patientId, rawItems) => {
    const patient = await repo_1.repos.patients.findOne({ patientId });
    if (!patient)
        throw new httpError_1.HttpError(404, 'Patient not found');
    const medicines = await repo_1.repos.medicines.find();
    const items = (rawItems || []).filter(i => (0, exports.text)(i?.medicineName)).map(i => {
        const quantity = Math.max(0, Math.ceil(Number(i.quantity) || 0));
        const stock = findMedicine(medicines, i.medicineName);
        const inHospital = !!stock && quantity > 0 && stock.stockQuantity >= quantity;
        return {
            medicineName: (0, exports.text)(i.medicineName), dose: (0, exports.text)(i.dose), frequency: (0, exports.text)(i.frequency), durationDays: Math.max(0, Number(i.durationDays) || 0),
            quantity, instructions: (0, exports.text)(i.instructions), form: (0, exports.text)(i.form), route: (0, exports.text)(i.route), doseUnit: (0, exports.text)(i.doseUnit),
            doseAmount: Number(i.doseAmount) || undefined, frequencyCode: (0, exports.text)(i.frequencyCode), prn: !!i.prn,
            // Price and availability come from the pharmacy stock list, never from the browser.
            unitPrice: stock?.sellingPrice || 0, fulfilment: inHospital ? 'HOSPITAL' : 'EXTERNAL', inStock: stock?.stockQuantity ?? 0
        };
    });
    const active = await (0, exports.activeMedicines)(patientId);
    return { patient, items, activeMedicines: active, alerts: (0, prescriptionSafety_1.checkPrescription)(items, patient, active) };
};
exports.previewPrescription = (0, exports.handler)(async (req, res) => {
    const { items, alerts, activeMedicines: active } = await reviewItems(req.body.patientId, req.body.items);
    return res.json({ items, alerts, activeMedicines: active });
});
const fromStock = (i) => i.fulfilment !== 'EXTERNAL';
/** Medicines that the pharmacy gives but that have no price. They cannot be billed, so they cannot be given either. */
const unpriced = (items) => items.filter(i => fromStock(i) && !(i.unitPrice > 0)).map(i => i.medicineName);
const medicineBill = (items) => {
    const lines = items.filter(fromStock).map(i => ({
        description: `Medicine: ${i.medicineName}`, category: 'Pharmacy', quantity: i.quantity, unitPrice: i.unitPrice, totalPrice: Number((i.quantity * i.unitPrice).toFixed(2))
    }));
    // Only a prescription that is bought outside has nothing to pay here.
    return { lines, totalPrice: Number(lines.reduce((sum, l) => sum + l.totalPrice, 0).toFixed(2)), paymentStatus: lines.length ? 'UNPAID' : 'EXEMPT' };
};
/** Changes what the pharmacy gives and keeps the bill in step. Not possible once the patient has started to pay. */
const billAgain = async (rx, items) => {
    const { lines, totalPrice, paymentStatus } = medicineBill(items);
    const invoice = await repo_1.repos.invoices.findOne({ orderId: rx.prescriptionId, paymentStatus: (0, repo_1.not)('CANCELLED') });
    if (rx.paymentStatus === 'PAID' || invoice?.paidAmount > 0)
        throw new httpError_1.HttpError(409, 'The patient has already paid for this prescription. Ask the doctor for a new one.');
    if (invoice) {
        await stopChapaLink(invoice.invoiceId);
        // The bill changes first, so a payment of the old amount is refused from here on.
        const changed = await repo_1.repos.invoices.updateOne({ invoiceId: invoice.invoiceId, paidAmount: 0 }, { items: lines, subtotal: totalPrice, patientAmount: totalPrice });
        if (!changed)
            throw new httpError_1.HttpError(409, 'The patient is paying this bill now. Open the prescription again.');
    }
    const saved = await repo_1.repos.prescriptions.updateOne({ prescriptionId: rx.prescriptionId, status: 'PENDING', paymentStatus: (0, repo_1.not)('PAID') }, { items, totalPrice, paymentStatus });
    if (!saved)
        throw new httpError_1.HttpError(409, 'This prescription has just changed. Open it again.');
    if (!invoice && !unpriced(items).length)
        await createOrderInvoice({ ...rx, orderId: rx.prescriptionId }, lines);
    (0, socketHandler_1.emitEvent)('queue-update', { visitId: rx.visitId, message: `The bill for ${rx.prescriptionId} is ${totalPrice} ETB` });
    return saved;
};
/** The pharmacy or an administrator sets the price. Prescriptions that waited for it get their bill now; others keep the price they had. */
exports.setMedicinePrice = (0, exports.handler)(async (req, res) => {
    const medicine = await (0, exports.findBy)(repo_1.repos.medicines, 'name', req.params.id, 'Medicine');
    const sellingPrice = Math.round(Number(req.body.sellingPrice) * 100) / 100;
    if (!(sellingPrice > 0))
        throw new httpError_1.HttpError(400, 'Enter a price above 0 ETB.');
    const updated = await repo_1.repos.medicines.updateOne({ _id: medicine._id }, { sellingPrice });
    await (0, apiControllers_1.recordAudit)(req, 'CHANGE_MEDICINE_PRICE', `${medicine.name}: ${medicine.sellingPrice} → ${sellingPrice} ETB`);
    for (const rx of await repo_1.repos.prescriptions.find({ status: 'PENDING', paymentStatus: (0, repo_1.not)('PAID') })) {
        const waits = (i) => fromStock(i) && !(i.unitPrice > 0) && findMedicine([updated], i.medicineName);
        if (rx.items.some(waits))
            await billAgain(rx, rx.items.map((i) => (waits(i) ? { ...i, unitPrice: sellingPrice } : i)));
    }
    return res.json(updated);
});
/**
 * Corrects a medicine after a count: how many are left, the shelf, and the batches with their expiry dates.
 * `countedFrom` is the quantity the pharmacist was looking at. If it has moved since, nothing is saved.
 */
exports.correctStock = (0, exports.handler)(async (req, res) => {
    const medicine = await (0, exports.findBy)(repo_1.repos.medicines, 'name', req.params.id, 'Medicine');
    const { stockQuantity, countedFrom } = req.body, location = (0, exports.text)(req.body.location);
    if (!Number.isInteger(stockQuantity) || stockQuantity < 0)
        throw new httpError_1.HttpError(400, 'Enter how many are left, as a whole number.');
    if (!location)
        throw new httpError_1.HttpError(400, 'Enter the shelf.');
    if (!Array.isArray(req.body.batches) || (!req.body.batches.length && stockQuantity > 0))
        throw new httpError_1.HttpError(400, 'Keep at least one batch while there is stock.');
    const batches = req.body.batches.map((b) => ({ batchNo: (0, exports.text)(b?.batchNo), expiryDate: (0, exports.text)(b?.expiryDate).slice(0, 10), quantity: Math.max(0, Number(b?.quantity) || 0) }));
    for (const b of batches) {
        if (!b.batchNo)
            throw new httpError_1.HttpError(400, 'Enter the batch number.');
        const date = new Date(`${b.expiryDate}T00:00:00Z`);
        if (!/^20\d\d-\d\d-\d\d$/.test(b.expiryDate) || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== b.expiryDate)
            throw new httpError_1.HttpError(400, 'Enter the expiry date.');
    }
    if (batches.length === 1)
        batches[0].quantity = stockQuantity;
    const updated = await repo_1.repos.medicines.updateOne({ _id: medicine._id, stockQuantity: Number(countedFrom) }, { stockQuantity, location, batches });
    if (!updated)
        throw new httpError_1.HttpError(409, `The stock of ${medicine.name} has just changed to ${(await repo_1.repos.medicines.findOne({ _id: medicine._id }))?.stockQuantity}. Open it again and check your count.`);
    const said = (list) => (list || []).map(b => `${b.batchNo} until ${String(b.expiryDate).slice(0, 10)}`).join(', ') || 'none';
    const changes = [
        medicine.stockQuantity !== stockQuantity && `quantity ${medicine.stockQuantity} → ${stockQuantity}`,
        medicine.location !== location && `shelf ${medicine.location} → ${location}`,
        said(medicine.batches) !== said(batches) && `batches ${said(medicine.batches)} → ${said(batches)}`
    ].filter(Boolean);
    if (changes.length)
        await (0, apiControllers_1.recordAudit)(req, 'CORRECT_STOCK', `${medicine.name}: ${changes.join('; ')}`);
    return res.json(updated);
});
/** Medicines that were to be bought outside, but are in our stock now, are given and billed here. */
exports.giveFromStock = (0, exports.handler)(async (req, res) => {
    const rx = await (0, exports.findBy)(repo_1.repos.prescriptions, 'prescriptionId', req.params.id, 'Prescription');
    if (rx.status !== 'PENDING')
        throw new httpError_1.HttpError(409, `This prescription is already ${rx.status.toLowerCase()}.`);
    const medicines = await repo_1.repos.medicines.find();
    const moved = [];
    const items = rx.items.map((i) => {
        const stock = fromStock(i) ? undefined : findMedicine(medicines, i.medicineName);
        if (!stock || stock.stockQuantity < i.quantity || !(stock.sellingPrice > 0))
            return i;
        moved.push(i.medicineName);
        return { ...i, fulfilment: 'HOSPITAL', unitPrice: stock.sellingPrice };
    });
    if (!moved.length)
        throw new httpError_1.HttpError(409, 'These medicines are not in stock. Add them to the stock list with a price first.');
    const saved = await billAgain(rx, items);
    await (0, apiControllers_1.recordAudit)(req, 'GIVE_FROM_STOCK', `${rx.prescriptionId}: ${moved.join(', ')} from our stock, bill ${saved.totalPrice} ETB`, rx.patientId);
    return res.json(saved);
});
exports.createPrescription = (0, exports.handler)(async (req, res) => {
    const visit = await getOpenVisit(req.body.visitId);
    const { items, alerts } = await reviewItems(visit.patientId, req.body.items);
    if (!items.length)
        throw new httpError_1.HttpError(400, 'Add at least one medicine.');
    for (const item of items) {
        const missing = [!item.dose && 'dose', !item.route && 'route', !item.frequency && 'frequency', !item.durationDays && 'duration', !item.quantity && 'quantity'].filter(Boolean);
        if (missing.length)
            throw new httpError_1.HttpError(400, `${item.medicineName}: add ${missing.join(', ')}.`);
    }
    const overrideReason = (0, exports.text)(req.body.overrideReason);
    if (alerts.some(a => a.severity === 'high') && overrideReason.length < 5) {
        throw new httpError_1.HttpError(422, 'Change the prescription or write why it is safe to continue.', { alerts });
    }
    const { lines, totalPrice, paymentStatus } = medicineBill(items);
    const note = await repo_1.repos.consultations.findOne({ visitId: visit.visitId });
    const prescription = await (0, repo_1.createNumbered)(repo_1.repos.prescriptions, 'prescriptionId', 'RX', 822, {
        visitId: visit.visitId, patientId: visit.patientId, patientName: visit.patientName, doctorId: req.user.id, doctorName: req.user.name,
        items: items.map(({ inStock, ...item }) => item), totalPrice, status: 'PENDING', paymentStatus,
        diagnosis: note?.primaryDiagnosis || '', notesToPharmacist: (0, exports.text)(req.body.notesToPharmacist), safetyAlerts: alerts, overrideReason, createdAt: new Date()
    });
    if (!unpriced(items).length)
        await createOrderInvoice({ ...prescription, orderId: prescription.prescriptionId }, lines);
    (0, socketHandler_1.emitEvent)('pharmacy-rx-new', { prescription }, 'pharmacy-room');
    (0, socketHandler_1.emitEvent)('queue-update', { visitId: visit.visitId, status: visit.status, message: `Prescription ${prescription.prescriptionId} written for ${visit.patientName}` });
    await (0, apiControllers_1.recordAudit)(req, 'CREATE_PRESCRIPTION', `Prescribed ${prescription.prescriptionId} for ${visit.patientName} (${items.length} medicines)${overrideReason ? `. Safety alert overridden: ${overrideReason}` : ''}`, visit.patientId);
    return res.status(201).json(prescription);
});
exports.cancelPrescription = (0, exports.handler)(async (req, res) => {
    const rx = await (0, exports.findBy)(repo_1.repos.prescriptions, 'prescriptionId', req.params.id, 'Prescription');
    if (rx.status !== 'PENDING')
        throw new httpError_1.HttpError(409, `This prescription is already ${rx.status.toLowerCase()}.`);
    const invoice = await repo_1.repos.invoices.findOne({ orderId: rx.prescriptionId });
    if (rx.paymentStatus === 'PAID' || (invoice?.paidAmount || 0) > 0)
        throw new httpError_1.HttpError(409, 'The patient has already paid. Ask the cashier to refund it first.');
    const reason = (0, exports.text)(req.body.reason);
    if (!reason)
        throw new httpError_1.HttpError(400, 'Write a reason for cancelling.');
    if (invoice)
        await stopChapaLink(invoice.invoiceId);
    const updated = await repo_1.repos.prescriptions.updateOne({ prescriptionId: rx.prescriptionId }, { status: 'CANCELLED', cancelReason: reason });
    if (invoice)
        await repo_1.repos.invoices.updateOne({ invoiceId: invoice.invoiceId }, { paymentStatus: 'CANCELLED' });
    (0, socketHandler_1.emitEvent)('queue-update', { visitId: rx.visitId, message: `Prescription ${rx.prescriptionId} cancelled` });
    await (0, apiControllers_1.recordAudit)(req, 'CANCEL_PRESCRIPTION', `Cancelled ${rx.prescriptionId}: ${reason}`, rx.patientId);
    return res.json(updated);
});
/** Takes stock only if enough is left, so two pharmacists cannot sell the same tablets. */
const takeStock = async (medicine, quantity) => !!(await repo_1.repos.medicines.updateOne({ _id: medicine._id, stockQuantity: (0, repo_1.atLeast)(quantity) }, { stockQuantity: (0, repo_1.plus)(-quantity) }));
exports.dispensePrescription = (0, exports.handler)(async (req, res) => {
    const rx = await (0, exports.findBy)(repo_1.repos.prescriptions, 'prescriptionId', req.params.id, 'Prescription');
    if (rx.status !== 'PENDING')
        throw new httpError_1.HttpError(409, `This prescription is already ${rx.status.toLowerCase()}.`);
    const noPrice = unpriced(rx.items);
    if (noPrice.length)
        throw new httpError_1.HttpError(409, `Set a price first: ${noPrice.join(', ')}.`);
    if (rx.paymentStatus === 'UNPAID')
        throw new httpError_1.HttpError(402, 'The medicine bill has not been paid yet.');
    const medicines = await repo_1.repos.medicines.find();
    const needed = rx.items.filter((i) => i.fulfilment !== 'EXTERNAL').map((i) => ({ ...i, stock: findMedicine(medicines, i.medicineName) }));
    const short = needed.filter((i) => !i.stock || i.stock.stockQuantity < i.quantity).map((i) => i.medicineName);
    if (short.length)
        throw new httpError_1.HttpError(409, `Not enough stock: ${short.join(', ')}. Restock, then dispense.`);
    const taken = [];
    for (const item of needed) {
        if (await takeStock(item.stock, item.quantity)) {
            taken.push(item);
            continue;
        }
        // Someone else took the last units a moment ago: put back what we took.
        for (const back of taken)
            await takeStock(back.stock, -back.quantity);
        throw new httpError_1.HttpError(409, `${item.medicineName} has just run out. Restock, then dispense.`);
    }
    const updated = await repo_1.repos.prescriptions.updateOne({ prescriptionId: rx.prescriptionId }, {
        items: rx.items.map((i) => ({ ...i, dispensed: i.fulfilment !== 'EXTERNAL' })),
        status: 'DISPENSED', pharmacistName: req.user.name, dispensedAt: new Date()
    });
    // The visit ends here only when the doctor has finished and nothing else is waiting.
    const visit = await repo_1.repos.visits.findOne({ visitId: rx.visitId });
    const stillPending = await repo_1.repos.prescriptions.findOne({ visitId: rx.visitId, status: 'PENDING' });
    if (visit?.status === 'PHARMACY' && !stillPending)
        await repo_1.repos.visits.updateOne({ visitId: rx.visitId }, { status: 'DISCHARGED', dischargeDate: new Date() });
    (0, socketHandler_1.emitEvent)('queue-update', { visitId: rx.visitId, message: `Medicines given to ${rx.patientName}` });
    await (0, apiControllers_1.recordAudit)(req, 'DISPENSE_PRESCRIPTION', `Dispensed prescription ${rx.prescriptionId}`, rx.patientId);
    return res.json(updated);
});
// --------------------------------------------------------
// Payments
// --------------------------------------------------------
const hasCategory = (invoice, category) => (invoice.items || []).some((i) => i.category === category);
/** A paid bill unlocks only what it paid for. Returns the booking when it paid for one. */
const releasePaidServices = async (invoice) => {
    const { orderId, visitId, patientId, patientName } = invoice;
    let booking = null;
    // Bills created before orders were linked fall back to the same visit and the same department.
    const scope = orderId ? null : visitId ? { visitId, paymentStatus: 'UNPAID' } : null;
    if (hasCategory(invoice, 'Laboratory')) {
        const filter = orderId ? { orderId } : scope;
        if (filter) {
            await repo_1.repos.labOrders.updateMany({ ...filter, orderStatus: 'ORDERED' }, { orderStatus: 'IN_PROGRESS' });
            await repo_1.repos.labOrders.updateMany(filter, { paymentStatus: 'PAID' });
        }
        (0, socketHandler_1.emitEvent)('lab-payment-confirmed', { visitId, patientId, patientName, invoiceId: invoice.invoiceId, orderId, message: `Lab fee paid for ${patientName}` }, 'lab-room');
    }
    if (hasCategory(invoice, 'Radiology')) {
        const filter = orderId ? { orderId } : scope;
        if (filter) {
            await repo_1.repos.radiologyOrders.updateMany({ ...filter, orderStatus: 'ORDERED' }, { orderStatus: 'IN_PROGRESS' });
            await repo_1.repos.radiologyOrders.updateMany(filter, { paymentStatus: 'PAID' });
        }
        (0, socketHandler_1.emitEvent)('radiology-payment-confirmed', { orderId, patientName, message: `Scan fee paid for ${patientName}` }, 'radiology-room');
    }
    if (hasCategory(invoice, 'Pharmacy')) {
        const filter = orderId ? { prescriptionId: orderId } : scope;
        if (filter)
            await repo_1.repos.prescriptions.updateMany(filter, { paymentStatus: 'PAID' });
        (0, socketHandler_1.emitEvent)('pharmacy-rx-paid', { visitId, patientId, patientName, invoiceId: invoice.invoiceId, message: `Medicine bill paid for ${patientName}` }, 'pharmacy-room');
    }
    if (hasCategory(invoice, 'Registration')) {
        booking = await (0, registration_1.registrationPaid)(invoice);
    }
    (0, socketHandler_1.emitEvent)('queue-update', { visitId, message: `Bill ${invoice.invoiceId} paid for ${patientName}` });
    return booking;
};
exports.releasePaidServices = releasePaidServices;
/** Before a bill is paid another way or cancelled, so the patient does not pay for it a second time on the phone. */
const stopChapaLink = async (invoiceId) => {
    if (await (0, chapa_1.closeChapaLink)(invoiceId) === 'PAID')
        throw new httpError_1.HttpError(409, 'The patient has just paid with Chapa. Open the bill again in a minute.');
};
const takePayment = async (req, invoice, amount, paymentMethod) => {
    if (['PAID', 'CANCELLED'].includes(invoice.paymentStatus))
        throw new httpError_1.HttpError(409, `This bill is already ${invoice.paymentStatus.toLowerCase()}.`);
    const balance = Number((invoice.patientAmount - (invoice.paidAmount || 0)).toFixed(2));
    if (!Number.isFinite(amount) || amount <= 0)
        throw new httpError_1.HttpError(400, 'Enter the amount received.');
    if (amount > balance)
        throw new httpError_1.HttpError(400, `The amount is more than the ${balance} ETB still owed.`);
    await stopChapaLink(invoice.invoiceId);
    const paidAmount = Number(((invoice.paidAmount || 0) + amount).toFixed(2));
    const isPaid = paidAmount >= invoice.patientAmount;
    // Saved only if nobody else took a payment or changed the bill meanwhile, or money would be lost.
    const updated = await repo_1.repos.invoices.updateOne({ invoiceId: invoice.invoiceId, paidAmount: invoice.paidAmount || 0, patientAmount: invoice.patientAmount, paymentStatus: invoice.paymentStatus }, {
        paidAmount, paymentMethod: paymentMethod || 'Cash', cashierName: req.user.name, paidAt: new Date(),
        paymentStatus: isPaid ? 'PAID' : 'PARTIAL', ...(isPaid ? { receiptId: invoice.invoiceId.replace('INV-', 'REC-') } : {})
    });
    if (!updated)
        throw new httpError_1.HttpError(409, 'This bill has just changed. Open it again.');
    if (isPaid)
        await (0, exports.releasePaidServices)(updated);
    await (0, apiControllers_1.recordAudit)(req, 'PROCESS_PAYMENT', `Received ${amount} ETB via ${paymentMethod || 'Cash'} for ${invoice.invoiceId}`, invoice.patientId);
    return updated;
};
exports.processPayment = (0, exports.handler)(async (req, res) => {
    const { id } = req.params;
    const amount = Number(req.body.paidAmount);
    let invoice = await repo_1.repos.invoices.findOne({ any: [{ invoiceId: id }, { _id: id }] });
    // The appointments desk may send the patient number when no registration bill exists yet.
    if (!invoice) {
        const patientId = id.replace('INV-', '');
        const patient = await repo_1.repos.patients.findOne({ patientId });
        if (!patient)
            throw new httpError_1.HttpError(404, 'Bill not found');
        invoice = (await repo_1.repos.invoices.find({ patientId, paymentStatus: (0, repo_1.oneOf)(['UNPAID', 'PARTIAL']) })).find(i => hasCategory(i, 'Registration'))
            || await (0, repo_1.createNumbered)(repo_1.repos.invoices, 'invoiceId', 'INV', 982, {
                patientId, patientName: patient.fullName, subtotal: 100, insuranceCoveragePercent: 0, insuranceAmount: 0, patientAmount: 100, paidAmount: 0, paymentStatus: 'UNPAID',
                items: [{ description: 'Registration and card fee', category: 'Registration', quantity: 1, unitPrice: 100, totalPrice: 100 }], createdAt: new Date()
            });
    }
    return res.json(await takePayment(req, invoice, amount, req.body.paymentMethod));
});
const payOrder = (repo, category, label) => (0, exports.handler)(async (req, res) => {
    const order = await (0, exports.findBy)(repo, 'orderId', req.params.id, label);
    const open = { paymentStatus: (0, repo_1.oneOf)(['UNPAID', 'PARTIAL']) };
    const invoice = await repo_1.repos.invoices.findOne({ orderId: order.orderId, ...open })
        || (await repo_1.repos.invoices.find({ visitId: order.visitId, ...open })).find(i => !i.orderId && hasCategory(i, category));
    if (!invoice)
        throw new httpError_1.HttpError(404, 'No open bill was found for this order.');
    await takePayment(req, invoice, invoice.patientAmount - (invoice.paidAmount || 0), req.body.paymentMethod);
    return res.json(await repo.findOne({ orderId: order.orderId }));
});
exports.payLabOrder = payOrder(repo_1.repos.labOrders, 'Laboratory', 'Lab order');
exports.payRadiologyOrder = payOrder(repo_1.repos.radiologyOrders, 'Radiology', 'Radiology order');
