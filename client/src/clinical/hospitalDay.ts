// Ward times follow the hospital's clock (Ethiopia, UTC+3), whatever the computer is set to.
const ZONE = 'Africa/Addis_Ababa';
const HOUR = 3600000;

export const hospitalDate = (when: Date | string = new Date()) => new Date(when).toLocaleDateString('en-CA', { timeZone: ZONE });
export const dayStart = (date: string) => new Date(`${date}T00:00:00+03:00`);
export const shiftDay = (date: string, by: number) => hospitalDate(new Date(dayStart(date).getTime() + (by * 24 + 12) * HOUR));
export const clock = (when: Date | string) => new Date(when).toLocaleTimeString('en-GB', { timeZone: ZONE, hour: '2-digit', minute: '2-digit' });
export const dayName = (date: string) => {
  const today = hospitalDate();
  if (date === today) return 'Today';
  if (date === shiftDay(today, -1)) return 'Yesterday';
  if (date === shiftDay(today, 1)) return 'Tomorrow';
  return dayStart(date).toLocaleDateString('en-GB', { timeZone: ZONE, weekday: 'long', day: 'numeric', month: 'long' });
};
/** "30 Dec 2026". Takes a moment, or a plain date such as an appointment day. */
export const niceDate = (when: Date | string | number) =>
  (typeof when === 'string' && when.length === 10 ? dayStart(when) : new Date(when)).toLocaleDateString('en-GB', { timeZone: ZONE, day: 'numeric', month: 'short', year: 'numeric' });
/** The year is shown only when it is not this year. */
export const dateAndTime = (when: Date | string) => {
  const year = hospitalDate(when).slice(0, 4) === hospitalDate().slice(0, 4) ? undefined : 'numeric' as const;
  return new Date(when).toLocaleString('en-GB', { timeZone: ZONE, day: 'numeric', month: 'short', year, hour: '2-digit', minute: '2-digit' });
};
export const thisMonth = () => new Date().toLocaleDateString('en-US', { timeZone: ZONE, month: 'long', year: 'numeric' });
