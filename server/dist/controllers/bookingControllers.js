"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.missedAppointment = exports.checkInAppointment = exports.createPublicAppointment = exports.decidePatient = exports.confirmReturning = exports.sendReturningCode = exports.startDroppingUnpaid = exports.dropUnpaidBookings = exports.getPublicBooking = exports.createAppointment = exports.MINUTES_TO_PAY = void 0;
const drizzle_orm_1 = require("drizzle-orm");
const repo_1 = require("../config/repo");
const hospitalTime_1 = require("../config/hospitalTime");
const live_1 = require("../config/live");
const client_1 = require("../db/client");
const schema_1 = require("../db/schema");
const bookingText_1 = require("../services/bookingText");
const card_1 = require("../services/card");
const chapa_1 = require("../services/chapa");
const returningPatient_1 = require("../services/returningPatient");
const sms_1 = require("../services/sms");
const patientDetails_1 = require("../services/patientDetails");
const registration_1 = require("../services/registration");
const socketHandler_1 = require("../sockets/socketHandler");
const apiControllers_1 = require("./apiControllers");
const chapaControllers_1 = require("./chapaControllers");
const clinicalControllers_1 = require("./clinicalControllers");
const MINUTE = 60000;
/** An online booking that is not paid by then is given up. */
exports.MINUTES_TO_PAY = 60;
/** Someone with a valid card books without paying, so they cannot fill the whole calendar. */
const MOST_WITHOUT_FEE = 3;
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
exports.getPublicBooking = (0, clinicalControllers_1.handler)(async (_req, res) => res.json({ open: (0, chapa_1.chapaStatus)().booking, test: (0, chapa_1.chapaStatus)().test, fee: registration_1.REGISTRATION_FEE, minutesToPay: exports.MINUTES_TO_PAY, codes: (0, sms_1.smsStatus)().ready, cardMonths: card_1.CARD_MONTHS }));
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
/** "I have been here before": sends a code to the phone in the file. The answer is the same when there is no file. */
exports.sendReturningCode = (0, clinicalControllers_1.handler)(async (req, res) => {
    const { ready, test } = (0, sms_1.smsStatus)();
    if (!ready)
        throw new clinicalControllers_1.HttpError(409, 'A code cannot be sent right now. Go on without it, and reception will find your file.');
    if (!(0, returningPatient_1.mayAsk)(req.ip || ''))
        throw new clinicalControllers_1.HttpError(429, 'Too many codes were asked for. Try again in 15 minutes, or go on without a code.');
    const { ticket, code } = await (0, returningPatient_1.askForCode)(req.body.who);
    // On a practice system no SMS leaves, so the page shows the code itself.
    return res.json({ ticket, ...(test && !(0, live_1.isLive)() ? { practiceCode: code || 'none, because no single patient fits' } : {}) });
});
exports.confirmReturning = (0, clinicalControllers_1.handler)(async (req, res) => {
    const files = await (0, returningPatient_1.confirmCode)(req.body.ticket, req.body.code);
    if (!files)
        throw new clinicalControllers_1.HttpError(400, 'This code is not right, or it has run out.');
    return res.json({ patients: await Promise.all(files.map(async (p) => ({ patientId: p.patientId, fullName: p.fullName, phone: p.phone, cardUntil: (await (0, card_1.cardOf)(p.patientId))?.until }))) });
});
/**
 * The file for a booking without a code. The same name, phone and sex mean the same person. Anyone else who may be
 * an older patient gets a file of their own, and reception sees both, so nobody is ever put into a stranger's history.
 */
const fileFor = async (body) => {
    const { patientName, patientPhone, patientEmail, gender, age, who } = body;
    const known = await (0, returningPatient_1.patientsByPhone)(patientPhone);
    const same = known.find(p => (0, returningPatient_1.sameName)(p.fullName, patientName) && p.gender === gender);
    const years = Number(age) || 30;
    const patient = same || await (0, apiControllers_1.newPatient)({
        fullName: patientName, phone: patientPhone, email: patientEmail || '', gender,
        age: years, dob: `${new Date().getFullYear() - years}-01-01`, emergencyContactName: 'Self', emergencyContactPhone: patientPhone,
        bloodGroup: 'Unknown', allergies: [], chronicConditions: []
    });
    // Someone who says they are new may share a phone with their family. Another sex is another person.
    const older = [...(who ? await (0, returningPatient_1.findPatients)(who) : []), ...known.filter(p => who || p.gender === gender)].filter(p => p.patientId !== patient.patientId);
    const possible = same ? undefined : older.find(p => (0, returningPatient_1.sameName)(p.fullName, patientName)) || older[0];
    return { patient, returning: undefined, possiblePatientId: possible?.patientId };
};
/** Reception has the patient in front of them and says whether the older file is theirs. If so, the booking moves there. */
exports.decidePatient = (0, clinicalControllers_1.handler)(async (req, res) => {
    const appointment = await (0, clinicalControllers_1.findBy)(repo_1.repos.appointments, 'appointmentId', req.params.id, 'Appointment');
    const { appointmentId, patientId: madeOnline, possiblePatientId, visitId } = appointment;
    if (!possiblePatientId)
        throw new clinicalControllers_1.HttpError(409, 'This was already decided.');
    if (req.body.same !== true) {
        const saved = await repo_1.repos.appointments.updateOne({ appointmentId, possiblePatientId }, { possiblePatientId: null });
        await (0, apiControllers_1.recordAudit)(req, 'DIFFERENT_PATIENT', `${appointmentId}: ${madeOnline} is not ${possiblePatientId}`, madeOnline);
        return res.json(saved);
    }
    const older = await (0, clinicalControllers_1.findBy)(repo_1.repos.patients, 'patientId', possiblePatientId, 'Patient');
    const owner = { patientId: older.patientId, patientName: older.fullName };
    await (0, client_1.db)().transaction(async (tx) => {
        const [moved] = await tx.update(schema_1.appointments).set({ ...owner, possiblePatientId: null }).where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.appointments.appointmentId, appointmentId), (0, drizzle_orm_1.eq)(schema_1.appointments.possiblePatientId, older.patientId))).returning();
        if (!moved)
            throw new clinicalControllers_1.HttpError(409, 'This was already decided.');
        if (visitId) {
            const [visit] = await tx.update(schema_1.visits).set(owner).where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.visits.visitId, visitId), (0, drizzle_orm_1.inArray)(schema_1.visits.status, [...registration_1.NOT_SEEN, 'NO_SHOW']))).returning();
            if (!visit)
                throw new clinicalControllers_1.HttpError(409, 'A nurse has already seen this patient under the new file, so it can no longer be moved here.');
            await tx.update(schema_1.invoices).set(owner).where((0, drizzle_orm_1.eq)(schema_1.invoices.visitId, visitId));
        }
        await tx.update(schema_1.smsMessages).set({ patientId: older.patientId }).where((0, drizzle_orm_1.eq)(schema_1.smsMessages.appointmentId, appointmentId));
    });
    // The file from the booking page is empty now and leaves the lists. It is kept, so its number never goes to someone else.
    if (!await repo_1.repos.visits.count({ patientId: madeOnline }) && !await repo_1.repos.appointments.count({ patientId: madeOnline }) && !await repo_1.repos.invoices.count({ patientId: madeOnline }))
        await repo_1.repos.patients.updateOne({ patientId: madeOnline }, { mergedInto: older.patientId });
    await (0, apiControllers_1.recordAudit)(req, 'SAME_PATIENT', `${appointmentId} moved from ${madeOnline} to ${older.patientId}`, older.patientId);
    (0, socketHandler_1.emitEvent)('queue-update', { visitId, message: `${older.fullName}: the booking is now in the older file` });
    return res.json(await repo_1.repos.appointments.findOne({ appointmentId }));
});
exports.createPublicAppointment = (0, clinicalControllers_1.handler)(async (req, res) => {
    const { booking: open, trial, test } = (0, chapa_1.chapaStatus)();
    if (!open)
        throw new clinicalControllers_1.HttpError(503, CLOSED);
    const verified = req.body.ticket ? await (0, returningPatient_1.confirmedPatient)(req.body.ticket, req.body.patientId) : null;
    if (req.body.ticket && !verified)
        throw new clinicalControllers_1.HttpError(410, 'Your code has run out. Ask for a new one.');
    if (!verified && (!req.body.patientName || !req.body.patientPhone))
        throw new clinicalControllers_1.HttpError(400, 'Patient full name and phone number are required.');
    if (!verified && !patientDetails_1.SEXES.includes(req.body.gender))
        throw new clinicalControllers_1.HttpError(400, 'Choose the patient’s sex.');
    const date = req.body.date || (0, hospitalTime_1.localDate)(), timeSlot = req.body.timeSlot || '09:00 AM';
    // These two are repeated in the text message, so nothing else may be written in them.
    if (!(0, hospitalTime_1.isDate)(date) || date < (0, hospitalTime_1.localDate)() || !(0, registration_1.isSlot)(timeSlot))
        throw new clinicalControllers_1.HttpError(400, 'Choose a day and a time.');
    const { patient, returning, possiblePatientId } = verified ? { patient: verified, returning: true, possiblePatientId: undefined } : await fileFor(req.body);
    const { patientId, fullName: patientName } = patient;
    const department = req.body.department || 'General Medicine';
    // The card must still be valid on the day of the visit. Only someone who proved who they are is told so.
    const card = returning ? await (0, card_1.cardOf)(patientId) : null;
    const cardUntil = card && date <= card.until ? card.until : undefined;
    if (returning) {
        const coming = await repo_1.repos.appointments.find({ patientId, status: 'Scheduled', date: (0, repo_1.atLeast)((0, hospitalTime_1.localDate)()) });
        if (coming.some(a => a.date === date && a.timeSlot === timeSlot))
            throw new clinicalControllers_1.HttpError(409, 'You already have an appointment at this time.');
        if (cardUntil && coming.length >= MOST_WITHOUT_FEE)
            throw new clinicalControllers_1.HttpError(409, `You already have ${coming.length} appointments. Call the hospital to change one.`);
    }
    const appointment = await (0, apiControllers_1.newAppointment)({
        patientId, patientName, doctorId: req.body.doctorId || 'doc-1', doctorName: req.body.doctorName || 'Attending Physician', returning, cardUntil, possiblePatientId,
        department, date, timeSlot, reason: `${trial && !cardUntil ? 'TEST PAYMENT. ' : ''}${req.body.reason || 'Online Consultation Booking'}`, status: registration_1.AWAITING_PAYMENT
    });
    if (cardUntil) {
        const booked = await (0, registration_1.confirmOnline)(appointment.appointmentId);
        await (0, apiControllers_1.recordAudit)(req, 'ONLINE_BOOKING', `${appointment.appointmentId} on ${date} without a fee, card valid until ${cardUntil}`, patientId);
        await (0, bookingText_1.textBookingPaid)(booked, 0).catch(err => console.error('[Bookings] No text:', err.message));
        const texted = !!await repo_1.repos.smsMessages.findOne({ appointmentId: appointment.appointmentId, purpose: bookingText_1.BOOKING_PAID, status: 'SENT' });
        return res.status(201).json({ status: 'BOOKED', appointmentId: appointment.appointmentId, date, timeSlot, texted, cardUntil });
    }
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
