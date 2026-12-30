"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.addDays = exports.localHour = exports.localDate = exports.at = exports.isDate = exports.DAY = void 0;
/** Ward rounds, reminders and reports follow hospital time, whatever time zone the server runs in. */
const OFFSET_MINUTES = Number(process.env.HOSPITAL_UTC_OFFSET_MINUTES ?? 180); // Addis Ababa, no daylight saving
exports.DAY = 86400000;
const isDate = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));
exports.isDate = isDate;
/** "2026-12-29" and "08:00" in hospital time, as an exact moment. */
const at = (date, time = '00:00') => new Date(Date.parse(`${date}T${time}:00Z`) - OFFSET_MINUTES * 60000);
exports.at = at;
const localDate = (when = new Date()) => new Date(new Date(when).getTime() + OFFSET_MINUTES * 60000).toISOString().slice(0, 10);
exports.localDate = localDate;
const localHour = (when = new Date()) => new Date(when.getTime() + OFFSET_MINUTES * 60000).getUTCHours();
exports.localHour = localHour;
const addDays = (date, days) => new Date(Date.parse(date) + days * exports.DAY).toISOString().slice(0, 10);
exports.addDays = addDays;
