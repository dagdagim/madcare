"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getDisplay = exports.skipPatient = exports.callPatient = void 0;
const repo_1 = require("../config/repo");
const socketHandler_1 = require("../sockets/socketHandler");
const registration_1 = require("../services/registration");
const apiControllers_1 = require("./apiControllers");
const clinicalControllers_1 = require("./clinicalControllers");
const RECENT = 30 * 60000;
/** A call stays big on the waiting-room screen for two minutes. */
const ON_SCREEN = 2 * 60000;
/** Staff press "Call" and the waiting-room screen shows the token. Pressing again repeats the call. */
exports.callPatient = (0, clinicalControllers_1.handler)(async (req, res) => {
    const visit = await (0, clinicalControllers_1.findBy)(repo_1.repos.visits, 'visitId', req.params.id, 'Visit');
    if (registration_1.CLOSED_VISIT.includes(visit.status))
        throw new clinicalControllers_1.HttpError(409, 'This visit is already finished.');
    const room = (0, clinicalControllers_1.text)(req.body.room).slice(0, 40);
    if (!room)
        throw new clinicalControllers_1.HttpError(400, 'Set your room name first.');
    const calledAt = new Date();
    await repo_1.repos.visits.updateOne({ visitId: visit.visitId }, { calledTo: room, calledAt, skippedAt: null });
    (0, socketHandler_1.emitCall)({ token: visit.queueToken, room, calledAt });
    (0, socketHandler_1.emitEvent)('queue-update', { visitId: visit.visitId, status: visit.status, message: `${visit.patientName} was called to ${room}` });
    await (0, apiControllers_1.recordAudit)(req, 'CALL_PATIENT', `Called token ${visit.queueToken} to ${room}`, visit.patientId);
    return res.json({ token: visit.queueToken, room, calledAt });
});
/** The patient did not come. They stay in the queue, behind the people who are waiting now, and can be called again. */
exports.skipPatient = (0, clinicalControllers_1.handler)(async (req, res) => {
    const visit = await (0, clinicalControllers_1.findBy)(repo_1.repos.visits, 'visitId', req.params.id, 'Visit');
    if (!visit.calledAt || registration_1.CLOSED_VISIT.includes(visit.status))
        throw new clinicalControllers_1.HttpError(409, 'Call the patient first.');
    if (Date.now() - new Date(visit.calledAt).getTime() < ON_SCREEN)
        throw new clinicalControllers_1.HttpError(409, 'Give the patient two minutes to come.');
    const updated = await repo_1.repos.visits.updateOne({ visitId: visit.visitId }, { skippedAt: new Date() });
    (0, socketHandler_1.emitEvent)('queue-update', { visitId: visit.visitId, status: visit.status, message: `Token ${visit.queueToken} did not come and waits again` });
    await (0, apiControllers_1.recordAudit)(req, 'SKIP_PATIENT', `Token ${visit.queueToken} did not come to ${visit.calledTo}`, visit.patientId);
    return res.json(updated);
});
/** Public, so a TV needs no sign-in. It must never carry a name, a reason or a patient number. */
exports.getDisplay = (0, clinicalControllers_1.handler)(async (_req, res) => {
    const visits = await repo_1.repos.visits.find({ status: (0, repo_1.noneOf)(registration_1.CLOSED_VISIT) });
    const called = visits.filter(v => v.calledAt && Date.now() - new Date(v.calledAt).getTime() < RECENT)
        .sort((a, b) => new Date(b.calledAt).getTime() - new Date(a.calledAt).getTime())
        .map(v => ({ token: v.queueToken, room: v.calledTo, calledAt: v.calledAt }));
    const count = (...statuses) => visits.filter(v => statuses.includes(v.status)).length;
    return res.json({
        // The screen compares with this clock, because the clock of a TV is often wrong.
        calls: called.slice(0, 12), now: new Date(), onScreen: ON_SCREEN,
        waiting: { triage: count('WAITING_TRIAGE'), doctor: count('WAITING_DOCTOR', 'TRIAGE_COMPLETED', 'DOCTOR_REVIEW'), pharmacy: count('PHARMACY') }
    });
});
