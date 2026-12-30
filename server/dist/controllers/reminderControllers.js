"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.runReminders = exports.getReminders = exports.startReminders = exports.sendDueReminders = exports.reminderText = void 0;
const repo_1 = require("../config/repo");
const hospitalTime_1 = require("../config/hospitalTime");
const sms_1 = require("../services/sms");
const apiControllers_1 = require("./apiControllers");
const clinicalControllers_1 = require("./clinicalControllers");
const HOSPITAL = 'MediCare General Hospital';
const MAX_ATTEMPTS = 3;
const SEND_FROM_HOUR = 10, SEND_UNTIL_HOUR = 20;
/** Ethiopian clocks count from sunrise: 9:00 AM is 3 o'clock in the morning. */
const amharicTime = (slot) => {
    const m = slot.match(/(\d+):(\d+)\s*(AM|PM)?/i);
    if (!m)
        return slot;
    const hour = (Number(m[1]) % 12) + (/pm/i.test(m[3] || '') ? 12 : 0);
    const part = hour < 6 ? 'ሌሊት' : hour < 12 ? 'ጠዋት' : hour < 18 ? 'ከሰዓት' : 'ማታ';
    return `${part} ${(hour + 6) % 12 || 12}:${m[2]}`;
};
/** Texts can be read by other people, so the message leaves out the department and the reason. */
const reminderText = (a) => `${HOSPITAL}: you have an appointment on ${a.date} at ${a.timeSlot}.${process.env.HOSPITAL_PHONE ? ` To change it, call ${process.env.HOSPITAL_PHONE}.` : ''}\nቀጠሮዎ ነገ ${amharicTime(a.timeSlot)} ነው።`;
exports.reminderText = reminderText;
const tomorrows = async () => (await repo_1.repos.appointments.find({ date: (0, hospitalTime_1.addDays)((0, hospitalTime_1.localDate)(), 1), status: 'Scheduled' }));
const sendDueReminders = async () => {
    const result = { sent: 0, failed: 0 };
    for (const a of await tomorrows()) {
        if ((a.reminderAttempts || 0) >= MAX_ATTEMPTS)
            continue;
        // Claim it first, so two servers or two clicks cannot send the same reminder twice.
        const claimed = await repo_1.repos.appointments.updateOne({ appointmentId: a.appointmentId, reminderStatus: (0, repo_1.oneOf)([null, 'FAILED']) }, { reminderStatus: 'SENDING', reminderAttempts: (a.reminderAttempts || 0) + 1 });
        if (!claimed)
            continue;
        const patient = await repo_1.repos.patients.findOne({ patientId: a.patientId });
        const message = await (0, sms_1.sendSms)({ to: patient?.phone || '', text: (0, exports.reminderText)(a), purpose: 'APPOINTMENT_REMINDER', patientId: a.patientId, appointmentId: a.appointmentId });
        await repo_1.repos.appointments.updateOne({ appointmentId: a.appointmentId }, { reminderStatus: message.status, reminderAt: new Date() });
        result[message.status === 'FAILED' ? 'failed' : 'sent']++;
    }
    return result;
};
exports.sendDueReminders = sendDueReminders;
let running = false;
const startReminders = () => setInterval(async () => {
    const hour = (0, hospitalTime_1.localHour)();
    if (running || !(0, sms_1.smsStatus)().ready || hour < SEND_FROM_HOUR || hour >= SEND_UNTIL_HOUR)
        return;
    running = true;
    try {
        const { sent, failed } = await (0, exports.sendDueReminders)();
        if (sent || failed)
            console.log(`[Reminders] ${sent} sent, ${failed} failed`);
    }
    catch (err) {
        console.error('[Reminders]', err);
    }
    finally {
        running = false;
    }
}, 10 * 60000).unref();
exports.startReminders = startReminders;
exports.getReminders = (0, clinicalControllers_1.handler)(async (_req, res) => {
    const list = await tomorrows();
    const patients = await repo_1.repos.patients.find({ patientId: (0, repo_1.oneOf)(list.map(a => a.patientId)) });
    const messages = await repo_1.repos.smsMessages.find({ purpose: 'APPOINTMENT_REMINDER' });
    return res.json({
        ...(0, sms_1.smsStatus)(), date: (0, hospitalTime_1.addDays)((0, hospitalTime_1.localDate)(), 1), sendsFrom: SEND_FROM_HOUR, sendsUntil: SEND_UNTIL_HOUR,
        appointments: list.map(a => {
            const phone = patients.find(p => p.patientId === a.patientId)?.phone || '';
            return { appointmentId: a.appointmentId, patientName: a.patientName, timeSlot: a.timeSlot, phone, phoneOk: !!(0, sms_1.mobileNumber)(phone), status: a.reminderStatus || null, error: messages.find(m => m.appointmentId === a.appointmentId)?.error };
        }),
        example: (0, exports.reminderText)({ date: (0, hospitalTime_1.addDays)((0, hospitalTime_1.localDate)(), 1), timeSlot: '09:00 AM' })
    });
});
exports.runReminders = (0, clinicalControllers_1.handler)(async (req, res) => {
    if (!(0, sms_1.smsStatus)().ready)
        throw new clinicalControllers_1.HttpError(409, 'SMS is not set up yet, so nothing was sent.');
    const result = await (0, exports.sendDueReminders)();
    await (0, apiControllers_1.recordAudit)(req, 'SEND_REMINDERS', `Sent ${result.sent} appointment reminders, ${result.failed} failed`);
    return res.json(result);
});
