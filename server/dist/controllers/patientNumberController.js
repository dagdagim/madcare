"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.textPatientNumber = exports.getPatientNumber = exports.patientNumberText = void 0;
const repo_1 = require("../config/repo");
const sms_1 = require("../services/sms");
const apiControllers_1 = require("./apiControllers");
const clinicalControllers_1 = require("./clinicalControllers");
const PURPOSE = 'PATIENT_NUMBER';
const AGAIN_AFTER = 60000;
/** Only the name and the number: a text can be read by other people, so it says nothing about health. */
const patientNumberText = (p) => `MediCare General Hospital: ${p.fullName}, your patient number is ${p.patientId}. Show this message at reception when you come.${process.env.HOSPITAL_PHONE ? ` Call: ${process.env.HOSPITAL_PHONE}.` : ''}\nየታካሚ ቁጥርዎ ${p.patientId} ነው። ሲመጡ ይህን መልእክት ለእንግዳ መቀበያ ያሳዩ።`;
exports.patientNumberText = patientNumberText;
const find = async (id) => {
    const patient = await repo_1.repos.patients.findOne({ patientId: id });
    if (!patient)
        throw new clinicalControllers_1.HttpError(404, 'This patient was not found.');
    return patient;
};
/** What reception needs to know before choosing: can a text be sent, what does it say, and was one sent already. */
exports.getPatientNumber = (0, clinicalControllers_1.handler)(async (req, res) => {
    const patient = await find(req.params.id);
    const { provider, ready } = (0, sms_1.smsStatus)();
    const last = (await repo_1.repos.smsMessages.find({ patientId: patient.patientId, purpose: PURPOSE }, { limit: 1 }))[0];
    return res.json({ ready, test: provider === 'test', phoneOk: !!(0, sms_1.mobileNumber)(patient.phone), text: (0, exports.patientNumberText)(patient), last: last ? { status: last.status, at: last.createdAt } : null });
});
const sending = new Set();
exports.textPatientNumber = (0, clinicalControllers_1.handler)(async (req, res) => {
    const patient = await find(req.params.id);
    if (!(0, sms_1.smsStatus)().ready)
        throw new clinicalControllers_1.HttpError(409, 'SMS is not set up yet, so nothing was sent. Print the slip instead.');
    if (!(0, sms_1.mobileNumber)(patient.phone))
        throw new clinicalControllers_1.HttpError(400, 'This is not an Ethiopian mobile number. Print the slip instead.');
    if (sending.has(patient.patientId))
        throw new clinicalControllers_1.HttpError(409, 'The message is being sent.');
    sending.add(patient.patientId); // Two clicks must not send, and cost, two messages.
    try {
        const recent = await repo_1.repos.smsMessages.find({ patientId: patient.patientId, purpose: PURPOSE, createdAt: (0, repo_1.atLeast)(new Date(Date.now() - AGAIN_AFTER)) });
        if (recent.some(m => m.status !== 'FAILED'))
            throw new clinicalControllers_1.HttpError(409, 'This message was sent less than a minute ago.');
        const message = await (0, sms_1.sendSms)({ to: patient.phone, text: (0, exports.patientNumberText)(patient), purpose: PURPOSE, patientId: patient.patientId });
        await (0, apiControllers_1.recordAudit)(req, 'SEND_PATIENT_NUMBER', `Patient number ${patient.patientId} by SMS: ${message.status}`, patient.patientId);
        if (message.status === 'FAILED')
            throw new clinicalControllers_1.HttpError(502, `The SMS was not sent. ${message.error} Print the slip instead.`);
        return res.json({ status: message.status });
    }
    finally {
        sending.delete(patient.patientId);
    }
});
