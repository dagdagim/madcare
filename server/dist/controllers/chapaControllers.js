"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.startChapaChecks = exports.chapaCalled = exports.chapaRefunded = exports.retryPublicPayment = exports.getPublicPayment = exports.cancelChapa = exports.getChapaPayment = exports.openPayment = exports.startChapa = exports.getChapa = void 0;
const crypto_1 = require("crypto");
const drizzle_orm_1 = require("drizzle-orm");
const repo_1 = require("../config/repo");
const client_1 = require("../db/client");
const schema_1 = require("../db/schema");
const chapa_1 = require("../services/chapa");
const card_1 = require("../services/card");
const bookingText_1 = require("../services/bookingText");
const registration_1 = require("../services/registration");
const hospitalTime_1 = require("../config/hospitalTime");
const socketHandler_1 = require("../sockets/socketHandler");
const apiControllers_1 = require("./apiControllers");
const clinicalControllers_1 = require("./clinicalControllers");
const MINUTE = 60000;
const ago = (ms) => new Date(Date.now() - ms);
const money = (n) => Number(n.toFixed(2));
const byChapa = { user: { id: 'chapa', name: 'Chapa', role: 'system' } };
const viaChapa = (work) => work.catch(err => { throw err instanceof chapa_1.ChapaError ? new clinicalControllers_1.HttpError(502, err.message) : err; });
/** Asks Chapa about a payment and, if it was paid, puts the money on the bill. Safe to call many times and at the same time. */
const checkPayment = async (txRef) => {
    const payment = await repo_1.repos.chapaPayments.findOne({ txRef });
    if (!payment)
        throw new clinicalControllers_1.HttpError(404, 'This payment was not found.');
    // A closed link is still checked: the patient may have paid at the last moment.
    if (!['PENDING', 'CANCELLED'].includes(payment.status) || !payment.checkoutUrl)
        return { payment };
    const found = await (0, chapa_1.lookUp)(txRef);
    if (found.state !== 'PAID')
        return { payment: await repo_1.repos.chapaPayments.updateOne({ txRef }, { checkedAt: new Date() }), lastTryFailed: found.state === 'FAILED' };
    // The payment and the bill change together or not at all, so money is never marked as used without being on the bill.
    const paidBill = await (0, client_1.db)().transaction(async (tx) => {
        const [claimed] = await tx.update(schema_1.chapaPayments).set({ status: 'PAID', reference: found.reference, paidAt: new Date(), checkedAt: new Date() })
            .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.chapaPayments.txRef, txRef), (0, drizzle_orm_1.inArray)(schema_1.chapaPayments.status, ['PENDING', 'CANCELLED']))).returning();
        if (!claimed)
            return null;
        const [bill] = await tx.select().from(schema_1.invoices).where((0, drizzle_orm_1.eq)(schema_1.invoices.invoiceId, payment.invoiceId)).for('update');
        const problem = found.currency !== 'ETB' || found.amount !== payment.amount ? `Chapa received ${found.amount} ${found.currency} instead of ${payment.amount} ETB.`
            : bill.paymentStatus === 'CANCELLED' ? 'The bill was cancelled before this payment arrived.'
                : found.amount > money(bill.patientAmount - bill.paidAmount) ? 'The bill was already paid another way.'
                    : undefined;
        if (problem) {
            await tx.update(schema_1.chapaPayments).set({ status: 'REVIEW', note: problem }).where((0, drizzle_orm_1.eq)(schema_1.chapaPayments.txRef, txRef));
            return null;
        }
        const { trial } = (0, chapa_1.chapaStatus)();
        // Only an online booking can have a trial link. Nobody paid anything, so nothing is owed or earned.
        const patientAmount = trial ? 0 : bill.patientAmount;
        const paidAmount = trial ? 0 : money(bill.paidAmount + found.amount);
        const isPaid = paidAmount >= patientAmount;
        const [saved] = await tx.update(schema_1.invoices).set({
            patientAmount, paidAmount, paymentMethod: trial ? 'Chapa test' : 'Chapa', cashierName: payment.startedBy, paidAt: new Date(),
            paymentStatus: isPaid ? 'PAID' : 'PARTIAL', ...(isPaid ? { receiptId: bill.invoiceId.replace('INV-', 'REC-') } : {})
        }).where((0, drizzle_orm_1.eq)(schema_1.invoices.invoiceId, bill.invoiceId)).returning();
        return saved;
    });
    const after = await repo_1.repos.chapaPayments.findOne({ txRef });
    if (paidBill) {
        if (paidBill.paymentStatus === 'PAID') {
            const booking = await (0, clinicalControllers_1.releasePaidServices)(paidBill);
            if (booking)
                await (0, bookingText_1.textBookingPaid)(booking, after.amount, (0, chapa_1.chapaStatus)().trial).catch(err => console.error('[Bookings] No text:', err.message));
        }
        else
            (0, socketHandler_1.emitEvent)('queue-update', { message: `Part of bill ${paidBill.invoiceId} was paid` });
        await (0, apiControllers_1.recordAudit)(byChapa, 'PROCESS_PAYMENT', `${(0, chapa_1.chapaStatus)().trial ? 'TEST, no money: ' : ''}Received ${after.amount} ETB via Chapa for ${paidBill.invoiceId}, reference ${after.reference || txRef}`, paidBill.patientId);
    }
    else if (after.status === 'REVIEW') {
        (0, socketHandler_1.emitEvent)('queue-update', { message: `A Chapa payment for ${after.invoiceId} needs a person` });
    }
    return { payment: after };
};
const shown = async ({ payment, lastTryFailed }) => ({
    payment, lastTryFailed: !!lastTryFailed, invoice: await repo_1.repos.invoices.findOne({ invoiceId: payment.invoiceId })
});
/** Can Chapa be used, which bills wait for a payment, and is there money that a person must give back? */
exports.getChapa = (0, clinicalControllers_1.handler)(async (_req, res) => {
    const review = await repo_1.repos.chapaPayments.find({ status: 'REVIEW' });
    const bills = review.length ? await repo_1.repos.invoices.find({ invoiceId: (0, repo_1.oneOf)(review.map(p => p.invoiceId)) }) : [];
    const waiting = (await repo_1.repos.chapaPayments.find({ status: 'PENDING' })).map(p => ({ invoiceId: p.invoiceId, amount: p.amount }));
    return res.json({ ...(0, chapa_1.chapaStatus)(), waiting, review: review.map(p => ({ ...p, patientName: bills.find(b => b.invoiceId === p.invoiceId)?.patientName })) });
});
exports.startChapa = (0, clinicalControllers_1.handler)(async (req, res) => {
    const { ready, problem } = (0, chapa_1.chapaStatus)();
    if (!ready)
        throw new clinicalControllers_1.HttpError(409, problem);
    const { invoiceId } = await (0, clinicalControllers_1.findBy)(repo_1.repos.invoices, 'invoiceId', req.params.id, 'Bill');
    const open = await repo_1.repos.chapaPayments.findOne({ invoiceId, status: 'PENDING' });
    if (open && !open.checkoutUrl && open.createdAt > ago(MINUTE))
        throw new clinicalControllers_1.HttpError(409, 'The payment is being prepared.');
    if (open) {
        const now = await viaChapa(checkPayment(open.txRef));
        if (now.payment.status !== 'PENDING' || (open.checkoutUrl && open.amount === Number(req.body.amount)))
            return res.json(await shown(now));
        const closed = await (0, chapa_1.closeChapaLink)(invoiceId);
        if (closed === 'PAID')
            return res.json(await shown(await viaChapa(checkPayment(open.txRef))));
        if (closed === 'UNKNOWN')
            throw new clinicalControllers_1.HttpError(502, 'Chapa did not answer. Try again.');
    }
    const bill = await repo_1.repos.invoices.findOne({ invoiceId });
    if (['PAID', 'CANCELLED'].includes(bill.paymentStatus))
        throw new clinicalControllers_1.HttpError(409, `This bill is already ${bill.paymentStatus.toLowerCase()}.`);
    const amount = Number(req.body.amount);
    const balance = money(bill.patientAmount - bill.paidAmount);
    if (!Number.isFinite(amount) || amount < 1 || amount !== money(amount))
        throw new clinicalControllers_1.HttpError(400, 'Enter an amount of at least 1 ETB.');
    if (amount > balance)
        throw new clinicalControllers_1.HttpError(400, `The amount is more than the ${balance} ETB still owed.`);
    return res.status(201).json(await shown({ payment: await (0, exports.openPayment)(req, bill, amount, req.user.name) }));
});
/** Makes the link for a bill that has no open one. An online patient is sent back to the website after paying. */
const openPayment = async (req, bill, amount, startedBy, online = false) => {
    const { invoiceId } = bill;
    const txRef = `medcare-${(0, crypto_1.randomUUID)()}`;
    try {
        await repo_1.repos.chapaPayments.create({ txRef, invoiceId, amount, startedBy });
    }
    catch (err) {
        throw err?.code === 'DUPLICATE' ? new clinicalControllers_1.HttpError(409, 'The payment is being prepared.') : err;
    }
    try {
        const payment = await repo_1.repos.chapaPayments.updateOne({ txRef }, { checkoutUrl: await (0, chapa_1.openCheckout)({ txRef, invoiceId, amount, returnUrl: online ? (0, chapa_1.backToWebsite)(req.get('origin'), txRef) : undefined }) });
        await (0, apiControllers_1.recordAudit)(req, 'START_CHAPA', `Asked for ${amount} ETB with Chapa for ${invoiceId}`, bill.patientId);
        return payment;
    }
    catch (err) {
        await repo_1.repos.chapaPayments.updateOne({ txRef }, { status: 'CANCELLED', note: err.message });
        throw err instanceof chapa_1.ChapaError ? new clinicalControllers_1.HttpError(502, err.message) : err;
    }
};
exports.openPayment = openPayment;
/** The payment screen asks this every few seconds. */
exports.getChapaPayment = (0, clinicalControllers_1.handler)(async (req, res) => res.json(await shown(await viaChapa(checkPayment(req.params.txRef)))));
exports.cancelChapa = (0, clinicalControllers_1.handler)(async (req, res) => {
    const { txRef, invoiceId, status } = await (0, clinicalControllers_1.findBy)(repo_1.repos.chapaPayments, 'txRef', req.params.txRef, 'Payment');
    const closed = status === 'PENDING' ? await (0, chapa_1.closeChapaLink)(invoiceId) : 'NONE';
    if (closed === 'UNKNOWN')
        throw new clinicalControllers_1.HttpError(502, 'Chapa did not answer, so the payment is still open. Try again.');
    if (closed === 'CLOSED')
        await (0, apiControllers_1.recordAudit)(req, 'CANCEL_CHAPA', `Stopped the Chapa payment for ${invoiceId}`);
    return res.json(await shown(closed === 'PAID' ? await viaChapa(checkPayment(txRef)) : { payment: await repo_1.repos.chapaPayments.findOne({ txRef }) }));
});
/** The booking page of a patient who is not signed in. The reference cannot be guessed. The patient ID goes only to the phone in the patient's file. */
exports.getPublicPayment = (0, clinicalControllers_1.handler)(async (req, res) => {
    let payment = await (0, clinicalControllers_1.findBy)(repo_1.repos.chapaPayments, 'txRef', req.params.txRef, 'Payment');
    let failed = false;
    if (payment.status === 'PENDING' && !(payment.checkedAt > ago(3000))) {
        // While Chapa does not answer, the page keeps waiting.
        const now = await checkPayment(payment.txRef).catch(() => ({ payment, lastTryFailed: false }));
        payment = now.payment;
        failed = !!now.lastTryFailed;
    }
    if (payment.status !== 'PAID')
        return res.json({ status: payment.status, failed });
    const bill = await repo_1.repos.invoices.findOne({ invoiceId: payment.invoiceId });
    const appointment = bill.orderId ? await repo_1.repos.appointments.findOne({ appointmentId: bill.orderId }) : null;
    const texted = appointment && await repo_1.repos.smsMessages.findOne({ appointmentId: appointment.appointmentId, purpose: bookingText_1.BOOKING_PAID, status: 'SENT' });
    return res.json({ status: payment.status, amount: payment.amount, appointmentId: appointment?.appointmentId, date: appointment?.date, timeSlot: appointment?.timeSlot, texted: !!texted, cardUntil: (await (0, card_1.cardOf)(bill.patientId))?.until });
});
/** "Try again" on the booking page: a new link for the same booking. The old one is closed first, so nobody pays twice. */
exports.retryPublicPayment = (0, clinicalControllers_1.handler)(async (req, res) => {
    const { txRef, invoiceId } = await (0, clinicalControllers_1.findBy)(repo_1.repos.chapaPayments, 'txRef', req.params.txRef, 'Payment');
    const { payment: now } = await viaChapa(checkPayment(txRef));
    if (!['PENDING', 'CANCELLED'].includes(now.status))
        return res.json({ txRef, status: now.status });
    // The page may hold an older link of this booking. The one that is open now is what counts.
    const open = await repo_1.repos.chapaPayments.findOne({ invoiceId, status: 'PENDING' });
    const closed = await (0, chapa_1.closeChapaLink)(invoiceId);
    if (closed === 'PAID')
        return res.json({ txRef: open.txRef, status: (await viaChapa(checkPayment(open.txRef))).payment.status });
    if (closed === 'UNKNOWN')
        throw new clinicalControllers_1.HttpError(502, 'Chapa did not answer. Try again.');
    // Asked again here: the booking may have been paid or dropped in the meantime. The hour to pay starts again.
    const { orderId } = await repo_1.repos.invoices.findOne({ invoiceId });
    const waits = !!orderId && await repo_1.repos.appointments.updateOne({ appointmentId: orderId, status: registration_1.AWAITING_PAYMENT }, { createdAt: new Date() });
    const bill = await repo_1.repos.invoices.findOne({ invoiceId, paymentStatus: 'UNPAID' });
    if (!waits || !bill)
        throw new clinicalControllers_1.HttpError(409, 'This booking was dropped, because it was not paid in time. Book again.');
    const payment = await (0, exports.openPayment)(req, bill, money(bill.patientAmount - bill.paidAmount), 'Online booking', true);
    return res.status(201).json({ txRef: payment.txRef, checkoutUrl: payment.checkoutUrl, amount: payment.amount, status: payment.status });
});
/** Records that a person gave the money back. The refund itself is made in the Chapa dashboard or in cash. */
exports.chapaRefunded = (0, clinicalControllers_1.handler)(async (req, res) => {
    const saved = await repo_1.repos.chapaPayments.updateOne({ txRef: req.params.txRef, status: 'REVIEW' }, { status: 'REFUNDED', refundedBy: req.user.name });
    if (!saved)
        throw new clinicalControllers_1.HttpError(409, 'This payment does not need to be given back.');
    await (0, apiControllers_1.recordAudit)(req, 'CHAPA_REFUNDED', `Gave back ${saved.amount} ETB for ${saved.invoiceId}, reference ${saved.reference || saved.txRef}`);
    return res.json(saved);
});
/** Chapa calls this after a payment. Anyone can call it, so it only makes the server ask Chapa. */
exports.chapaCalled = (0, clinicalControllers_1.handler)(async (req, res) => {
    const ref = [req.query.trx_ref, req.query.tx_ref, req.body?.trx_ref, req.body?.tx_ref].find(x => typeof x === 'string');
    if (ref && await repo_1.repos.chapaPayments.findOne({ txRef: ref }))
        await viaChapa(checkPayment(ref));
    return res.json({ received: true });
});
/** A link that came with a booking can be used until the appointment day is over. */
const stillBooked = async (invoiceId) => {
    const bill = await repo_1.repos.invoices.findOne({ invoiceId });
    const appointment = bill?.visitId && await repo_1.repos.appointments.findOne({ visitId: bill.visitId });
    return !!appointment && appointment.date >= (0, hospitalTime_1.localDate)();
};
/** Finds payments whose screen was closed and whose message from Chapa never came. Other links are closed after a day. */
const checkOpenPayments = async () => {
    const recent = await repo_1.repos.chapaPayments.find({ any: [{ status: 'PENDING' }, { status: 'CANCELLED', createdAt: (0, repo_1.atLeast)(ago(7 * 24 * 60 * MINUTE)) }] });
    for (const p of recent) {
        const everyMinute = p.status === 'PENDING' && p.createdAt > ago(60 * MINUTE);
        if (!p.checkoutUrl || p.checkedAt > ago(everyMinute ? MINUTE / 2 : 60 * MINUTE))
            continue;
        const { payment } = await checkPayment(p.txRef);
        if (payment.status === 'PENDING' && p.createdAt < ago(24 * 60 * MINUTE) && !await stillBooked(p.invoiceId))
            await (0, chapa_1.closeChapaLink)(p.invoiceId);
    }
};
let running = false;
const startChapaChecks = () => setInterval(async () => {
    if (running || !(0, chapa_1.chapaStatus)().booking)
        return;
    running = true;
    try {
        await checkOpenPayments();
    }
    catch (err) {
        console.error('[Chapa]', err.message);
    }
    finally {
        running = false;
    }
}, MINUTE).unref();
exports.startChapaChecks = startChapaChecks;
