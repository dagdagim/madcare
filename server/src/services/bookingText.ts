import { atLeast, repos } from '../config/repo';
import { DAY } from '../config/hospitalTime';
import { mobileNumber, sendSms, smsStatus } from './sms';

export const BOOKING_PAID = 'BOOKING_PAID';
const TRIAL_PER_PHONE = 3, TRIAL_PER_DAY = 20;

/** While an older file may be theirs, the patient ID can still change, so it is left out. English letters only and no link: with SMSHub's signature this stays one SMS. One Amharic letter would make it two or three. */
export const bookingPaidText = (a: { appointmentId: string; patientId: string; date: string; timeSlot: string; possiblePatientId?: string }, amount: number, trial = false) =>
  `MediCare${trial ? ' TEST' : ''}: ${amount} ETB paid. Appointment ${a.appointmentId}, ${a.date} ${a.timeSlot}.${a.possiblePatientId ? '' : ` Patient ID ${a.patientId}.`} Show this at reception.`;

/** The card is still valid, so nothing was paid. */
export const bookingFreeText = (a: { appointmentId: string; patientId: string; date: string; timeSlot: string; cardUntil: string }) =>
  `MediCare: Appointment ${a.appointmentId}, ${a.date} ${a.timeSlot}. No fee, card valid until ${a.cardUntil}. Patient ID ${a.patientId}. Show this at reception.`;

/** Goes to the number in the patient's file. The payment counts whether or not the text arrives. */
export const textBookingPaid = async (appointment: any, amount: number, trial = false) => {
  if (!smsStatus().ready) return;
  const patient = await repos.patients.findOne({ patientId: appointment.patientId });
  const free = !!appointment.cardUntil;
  // A trial payment costs nothing and a valid card neither, so anyone could use it to send texts and spend the hospital's credit.
  if (trial || free) {
    const day = { purpose: BOOKING_PAID, createdAt: atLeast(new Date(Date.now() - DAY)) };
    if (await repos.smsMessages.count({ ...day, to: mobileNumber(patient?.phone || '') || '' }) >= TRIAL_PER_PHONE || await repos.smsMessages.count(day) >= TRIAL_PER_DAY) return;
  }
  await sendSms({ to: patient?.phone || '', text: free ? bookingFreeText(appointment) : bookingPaidText(appointment, amount, trial), purpose: BOOKING_PAID, patientId: appointment.patientId, appointmentId: appointment.appointmentId });
};
