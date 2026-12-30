import { repos } from '../config/repo';
import { sendSms, smsStatus } from './sms';

export const BOOKING_PAID = 'BOOKING_PAID';

/** English letters only and no link: with SMSHub's signature this stays one SMS. One Amharic letter would make it two or three. */
export const bookingPaidText = (a: { appointmentId: string; patientId: string; date: string; timeSlot: string }, amount: number) =>
  `MediCare: ${amount} ETB paid. Appointment ${a.appointmentId}, ${a.date} ${a.timeSlot}. Patient ID ${a.patientId}. Show this at reception.`;

/** Goes to the number in the patient's file. The payment counts whether or not the text arrives. */
export const textBookingPaid = async (appointment: any, amount: number) => {
  if (!smsStatus().ready) return;
  const patient = await repos.patients.findOne({ patientId: appointment.patientId });
  await sendSms({ to: patient?.phone || '', text: bookingPaidText(appointment, amount), purpose: BOOKING_PAID, patientId: appointment.patientId, appointmentId: appointment.appointmentId });
};
