"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.textBookingPaid = exports.bookingFreeText = exports.bookingPaidText = exports.BOOKING_PAID = void 0;
const repo_1 = require("../config/repo");
const hospitalTime_1 = require("../config/hospitalTime");
const sms_1 = require("./sms");
exports.BOOKING_PAID = 'BOOKING_PAID';
const TRIAL_PER_PHONE = 3, TRIAL_PER_DAY = 20;
/** While an older file may be theirs, the patient ID can still change, so it is left out. English letters only and no link: with SMSHub's signature this stays one SMS. One Amharic letter would make it two or three. */
const bookingPaidText = (a, amount, trial = false) => `MediCare${trial ? ' TEST' : ''}: ${amount} ETB paid. Appointment ${a.appointmentId}, ${a.date} ${a.timeSlot}.${a.possiblePatientId ? '' : ` Patient ID ${a.patientId}.`} Show this at reception.`;
exports.bookingPaidText = bookingPaidText;
/** The card is still valid, so nothing was paid. */
const bookingFreeText = (a) => `MediCare: Appointment ${a.appointmentId}, ${a.date} ${a.timeSlot}. No fee, card valid until ${a.cardUntil}. Patient ID ${a.patientId}. Show this at reception.`;
exports.bookingFreeText = bookingFreeText;
/** Goes to the number in the patient's file. The payment counts whether or not the text arrives. */
const textBookingPaid = async (appointment, amount, trial = false) => {
    if (!(0, sms_1.smsStatus)().ready)
        return;
    const patient = await repo_1.repos.patients.findOne({ patientId: appointment.patientId });
    const free = !!appointment.cardUntil;
    // A trial payment costs nothing and a valid card neither, so anyone could use it to send texts and spend the hospital's credit.
    if (trial || free) {
        const day = { purpose: exports.BOOKING_PAID, createdAt: (0, repo_1.atLeast)(new Date(Date.now() - hospitalTime_1.DAY)) };
        if (await repo_1.repos.smsMessages.count({ ...day, to: (0, sms_1.mobileNumber)(patient?.phone || '') || '' }) >= TRIAL_PER_PHONE || await repo_1.repos.smsMessages.count(day) >= TRIAL_PER_DAY)
            return;
    }
    await (0, sms_1.sendSms)({ to: patient?.phone || '', text: free ? (0, exports.bookingFreeText)(appointment) : (0, exports.bookingPaidText)(appointment, amount, trial), purpose: exports.BOOKING_PAID, patientId: appointment.patientId, appointmentId: appointment.appointmentId });
};
exports.textBookingPaid = textBookingPaid;
