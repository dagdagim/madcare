"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.confirmedPatient = exports.confirmCode = exports.askForCode = exports.mayAsk = exports.findPatients = exports.patientsByPhone = exports.sameName = void 0;
const crypto_1 = require("crypto");
const repo_1 = require("../config/repo");
const hospitalTime_1 = require("../config/hospitalTime");
const sms_1 = require("./sms");
/**
 * Someone who books at home says they were here before. A code goes to the phone in their file, and only the right code opens it.
 * Until then the page never says whether a file was found: that someone is a patient here is a health detail.
 */
const MINUTE = 60000;
const CODE_MINUTES = 10, BOOK_MINUTES = 30, WRONG_CODES = 5;
const PER_PHONE_A_DAY = 5, PER_DAY = 100, PER_PLACE = 20;
const BOOKING_CODE = 'BOOKING_CODE';
const sameName = (a, b) => {
    const plain = (s) => s.normalize('NFC').toLowerCase().split(/\s+/).filter(Boolean).join(' ');
    return !!plain(a) && plain(a) === plain(b);
};
exports.sameName = sameName;
const patientsByPhone = async (phone) => {
    const mobile = (0, sms_1.mobileNumber)(phone);
    if (!mobile)
        return [];
    return (await repo_1.repos.patients.find({ mergedInto: null, phone: (0, repo_1.endsWithDigits)(mobile.slice(4)) })).filter(p => (0, sms_1.mobileNumber)(p.phone) === mobile);
};
exports.patientsByPhone = patientsByPhone;
/** By patient number, phone or full name. */
const findPatients = async (who) => {
    const text = typeof who === 'string' ? who.trim().slice(0, 100) : '';
    const number = text.match(/^MC[\s-]*(\d{4})[\s-]*(\d{1,6})$/i);
    if (number) {
        const file = await repo_1.repos.patients.findOne({ patientId: `MC-${number[1]}-${number[2].padStart(6, '0')}` });
        const patient = file?.mergedInto ? await repo_1.repos.patients.findOne({ patientId: file.mergedInto }) : file;
        return patient ? [patient] : [];
    }
    if ((0, sms_1.mobileNumber)(text))
        return (0, exports.patientsByPhone)(text);
    const [first] = text.split(/\s+/);
    return first.length < 2 ? [] : (await repo_1.repos.patients.find({ mergedInto: null, fullName: (0, repo_1.contains)(first) })).filter(p => (0, exports.sameName)(p.fullName, text));
};
exports.findPatients = findPatients;
const tickets = new Map();
const places = new Map();
const lastText = new Map();
const tidy = (now) => {
    for (const [key, t] of tickets)
        if (t.until <= now)
            tickets.delete(key);
    for (const [key, p] of places)
        if (p.until <= now)
            places.delete(key);
    for (const [key, at] of lastText)
        if (at <= now - MINUTE)
            lastText.delete(key);
};
/** False when one address asks too often. */
const mayAsk = (ip, now = Date.now()) => {
    tidy(now);
    const place = places.get(ip) || { count: 0, until: now + 15 * MINUTE };
    places.set(ip, { ...place, count: place.count + 1 });
    return place.count < PER_PLACE;
};
exports.mayAsk = mayAsk;
/** English letters only, so it stays one SMS. */
const codeText = (code) => `MediCare: ${code} is your code to book online. It works for ${CODE_MINUTES} minutes. Give it to nobody.`;
const text = async (phone, code) => {
    const today = { purpose: BOOKING_CODE, status: (0, repo_1.not)('FAILED'), createdAt: (0, repo_1.atLeast)(new Date(Date.now() - hospitalTime_1.DAY)) };
    if (await repo_1.repos.smsMessages.count({ ...today, to: phone }) >= PER_PHONE_A_DAY || await repo_1.repos.smsMessages.count(today) >= PER_DAY)
        return;
    // The log is read by people, so it does not keep a code that still works.
    await (0, sms_1.sendSms)({ to: phone, text: codeText(code), purpose: BOOKING_CODE }, (0, sms_1.smsStatus)().test ? undefined : codeText('******'));
};
/** Always gives a ticket, so nobody learns from the answer whether there is a file. `code` is only for a practice system. */
const askForCode = async (who) => {
    const found = await (0, exports.findPatients)(who);
    const phones = [...new Set(found.map(p => (0, sms_1.mobileNumber)(p.phone)))];
    // Several people can have one name. Then the name alone does not say whose phone it is.
    const phone = phones.length === 1 ? phones[0] : null;
    const ticket = (0, crypto_1.randomUUID)(), code = String((0, crypto_1.randomInt)(1000000)).padStart(6, '0'), now = Date.now();
    const send = !!phone && !(lastText.get(phone) > now - MINUTE / 2);
    tickets.set(ticket, { code, patientIds: send ? found.map(p => p.patientId) : [], wrong: 0, confirmed: false, until: now + CODE_MINUTES * MINUTE });
    if (send) {
        lastText.set(phone, now);
        // Not waited for: a slower answer would also say that there is a file.
        void text(phone, code).catch(err => console.error('[Bookings] No code sent:', err.message));
    }
    return { ticket, code: send ? code : undefined };
};
exports.askForCode = askForCode;
/** The files that the right code opens, or null. */
const confirmCode = async (ticket, code) => {
    const t = tickets.get(String(ticket));
    if (!t || t.until <= Date.now())
        return null;
    if (!t.patientIds.length || String(code).replace(/\D/g, '') !== t.code) {
        if (++t.wrong >= WRONG_CODES)
            tickets.delete(String(ticket));
        return null;
    }
    // The code works once. After that only the ticket counts.
    Object.assign(t, { code: '-', confirmed: true, until: Date.now() + BOOK_MINUTES * MINUTE });
    return Promise.all(t.patientIds.map(patientId => repo_1.repos.patients.findOne({ patientId })));
};
exports.confirmCode = confirmCode;
const confirmedPatient = async (ticket, patientId) => {
    const t = tickets.get(String(ticket));
    return t?.confirmed && t.until > Date.now() && t.patientIds.includes(String(patientId)) ? repo_1.repos.patients.findOne({ patientId: String(patientId) }) : null;
};
exports.confirmedPatient = confirmedPatient;
