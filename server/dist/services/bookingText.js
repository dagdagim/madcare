"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.textBookingPaid = exports.bookingPaidText = exports.BOOKING_PAID = void 0;
const repo_1 = require("../config/repo");
const sms_1 = require("./sms");
exports.BOOKING_PAID = 'BOOKING_PAID';
/** English letters only and no link: with SMSHub's signature this stays one SMS. One Amharic letter would make it two or three. */
const bookingPaidText = (a, amount) => `MediCare: ${amount} ETB paid. Appointment ${a.appointmentId}, ${a.date} ${a.timeSlot}. Patient ID ${a.patientId}. Show this at reception.`;
exports.bookingPaidText = bookingPaidText;
/** Goes to the number in the patient's file. The payment counts whether or not the text arrives. */
const textBookingPaid = async (appointment, amount) => {
    if (!(0, sms_1.smsStatus)().ready)
        return;
    const patient = await repo_1.repos.patients.findOne({ patientId: appointment.patientId });
    await (0, sms_1.sendSms)({ to: patient?.phone || '', text: (0, exports.bookingPaidText)(appointment, amount), purpose: exports.BOOKING_PAID, patientId: appointment.patientId, appointmentId: appointment.appointmentId });
};
exports.textBookingPaid = textBookingPaid;
