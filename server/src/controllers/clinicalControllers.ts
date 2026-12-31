import { and, eq } from 'drizzle-orm';
import { Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { localDate } from '../config/hospitalTime';
import { atLeast, createNumbered, not, oneOf, plus, Repo, repos, toRow } from '../config/repo';
import { db } from '../db/client';
import { invoices, laboratoryOrders } from '../db/schema';
import { checkPrescription, SafetyAlert } from '../services/prescriptionSafety';
import { analytesFor, askedFor, flagFor, readingFor } from '../services/labReference';
import { closeChapaLink } from '../services/chapa';
import { CLOSED_VISIT, registrationPaid } from '../services/registration';
import { confirmBloodGroup } from '../services/patientDetails';
import { wrongSexTests } from '../services/sexCheck';
import { HttpError } from '../config/httpError';
import { emitEvent } from '../sockets/socketHandler';
import { recordAudit } from './apiControllers';

export { HttpError };

export const handler = (fn: (req: AuthRequest, res: Response) => Promise<any>) => async (req: AuthRequest, res: Response) => {
  try {
    return await fn(req, res);
  } catch (err: any) {
    if (err instanceof HttpError) return res.status(err.status).json({ message: err.message, ...err.extra });
    console.error(`[${req.method} ${req.path}]`, err);
    return res.status(500).json({ message: err.message || 'Server error' });
  }
};

export const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

export const findBy = async (repo: Repo, field: string, id: string, label: string) => {
  const doc = await repo.findOne({ any: [{ [field]: id }, { _id: id }] });
  if (!doc) throw new HttpError(404, `${label} not found`);
  return doc;
};

const refuseWrongSex = async (patientId: string, names: string[]) => {
  const problem = wrongSexTests(names, (await repos.patients.findOne({ patientId }))?.gender);
  if (problem) throw new HttpError(409, problem);
};

const getOpenVisit = async (visitId: string) => {
  const visit = await repos.visits.findOne({ visitId });
  if (!visit) throw new HttpError(404, 'Visit not found');
  if (CLOSED_VISIT.includes(visit.status)) throw new HttpError(409, 'This visit is already finished. Start a new visit first.');
  return visit;
};

/** Moves an outpatient along the pathway. Ward patients stay ADMITTED and finished visits stay finished. */
const moveVisit = async (visitId: string, status: string, message: string) => {
  const visit = await repos.visits.findOne({ visitId });
  if (visit && !['ADMITTED', ...CLOSED_VISIT].includes(visit.status)) {
    await repos.visits.updateOne({ visitId }, { status, skippedAt: null });
  }
  emitEvent('queue-update', { visitId, status, message });
};

// --------------------------------------------------------
// Visit note (SOAP) and treatment plan
// --------------------------------------------------------
const NOTE_FIELDS = ['chiefComplaint', 'historyOfPresentIllness', 'physicalExam', 'assessment', 'advice', 'returnPrecautions', 'referral', 'followUpDate', 'notes'];

export const saveVisitNote = handler(async (req, res) => {
  const visit = await getOpenVisit(req.params.visitId);
  const existing = await repos.consultations.findOne({ visitId: visit.visitId });
  const changes: any = {};

  for (const field of NOTE_FIELDS) if (typeof req.body[field] === 'string') changes[field] = req.body[field].trim();

  if (Array.isArray(req.body.diagnoses)) {
    const diagnoses = req.body.diagnoses
      .filter((d: any) => text(d?.name))
      .map((d: any) => ({
        code: text(d.code),
        name: text(d.name),
        type: d.type === 'secondary' ? 'secondary' : 'primary',
        certainty: d.certainty === 'suspected' ? 'suspected' : 'confirmed'
      }));
    const firstPrimary = Math.max(0, diagnoses.findIndex((d: any) => d.type === 'primary'));
    diagnoses.forEach((d: any, i: number) => { d.type = i === firstPrimary ? 'primary' : 'secondary'; });
    changes.diagnoses = diagnoses;
    changes.primaryDiagnosis = diagnoses.find((d: any) => d.type === 'primary')?.name || '';
    changes.secondaryDiagnoses = diagnoses.filter((d: any) => d.type === 'secondary').map((d: any) => d.name);
  }

  if (Array.isArray(req.body.treatments)) {
    // Treatments a nurse has already given cannot be edited or removed from the note.
    const done = (existing?.treatments || []).filter((t: any) => t.status === 'DONE');
    const pending = req.body.treatments
      .filter((t: any) => text(t?.name) && !done.some((d: any) => d.treatmentId === t.treatmentId))
      .map((t: any, i: number) => ({
        treatmentId: text(t.treatmentId) || `T${Date.now()}${i}`,
        name: text(t.name),
        details: text(t.details),
        status: 'PENDING'
      }));
    changes.treatments = [...done, ...pending];
  }

  const author = { doctorId: req.user!.id, doctorName: req.user!.name };
  const note = existing
    ? await repos.consultations.updateOne({ visitId: visit.visitId }, { ...changes, ...author })
    : await repos.consultations.create({ visitId: visit.visitId, patientId: visit.patientId, status: 'DRAFT', treatments: [], diagnoses: [], ...changes, ...author, createdAt: new Date() });

  const visitChanges: any = { attendingDoctorId: author.doctorId, attendingDoctorName: author.doctorName };
  if (['WAITING_DOCTOR', 'TRIAGE_COMPLETED'].includes(visit.status)) visitChanges.status = 'IN_CONSULTATION';
  await repos.visits.updateOne({ visitId: visit.visitId }, visitChanges);
  if (visitChanges.status) emitEvent('queue-update', { visitId: visit.visitId, status: visitChanges.status, message: `${visit.patientName} is with ${author.doctorName}` });
  if (changes.treatments) emitEvent('treatment-update', { visitId: visit.visitId }, 'nurse-room');
  if (!existing) await recordAudit(req, 'CREATE_CONSULTATION', `Started visit note for ${visit.visitId}`, visit.patientId);

  return res.json(note);
});

/** Signs the note and sends the patient to their next stop. */
export const completeVisit = handler(async (req, res) => {
  const visit = await getOpenVisit(req.params.visitId);
  const { visitId, patientId, patientName } = visit;
  const note = await repos.consultations.findOne({ visitId });

  const missing: string[] = [];
  if (!note?.chiefComplaint) missing.push('chief complaint');
  if (!note?.primaryDiagnosis) missing.push('a diagnosis');
  if (missing.length) throw new HttpError(400, `Add ${missing.join(' and ')} before finishing the visit.`);

  const [labs, scans, prescriptions] = await Promise.all([
    repos.labOrders.find({ visitId, orderStatus: not('COMPLETED') }),
    repos.radiologyOrders.find({ visitId, orderStatus: not('COMPLETED') }),
    repos.prescriptions.find({ visitId, status: 'PENDING' })
  ]);
  const openTreatments = (note.treatments || []).filter((t: any) => t.status === 'PENDING');
  const open = [
    ...labs.map(o => `lab order ${o.orderId}`),
    ...scans.map(o => `${o.modality} order ${o.orderId}`),
    ...openTreatments.map((t: any) => `treatment "${t.name}"`)
  ];
  if (open.length && !req.body.finishWithOpenOrders) {
    throw new HttpError(409, `Still open: ${open.join(', ')}.`, { openOrders: open });
  }

  // A date typed into the note becomes a real booking, once.
  if (note.followUpDate) {
    const booked = await repos.appointments.findOne({ patientId, date: note.followUpDate, doctorId: note.doctorId });
    if (!booked) {
      await createNumbered(repos.appointments, 'appointmentId', 'APT', 45, {
        patientId, patientName, doctorId: note.doctorId, doctorName: note.doctorName, department: visit.department,
        date: note.followUpDate, timeSlot: '09:00 AM', reason: `Follow-up: ${note.primaryDiagnosis}`, status: 'Scheduled', createdAt: new Date()
      }, 4);
      emitEvent('appointment-booked', { message: `Follow-up booked for ${patientName} on ${note.followUpDate}` });
    }
  }

  await repos.consultations.updateOne({ visitId }, { status: 'SIGNED', signedAt: new Date() });

  let updated = visit;
  if (visit.status !== 'ADMITTED') {
    const status = prescriptions.length ? 'PHARMACY' : 'DISCHARGED';
    updated = await repos.visits.updateOne({ visitId }, { status, ...(status === 'DISCHARGED' ? { dischargeDate: new Date() } : {}) });
    emitEvent('queue-update', { visitId, status, message: status === 'PHARMACY' ? `${patientName} is going to the pharmacy` : `Visit finished for ${patientName}` });
  }
  await recordAudit(req, 'SIGN_CONSULTATION', `Signed visit note ${visitId}: ${note.primaryDiagnosis}`, patientId);
  return res.json({ visit: updated, note: await repos.consultations.findOne({ visitId }) });
});

export const getPendingTreatments = handler(async (_req, res) => {
  const notes = await repos.consultations.find();
  const withOpen = notes.filter(n => (n.treatments || []).some((t: any) => t.status === 'PENDING'));
  const visits = await repos.visits.find({ visitId: oneOf(withOpen.map(n => n.visitId)) });
  const patients = await repos.patients.find({ patientId: oneOf(withOpen.map(n => n.patientId)) });
  return res.json(withOpen.map(n => {
    const visit = visits.find(v => v.visitId === n.visitId);
    return {
      visitId: n.visitId, patientId: n.patientId, patientName: visit?.patientName, queueToken: visit?.queueToken,
      doctorName: n.doctorName, diagnosis: n.primaryDiagnosis, treatments: n.treatments,
      allergies: patients.find(p => p.patientId === n.patientId)?.allergies || []
    };
  }));
});

export const completeTreatment = handler(async (req, res) => {
  const { visitId, treatmentId } = req.params;
  const note = await repos.consultations.findOne({ visitId });
  const target = note?.treatments?.find((t: any) => t.treatmentId === treatmentId);
  if (!target) throw new HttpError(404, 'Treatment not found');
  if (target.status === 'DONE') throw new HttpError(409, `Already given by ${target.doneBy}.`);
  const treatments = note.treatments.map((t: any) =>
    t.treatmentId === treatmentId ? { ...t, status: 'DONE', doneBy: req.user!.name, doneAt: new Date() } : t);
  const updated = await repos.consultations.updateOne({ visitId }, { treatments });
  emitEvent('treatment-update', { visitId }, 'doctor-room');
  emitEvent('treatment-update', { visitId }, 'nurse-room');
  await recordAudit(req, 'GIVE_TREATMENT', `Gave "${target.name}" for visit ${visitId}`, note.patientId);
  return res.json(updated);
});

/** Everything a clinician needs on one screen. */
export const getPatientChart = handler(async (req, res) => {
  const patient = await repos.patients.findOne({ patientId: req.params.id });
  if (!patient) throw new HttpError(404, 'Patient not found');
  return res.json(await buildChart(patient));
});

const buildChart = async (patient: any) => {
  const filter = { patientId: patient.patientId };
  const [visits, vitals, notes, labOrders, radiologyOrders, prescriptions, appointments] = await Promise.all([
    repos.visits.find(filter), repos.vitals.find(filter), repos.consultations.find(filter), repos.labOrders.find(filter),
    repos.radiologyOrders.find(filter), repos.prescriptions.find(filter), repos.appointments.find(filter)
  ]);
  return { patient, visits, vitals, notes, labOrders, radiologyOrders, prescriptions, appointments };
};

/** A patient account sees only the file registered with the same email address. */
export const getMyChart = handler(async (req, res) => {
  const patient = await repos.patients.findOne({ email: req.user!.email });
  if (!patient) throw new HttpError(404, 'No patient file is linked to this account. Ask reception to add your email address to your file.');
  const chart = await buildChart(patient);
  // Draft notes and results still in progress are not final, so they are not shown to patients.
  return res.json({
    ...chart,
    notes: chart.notes.filter(n => n.status !== 'DRAFT'),
    labOrders: chart.labOrders.map(o => (o.orderStatus === 'COMPLETED' ? o : { ...o, tests: o.tests.map((t: any) => ({ testName: t.testName, price: t.price, status: t.status })) }))
  });
});

// --------------------------------------------------------
// Orders and the invoice that belongs to each one
// --------------------------------------------------------
const createOrderInvoice = async (order: { orderId: string; visitId: string; patientId: string; patientName: string }, items: any[]) => {
  const subtotal = items.reduce((sum, i) => sum + i.totalPrice, 0);
  if (subtotal <= 0) return null;
  return createNumbered(repos.invoices, 'invoiceId', 'INV', 982, {
    orderId: order.orderId, visitId: order.visitId, patientId: order.patientId, patientName: order.patientName,
    items, subtotal, insuranceCoveragePercent: 0, insuranceAmount: 0, patientAmount: subtotal, paidAmount: 0,
    paymentStatus: 'UNPAID', createdAt: new Date()
  });
};

/** One order at a time for each visit, so two sends at the same moment do not both miss the other one. */
const ordering = new Map<string, Promise<unknown>>();
const inTurn = async <T>(visitId: string, work: () => Promise<T>): Promise<T> => {
  const mine = (ordering.get(visitId) || Promise.resolve()).catch(() => undefined).then(work);
  ordering.set(visitId, mine);
  try {
    return await mine;
  } finally {
    if (ordering.get(visitId) === mine) ordering.delete(visitId);
  }
};

const PRIORITY = ['Normal', 'Urgent', 'STAT'];
const labLines = (tests: any[]) => tests.map(t => ({ description: `Laboratory: ${t.testName}`, category: 'Laboratory', quantity: 1, unitPrice: t.price, totalPrice: t.price }));
const together = (first: unknown, second: unknown, mark: string) => [...new Set([...text(first).split(mark), ...text(second).split(mark)].map(t => t.trim()).filter(Boolean))].join(mark);

/** Puts more tests on an order that is not paid yet, and on its bill. Null when there is none, or when it was paid just now. */
const addToUnpaidOrder = async (orders: any[], wanted: any) => {
  for (const order of orders.filter(o => o.paymentStatus === 'UNPAID' && o.orderStatus === 'ORDERED')) {
    const bill = await repos.invoices.findOne({ orderId: order.orderId, paymentStatus: oneOf(['UNPAID', 'PARTIAL']) });
    // An open link asks for the old amount, so it is closed first.
    if (!bill || await closeChapaLink(bill.invoiceId) === 'PAID') continue;
    const items = [...bill.items, ...labLines(wanted.tests)];
    const subtotal = Number(items.reduce((sum: number, i: any) => sum + i.totalPrice, 0).toFixed(2));
    const insuranceAmount = Number((subtotal * (bill.insuranceCoveragePercent || 0) / 100).toFixed(2));
    const tests = [...order.tests, ...wanted.tests];
    // The order and its bill change together or not at all, and only while nobody has paid in between.
    const saved = await db().transaction(async tx => {
      const [changed] = await tx.update(invoices).set(toRow(invoices, { items, subtotal, insuranceAmount, patientAmount: Number((subtotal - insuranceAmount).toFixed(2)) }, true))
        .where(and(eq(invoices.invoiceId, bill.invoiceId), eq(invoices.paidAmount, bill.paidAmount || 0), eq(invoices.paymentStatus, bill.paymentStatus))).returning();
      if (!changed) return false;
      await tx.update(laboratoryOrders).set(toRow(laboratoryOrders, {
        tests, totalPrice: Number(tests.reduce((sum: number, t: any) => sum + t.price, 0).toFixed(2)),
        sampleType: together(order.sampleType, wanted.sampleType, ', '), comments: together(order.comments, wanted.comments, '; '), suspectedDisease: together(order.suspectedDisease, wanted.suspectedDisease, '; '),
        priority: PRIORITY[Math.max(PRIORITY.indexOf(order.priority), PRIORITY.indexOf(wanted.priority))]
      }, true)).where(eq(laboratoryOrders.orderId, order.orderId));
      return true;
    });
    if (saved) return repos.labOrders.findOne({ orderId: order.orderId });
  }
  return null;
};

const sameTest = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

export const createLabOrder = handler(async (req, res) => {
  const { visitId, sampleType, suspectedDisease, priority, comments } = req.body;
  const visit = await getOpenVisit(visitId);
  const tests: any[] = (req.body.tests || []).filter((t: any) => text(t?.testName)).map((t: any) => ({ testName: text(t.testName), price: Math.max(0, Number(t.price) || 0), status: 'PENDING' }))
    .filter((t: any, i: number, all: any[]) => all.findIndex(x => sameTest(x.testName, t.testName)) === i);
  if (!tests.length) throw new HttpError(400, 'Choose at least one test.');
  await refuseWrongSex(visit.patientId, tests.map(t => t.testName));

  const { order, added } = await inTurn(visit.visitId, async () => {
    const open = await repos.labOrders.find({ visitId: visit.visitId, orderStatus: not('COMPLETED') });
    const twice = tests.flatMap(t => open.filter(o => o.tests.some((x: any) => sameTest(x.testName, t.testName))).slice(0, 1).map(o => ({ testName: t.testName, orderId: o.orderId })));
    if (twice.length) {
      throw new HttpError(409, `Already ordered in this visit and not finished: ${twice.map(t => `${t.testName} (${t.orderId})`).join(', ')}. Nothing was sent. Take ${twice.length > 1 ? 'them' : 'it'} off the list and send again.`, { alreadyOrdered: twice });
    }
    const totalPrice = tests.reduce((sum, t) => sum + t.price, 0);
    const wanted = { sampleType: text(sampleType) || 'Blood', suspectedDisease: text(suspectedDisease), tests, priority: priority || 'Normal', comments: text(comments) };
    const joined = await addToUnpaidOrder(open, wanted);
    if (joined) return { order: joined, added: true };
    const created = await createNumbered(repos.labOrders, 'orderId', 'LAB', 322, {
      visitId: visit.visitId, patientId: visit.patientId, patientName: visit.patientName, doctorId: req.user!.id, doctorName: req.user!.name,
      ...wanted, paymentStatus: totalPrice ? 'UNPAID' : 'EXEMPT', totalPrice, orderStatus: 'ORDERED', createdAt: new Date()
    });
    await createOrderInvoice(created, labLines(tests));
    return { order: created, added: false };
  });

  await moveVisit(visit.visitId, 'LAB_REQUESTED', `Lab tests ordered for ${visit.patientName}`);
  emitEvent('lab-order-new', { order, added, message: added ? `Tests added to lab order ${order.orderId} for ${visit.patientName}` : `${order.priority === 'Normal' ? 'New' : order.priority} lab order ${order.orderId} for ${visit.patientName}` }, 'lab-room');
  if (added) await recordAudit(req, 'ADD_LAB_TESTS', `Added ${tests.map(t => t.testName).join(', ')} to lab order ${order.orderId} for ${visit.patientName}`, visit.patientId);
  else await recordAudit(req, 'CREATE_LAB_ORDER', `Created lab order ${order.orderId} for ${visit.patientName}`, visit.patientId);
  return res.status(added ? 200 : 201).json(order);
});

export const createRadiologyOrder = handler(async (req, res) => {
  const { visitId, modality, bodyPart, indication } = req.body;
  const visit = await getOpenVisit(visitId);
  if (!text(modality) || !text(bodyPart)) throw new HttpError(400, 'Choose the scan type and body area.');
  await refuseWrongSex(visit.patientId, [text(bodyPart)]);
  const price = Math.max(0, Number(req.body.price) || 0);
  const order = await createNumbered(repos.radiologyOrders, 'orderId', 'RAD', 110, {
    visitId, patientId: visit.patientId, patientName: visit.patientName, doctorId: req.user!.id, doctorName: req.user!.name,
    modality, bodyPart: text(bodyPart), indication: text(indication), price,
    paymentStatus: price ? 'UNPAID' : 'EXEMPT', orderStatus: 'ORDERED', createdAt: new Date()
  });
  await createOrderInvoice(order, [{ description: `Radiology: ${modality} (${text(bodyPart)})`, category: 'Radiology', quantity: 1, unitPrice: price, totalPrice: price }]);
  await moveVisit(visitId, 'RADIOLOGY_REQUESTED', `${modality} ordered for ${visit.patientName}`);
  emitEvent('radiology-order-new', { order, message: `New ${modality} order ${order.orderId} for ${visit.patientName}` }, 'radiology-room');
  await recordAudit(req, 'CREATE_RADIOLOGY_ORDER', `Requested ${modality} (${bodyPart}) for ${visit.patientName}`, visit.patientId);
  return res.status(201).json(order);
});

export const submitLabResults = handler(async (req, res) => {
  const order = await findBy(repos.labOrders, 'orderId', req.params.id, 'Lab order');
  if (order.paymentStatus === 'UNPAID') throw new HttpError(402, 'The lab fee has not been paid yet.');
  if (order.orderStatus === 'COMPLETED') throw new HttpError(409, 'These results were already sent.');
  const results: any[] = req.body.tests || [];
  const patient = await repos.patients.findOne({ patientId: order.patientId });
  const critical: string[] = [];
  const wrong: string[] = [];

  const tests = order.tests.map((t: any) => {
    const r = results.find(x => x.testName === t.testName) || {};
    const reference = analytesFor(t.testName);
    // Flags come from the numbers, not from the browser. The lab's own range is used when it was changed.
    const typed = (Array.isArray(r.analytes) ? r.analytes : []).filter((a: any) => text(a?.value));
    const asked = askedFor(reference, name => text(typed.find((a: any) => a.name === name)?.value));
    const sent = typed.filter((a: any) => asked.some(x => x.name === a.name) || !reference.some(x => x.name === a.name));
    if (sent.length) asked.filter(x => x.required && !sent.some((a: any) => a.name === x.name)).forEach(x => wrong.push(`${t.testName}: ${x.name}`));
    const analytes = sent.map((a: any) => {
      const known = reference.find(x => x.name === a.name);
      const value = text(a.value);
      if (known?.choices && !known.choices.includes(value)) wrong.push(`${t.testName}: ${known.name}`);
      const range = known && (known.choices || known.words || !known.range) ? known.range : text(a.range);
      const flag = readingFor(value, range, known);
      const unit = known?.unit ?? text(a.unit);
      if (flag.startsWith('Critical')) critical.push(`${a.name} ${value} ${unit}`.trim());
      return { name: text(a.name), value, unit, range, flag };
    });
    if (analytes.length) {
      const flags = analytes.map((a: any) => a.flag);
      const fine = (f: string) => f === 'Normal' || f === 'Negative';
      // Words and answers without a normal one, such as a blood group, cannot make a test normal or abnormal.
      const read = analytes.filter((a: any) => a.flag || !reference.some(x => x.name === a.name && (x.choices || x.words))).map((a: any) => a.flag);
      const worst = flags.find((f: string) => f.startsWith('Critical')) || flags.find((f: string) => f && !fine(f))
        || (!read.length || !read.every(Boolean) ? '' : read.every((f: string) => f === 'Negative') ? 'Negative' : 'Normal');
      return { testName: t.testName, price: t.price, status: 'COMPLETED', analytes, flag: worst, resultValue: analytes.map((a: any) => `${a.name === 'Result' ? '' : `${a.name} `}${a.value}${a.unit ? ` ${a.unit}` : ''}`).join(', '), referenceRange: '', unit: '' };
    }
    // A test with a list of answers is never saved as free text.
    const value = reference.some(x => x.choices) ? '' : text(r.resultValue), range = text(r.referenceRange ?? t.referenceRange);
    // A single number is only checked against critical limits when the test measures one thing.
    const flag = flagFor(value, range, reference.length === 1 ? reference[0] : {}) || text(r.flag);
    if (flag.startsWith('Critical')) critical.push(`${t.testName} ${value}`);
    return { testName: t.testName, price: t.price, status: 'COMPLETED', resultValue: value, flag, referenceRange: range, unit: r.unit ?? t.unit };
  });
  const empty = tests.filter((t: any) => !t.resultValue).map((t: any) => t.testName);
  if (empty.length) throw new HttpError(400, `Enter a result for: ${empty.join(', ')}.`);
  if (wrong.length) throw new HttpError(400, `Choose an answer for: ${wrong.join(', ')}.`);

  for (const t of tests.filter((x: any) => /blood group/i.test(x.testName) && x.analytes?.length)) {
    const warning = patient && await confirmBloodGroup(req, patient, t.analytes[0].value);
    if (!warning) continue;
    t.flag = t.analytes[0].flag = 'Does not match';
    critical.push(warning);
  }

  const updated = await repos.labOrders.updateOne({ orderId: order.orderId }, {
    tests, critical, orderStatus: 'COMPLETED', labTechnicianName: req.user!.name, completedAt: new Date(), ...(text(req.body.comments) ? { comments: text(req.body.comments) } : {})
  });
  await moveVisit(order.visitId, 'DOCTOR_REVIEW', `Lab results ready for ${order.patientName}`);
  emitEvent('lab-result-ready', { orderId: order.orderId, patientName: order.patientName }, 'doctor-room');
  if (critical.length) {
    emitEvent('lab-critical', { orderId: order.orderId, visitId: order.visitId, patientName: order.patientName, critical }, `user:${order.doctorId}`);
    await recordAudit(req, 'CRITICAL_RESULT', `Critical result for ${patient?.fullName || order.patientName} sent to ${order.doctorName}: ${critical.join(', ')}`, order.patientId);
  }
  await recordAudit(req, 'SUBMIT_LAB_RESULTS', `Submitted results for lab order ${order.orderId}`, order.patientId);
  return res.json(updated);
});

/** The lab's reference list, so the entry form and the server flag results the same way. */
export const getLabReference = handler(async (req, res) => {
  const names = String(req.query.tests || '').split('|').filter(Boolean);
  return res.json(Object.fromEntries(names.map(n => [n, analytesFor(n)])));
});

/** Critical results stay on the ordering doctor's screen until a doctor confirms they have seen them. */
export const getCriticalResults = handler(async (req, res) => {
  const mine = req.user!.role === 'doctor' ? { doctorId: req.user!.id } : {};
  const orders = await repos.labOrders.find({ ...mine, orderStatus: 'COMPLETED' });
  return res.json(orders.filter(o => o.critical?.length && !o.acknowledgedAt));
});

export const acknowledgeCritical = handler(async (req, res) => {
  const order = await findBy(repos.labOrders, 'orderId', req.params.id, 'Lab order');
  if (!order.critical?.length) throw new HttpError(400, 'This result has no critical value.');
  if (order.acknowledgedAt) return res.json(order);
  const updated = await repos.labOrders.updateOne({ orderId: order.orderId }, { acknowledgedBy: req.user!.name, acknowledgedAt: new Date() });
  emitEvent('lab-critical-seen', { orderId: order.orderId, by: req.user!.name });
  await recordAudit(req, 'SEE_CRITICAL_RESULT', `Confirmed critical result ${order.orderId}: ${order.critical.join(', ')}`, order.patientId);
  return res.json(updated);
});

export const submitRadiologyReport = handler(async (req, res) => {
  const order = await findBy(repos.radiologyOrders, 'orderId', req.params.id, 'Radiology order');
  if (order.paymentStatus === 'UNPAID') throw new HttpError(402, 'The scan fee has not been paid yet.');
  const findings = text(req.body.findings);
  const impression = text(req.body.impression);
  if (!findings || !impression) throw new HttpError(400, 'Write both the findings and the impression.');
  const updated = await repos.radiologyOrders.updateOne({ orderId: order.orderId }, {
    findings, impression, ...(text(req.body.imageUrl) ? { imageUrl: text(req.body.imageUrl) } : {}),
    orderStatus: 'COMPLETED', radiologistName: req.user!.name, completedAt: new Date()
  });
  await moveVisit(order.visitId, 'DOCTOR_REVIEW', `${order.modality} report ready for ${order.patientName}`);
  emitEvent('radiology-result-ready', { orderId: order.orderId, patientName: order.patientName }, 'doctor-room');
  await recordAudit(req, 'SUBMIT_RADIOLOGY_REPORT', `Completed report for scan ${order.orderId}`, order.patientId);
  return res.json(updated);
});

// --------------------------------------------------------
// Prescriptions
// --------------------------------------------------------
const findMedicine = (medicines: any[], name: string) => {
  const wanted = name.trim().toLowerCase();
  return medicines.find(m => m.name.trim().toLowerCase() === wanted);
};

/** Medicines from earlier prescriptions whose course has not ended yet, and the ones the patient always takes. */
export const activeMedicines = async (patientId: string): Promise<string[]> => {
  const previous = await repos.prescriptions.find({ patientId, status: not('CANCELLED') });
  const names = previous.flatMap(rx => (rx.items || [])
    .filter((i: any) => new Date(rx.createdAt).getTime() + (Number(i.durationDays) || 0) * 86400000 > Date.now())
    .map((i: any) => i.medicineName));
  const always = (await repos.patients.findOne({ patientId }))?.longTermMedicines || [];
  return [...new Set<string>([...names, ...always])];
};

const reviewItems = async (patientId: string, rawItems: any[]) => {
  const patient = await repos.patients.findOne({ patientId });
  if (!patient) throw new HttpError(404, 'Patient not found');
  const medicines = await repos.medicines.find();
  const items = (rawItems || []).filter(i => text(i?.medicineName)).map(i => {
    const quantity = Math.max(0, Math.ceil(Number(i.quantity) || 0));
    const stock = findMedicine(medicines, i.medicineName);
    const inHospital = !!stock && quantity > 0 && stock.stockQuantity >= quantity;
    return {
      medicineName: text(i.medicineName), dose: text(i.dose), frequency: text(i.frequency), durationDays: Math.max(0, Number(i.durationDays) || 0),
      quantity, instructions: text(i.instructions), form: text(i.form), route: text(i.route), doseUnit: text(i.doseUnit),
      doseAmount: Number(i.doseAmount) || undefined, frequencyCode: text(i.frequencyCode), prn: !!i.prn,
      // Price and availability come from the pharmacy stock list, never from the browser.
      unitPrice: stock?.sellingPrice || 0, fulfilment: inHospital ? 'HOSPITAL' : 'EXTERNAL', inStock: stock?.stockQuantity ?? 0
    };
  });
  const active = await activeMedicines(patientId);
  return { patient, items, activeMedicines: active, alerts: checkPrescription(items, patient, active) as SafetyAlert[] };
};

export const previewPrescription = handler(async (req, res) => {
  const { items, alerts, activeMedicines: active } = await reviewItems(req.body.patientId, req.body.items);
  return res.json({ items, alerts, activeMedicines: active });
});

const fromStock = (i: any) => i.fulfilment !== 'EXTERNAL';
/** Medicines that the pharmacy gives but that have no price. They cannot be billed, so they cannot be given either. */
const unpriced = (items: any[]): string[] => items.filter(i => fromStock(i) && !(i.unitPrice > 0)).map(i => i.medicineName);

const medicineBill = (items: any[]) => {
  const lines = items.filter(fromStock).map(i => ({
    description: `Medicine: ${i.medicineName}`, category: 'Pharmacy', quantity: i.quantity, unitPrice: i.unitPrice, totalPrice: Number((i.quantity * i.unitPrice).toFixed(2))
  }));
  // Only a prescription that is bought outside has nothing to pay here.
  return { lines, totalPrice: Number(lines.reduce((sum, l) => sum + l.totalPrice, 0).toFixed(2)), paymentStatus: lines.length ? 'UNPAID' : 'EXEMPT' };
};

/** Changes what the pharmacy gives and keeps the bill in step. Not possible once the patient has started to pay. */
const billAgain = async (rx: any, items: any[]) => {
  const { lines, totalPrice, paymentStatus } = medicineBill(items);
  const invoice = await repos.invoices.findOne({ orderId: rx.prescriptionId, paymentStatus: not('CANCELLED') });
  if (rx.paymentStatus === 'PAID' || invoice?.paidAmount > 0) throw new HttpError(409, 'The patient has already paid for this prescription. Ask the doctor for a new one.');
  if (invoice) {
    await stopChapaLink(invoice.invoiceId);
    // The bill changes first, so a payment of the old amount is refused from here on.
    const changed = await repos.invoices.updateOne({ invoiceId: invoice.invoiceId, paidAmount: 0 }, { items: lines, subtotal: totalPrice, patientAmount: totalPrice });
    if (!changed) throw new HttpError(409, 'The patient is paying this bill now. Open the prescription again.');
  }
  const saved = await repos.prescriptions.updateOne({ prescriptionId: rx.prescriptionId, status: 'PENDING', paymentStatus: not('PAID') }, { items, totalPrice, paymentStatus });
  if (!saved) throw new HttpError(409, 'This prescription has just changed. Open it again.');
  if (!invoice && !unpriced(items).length) await createOrderInvoice({ ...rx, orderId: rx.prescriptionId }, lines);
  emitEvent('queue-update', { visitId: rx.visitId, message: `The bill for ${rx.prescriptionId} is ${totalPrice} ETB` });
  return saved;
};

/** The pharmacy or an administrator sets the price. Prescriptions that waited for it get their bill now; others keep the price they had. */
export const setMedicinePrice = handler(async (req, res) => {
  const medicine = await findBy(repos.medicines, 'name', req.params.id, 'Medicine');
  const sellingPrice = Math.round(Number(req.body.sellingPrice) * 100) / 100;
  if (!(sellingPrice > 0)) throw new HttpError(400, 'Enter a price above 0 ETB.');
  const updated = await repos.medicines.updateOne({ _id: medicine._id }, { sellingPrice });
  await recordAudit(req, 'CHANGE_MEDICINE_PRICE', `${medicine.name}: ${medicine.sellingPrice} → ${sellingPrice} ETB`);
  for (const rx of await repos.prescriptions.find({ status: 'PENDING', paymentStatus: not('PAID') })) {
    const waits = (i: any) => fromStock(i) && !(i.unitPrice > 0) && findMedicine([updated], i.medicineName);
    if (rx.items.some(waits)) await billAgain(rx, rx.items.map((i: any) => (waits(i) ? { ...i, unitPrice: sellingPrice } : i)));
  }
  return res.json(updated);
});

/**
 * Corrects a medicine after a count: how many are left, the shelf, and the batches with their expiry dates.
 * `countedFrom` is the quantity the pharmacist was looking at. If it has moved since, nothing is saved.
 */
export const correctStock = handler(async (req, res) => {
  const medicine = await findBy(repos.medicines, 'name', req.params.id, 'Medicine');
  const { stockQuantity, countedFrom } = req.body, location = text(req.body.location);
  if (!Number.isInteger(stockQuantity) || stockQuantity < 0) throw new HttpError(400, 'Enter how many are left, as a whole number.');
  if (!location) throw new HttpError(400, 'Enter the shelf.');
  if (!Array.isArray(req.body.batches) || (!req.body.batches.length && stockQuantity > 0)) throw new HttpError(400, 'Keep at least one batch while there is stock.');
  const batches = req.body.batches.map((b: any) => ({ batchNo: text(b?.batchNo), expiryDate: text(b?.expiryDate).slice(0, 10), quantity: Math.max(0, Number(b?.quantity) || 0) }));
  for (const b of batches) {
    if (!b.batchNo) throw new HttpError(400, 'Enter the batch number.');
    const date = new Date(`${b.expiryDate}T00:00:00Z`);
    if (!/^20\d\d-\d\d-\d\d$/.test(b.expiryDate) || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== b.expiryDate) throw new HttpError(400, 'Enter the expiry date.');
  }
  if (batches.length === 1) batches[0].quantity = stockQuantity;

  const updated = await repos.medicines.updateOne({ _id: medicine._id, stockQuantity: Number(countedFrom) }, { stockQuantity, location, batches });
  if (!updated) throw new HttpError(409, `The stock of ${medicine.name} has just changed to ${(await repos.medicines.findOne({ _id: medicine._id }))?.stockQuantity}. Open it again and check your count.`);

  const said = (list: any[]) => (list || []).map(b => `${b.batchNo} until ${String(b.expiryDate).slice(0, 10)}`).join(', ') || 'none';
  const changes = [
    medicine.stockQuantity !== stockQuantity && `quantity ${medicine.stockQuantity} → ${stockQuantity}`,
    medicine.location !== location && `shelf ${medicine.location} → ${location}`,
    said(medicine.batches) !== said(batches) && `batches ${said(medicine.batches)} → ${said(batches)}`
  ].filter(Boolean);
  if (changes.length) await recordAudit(req, 'CORRECT_STOCK', `${medicine.name}: ${changes.join('; ')}`);
  return res.json(updated);
});

/** Medicines that were to be bought outside, but are in our stock now, are given and billed here. */
export const giveFromStock = handler(async (req, res) => {
  const rx = await findBy(repos.prescriptions, 'prescriptionId', req.params.id, 'Prescription');
  if (rx.status !== 'PENDING') throw new HttpError(409, `This prescription is already ${rx.status.toLowerCase()}.`);
  const medicines = await repos.medicines.find();
  const moved: string[] = [];
  const items = rx.items.map((i: any) => {
    const stock = fromStock(i) ? undefined : findMedicine(medicines, i.medicineName);
    if (!stock || stock.stockQuantity < i.quantity || !(stock.sellingPrice > 0)) return i;
    moved.push(i.medicineName);
    return { ...i, fulfilment: 'HOSPITAL', unitPrice: stock.sellingPrice };
  });
  if (!moved.length) throw new HttpError(409, 'These medicines are not in stock. Add them to the stock list with a price first.');
  const saved = await billAgain(rx, items);
  await recordAudit(req, 'GIVE_FROM_STOCK', `${rx.prescriptionId}: ${moved.join(', ')} from our stock, bill ${saved.totalPrice} ETB`, rx.patientId);
  return res.json(saved);
});

export const createPrescription = handler(async (req, res) => {
  const visit = await getOpenVisit(req.body.visitId);
  const { items, alerts } = await reviewItems(visit.patientId, req.body.items);
  if (!items.length) throw new HttpError(400, 'Add at least one medicine.');

  for (const item of items) {
    const missing = [!item.dose && 'dose', !item.route && 'route', !item.frequency && 'frequency', !item.durationDays && 'duration', !item.quantity && 'quantity'].filter(Boolean);
    if (missing.length) throw new HttpError(400, `${item.medicineName}: add ${missing.join(', ')}.`);
  }
  const overrideReason = text(req.body.overrideReason);
  if (alerts.some(a => a.severity === 'high') && overrideReason.length < 5) {
    throw new HttpError(422, 'Change the prescription or write why it is safe to continue.', { alerts });
  }

  const { lines, totalPrice, paymentStatus } = medicineBill(items);
  const note = await repos.consultations.findOne({ visitId: visit.visitId });
  const prescription = await createNumbered(repos.prescriptions, 'prescriptionId', 'RX', 822, {
    visitId: visit.visitId, patientId: visit.patientId, patientName: visit.patientName, doctorId: req.user!.id, doctorName: req.user!.name,
    items: items.map(({ inStock, ...item }) => item), totalPrice, status: 'PENDING', paymentStatus,
    diagnosis: note?.primaryDiagnosis || '', notesToPharmacist: text(req.body.notesToPharmacist), safetyAlerts: alerts, overrideReason, createdAt: new Date()
  });
  if (!unpriced(items).length) await createOrderInvoice({ ...prescription, orderId: prescription.prescriptionId }, lines);

  emitEvent('pharmacy-rx-new', { prescription }, 'pharmacy-room');
  emitEvent('queue-update', { visitId: visit.visitId, status: visit.status, message: `Prescription ${prescription.prescriptionId} written for ${visit.patientName}` });
  await recordAudit(req, 'CREATE_PRESCRIPTION', `Prescribed ${prescription.prescriptionId} for ${visit.patientName} (${items.length} medicines)${overrideReason ? `. Safety alert overridden: ${overrideReason}` : ''}`, visit.patientId);
  return res.status(201).json(prescription);
});

export const cancelPrescription = handler(async (req, res) => {
  const rx = await findBy(repos.prescriptions, 'prescriptionId', req.params.id, 'Prescription');
  if (rx.status !== 'PENDING') throw new HttpError(409, `This prescription is already ${rx.status.toLowerCase()}.`);
  const invoice = await repos.invoices.findOne({ orderId: rx.prescriptionId });
  if (rx.paymentStatus === 'PAID' || (invoice?.paidAmount || 0) > 0) throw new HttpError(409, 'The patient has already paid. Ask the cashier to refund it first.');
  const reason = text(req.body.reason);
  if (!reason) throw new HttpError(400, 'Write a reason for cancelling.');
  if (invoice) await stopChapaLink(invoice.invoiceId);
  const updated = await repos.prescriptions.updateOne({ prescriptionId: rx.prescriptionId }, { status: 'CANCELLED', cancelReason: reason });
  if (invoice) await repos.invoices.updateOne({ invoiceId: invoice.invoiceId }, { paymentStatus: 'CANCELLED' });
  emitEvent('queue-update', { visitId: rx.visitId, message: `Prescription ${rx.prescriptionId} cancelled` });
  await recordAudit(req, 'CANCEL_PRESCRIPTION', `Cancelled ${rx.prescriptionId}: ${reason}`, rx.patientId);
  return res.json(updated);
});

/** Takes stock only if enough is left, so two pharmacists cannot sell the same tablets. */
const takeStock = async (medicine: any, quantity: number): Promise<boolean> =>
  !!(await repos.medicines.updateOne({ _id: medicine._id, stockQuantity: atLeast(quantity) }, { stockQuantity: plus(-quantity) }));

export const dispensePrescription = handler(async (req, res) => {
  const rx = await findBy(repos.prescriptions, 'prescriptionId', req.params.id, 'Prescription');
  if (rx.status !== 'PENDING') throw new HttpError(409, `This prescription is already ${rx.status.toLowerCase()}.`);
  const noPrice = unpriced(rx.items);
  if (noPrice.length) throw new HttpError(409, `Set a price first: ${noPrice.join(', ')}.`);
  if (rx.paymentStatus === 'UNPAID') throw new HttpError(402, 'The medicine bill has not been paid yet.');

  const medicines = await repos.medicines.find();
  const needed = rx.items.filter((i: any) => i.fulfilment !== 'EXTERNAL').map((i: any) => ({ ...i, stock: findMedicine(medicines, i.medicineName) }));
  const short = needed.filter((i: any) => !i.stock || i.stock.stockQuantity < i.quantity).map((i: any) => i.medicineName);
  if (short.length) throw new HttpError(409, `Not enough stock: ${short.join(', ')}. Restock, then dispense.`);

  const taken: any[] = [];
  for (const item of needed) {
    if (await takeStock(item.stock, item.quantity)) {
      taken.push(item);
      continue;
    }
    // Someone else took the last units a moment ago: put back what we took.
    for (const back of taken) await takeStock(back.stock, -back.quantity);
    throw new HttpError(409, `${item.medicineName} has just run out. Restock, then dispense.`);
  }

  const updated = await repos.prescriptions.updateOne({ prescriptionId: rx.prescriptionId }, {
    items: rx.items.map((i: any) => ({ ...i, dispensed: i.fulfilment !== 'EXTERNAL' })),
    status: 'DISPENSED', pharmacistName: req.user!.name, dispensedAt: new Date()
  });

  // The visit ends here only when the doctor has finished and nothing else is waiting.
  const visit = await repos.visits.findOne({ visitId: rx.visitId });
  const stillPending = await repos.prescriptions.findOne({ visitId: rx.visitId, status: 'PENDING' });
  if (visit?.status === 'PHARMACY' && !stillPending) await repos.visits.updateOne({ visitId: rx.visitId }, { status: 'DISCHARGED', dischargeDate: new Date() });
  emitEvent('queue-update', { visitId: rx.visitId, message: `Medicines given to ${rx.patientName}` });
  await recordAudit(req, 'DISPENSE_PRESCRIPTION', `Dispensed prescription ${rx.prescriptionId}`, rx.patientId);
  return res.json(updated);
});

// --------------------------------------------------------
// Payments
// --------------------------------------------------------
const hasCategory = (invoice: any, category: string) => (invoice.items || []).some((i: any) => i.category === category);

/** A paid bill unlocks only what it paid for. Returns the booking when it paid for one. */
export const releasePaidServices = async (invoice: any) => {
  const { orderId, visitId, patientId, patientName } = invoice;
  let booking: any = null;
  // Bills created before orders were linked fall back to the same visit and the same department.
  const scope = orderId ? null : visitId ? { visitId, paymentStatus: 'UNPAID' } : null;

  if (hasCategory(invoice, 'Laboratory')) {
    const filter: any = orderId ? { orderId } : scope;
    if (filter) {
      await repos.labOrders.updateMany({ ...filter, orderStatus: 'ORDERED' }, { orderStatus: 'IN_PROGRESS' });
      await repos.labOrders.updateMany(filter, { paymentStatus: 'PAID' });
    }
    emitEvent('lab-payment-confirmed', { visitId, patientId, patientName, invoiceId: invoice.invoiceId, orderId, message: `Lab fee paid for ${patientName}` }, 'lab-room');
  }
  if (hasCategory(invoice, 'Radiology')) {
    const filter: any = orderId ? { orderId } : scope;
    if (filter) {
      await repos.radiologyOrders.updateMany({ ...filter, orderStatus: 'ORDERED' }, { orderStatus: 'IN_PROGRESS' });
      await repos.radiologyOrders.updateMany(filter, { paymentStatus: 'PAID' });
    }
    emitEvent('radiology-payment-confirmed', { orderId, patientName, message: `Scan fee paid for ${patientName}` }, 'radiology-room');
  }
  if (hasCategory(invoice, 'Pharmacy')) {
    const filter: any = orderId ? { prescriptionId: orderId } : scope;
    if (filter) await repos.prescriptions.updateMany(filter, { paymentStatus: 'PAID' });
    emitEvent('pharmacy-rx-paid', { visitId, patientId, patientName, invoiceId: invoice.invoiceId, message: `Medicine bill paid for ${patientName}` }, 'pharmacy-room');
  }
  if (hasCategory(invoice, 'Registration')) {
    booking = await registrationPaid(invoice);
  }
  emitEvent('queue-update', { visitId, message: `Bill ${invoice.invoiceId} paid for ${patientName}` });
  return booking;
};

/** Before a bill is paid another way or cancelled, so the patient does not pay for it a second time on the phone. */
const stopChapaLink = async (invoiceId: string) => {
  if (await closeChapaLink(invoiceId) === 'PAID') throw new HttpError(409, 'The patient has just paid with Chapa. Open the bill again in a minute.');
};

const takePayment = async (req: AuthRequest, invoice: any, amount: number, paymentMethod: string) => {
  if (['PAID', 'CANCELLED'].includes(invoice.paymentStatus)) throw new HttpError(409, `This bill is already ${invoice.paymentStatus.toLowerCase()}.`);
  const balance = Number((invoice.patientAmount - (invoice.paidAmount || 0)).toFixed(2));
  if (!Number.isFinite(amount) || amount <= 0) throw new HttpError(400, 'Enter the amount received.');
  if (amount > balance) throw new HttpError(400, `The amount is more than the ${balance} ETB still owed.`);

  await stopChapaLink(invoice.invoiceId);
  const paidAmount = Number(((invoice.paidAmount || 0) + amount).toFixed(2));
  const isPaid = paidAmount >= invoice.patientAmount;
  // Saved only if nobody else took a payment or changed the bill meanwhile, or money would be lost.
  const updated = await repos.invoices.updateOne({ invoiceId: invoice.invoiceId, paidAmount: invoice.paidAmount || 0, patientAmount: invoice.patientAmount, paymentStatus: invoice.paymentStatus }, {
    paidAmount, paymentMethod: paymentMethod || 'Cash', cashierName: req.user!.name, paidAt: new Date(),
    paymentStatus: isPaid ? 'PAID' : 'PARTIAL', ...(isPaid ? { receiptId: invoice.invoiceId.replace('INV-', 'REC-') } : {})
  });
  if (!updated) throw new HttpError(409, 'This bill has just changed. Open it again.');
  if (isPaid) await releasePaidServices(updated);
  await recordAudit(req, 'PROCESS_PAYMENT', `Received ${amount} ETB via ${paymentMethod || 'Cash'} for ${invoice.invoiceId}`, invoice.patientId);
  return updated;
};

export const processPayment = handler(async (req, res) => {
  const { id } = req.params;
  const amount = Number(req.body.paidAmount);
  let invoice = await repos.invoices.findOne({ any: [{ invoiceId: id }, { _id: id }] });

  // The appointments desk may send the patient number when no registration bill exists yet.
  if (!invoice) {
    const patientId = id.replace('INV-', '');
    const patient = await repos.patients.findOne({ patientId });
    if (!patient) throw new HttpError(404, 'Bill not found');
    invoice = (await repos.invoices.find({ patientId, paymentStatus: oneOf(['UNPAID', 'PARTIAL']) })).find(i => hasCategory(i, 'Registration'))
      || await createNumbered(repos.invoices, 'invoiceId', 'INV', 982, {
        patientId, patientName: patient.fullName, subtotal: 100, insuranceCoveragePercent: 0, insuranceAmount: 0, patientAmount: 100, paidAmount: 0, paymentStatus: 'UNPAID',
        items: [{ description: 'Registration and card fee', category: 'Registration', quantity: 1, unitPrice: 100, totalPrice: 100 }], createdAt: new Date()
      });
  }
  return res.json(await takePayment(req, invoice, amount, req.body.paymentMethod));
});

const payOrder = (repo: any, category: string, label: string) => handler(async (req, res) => {
  const order = await findBy(repo, 'orderId', req.params.id, label);
  const open = { paymentStatus: oneOf(['UNPAID', 'PARTIAL']) };
  const invoice = await repos.invoices.findOne({ orderId: order.orderId, ...open })
    || (await repos.invoices.find({ visitId: order.visitId, ...open })).find(i => !i.orderId && hasCategory(i, category));
  if (!invoice) throw new HttpError(404, 'No open bill was found for this order.');
  await takePayment(req, invoice, invoice.patientAmount - (invoice.paidAmount || 0), req.body.paymentMethod);
  return res.json(await repo.findOne({ orderId: order.orderId }));
});
export const payLabOrder = payOrder(repos.labOrders, 'Laboratory', 'Lab order');
export const payRadiologyOrder = payOrder(repos.radiologyOrders, 'Radiology', 'Radiology order');
