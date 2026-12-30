import { createNumbered, oneOf, repos } from '../config/repo';
import { at, localDate } from '../config/hospitalTime';
import { emitEvent } from '../sockets/socketHandler';

export const REGISTRATION_FEE = 100;
/** An online booking whose fee is not paid yet. Nobody sees it as booked, and it has no visit. */
export const AWAITING_PAYMENT = 'Awaiting payment';
export const isSlot = (value: unknown): value is string => typeof value === 'string' && /^(0?[1-9]|1[0-2]):[0-5]\d (AM|PM)$/.test(value);

const slotTime = (a: { date: string; timeSlot: string }) => {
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

/** On the day itself a booked patient waits from the appointment time on, even when they paid at home in the morning. */
const joinForAppointment = (visit: any, appointment: any) => joinTriage(visit, appointment, new Date(Math.max(Date.now(), slotTime(appointment).getTime())));

const settle = async (visit: any, appointment: any) => {
  if (appointment.date <= localDate()) await joinForAppointment(visit, appointment);
  else await repos.visits.updateOne({ visitId: visit.visitId, status: 'WAITING_REGISTRATION_PAYMENT' }, { status: 'REGISTERED' });
};

/** After the registration fee: today's patients join the triage list, later ones are kept until their day. Returns the booking that was paid. */
export const registrationPaid = async (invoice: { invoiceId: string; orderId?: string; visitId?: string; patientId: string; patientName: string }) => {
  const today = localDate();
  // An online booking becomes real only now.
  const confirmed = invoice.orderId ? await repos.appointments.updateOne({ appointmentId: invoice.orderId, status: AWAITING_PAYMENT }, { status: 'Scheduled' }) : null;
  if (confirmed) {
    const visit = await createNumbered(repos.visits, 'visitId', 'VIS', 8915, (visitId: string) => ({
      patientId: confirmed.patientId, patientName: confirmed.patientName, visitType: 'Appointment', department: confirmed.department, reasonForVisit: confirmed.reason,
      queueToken: `A-${visitId.slice(-3)}`, status: 'WAITING_REGISTRATION_PAYMENT', registrationDate: new Date()
    }));
    await repos.appointments.updateOne({ appointmentId: confirmed.appointmentId }, { visitId: visit.visitId });
    await repos.invoices.updateOne({ invoiceId: invoice.invoiceId }, { visitId: visit.visitId });
    await settle(visit, confirmed);
    emitEvent('appointment-booked', { appointment: confirmed, message: `New online appointment: ${confirmed.patientName} (${confirmed.department}) on ${confirmed.date}, fee paid` });
    return confirmed;
  }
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
  for (const visit of await repos.visits.find({ patientId, status: 'WAITING_REGISTRATION_PAYMENT' })) if (!linked.has(visit.visitId)) await joinTriage(visit);
  for (const a of booked) if (!a.visitId && a.status === 'Scheduled' && a.date <= today) await repos.appointments.updateOne({ appointmentId: a.appointmentId }, { status: 'Checked-In' });
  return null;
};

export const admitTodaysBookings = async () => {
  const today = localDate();
  for (const visit of await repos.visits.find({ status: 'REGISTERED' })) {
    const appointment = await repos.appointments.findOne({ visitId: visit.visitId });
    if (appointment && appointment.date <= today) await joinForAppointment(visit, appointment);
  }
};

let running = false;
const check = async () => {
  if (running) return;
  running = true;
  try {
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
