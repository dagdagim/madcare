import { Appointment, Invoice } from '../types';
import { dayStart } from './hospitalDay';

/** The moment of an appointment, by the hospital's clock. */
export const appointmentTime = (a: Appointment): number => {
  const m = a.timeSlot.match(/(\d+):(\d+)\s*(AM|PM)?/i);
  return dayStart(a.date).getTime() + (m ? (Number(m[1]) % 12 + (/pm/i.test(m[3] || '') ? 12 : 0)) * 60 + Number(m[2]) : 0) * 60000;
};

/** The open registration bill of a booking. Older bookings are not linked to a visit, so their bill is found by patient. */
export const feeOwed = (a: Appointment, invoices: Invoice[]) => invoices.find(i =>
  ['UNPAID', 'PARTIAL'].includes(i.paymentStatus) && i.items.some(x => x.category === 'Registration') && (a.visitId ? i.visitId === a.visitId : i.patientId === a.patientId));
