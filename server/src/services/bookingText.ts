import { atLeast, repos } from '../config/repo';
import { DAY } from '../config/hospitalTime';
import { mobileNumber, sendSms, smsStatus } from './sms';

export const BOOKING_PAID = 'BOOKING_PAID';
const TRIAL_PER_PHONE = 3, TRIAL_PER_DAY = 20;

/** English letters only and no link: with SMSHub's signature this stays one SMS. One Amharic letter would make it two or three. */
export const bookingPaidText = (a: { appointmentId: string; patientId: string; date: string; timeSlot: string }, amount: number, trial = false) =>
  `MediCare${trial ? ' TEST' : ''}: ${amount} ETB paid. Appointment ${a.appointmentId}, ${a.date} ${a.timeSlot}. Patient ID ${a.patientId}. Show this at reception.`;

/** Goes to the number in the patient's file. The payment counts whether or not the text arrives. */
export const textBookingPaid = async (appointment: any, amount: number, trial = false) => {
  if (!smsStatus().ready) return;
  const patient = await repos.patients.findOne({ patientId: appointment.patientId });
  // A trial payment costs nothing, so anyone could use it to send texts and spend the hospital's credit.
  if (trial) {
    const day = { purpose: BOOKING_PAID, createdAt: atLeast(new Date(Date.now() - DAY)) };
    if (await repos.smsMessages.count({ ...day, to: mobileNumber(patient?.phone || '') || '' }) >= TRIAL_PER_PHONE || await repos.smsMessages.count(day) >= TRIAL_PER_DAY) return;
  }
  await sendSms({ to: patient?.phone || '', text: bookingPaidText(appointment, amount, trial), purpose: BOOKING_PAID, patientId: appointment.patientId, appointmentId: appointment.appointmentId });
};
