"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.startBookings = exports.closeMissedBookings = exports.markNoShow = exports.giveBookingBack = exports.claimBooking = exports.cameToBooking = exports.admitTodaysBookings = exports.registrationPaid = exports.confirmOnline = exports.joinTriage = exports.slotTime = exports.isSlot = exports.NOT_SEEN = exports.CLOSED_VISIT = exports.NO_SHOW = exports.AWAITING_PAYMENT = exports.REGISTRATION_FEE = void 0;
const repo_1 = require("../config/repo");
const hospitalTime_1 = require("../config/hospitalTime");
const socketHandler_1 = require("../sockets/socketHandler");
exports.REGISTRATION_FEE = 100;
/** An online booking whose fee is not paid yet. Nobody sees it as booked, and it has no visit. */
exports.AWAITING_PAYMENT = 'Awaiting payment';
/** The patient did not come. The booking and its visit are kept, but they leave every list of people who wait. */
exports.NO_SHOW = 'No-show';
exports.CLOSED_VISIT = ['DISCHARGED', 'NO_SHOW'];
exports.NOT_SEEN = ['WAITING_REGISTRATION_PAYMENT', 'REGISTERED', 'WAITING_TRIAGE'];
const DAYS_TO_COME = 2;
const isSlot = (value) => typeof value === 'string' && /^(0?[1-9]|1[0-2]):[0-5]\d (AM|PM)$/.test(value);
exports.isSlot = isSlot;
const slotTime = (a) => {
    if (!(0, exports.isSlot)(a.timeSlot))
        return (0, hospitalTime_1.at)(a.date);
    const [clock, half] = a.timeSlot.split(' ');
    const [hour, minute] = clock.split(':').map(Number);
    return (0, hospitalTime_1.at)(a.date, `${String((hour % 12) + (half === 'PM' ? 12 : 0)).padStart(2, '0')}:${String(minute).padStart(2, '0')}`);
};
exports.slotTime = slotTime;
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
/**
 * On the day itself a booked patient waits from the appointment time on, even when they paid at home in the morning.
 * Nobody has seen them yet, so the booking stays "Scheduled" until the desk checks them in or a nurse takes them.
 */
const joinForAppointment = (visit, appointment) => (0, exports.joinTriage)(visit, undefined, new Date(Math.max(Date.now(), (0, exports.slotTime)(appointment).getTime())));
const settle = async (visit, appointment) => {
    if (appointment.date <= (0, hospitalTime_1.localDate)())
        await joinForAppointment(visit, appointment);
    else
        await repo_1.repos.visits.updateOne({ visitId: visit.visitId, status: 'WAITING_REGISTRATION_PAYMENT' }, { status: 'REGISTERED' });
};
/** An online booking becomes real only here: when its fee is paid, or at once when the card is still valid. Null when it was confirmed or given up before. */
const confirmOnline = async (appointmentId, invoiceId) => {
    const confirmed = await repo_1.repos.appointments.updateOne({ appointmentId, status: exports.AWAITING_PAYMENT }, { status: 'Scheduled' });
    if (!confirmed)
        return null;
    const visit = await (0, repo_1.createNumbered)(repo_1.repos.visits, 'visitId', 'VIS', 8915, (visitId) => ({
        patientId: confirmed.patientId, patientName: confirmed.patientName, visitType: 'Appointment', department: confirmed.department, reasonForVisit: confirmed.reason,
        queueToken: `A-${visitId.slice(-3)}`, status: 'WAITING_REGISTRATION_PAYMENT', registrationDate: new Date()
    }));
    await repo_1.repos.appointments.updateOne({ appointmentId }, { visitId: visit.visitId });
    if (invoiceId)
        await repo_1.repos.invoices.updateOne({ invoiceId }, { visitId: visit.visitId });
    await settle(visit, confirmed);
    (0, socketHandler_1.emitEvent)('appointment-booked', { appointment: confirmed, message: `New online appointment: ${confirmed.patientName} (${confirmed.department}) on ${confirmed.date}, ${invoiceId ? 'fee paid' : 'card still valid'}` });
    return { ...confirmed, visitId: visit.visitId };
};
exports.confirmOnline = confirmOnline;
/** After the registration fee: today's patients join the triage list, later ones are kept until their day. Returns the booking that was paid. */
const registrationPaid = async (invoice) => {
    const today = (0, hospitalTime_1.localDate)();
    const confirmed = invoice.orderId ? await (0, exports.confirmOnline)(invoice.orderId, invoice.invoiceId) : null;
    if (confirmed)
        return confirmed;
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
    let joined = false;
    for (const visit of await repo_1.repos.visits.find({ patientId, status: 'WAITING_REGISTRATION_PAYMENT' }))
        if (!linked.has(visit.visitId))
            joined = !!await (0, exports.joinTriage)(visit) || joined;
    // Paying the card fee alone does not mean they were sent to triage.
    if (joined)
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
        if (appointment?.status === 'Scheduled' && appointment.date <= today)
            await joinForAppointment(visit, appointment);
    }
};
exports.admitTodaysBookings = admitTodaysBookings;
/** They are here: the desk checked them in, or a nurse took them. */
const cameToBooking = (visitId) => repo_1.repos.appointments.updateOne({ visitId, status: (0, repo_1.oneOf)(['Scheduled', exports.NO_SHOW]) }, { status: 'Checked-In' });
exports.cameToBooking = cameToBooking;
/** A booking without a visit of its own is checked in by starting one. Null when it is checked in already, has its own visit or belongs to someone else. */
const claimBooking = (appointmentId, patientId) => repo_1.repos.appointments.updateOne({ appointmentId, patientId, visitId: null, status: 'Scheduled' }, { status: 'Checked-In' });
exports.claimBooking = claimBooking;
const giveBookingBack = (appointmentId) => repo_1.repos.appointments.updateOne({ appointmentId, visitId: null, status: 'Checked-In' }, { status: 'Scheduled' });
exports.giveBookingBack = giveBookingBack;
/** Takes a booking off the lists. Returns null when the patient was already seen. The nurse may be faster, so the visit decides. */
const markNoShow = async (appointment) => {
    if (appointment.visitId && !await repo_1.repos.visits.updateOne({ visitId: appointment.visitId, status: (0, repo_1.oneOf)(exports.NOT_SEEN) }, { status: 'NO_SHOW' })) {
        await (0, exports.cameToBooking)(appointment.visitId);
        return null;
    }
    const marked = await repo_1.repos.appointments.updateOne({ appointmentId: appointment.appointmentId, status: 'Scheduled' }, { status: exports.NO_SHOW });
    if (marked)
        (0, socketHandler_1.emitEvent)('queue-update', { visitId: marked.visitId, message: `${marked.patientName} did not come to the appointment on ${marked.date}` });
    return marked;
};
exports.markNoShow = markNoShow;
/** Two days after its time, a booking nobody came to leaves the list by itself. */
const closeMissedBookings = async (now = Date.now()) => {
    for (const a of await repo_1.repos.appointments.find({ status: 'Scheduled', date: (0, repo_1.before)((0, hospitalTime_1.addDays)((0, hospitalTime_1.localDate)(new Date(now)), 1 - DAYS_TO_COME)) })) {
        if ((0, exports.slotTime)(a).getTime() + DAYS_TO_COME * hospitalTime_1.DAY > now)
            continue;
        // A follow-up has no visit of its own. The patient came if a visit was started on that day or later.
        const came = !a.visitId && (await repo_1.repos.visits.find({ patientId: a.patientId })).some(v => !['NO_SHOW', 'REGISTERED', 'WAITING_REGISTRATION_PAYMENT'].includes(v.status) && (0, hospitalTime_1.localDate)(v.registrationDate) >= a.date);
        if (came)
            await repo_1.repos.appointments.updateOne({ appointmentId: a.appointmentId, status: 'Scheduled' }, { status: 'Checked-In' });
        else
            await (0, exports.markNoShow)(a);
    }
};
exports.closeMissedBookings = closeMissedBookings;
let running = false;
const check = async () => {
    if (running)
        return;
    running = true;
    try {
        // First, so that someone who never came is not put on the triage list after a long sleep.
        await (0, exports.closeMissedBookings)();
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
