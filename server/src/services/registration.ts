import { before, createNumbered, oneOf, repos } from '../config/repo';
import { addDays, at, DAY, localDate } from '../config/hospitalTime';
import { emitEvent } from '../sockets/socketHandler';

export const REGISTRATION_FEE = 100;
/** An online booking whose fee is not paid yet. Nobody sees it as booked, and it has no visit. */
export const AWAITING_PAYMENT = 'Awaiting payment';
/** The patient did not come. The booking and its visit are kept, but they leave every list of people who wait. */
export const NO_SHOW = 'No-show';
export const CLOSED_VISIT = ['DISCHARGED', 'NO_SHOW'];
export const NOT_SEEN = ['WAITING_REGISTRATION_PAYMENT', 'REGISTERED', 'WAITING_TRIAGE'];
const DAYS_TO_COME = 2;

export const isSlot = (value: unknown): value is string => typeof value === 'string' && /^(0?[1-9]|1[0-2]):[0-5]\d (AM|PM)$/.test(value);

export const slotTime = (a: { date: string; timeSlot: string }) => {
  if (!isSlot(a.timeSlot)) return at(a.date);
  const [clock, half] = a.timeSlot.split(' ');
  const [hour, minute] = clock.split(':').map(Number);
  return at(a.date, `${String((hour % 12) + (half === 'PM' ? 12 : 0)).padStart(2, '0')}:${String(minute).padStart(2, '0')}`);
};

/**
 * Puts a booked visit on the triage list. Its place there follows `since`, not the day it was booked,
 * or a booking from last week would pass everyone who is already waiting.
 */
export const joinTriage = async (visit: any, appointment?: any, since = new Date()) => {
  const joined = await repos.visits.updateOne({ visitId: visit.visitId, status: oneOf(['WAITING_REGISTRATION_PAYMENT', 'REGISTERED']) }, { status: 'WAITING_TRIAGE', registrationDate: since });
  if (!joined) return null;
  if (appointment) await repos.appointments.updateOne({ appointmentId: appointment.appointmentId, status: 'Scheduled' }, { status: 'Checked-In' });
  emitEvent('triage-unlocked', { patientId: joined.patientId, patientName: joined.patientName, message: `${joined.patientName} has paid registration and can go to triage` });
  emitEvent('queue-update', { visit: joined, message: `${joined.patientName} is on the triage list` });
  return joined;
};

/**
 * On the day itself a booked patient waits from the appointment time on, even when they paid at home in the morning.
 * Nobody has seen them yet, so the booking stays "Scheduled" until the desk checks them in or a nurse takes them.
 */
const joinForAppointment = (visit: any, appointment: any) => joinTriage(visit, undefined, new Date(Math.max(Date.now(), slotTime(appointment).getTime())));

const settle = async (visit: any, appointment: any) => {
  if (appointment.date <= localDate()) await joinForAppointment(visit, appointment);
  else await repos.visits.updateOne({ visitId: visit.visitId, status: 'WAITING_REGISTRATION_PAYMENT' }, { status: 'REGISTERED' });
};

/** An online booking becomes real only here: when its fee is paid, or at once when the card is still valid. Null when it was confirmed or given up before. */
export const confirmOnline = async (appointmentId: string, invoiceId?: string) => {
  const confirmed = await repos.appointments.updateOne({ appointmentId, status: AWAITING_PAYMENT }, { status: 'Scheduled' });
  if (!confirmed) return null;
  const visit = await createNumbered(repos.visits, 'visitId', 'VIS', 8915, (visitId: string) => ({
    patientId: confirmed.patientId, patientName: confirmed.patientName, visitType: 'Appointment', department: confirmed.department, reasonForVisit: confirmed.reason,
    queueToken: `A-${visitId.slice(-3)}`, status: 'WAITING_REGISTRATION_PAYMENT', registrationDate: new Date()
  }));
  await repos.appointments.updateOne({ appointmentId }, { visitId: visit.visitId });
  if (invoiceId) await repos.invoices.updateOne({ invoiceId }, { visitId: visit.visitId });
  await settle(visit, confirmed);
  emitEvent('appointment-booked', { appointment: confirmed, message: `New online appointment: ${confirmed.patientName} (${confirmed.department}) on ${confirmed.date}, ${invoiceId ? 'fee paid' : 'card still valid'}` });
  return { ...confirmed, visitId: visit.visitId };
};

/** After the registration fee: today's patients join the triage list, later ones are kept until their day. Returns the booking that was paid. */
export const registrationPaid = async (invoice: { invoiceId: string; orderId?: string; visitId?: string; patientId: string; patientName: string }) => {
  const today = localDate();
  const confirmed = invoice.orderId ? await confirmOnline(invoice.orderId, invoice.invoiceId) : null;
  if (confirmed) return confirmed;
  const appointment = invoice.visitId ? await repos.appointments.findOne({ visitId: invoice.visitId }) : null;
  if (appointment) {
    const visit = await repos.visits.findOne({ visitId: invoice.visitId, status: 'WAITING_REGISTRATION_PAYMENT' });
    if (visit) await settle(visit, appointment);
    return appointment;
  }
  // Bills from before bookings were linked to their visit. A booking with its own bill is left alone.
  const { patientId } = invoice;
  const booked = await repos.appointments.find({ patientId });
  const linked = new Set(booked.map(a => a.visitId).filter(Boolean));
  let joined = false;
  for (const visit of await repos.visits.find({ patientId, status: 'WAITING_REGISTRATION_PAYMENT' })) if (!linked.has(visit.visitId)) joined = !!await joinTriage(visit) || joined;
  // Paying the card fee alone does not mean they were sent to triage.
  if (joined) for (const a of booked) if (!a.visitId && a.status === 'Scheduled' && a.date <= today) await repos.appointments.updateOne({ appointmentId: a.appointmentId }, { status: 'Checked-In' });
  return null;
};

export const admitTodaysBookings = async () => {
  const today = localDate();
  for (const visit of await repos.visits.find({ status: 'REGISTERED' })) {
    const appointment = await repos.appointments.findOne({ visitId: visit.visitId });
    if (appointment?.status === 'Scheduled' && appointment.date <= today) await joinForAppointment(visit, appointment);
  }
};

/** They are here: the desk checked them in, or a nurse took them. */
export const cameToBooking = (visitId: string) => repos.appointments.updateOne({ visitId, status: oneOf(['Scheduled', NO_SHOW]) }, { status: 'Checked-In' });

/** A booking without a visit of its own is checked in by starting one. Null when it is checked in already, has its own visit or belongs to someone else. */
export const claimBooking = (appointmentId: string, patientId: string) => repos.appointments.updateOne({ appointmentId, patientId, visitId: null, status: 'Scheduled' }, { status: 'Checked-In' });
export const giveBookingBack = (appointmentId: string) => repos.appointments.updateOne({ appointmentId, visitId: null, status: 'Checked-In' }, { status: 'Scheduled' });

/** Takes a booking off the lists. Returns null when the patient was already seen. The nurse may be faster, so the visit decides. */
export const markNoShow = async (appointment: any) => {
  if (appointment.visitId && !await repos.visits.updateOne({ visitId: appointment.visitId, status: oneOf(NOT_SEEN) }, { status: 'NO_SHOW' })) {
    await cameToBooking(appointment.visitId);
    return null;
  }
  const marked = await repos.appointments.updateOne({ appointmentId: appointment.appointmentId, status: 'Scheduled' }, { status: NO_SHOW });
  if (marked) emitEvent('queue-update', { visitId: marked.visitId, message: `${marked.patientName} did not come to the appointment on ${marked.date}` });
  return marked;
};

/** Two days after its time, a booking nobody came to leaves the list by itself. */
export const closeMissedBookings = async (now = Date.now()) => {
  for (const a of await repos.appointments.find({ status: 'Scheduled', date: before(addDays(localDate(new Date(now)), 1 - DAYS_TO_COME)) })) {
    if (slotTime(a).getTime() + DAYS_TO_COME * DAY > now) continue;
    // A follow-up has no visit of its own. The patient came if a visit was started on that day or later.
    const came = !a.visitId && (await repos.visits.find({ patientId: a.patientId })).some(v => !['NO_SHOW', 'REGISTERED', 'WAITING_REGISTRATION_PAYMENT'].includes(v.status) && localDate(v.registrationDate) >= a.date);
    if (came) await repos.appointments.updateOne({ appointmentId: a.appointmentId, status: 'Scheduled' }, { status: 'Checked-In' });
    else await markNoShow(a);
  }
};

let running = false;
const check = async () => {
  if (running) return;
  running = true;
  try {
    // First, so that someone who never came is not put on the triage list after a long sleep.
    await closeMissedBookings();
    await admitTodaysBookings();
  } catch (err: any) {
    console.error('[Bookings]', err.message);
  } finally {
    running = false;
  }
};
/** Also at the start: the server may have slept through midnight. */
export const startBookings = () => {
  void check();
  setInterval(check, 60000).unref();
};
