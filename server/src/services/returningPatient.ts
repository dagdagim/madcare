import { randomInt, randomUUID } from 'crypto';
import { atLeast, contains, endsWithDigits, not, repos } from '../config/repo';
import { DAY } from '../config/hospitalTime';
import { mobileNumber, sendSms, smsStatus } from './sms';

/**
 * Someone who books at home says they were here before. A code goes to the phone in their file, and only the right code opens it.
 * Until then the page never says whether a file was found: that someone is a patient here is a health detail.
 */
const MINUTE = 60000;
const CODE_MINUTES = 10, BOOK_MINUTES = 30, WRONG_CODES = 5;
const PER_PHONE_A_DAY = 5, PER_DAY = 100, PER_PLACE = 20;
const BOOKING_CODE = 'BOOKING_CODE';

export const sameName = (a: string, b: string) => {
  const plain = (s: string) => s.normalize('NFC').toLowerCase().split(/\s+/).filter(Boolean).join(' ');
  return !!plain(a) && plain(a) === plain(b);
};

export const patientsByPhone = async (phone: string): Promise<any[]> => {
  const mobile = mobileNumber(phone);
  if (!mobile) return [];
  return (await repos.patients.find({ mergedInto: null, phone: endsWithDigits(mobile.slice(4)) })).filter(p => mobileNumber(p.phone) === mobile);
};

/** By patient number, phone or full name. */
export const findPatients = async (who: unknown): Promise<any[]> => {
  const text = typeof who === 'string' ? who.trim().slice(0, 100) : '';
  const number = text.match(/^MC[\s-]*(\d{4})[\s-]*(\d{1,6})$/i);
  if (number) {
    const file = await repos.patients.findOne({ patientId: `MC-${number[1]}-${number[2].padStart(6, '0')}` });
    const patient = file?.mergedInto ? await repos.patients.findOne({ patientId: file.mergedInto }) : file;
    return patient ? [patient] : [];
  }
  if (mobileNumber(text)) return patientsByPhone(text);
  const [first] = text.split(/\s+/);
  return first.length < 2 ? [] : (await repos.patients.find({ mergedInto: null, fullName: contains(first) })).filter(p => sameName(p.fullName, text));
};

// Kept in memory: there is one server, and after a restart a patient only asks for a new code.
interface Ticket { code: string; patientIds: string[]; wrong: number; confirmed: boolean; until: number }
const tickets = new Map<string, Ticket>();
const places = new Map<string, { count: number; until: number }>();
const lastText = new Map<string, number>();
const tidy = (now: number) => {
  for (const [key, t] of tickets) if (t.until <= now) tickets.delete(key);
  for (const [key, p] of places) if (p.until <= now) places.delete(key);
  for (const [key, at] of lastText) if (at <= now - MINUTE) lastText.delete(key);
};

/** False when one address asks too often. */
export const mayAsk = (ip: string, now = Date.now()) => {
  tidy(now);
  const place = places.get(ip) || { count: 0, until: now + 15 * MINUTE };
  places.set(ip, { ...place, count: place.count + 1 });
  return place.count < PER_PLACE;
};

/** English letters only, so it stays one SMS. */
const codeText = (code: string) => `MediCare: ${code} is your code to book online. It works for ${CODE_MINUTES} minutes. Give it to nobody.`;

const text = async (phone: string, code: string) => {
  const today = { purpose: BOOKING_CODE, status: not('FAILED'), createdAt: atLeast(new Date(Date.now() - DAY)) };
  if (await repos.smsMessages.count({ ...today, to: phone }) >= PER_PHONE_A_DAY || await repos.smsMessages.count(today) >= PER_DAY) return;
  // The log is read by people, so it does not keep a code that still works.
  await sendSms({ to: phone, text: codeText(code), purpose: BOOKING_CODE }, smsStatus().test ? undefined : codeText('******'));
};

/** Always gives a ticket, so nobody learns from the answer whether there is a file. `code` is only for a practice system. */
export const askForCode = async (who: unknown) => {
  const found = await findPatients(who);
  const phones = [...new Set(found.map(p => mobileNumber(p.phone)))];
  // Several people can have one name. Then the name alone does not say whose phone it is.
  const phone = phones.length === 1 ? phones[0] : null;
  const ticket = randomUUID(), code = String(randomInt(1000000)).padStart(6, '0'), now = Date.now();
  const send = !!phone && !(lastText.get(phone)! > now - MINUTE / 2);
  tickets.set(ticket, { code, patientIds: send ? found.map(p => p.patientId) : [], wrong: 0, confirmed: false, until: now + CODE_MINUTES * MINUTE });
  if (send) {
    lastText.set(phone!, now);
    // Not waited for: a slower answer would also say that there is a file.
    void text(phone!, code).catch(err => console.error('[Bookings] No code sent:', err.message));
  }
  return { ticket, code: send ? code : undefined };
};

/** The files that the right code opens, or null. */
export const confirmCode = async (ticket: unknown, code: unknown): Promise<any[] | null> => {
  const t = tickets.get(String(ticket));
  if (!t || t.until <= Date.now()) return null;
  if (!t.patientIds.length || String(code).replace(/\D/g, '') !== t.code) {
    if (++t.wrong >= WRONG_CODES) tickets.delete(String(ticket));
    return null;
  }
  // The code works once. After that only the ticket counts.
  Object.assign(t, { code: '-', confirmed: true, until: Date.now() + BOOK_MINUTES * MINUTE });
  return Promise.all(t.patientIds.map(patientId => repos.patients.findOne({ patientId })));
};

export const confirmedPatient = async (ticket: unknown, patientId: unknown) => {
  const t = tickets.get(String(ticket));
  return t?.confirmed && t.until > Date.now() && t.patientIds.includes(String(patientId)) ? repos.patients.findOne({ patientId: String(patientId) }) : null;
};
