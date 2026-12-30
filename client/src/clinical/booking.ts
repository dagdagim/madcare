import { Appointment, Invoice } from '../types';

/** The open registration bill of a booking. Older bookings are not linked to a visit, so their bill is found by patient. */
export const feeOwed = (a: Appointment, invoices: Invoice[]) => invoices.find(i =>
  ['UNPAID', 'PARTIAL'].includes(i.paymentStatus) && i.items.some(x => x.category === 'Registration') && (a.visitId ? i.visitId === a.visitId : i.patientId === a.patientId));
