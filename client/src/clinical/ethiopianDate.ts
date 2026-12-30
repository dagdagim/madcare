// Ethiopian months have 30 days, and a 13th month, Pagume, has 5 or 6.
export const ETHIOPIAN_MONTHS = ['Meskerem', 'Tikimt', 'Hidar', 'Tahsas', 'Tir', 'Yekatit', 'Megabit', 'Miyazya', 'Ginbot', 'Sene', 'Hamle', 'Nehase', 'Pagume'];

const DAY = 86400000;
const EPOCH = 1724221 - 2440588; // 1 Meskerem of year 1, in days from 1 January 1970
const dayNumber = (year: number, month: number, day: number) => EPOCH + 365 * (year - 1) + Math.floor(year / 4) + 30 * (month - 1) + day - 1;
const iso = (n: number) => new Date(n * DAY).toISOString().slice(0, 10);

export interface Period { id: string; label: string; from: string; to: string }

export const ethiopianMonth = (year: number, month: number): Period => {
  const next = month === 13 ? dayNumber(year + 1, 1, 1) : dayNumber(year, month + 1, 1);
  return { id: `${year}-${month}`, label: `${ETHIOPIAN_MONTHS[month - 1]} ${year}`, from: iso(dayNumber(year, month, 1)), to: iso(next - 1) };
};

/** The month that holds a date, given as YYYY-MM-DD. */
export const ethiopianMonthOf = (date: string): Period => {
  const n = Math.floor(Date.parse(date) / DAY);
  let year = new Date(date).getUTCFullYear() - 7;
  while (dayNumber(year, 1, 1) > n) year--;
  return ethiopianMonth(year, Math.floor((n - dayNumber(year, 1, 1)) / 30) + 1);
};

/** This month and the ones before it, newest first. */
export const lastEthiopianMonths = (today: string, count = 14): Period[] => {
  const list = [ethiopianMonthOf(today)];
  while (list.length < count) list.push(ethiopianMonthOf(iso(Date.parse(list[list.length - 1].from) / DAY - 1)));
  return list;
};

export const lastGregorianMonths = (today: string, count = 14): Period[] => {
  const [y, m] = today.split('-').map(Number);
  return Array.from({ length: count }, (_, i) => {
    const first = new Date(Date.UTC(y, m - 1 - i, 1)), last = new Date(Date.UTC(y, m - i, 0));
    return { id: `g${first.toISOString().slice(0, 7)}`, label: first.toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }), from: first.toISOString().slice(0, 10), to: last.toISOString().slice(0, 10) };
  });
};
