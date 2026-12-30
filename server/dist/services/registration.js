"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.startBookings = exports.admitTodaysBookings = exports.registrationPaid = exports.joinTriage = exports.isSlot = exports.AWAITING_PAYMENT = exports.REGISTRATION_FEE = void 0;
const repo_1 = require("../config/repo");
const hospitalTime_1 = require("../config/hospitalTime");
const socketHandler_1 = require("../sockets/socketHandler");
exports.REGISTRATION_FEE = 100;
/** An online booking whose fee is not paid yet. Nobody sees it as booked, and it has no visit. */
exports.AWAITING_PAYMENT = 'Awaiting payment';
const isSlot = (value) => typeof value === 'string' && /^(0?[1-9]|1[0-2]):[0-5]\d (AM|PM)$/.test(value);
exports.isSlot = isSlot;
const slotTime = (a) => {
    if (!(0, exports.isSlot)(a.timeSlot))
        return (0, hospitalTime_1.at)(a.date);
    const [clock, half] = a.timeSlot.split(' ');
    const [hour, minute] = clock.split(':').map(Number);
    return (0, hospitalTime_1.at)(a.date, `${String((hour % 12) + (half === 'PM' ? 12 : 0)).padStart(2, '0')}:${String(minute).padStart(2, '0')}`);
};
/**
 * Puts a booked visit on the triage list. Its place there follows `since`, not the day it was booked,
 * or a booking from last week would pass everyone who is already waiting.
 */
const joinTriage = async (visit, appointment, since = new Date()) => {
    const joined = await repo_1.repos.visits.updateOne({ visitId: visit.visitId, status: (0, repo_1.oneOf)(['WAITING_REGISTRATION_PAYMENT', 'REGISTERED']) }, { status: 'WAITING_TRIAGE', registrationDate: since });
    if (!joined)
        return null;
    if (appointment)
        await repo_1.repos.appointments.updateOne({ appointmentId: appointment.appointmentId, status: 'Scheduled' }, { status: 'Checked-In' });
    (0, socketHandler_1.emitEvent)('triage-unlocked', { patientId: joined.patientId, patientName: joined.patientName, message: `${joined.patientName} has paid registration and can go to triage` });
    (0, socketHandler_1.emitEvent)('queue-update', { visit: joined, message: `${joined.patientName} is on the triage list` });
    return joined;
};
exports.joinTriage = joinTriage;
/** On the day itself a booked patient waits from the appointment time on, even when they paid at home in the morning. */
const joinForAppointment = (visit, appointment) => (0, exports.joinTriage)(visit, appointment, new Date(Math.max(Date.now(), slotTime(appointment).getTime())));
const settle = async (visit, appointment) => {
    if (appointment.date <= (0, hospitalTime_1.localDate)())
        await joinForAppointment(visit, appointment);
    else
        await repo_1.repos.visits.updateOne({ visitId: visit.visitId, status: 'WAITING_REGISTRATION_PAYMENT' }, { status: 'REGISTERED' });
};
/** After the registration fee: today's patients join the triage list, later ones are kept until their day. Returns the booking that was paid. */
const registrationPaid = async (invoice) => {
    const today = (0, hospitalTime_1.localDate)();
    // An online booking becomes real only now.
    const confirmed = invoice.orderId ? await repo_1.repos.appointments.updateOne({ appointmentId: invoice.orderId, status: exports.AWAITING_PAYMENT }, { status: 'Scheduled' }) : null;
    if (confirmed) {
        const visit = await (0, repo_1.createNumbered)(repo_1.repos.visits, 'visitId', 'VIS', 8915, (visitId) => ({
            patientId: confirmed.patientId, patientName: confirmed.patientName, visitType: 'Appointment', department: confirmed.department, reasonForVisit: confirmed.reason,
            queueToken: `A-${visitId.slice(-3)}`, status: 'WAITING_REGISTRATION_PAYMENT', registrationDate: new Date()
        }));
        await repo_1.repos.appointments.updateOne({ appointmentId: confirmed.appointmentId }, { visitId: visit.visitId });
        await repo_1.repos.invoices.updateOne({ invoiceId: invoice.invoiceId }, { visitId: visit.visitId });
        await settle(visit, confirmed);
        (0, socketHandler_1.emitEvent)('appointment-booked', { appointment: confirmed, message: `New online appointment: ${confirmed.patientName} (${confirmed.department}) on ${confirmed.date}, fee paid` });
        return confirmed;
    }
    const appointment = invoice.visitId ? await repo_1.repos.appointments.findOne({ visitId: invoice.visitId }) : null;
    if (appointment) {
        const visit = await repo_1.repos.visits.findOne({ visitId: invoice.visitId, status: 'WAITING_REGISTRATION_PAYMENT' });
        if (visit)
            await settle(visit, appointment);
        return appointment;
    }
    // Bills from before bookings were linked to their visit. A booking with its own bill is left alone.
    const { patientId } = invoice;
    const booked = await repo_1.repos.appointments.find({ patientId });
    const linked = new Set(booked.map(a => a.visitId).filter(Boolean));
    for (const visit of await repo_1.repos.visits.find({ patientId, status: 'WAITING_REGISTRATION_PAYMENT' }))
        if (!linked.has(visit.visitId))
            await (0, exports.joinTriage)(visit);
    for (const a of booked)
        if (!a.visitId && a.status === 'Scheduled' && a.date <= today)
            await repo_1.repos.appointments.updateOne({ appointmentId: a.appointmentId }, { status: 'Checked-In' });
    return null;
};
exports.registrationPaid = registrationPaid;
const admitTodaysBookings = async () => {
    const today = (0, hospitalTime_1.localDate)();
    for (const visit of await repo_1.repos.visits.find({ status: 'REGISTERED' })) {
        const appointment = await repo_1.repos.appointments.findOne({ visitId: visit.visitId });
        if (appointment && appointment.date <= today)
            await joinForAppointment(visit, appointment);
    }
};
exports.admitTodaysBookings = admitTodaysBookings;
let running = false;
const check = async () => {
    if (running)
        return;
    running = true;
    try {
        await (0, exports.admitTodaysBookings)();
    }
    catch (err) {
        console.error('[Bookings]', err.message);
    }
    finally {
        running = false;
    }
};
/** Also at the start: the server may have slept through midnight. */
const startBookings = () => {
    void check();
    setInterval(check, 60000).unref();
};
exports.startBookings = startBookings;
