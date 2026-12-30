import { addDays, at, DAY, localDate } from '../config/hospitalTime';

/** Usual round times, in hospital time. The doctor can change them for each medicine. */
export const DOSE_TIMES: Record<string, string[]> = {
  OD: ['08:00'], BID: ['08:00', '20:00'], TID: ['08:00', '14:00', '20:00'], QID: ['06:00', '12:00', '18:00', '22:00'],
  Q4H: ['02:00', '06:00', '10:00', '14:00', '18:00', '22:00'], Q6H: ['00:00', '06:00', '12:00', '18:00'], Q8H: ['06:00', '14:00', '22:00'],
  Q12H: ['08:00', '20:00'], NOCTE: ['21:00'], STAT: []
};
/** Shortest gap between two "when needed" doses. */
export const MIN_GAP_HOURS: Record<string, number> = { OD: 24, NOCTE: 24, BID: 12, Q12H: 12, TID: 8, Q8H: 8, QID: 6, Q6H: 6, Q4H: 4 };
export const LATE_AFTER = 60 * 60000;
export const EARLY_BY = 60 * 60000;

/** Every moment an order is due between two dates. "When needed" medicines have no schedule. */
export const dueTimes = (order: any, from: Date, to: Date): Date[] => {
  if (order.prn) return [];
  const start = new Date(order.startAt).getTime();
  const end = Math.min(order.endAt ? new Date(order.endAt).getTime() : Infinity, order.stoppedAt ? new Date(order.stoppedAt).getTime() : Infinity);
  const inside = (t: number) => t >= start && t < end && t >= from.getTime() && t < to.getTime();
  if (order.frequencyCode === 'STAT') return start >= from.getTime() && start < to.getTime() && end > start ? [new Date(start)] : [];
  const times: Date[] = [];
  for (let day = localDate(from); day <= localDate(to); day = addDays(day, 1)) {
    for (const time of order.times || []) {
      const t = at(day, time);
      if (inside(t.getTime())) times.push(t);
    }
  }
  return times.sort((a, b) => a.getTime() - b.getTime());
};

export const endOf = (startAt: Date, days: number) => (days > 0 ? new Date(startAt.getTime() + days * DAY) : undefined);
