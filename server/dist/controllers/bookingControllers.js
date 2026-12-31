"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.missedAppointment = exports.checkInAppointment = exports.createPublicAppointment = exports.startDroppingUnpaid = exports.dropUnpaidBookings = exports.getPublicBooking = exports.createAppointment = exports.MINUTES_TO_PAY = void 0;
const repo_1 = require("../config/repo");
const hospitalTime_1 = require("../config/hospitalTime");
const chapa_1 = require("../services/chapa");
const patientDetails_1 = require("../services/patientDetails");
const registration_1 = require("../services/registration");
const socketHandler_1 = require("../sockets/socketHandler");
const apiControllers_1 = require("./apiControllers");
const chapaControllers_1 = require("./chapaControllers");
const clinicalControllers_1 = require("./clinicalControllers");
const MINUTE = 60000;
/** An online booking that is not paid by then is given up. */
exports.MINUTES_TO_PAY = 60;
const money = (n) => Number(n.toFixed(2));
const CLOSED = 'Online booking is closed right now, because Chapa cannot take the fee. Call the hospital or come to reception.';
const takesMoney = ['super_admin', 'admin', 'receptionist', 'cashier', 'accountant'];
const feeBill = (department) => ({
    subtotal: registration_1.REGISTRATION_FEE, insuranceCoveragePercent: 0, insuranceAmount: 0, patientAmount: registration_1.REGISTRATION_FEE, paidAmount: 0, paymentStatus: 'UNPAID',
    items: [{ description: `Registration and card fee (${department})`, quantity: 1, unitPrice: registration_1.REGISTRATION_FEE, totalPrice: registration_1.REGISTRATION_FEE, category: 'Registration' }]
});
/** At the desk. The visit waits for the registration fee, and the fee is billed to that visit. */
const bookWithFee = async (patient, details) => {
    const visit = await (0, apiControllers_1.newVisit)('A', { ...patient, visitType: 'Appointment', department: details.department, reasonForVisit: details.reason, status: 'WAITING_REGISTRATION_PAYMENT' });
    const appointment = await (0, apiControllers_1.newAppointment)({ ...patient, ...details, visitId: visit.visitId });
    // A new patient may already owe the card fee from registration. It is the same fee, so it is not asked twice.
    const owed = (await repo_1.repos.invoices.find({ patientId: patient.patientId, paymentStatus: (0, repo_1.oneOf)(['UNPAID', 'PARTIAL']) }))
        .find(i => (!i.visitId || i.visitId.startsWith('REG-')) && !i.orderId && i.items.some((x) => x.category === 'Registration'));
    const invoice = owed ? await repo_1.repos.invoices.updateOne({ invoiceId: owed.invoiceId }, { visitId: visit.visitId }) : await (0, apiControllers_1.newInvoice)({ ...feeBill(details.department), visitId: visit.visitId, ...patient });
    return { visit, appointment, invoice };
};
/** At the desk the booking stands even when Chapa does not answer: the patient can pay in cash there. */
const askAtDesk = async (req, invoice) => {
    if (!(0, chapa_1.chapaStatus)().ready)
        return { payment: null };
    try {
        return { payment: await (0, chapaControllers_1.openPayment)(req, invoice, money(invoice.patientAmount - invoice.paidAmount), req.user.name) };
    }
    catch (err) {
        console.error('[Bookings] No payment link:', err.message);
        return { payment: await repo_1.repos.chapaPayments.findOne({ invoiceId: invoice.invoiceId, status: 'PENDING' }), problem: err instanceof clinicalControllers_1.HttpError ? err.message : 'The payment link could not be made.' };
    }
};
exports.createAppointment = (0, clinicalControllers_1.handler)(async (req, res) => {
    const { askFee, visitId, ...details } = req.body;
    if (askFee && !takesMoney.includes(req.user.role))
        throw new clinicalControllers_1.HttpError(403, 'Only the front desk can ask for the registration fee.');
    if (askFee && (!(0, hospitalTime_1.isDate)(details.date) || !(0, registration_1.isSlot)(details.timeSlot)))
        throw new clinicalControllers_1.HttpError(400, 'Choose a day and a time.');
    const { patientId } = details;
    const patient = askFee && await (0, clinicalControllers_1.findBy)(repo_1.repos.patients, 'patientId', patientId, 'Patient');
    const booked = askFee ? await bookWithFee({ patientId, patientName: patient.fullName }, { ...details, department: details.department || 'General Medicine', reason: details.reason || 'Appointment' }) : { appointment: await (0, apiControllers_1.newAppointment)(details), invoice: null };
    const { appointment, invoice } = booked;
    await (0, apiControllers_1.recordAudit)(req, 'CREATE_APPOINTMENT', `Scheduled appointment ${appointment.appointmentId} on ${appointment.date}`, patientId);
    const fee = askFee ? { invoice, test: (0, chapa_1.chapaStatus)().test, ...await askAtDesk(req, invoice) } : {};
    (0, socketHandler_1.emitEvent)('appointment-booked', { appointment, message: `New appointment: ${appointment.patientName} (${appointment.department}) on ${appointment.date}` });
    (0, socketHandler_1.emitEvent)('queue-update', { type: 'appointment', data: appointment });
    return res.status(201).json({ ...appointment, ...fee });
});
/** Can patients book online now? Only when Chapa can take the fee. */
exports.getPublicBooking = (0, clinicalControllers_1.handler)(async (_req, res) => res.json({ open: (0, chapa_1.chapaStatus)().booking, test: (0, chapa_1.chapaStatus)().test, fee: registration_1.REGISTRATION_FEE, minutesToPay: exports.MINUTES_TO_PAY }));
/** Gives up a booking that was not paid. Does nothing while Chapa does not say whether it was. */
const giveUp = async (appointment, bill) => {
    if (bill?.paymentStatus === 'PAID')
        return void await (0, registration_1.registrationPaid)(bill); // Paid, but the server stopped before it was confirmed.
    if (bill) {
        if (['PAID', 'UNKNOWN'].includes(await (0, chapa_1.closeChapaLink)(bill.invoiceId)))
            return;
        if (!await repo_1.repos.invoices.updateOne({ invoiceId: bill.invoiceId, paymentStatus: 'UNPAID' }, { paymentStatus: 'CANCELLED' }))
            return;
    }
    await repo_1.repos.appointments.updateOne({ appointmentId: appointment.appointmentId, status: registration_1.AWAITING_PAYMENT }, { status: 'Cancelled' });
};
const dropUnpaidBookings = async (olderThan = new Date(Date.now() - exports.MINUTES_TO_PAY * MINUTE)) => {
    for (const a of await repo_1.repos.appointments.find({ status: registration_1.AWAITING_PAYMENT, createdAt: (0, repo_1.between)(new Date(0), olderThan) }))
        await giveUp(a, await repo_1.repos.invoices.findOne({ orderId: a.appointmentId }));
};
exports.dropUnpaidBookings = dropUnpaidBookings;
let dropping = false;
const startDroppingUnpaid = () => setInterval(async () => {
    if (dropping)
        return;
    dropping = true;
    try {
        await (0, exports.dropUnpaidBookings)();
    }
    catch (err) {
        console.error('[Bookings]', err.message);
    }
    finally {
        dropping = false;
    }
}, MINUTE).unref();
exports.startDroppingUnpaid = startDroppingUnpaid;
exports.createPublicAppointment = (0, clinicalControllers_1.handler)(async (req, res) => {
    const { booking: open, trial, test } = (0, chapa_1.chapaStatus)();
    if (!open)
        throw new clinicalControllers_1.HttpError(503, CLOSED);
    const { patientName, patientPhone, patientEmail, gender, age } = req.body;
    if (!patientName || !patientPhone)
        throw new clinicalControllers_1.HttpError(400, 'Patient full name and phone number are required.');
    if (!patientDetails_1.SEXES.includes(gender))
        throw new clinicalControllers_1.HttpError(400, 'Choose the patient’s sex.');
    const date = req.body.date || (0, hospitalTime_1.localDate)(), timeSlot = req.body.timeSlot || '09:00 AM';
    // These two are repeated in the text message, so nothing else may be written in them.
    if (!(0, hospitalTime_1.isDate)(date) || date < (0, hospitalTime_1.localDate)() || !(0, registration_1.isSlot)(timeSlot))
        throw new clinicalControllers_1.HttpError(400, 'Choose a day and a time.');
    const years = Number(age) || 30;
    const patientId = req.body.patientId
        || (await repo_1.repos.patients.findOne({ phone: patientPhone }))?.patientId
        || (await (0, apiControllers_1.newPatient)({
            fullName: patientName, phone: patientPhone, email: patientEmail || '', gender,
            age: years, dob: `${new Date().getFullYear() - years}-01-01`, emergencyContactName: 'Self', emergencyContactPhone: patientPhone,
            bloodGroup: 'Unknown', allergies: [], chronicConditions: []
        })).patientId;
    const department = req.body.department || 'General Medicine';
    const appointment = await (0, apiControllers_1.newAppointment)({
        patientId, patientName, doctorId: req.body.doctorId || 'doc-1', doctorName: req.body.doctorName || 'Attending Physician',
        department, date, timeSlot, reason: `${trial ? 'TEST PAYMENT. ' : ''}${req.body.reason || 'Online Consultation Booking'}`, status: registration_1.AWAITING_PAYMENT
    });
    const invoice = await (0, apiControllers_1.newInvoice)({ ...feeBill(department), orderId: appointment.appointmentId, patientId, patientName });
    let payment;
    try {
        payment = await (0, chapaControllers_1.openPayment)(req, invoice, registration_1.REGISTRATION_FEE, 'Online booking', true);
    }
    catch (err) {
        console.error('[Bookings] No payment link:', err.message);
        await giveUp(appointment, invoice);
        throw new clinicalControllers_1.HttpError(503, CLOSED);
    }
    // Not booked yet, so no appointment number. It comes with the payment.
    return res.status(201).json({ txRef: payment.txRef, checkoutUrl: payment.checkoutUrl, amount: payment.amount, status: payment.status, test, minutesToPay: exports.MINUTES_TO_PAY });
});
/** The patient is here, on the booked day or on another one. Someone who was marked as a no-show can still come, and does not pay again. */
exports.checkInAppointment = (0, clinicalControllers_1.handler)(async (req, res) => {
    const appointment = await (0, clinicalControllers_1.findBy)(repo_1.repos.appointments, 'appointmentId', req.params.id, 'Appointment');
    let visit = appointment.visitId && await repo_1.repos.visits.findOne({ visitId: appointment.visitId });
    if (!visit)
        throw new clinicalControllers_1.HttpError(409, 'This booking has no visit yet. Start one from the patient’s file.');
    if (visit.status === 'WAITING_REGISTRATION_PAYMENT')
        throw new clinicalControllers_1.HttpError(409, 'The registration fee is not paid yet.');
    if (appointment.status === registration_1.NO_SHOW && visit.status === 'NO_SHOW') {
        if (await repo_1.repos.invoices.count({ visitId: visit.visitId, paymentStatus: (0, repo_1.oneOf)(['UNPAID', 'PARTIAL']) }))
            throw new clinicalControllers_1.HttpError(409, 'The registration fee is not paid yet.');
        visit = await repo_1.repos.visits.updateOne({ visitId: visit.visitId, status: 'NO_SHOW' }, { status: 'REGISTERED', calledTo: null, calledAt: null, skippedAt: null }) || visit;
        await repo_1.repos.appointments.updateOne({ appointmentId: appointment.appointmentId, status: registration_1.NO_SHOW }, { status: 'Scheduled' });
    }
    const joined = visit.status === 'REGISTERED' ? await (0, registration_1.joinTriage)(visit, appointment) : null;
    const arrived = joined || await (0, registration_1.cameToBooking)(visit.visitId); // Today's patients are on the triage list already.
    if (arrived)
        (0, socketHandler_1.emitEvent)('queue-update', { visitId: visit.visitId, message: `${visit.patientName} is here` });
    if (arrived)
        await (0, apiControllers_1.recordAudit)(req, 'CHECK_IN', `${appointment.appointmentId} checked in, token ${visit.queueToken}`, visit.patientId);
    return res.json(joined || await repo_1.repos.visits.findOne({ visitId: visit.visitId }));
});
/** The desk takes someone off the list who did not come at the booked time. */
exports.missedAppointment = (0, clinicalControllers_1.handler)(async (req, res) => {
    const appointment = await (0, clinicalControllers_1.findBy)(repo_1.repos.appointments, 'appointmentId', req.params.id, 'Appointment');
    if (appointment.status !== 'Scheduled')
        throw new clinicalControllers_1.HttpError(409, 'This booking is not on the list any more.');
    if ((0, registration_1.slotTime)(appointment).getTime() > Date.now())
        throw new clinicalControllers_1.HttpError(409, 'The appointment time has not come yet.');
    const marked = await (0, registration_1.markNoShow)(appointment);
    if (!marked)
        throw new clinicalControllers_1.HttpError(409, `${appointment.patientName} is here and was already seen.`);
    await (0, apiControllers_1.recordAudit)(req, 'NO_SHOW', `${marked.appointmentId} on ${marked.date} ${marked.timeSlot}: the patient did not come`, marked.patientId);
    return res.json(marked);
});
