/** Ward rounds, reminders and reports follow hospital time, whatever time zone the server runs in. */
const OFFSET_MINUTES = Number(process.env.HOSPITAL_UTC_OFFSET_MINUTES ?? 180); // Addis Ababa, no daylight saving

export const DAY = 86400000;
export const isDate = (value: unknown): value is string => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));

/** "2026-12-29" and "08:00" in hospital time, as an exact moment. */
export const at = (date: string, time = '00:00') => new Date(Date.parse(`${date}T${time}:00Z`) - OFFSET_MINUTES * 60000);
export const localDate = (when: Date | string | number = new Date()) => new Date(new Date(when).getTime() + OFFSET_MINUTES * 60000).toISOString().slice(0, 10);
export const localHour = (when: Date = new Date()) => new Date(when.getTime() + OFFSET_MINUTES * 60000).getUTCHours();
export const addDays = (date: string, days: number) => new Date(Date.parse(date) + days * DAY).toISOString().slice(0, 10);
