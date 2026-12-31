import { between, oneOf, repos } from '../config/repo';
import { isDate, localDate } from '../config/hospitalTime';
import { AuthRequest } from '../middleware/auth';
import { chapaStatus, closeChapaLink } from '../services/chapa';
import { SEXES } from '../services/patientDetails';
import { AWAITING_PAYMENT, cameToBooking, isSlot, joinTriage, markNoShow, NO_SHOW, REGISTRATION_FEE, registrationPaid, slotTime } from '../services/registration';
import { emitEvent } from '../sockets/socketHandler';
import { newAppointment, newInvoice, newPatient, newVisit, recordAudit } from './apiControllers';
import { openPayment } from './chapaControllers';
import { findBy, handler, HttpError } from './clinicalControllers';

const MINUTE = 60000;
/** An online booking that is not paid by then is given up. */
export const MINUTES_TO_PAY = 60;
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
export const getPublicBooking = handler(async (_req, res) => res.json({ open: chapaStatus().booking, test: chapaStatus().test, fee: REGISTRATION_FEE, minutesToPay: MINUTES_TO_PAY }));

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

export const createPublicAppointment = handler(async (req, res) => {
  const { booking: open, trial, test } = chapaStatus();
  if (!open) throw new HttpError(503, CLOSED);
  const { patientName, patientPhone, patientEmail, gender, age } = req.body;
  if (!patientName || !patientPhone) throw new HttpError(400, 'Patient full name and phone number are required.');
  if (!SEXES.includes(gender)) throw new HttpError(400, 'Choose the patient’s sex.');
  const date = req.body.date || localDate(), timeSlot = req.body.timeSlot || '09:00 AM';
  // These two are repeated in the text message, so nothing else may be written in them.
  if (!isDate(date) || date < localDate() || !isSlot(timeSlot)) throw new HttpError(400, 'Choose a day and a time.');

  const years = Number(age) || 30;
  const patientId = req.body.patientId
    || (await repos.patients.findOne({ phone: patientPhone }))?.patientId
    || (await newPatient({
      fullName: patientName, phone: patientPhone, email: patientEmail || '', gender,
      age: years, dob: `${new Date().getFullYear() - years}-01-01`, emergencyContactName: 'Self', emergencyContactPhone: patientPhone,
      bloodGroup: 'Unknown', allergies: [], chronicConditions: []
    })).patientId;

  const department = req.body.department || 'General Medicine';
  const appointment = await newAppointment({
    patientId, patientName, doctorId: req.body.doctorId || 'doc-1', doctorName: req.body.doctorName || 'Attending Physician',
    department, date, timeSlot, reason: `${trial ? 'TEST PAYMENT. ' : ''}${req.body.reason || 'Online Consultation Booking'}`, status: AWAITING_PAYMENT
  });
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
