import { localDate } from '../config/hospitalTime';
import { repos } from '../config/repo';
import { chapaStatus } from './chapa';

/** A paid card fee covers every visit for this many months. After that the patient pays it again. */
export const CARD_MONTHS = 2;

/** The same day some months later. 31 December becomes 28 February, because there is no 31st. */
export const addMonths = (date: string, months: number) => {
  const [year, month, day] = date.split('-').map(Number);
  const last = new Date(Date.UTC(year, month + months, 0)).getUTCDate();
  return new Date(Date.UTC(year, month - 1 + months, Math.min(day, last))).toISOString().slice(0, 10);
};

/** The newest card fee this patient paid and the last day it covers. Null when none was ever paid. */
export const cardOf = async (patientId: string): Promise<{ paidOn: string; until: string } | null> => {
  const bills = await repos.invoices.find({ patientId, paymentStatus: 'PAID' }, { by: 'paidAt' });
  // A trial payment is no money, so it counts only while the hospital is still trying the system out.
  const paid = bills.find(i => i.items.some((x: any) => x.category === 'Registration') && (i.paymentMethod !== 'Chapa test' || chapaStatus().trial));
  if (!paid) return null;
  const paidOn = localDate(paid.paidAt || paid.createdAt);
  return { paidOn, until: addMonths(paidOn, CARD_MONTHS) };
};
