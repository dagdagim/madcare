import { and, eq, inArray } from 'drizzle-orm';
import { atLeast, between, oneOf, repos } from '../config/repo';
import { isDate, localDate } from '../config/hospitalTime';
import { isLive } from '../config/live';
import { db } from '../db/client';
import { appointments, invoices, smsMessages, visits } from '../db/schema';
import { AuthRequest } from '../middleware/auth';
import { BOOKING_PAID, textBookingPaid } from '../services/bookingText';
import { cardOf, CARD_MONTHS } from '../services/card';
import { chapaStatus, closeChapaLink } from '../services/chapa';
import { askForCode, confirmCode, confirmedPatient, findPatients, mayAsk, patientsByPhone, sameName } from '../services/returningPatient';
import { smsStatus } from '../services/sms';
import { SEXES } from '../services/patientDetails';
import { AWAITING_PAYMENT, cameToBooking, confirmOnline, isSlot, joinTriage, markNoShow, NO_SHOW, NOT_SEEN, REGISTRATION_FEE, registrationPaid, slotTime } from '../services/registration';
import { emitEvent } from '../sockets/socketHandler';
import { newAppointment, newInvoice, newPatient, newVisit, recordAudit } from './apiControllers';
import { openPayment } from './chapaControllers';
import { findBy, handler, HttpError } from './clinicalControllers';

const MINUTE = 60000;
/** An online booking that is not paid by then is given up. */
export const MINUTES_TO_PAY = 60;
/** Someone with a valid card books without paying, so they cannot fill the whole calendar. */
const MOST_WITHOUT_FEE = 3;
const money = (n: number) => Number(n.toFixed(2));
const CLOSED = 'Online booking is closed right now, because Chapa cannot take the fee. Call the hospital or come to reception.';
const takesMoney = ['super_admin', 'admin', 'receptionist', 'cashier', 'accountant'];

const feeBill = (department: string) => ({
  subtotal: REGISTRATION_FEE, insuranceCoveragePercent: 0, insuranceAmount: 0, patientAmount: REGISTRATION_FEE, paidAmount: 0, paymentStatus: 'UNPAID',
  items: [{ description: `Registration and card fee (${department})`, quantity: 1, unitPrice: REGISTRATION_FEE, totalPrice: REGISTRATION_FEE, category: 'Registration' }]
});

/** At the desk. The visit waits for the registration fee, and the fee is billed to that visit. */
const bookWithFee = async (patient: { patientId: string; patientName: string }, details: any) => {
  const visit = await newVisit('A', { ...patient, visitType: 'Appointment', department: details.department, reasonForVisit: details.reason, status: 'WAITING_REGISTRATION_PAYMENT' });
  const appointment = await newAppointment({ ...patient, ...details, visitId: visit.visitId });
  // A new patient may already owe the card fee from registration. It is the same fee, so it is not asked twice.
  const owed = (await repos.invoices.find({ patientId: patient.patientId, paymentStatus: oneOf(['UNPAID', 'PARTIAL']) }))
    .find(i => (!i.visitId || i.visitId.startsWith('REG-')) && !i.orderId && i.items.some((x: any) => x.category === 'Registration'));
  const invoice = owed ? await repos.invoices.updateOne({ invoiceId: owed.invoiceId }, { visitId: visit.visitId }) : await newInvoice({ ...feeBill(details.department), visitId: visit.visitId, ...patient });
  return { visit, appointment, invoice };
};

/** At the desk the booking stands even when Chapa does not answer: the patient can pay in cash there. */
const askAtDesk = async (req: AuthRequest, invoice: any) => {
  if (!chapaStatus().ready) return { payment: null };
  try {
    return { payment: await openPayment(req, invoice, money(invoice.patientAmount - invoice.paidAmount), req.user!.name) };
  } catch (err: any) {
    console.error('[Bookings] No payment link:', err.message);
    return { payment: await repos.chapaPayments.findOne({ invoiceId: invoice.invoiceId, status: 'PENDING' }), problem: err instanceof HttpError ? err.message : 'The payment link could not be made.' };
  }
};

export const createAppointment = handler(async (req, res) => {
  const { askFee, visitId, ...details } = req.body;
  if (askFee && !takesMoney.includes(req.user!.role)) throw new HttpError(403, 'Only the front desk can ask for the registration fee.');
  if (askFee && (!isDate(details.date) || !isSlot(details.timeSlot))) throw new HttpError(400, 'Choose a day and a time.');
  const { patientId } = details;
  const patient = askFee && await findBy(repos.patients, 'patientId', patientId, 'Patient');
  const booked = askFee ? await bookWithFee({ patientId, patientName: patient.fullName }, { ...details, department: details.department || 'General Medicine', reason: details.reason || 'Appointment' }) : { appointment: await newAppointment(details), invoice: null };
  const { appointment, invoice } = booked;
  await recordAudit(req, 'CREATE_APPOINTMENT', `Scheduled appointment ${appointment.appointmentId} on ${appointment.date}`, patientId);
  const fee = askFee ? { invoice, test: chapaStatus().test, ...await askAtDesk(req, invoice) } : {};
  emitEvent('appointment-booked', { appointment, message: `New appointment: ${appointment.patientName} (${appointment.department}) on ${appointment.date}` });
  emitEvent('queue-update', { type: 'appointment', data: appointment });
  return res.status(201).json({ ...appointment, ...fee });
});

/** Can patients book online now? Only when Chapa can take the fee. */
export const getPublicBooking = handler(async (_req, res) => res.json({ open: chapaStatus().booking, test: chapaStatus().test, fee: REGISTRATION_FEE, minutesToPay: MINUTES_TO_PAY, codes: smsStatus().ready, cardMonths: CARD_MONTHS }));

/** Gives up a booking that was not paid. Does nothing while Chapa does not say whether it was. */
const giveUp = async (appointment: any, bill: any) => {
  if (bill?.paymentStatus === 'PAID') return void await registrationPaid(bill); // Paid, but the server stopped before it was confirmed.
  if (bill) {
    if (['PAID', 'UNKNOWN'].includes(await closeChapaLink(bill.invoiceId))) return;
    if (!await repos.invoices.updateOne({ invoiceId: bill.invoiceId, paymentStatus: 'UNPAID' }, { paymentStatus: 'CANCELLED' })) return;
  }
  await repos.appointments.updateOne({ appointmentId: appointment.appointmentId, status: AWAITING_PAYMENT }, { status: 'Cancelled' });
};

export const dropUnpaidBookings = async (olderThan = new Date(Date.now() - MINUTES_TO_PAY * MINUTE)) => {
  for (const a of await repos.appointments.find({ status: AWAITING_PAYMENT, createdAt: between(new Date(0), olderThan) })) await giveUp(a, await repos.invoices.findOne({ orderId: a.appointmentId }));
};

let dropping = false;
export const startDroppingUnpaid = () => setInterval(async () => {
  if (dropping) return;
  dropping = true;
  try {
    await dropUnpaidBookings();
  } catch (err: any) {
    console.error('[Bookings]', err.message);
  } finally {
    dropping = false;
  }
}, MINUTE).unref();

/** "I have been here before": sends a code to the phone in the file. The answer is the same when there is no file. */
export const sendReturningCode = handler(async (req, res) => {
  const { ready, test } = smsStatus();
  if (!ready) throw new HttpError(409, 'A code cannot be sent right now. Go on without it, and reception will find your file.');
  if (!mayAsk(req.ip || '')) throw new HttpError(429, 'Too many codes were asked for. Try again in 15 minutes, or go on without a code.');
  const { ticket, code } = await askForCode(req.body.who);
  // On a practice system no SMS leaves, so the page shows the code itself.
  return res.json({ ticket, ...(test && !isLive() ? { practiceCode: code || 'none, because no single patient fits' } : {}) });
});

export const confirmReturning = handler(async (req, res) => {
  const files = await confirmCode(req.body.ticket, req.body.code);
  if (!files) throw new HttpError(400, 'This code is not right, or it has run out.');
  return res.json({ patients: await Promise.all(files.map(async p => ({ patientId: p.patientId, fullName: p.fullName, phone: p.phone, cardUntil: (await cardOf(p.patientId))?.until }))) });
});

/**
 * The file for a booking without a code. The same name, phone and sex mean the same person. Anyone else who may be
 * an older patient gets a file of their own, and reception sees both, so nobody is ever put into a stranger's history.
 */
const fileFor = async (body: any) => {
  const { patientName, patientPhone, patientEmail, gender, age, who } = body;
  const known = await patientsByPhone(patientPhone);
  const same = known.find(p => sameName(p.fullName, patientName) && p.gender === gender);
  const years = Number(age) || 30;
  const patient = same || await newPatient({
    fullName: patientName, phone: patientPhone, email: patientEmail || '', gender,
    age: years, dob: `${new Date().getFullYear() - years}-01-01`, emergencyContactName: 'Self', emergencyContactPhone: patientPhone,
    bloodGroup: 'Unknown', allergies: [], chronicConditions: []
  });
  // Someone who says they are new may share a phone with their family. Another sex is another person.
  const older = [...(who ? await findPatients(who) : []), ...known.filter(p => who || p.gender === gender)].filter(p => p.patientId !== patient.patientId);
  const possible = same ? undefined : older.find(p => sameName(p.fullName, patientName)) || older[0];
  return { patient, returning: undefined, possiblePatientId: possible?.patientId };
};

/** Reception has the patient in front of them and says whether the older file is theirs. If so, the booking moves there. */
export const decidePatient = handler(async (req, res) => {
  const appointment = await findBy(repos.appointments, 'appointmentId', req.params.id, 'Appointment');
  const { appointmentId, patientId: madeOnline, possiblePatientId, visitId } = appointment;
  if (!possiblePatientId) throw new HttpError(409, 'This was already decided.');
  if (req.body.same !== true) {
    const saved = await repos.appointments.updateOne({ appointmentId, possiblePatientId }, { possiblePatientId: null });
    await recordAudit(req, 'DIFFERENT_PATIENT', `${appointmentId}: ${madeOnline} is not ${possiblePatientId}`, madeOnline);
    return res.json(saved);
  }
  const older = await findBy(repos.patients, 'patientId', possiblePatientId, 'Patient');
  const owner = { patientId: older.patientId, patientName: older.fullName };
  await db().transaction(async tx => {
    const [moved] = await tx.update(appointments).set({ ...owner, possiblePatientId: null }).where(and(eq(appointments.appointmentId, appointmentId), eq(appointments.possiblePatientId, older.patientId))).returning();
    if (!moved) throw new HttpError(409, 'This was already decided.');
    if (visitId) {
      const [visit] = await tx.update(visits).set(owner).where(and(eq(visits.visitId, visitId), inArray(visits.status, [...NOT_SEEN, 'NO_SHOW']))).returning();
      if (!visit) throw new HttpError(409, 'A nurse has already seen this patient under the new file, so it can no longer be moved here.');
      await tx.update(invoices).set(owner).where(eq(invoices.visitId, visitId));
    }
    await tx.update(smsMessages).set({ patientId: older.patientId }).where(eq(smsMessages.appointmentId, appointmentId));
  });
  // The file from the booking page is empty now and leaves the lists. It is kept, so its number never goes to someone else.
  if (!await repos.visits.count({ patientId: madeOnline }) && !await repos.appointments.count({ patientId: madeOnline }) && !await repos.invoices.count({ patientId: madeOnline }))
    await repos.patients.updateOne({ patientId: madeOnline }, { mergedInto: older.patientId });
  await recordAudit(req, 'SAME_PATIENT', `${appointmentId} moved from ${madeOnline} to ${older.patientId}`, older.patientId);
  emitEvent('queue-update', { visitId, message: `${older.fullName}: the booking is now in the older file` });
  return res.json(await repos.appointments.findOne({ appointmentId }));
});

export const createPublicAppointment = handler(async (req, res) => {
  const { booking: open, trial, test } = chapaStatus();
  if (!open) throw new HttpError(503, CLOSED);
  const verified = req.body.ticket ? await confirmedPatient(req.body.ticket, req.body.patientId) : null;
  if (req.body.ticket && !verified) throw new HttpError(410, 'Your code has run out. Ask for a new one.');
  if (!verified && (!req.body.patientName || !req.body.patientPhone)) throw new HttpError(400, 'Patient full name and phone number are required.');
  if (!verified && !SEXES.includes(req.body.gender)) throw new HttpError(400, 'Choose the patient’s sex.');
  const date = req.body.date || localDate(), timeSlot = req.body.timeSlot || '09:00 AM';
  // These two are repeated in the text message, so nothing else may be written in them.
  if (!isDate(date) || date < localDate() || !isSlot(timeSlot)) throw new HttpError(400, 'Choose a day and a time.');

  const { patient, returning, possiblePatientId } = verified ? { patient: verified, returning: true, possiblePatientId: undefined } : await fileFor(req.body);
  const { patientId, fullName: patientName } = patient;
  const department = req.body.department || 'General Medicine';
  // The card must still be valid on the day of the visit. Only someone who proved who they are is told so.
  const card = returning ? await cardOf(patientId) : null;
  const cardUntil = card && date <= card.until ? card.until : undefined;
  if (returning) {
    const coming = await repos.appointments.find({ patientId, status: 'Scheduled', date: atLeast(localDate()) });
    if (coming.some(a => a.date === date && a.timeSlot === timeSlot)) throw new HttpError(409, 'You already have an appointment at this time.');
    if (cardUntil && coming.length >= MOST_WITHOUT_FEE) throw new HttpError(409, `You already have ${coming.length} appointments. Call the hospital to change one.`);
  }

  const appointment = await newAppointment({
    patientId, patientName, doctorId: req.body.doctorId || 'doc-1', doctorName: req.body.doctorName || 'Attending Physician', returning, cardUntil, possiblePatientId,
    department, date, timeSlot, reason: `${trial && !cardUntil ? 'TEST PAYMENT. ' : ''}${req.body.reason || 'Online Consultation Booking'}`, status: AWAITING_PAYMENT
  });
  if (cardUntil) {
    const booked = await confirmOnline(appointment.appointmentId);
    await recordAudit(req, 'ONLINE_BOOKING', `${appointment.appointmentId} on ${date} without a fee, card valid until ${cardUntil}`, patientId);
    await textBookingPaid(booked, 0).catch(err => console.error('[Bookings] No text:', err.message));
    const texted = !!await repos.smsMessages.findOne({ appointmentId: appointment.appointmentId, purpose: BOOKING_PAID, status: 'SENT' });
    return res.status(201).json({ status: 'BOOKED', appointmentId: appointment.appointmentId, date, timeSlot, texted, cardUntil });
  }
  const invoice = await newInvoice({ ...feeBill(department), orderId: appointment.appointmentId, patientId, patientName });
  let payment: any;
  try {
    payment = await openPayment(req, invoice, REGISTRATION_FEE, 'Online booking', true);
  } catch (err: any) {
    console.error('[Bookings] No payment link:', err.message);
    await giveUp(appointment, invoice);
    throw new HttpError(503, CLOSED);
  }
  // Not booked yet, so no appointment number. It comes with the payment.
  return res.status(201).json({ txRef: payment.txRef, checkoutUrl: payment.checkoutUrl, amount: payment.amount, status: payment.status, test, minutesToPay: MINUTES_TO_PAY });
});

/** The patient is here, on the booked day or on another one. Someone who was marked as a no-show can still come, and does not pay again. */
export const checkInAppointment = handler(async (req, res) => {
  const appointment = await findBy(repos.appointments, 'appointmentId', req.params.id, 'Appointment');
  let visit = appointment.visitId && await repos.visits.findOne({ visitId: appointment.visitId });
  if (!visit) throw new HttpError(409, 'This booking has no visit yet. Start one from the patient’s file.');
  if (visit.status === 'WAITING_REGISTRATION_PAYMENT') throw new HttpError(409, 'The registration fee is not paid yet.');
  if (appointment.status === NO_SHOW && visit.status === 'NO_SHOW') {
    if (await repos.invoices.count({ visitId: visit.visitId, paymentStatus: oneOf(['UNPAID', 'PARTIAL']) })) throw new HttpError(409, 'The registration fee is not paid yet.');
    visit = await repos.visits.updateOne({ visitId: visit.visitId, status: 'NO_SHOW' }, { status: 'REGISTERED', calledTo: null, calledAt: null, skippedAt: null }) || visit;
    await repos.appointments.updateOne({ appointmentId: appointment.appointmentId, status: NO_SHOW }, { status: 'Scheduled' });
  }
  const joined = visit.status === 'REGISTERED' ? await joinTriage(visit, appointment) : null;
  const arrived = joined || await cameToBooking(visit.visitId); // Today's patients are on the triage list already.
  if (arrived) emitEvent('queue-update', { visitId: visit.visitId, message: `${visit.patientName} is here` });
  if (arrived) await recordAudit(req, 'CHECK_IN', `${appointment.appointmentId} checked in, token ${visit.queueToken}`, visit.patientId);
  return res.json(joined || await repos.visits.findOne({ visitId: visit.visitId }));
});

/** The desk takes someone off the list who did not come at the booked time. */
export const missedAppointment = handler(async (req, res) => {
  const appointment = await findBy(repos.appointments, 'appointmentId', req.params.id, 'Appointment');
  if (appointment.status !== 'Scheduled') throw new HttpError(409, 'This booking is not on the list any more.');
  if (slotTime(appointment).getTime() > Date.now()) throw new HttpError(409, 'The appointment time has not come yet.');
  const marked = await markNoShow(appointment);
  if (!marked) throw new HttpError(409, `${appointment.patientName} is here and was already seen.`);
  await recordAudit(req, 'NO_SHOW', `${marked.appointmentId} on ${marked.date} ${marked.timeSlot}: the patient did not come`, marked.patientId);
  return res.json(marked);
});
