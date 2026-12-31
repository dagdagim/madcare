import { noneOf, repos } from '../config/repo';
import { emitCall, emitEvent } from '../sockets/socketHandler';
import { CLOSED_VISIT } from '../services/registration';
import { recordAudit } from './apiControllers';
import { findBy, handler, HttpError, text } from './clinicalControllers';

const RECENT = 30 * 60000;
/** A call stays big on the waiting-room screen for two minutes. */
const ON_SCREEN = 2 * 60000;

/** Staff press "Call" and the waiting-room screen shows the token. Pressing again repeats the call. */
export const callPatient = handler(async (req, res) => {
  const visit = await findBy(repos.visits, 'visitId', req.params.id, 'Visit');
  if (CLOSED_VISIT.includes(visit.status)) throw new HttpError(409, 'This visit is already finished.');
  const room = text(req.body.room).slice(0, 40);
  if (!room) throw new HttpError(400, 'Set your room name first.');
  const calledAt = new Date();
  await repos.visits.updateOne({ visitId: visit.visitId }, { calledTo: room, calledAt, skippedAt: null });
  emitCall({ token: visit.queueToken, room, calledAt });
  emitEvent('queue-update', { visitId: visit.visitId, status: visit.status, message: `${visit.patientName} was called to ${room}` });
  await recordAudit(req, 'CALL_PATIENT', `Called token ${visit.queueToken} to ${room}`, visit.patientId);
  return res.json({ token: visit.queueToken, room, calledAt });
});

/** The patient did not come. They stay in the queue, behind the people who are waiting now, and can be called again. */
export const skipPatient = handler(async (req, res) => {
  const visit = await findBy(repos.visits, 'visitId', req.params.id, 'Visit');
  if (!visit.calledAt || CLOSED_VISIT.includes(visit.status)) throw new HttpError(409, 'Call the patient first.');
  if (Date.now() - new Date(visit.calledAt).getTime() < ON_SCREEN) throw new HttpError(409, 'Give the patient two minutes to come.');
  const updated = await repos.visits.updateOne({ visitId: visit.visitId }, { skippedAt: new Date() });
  emitEvent('queue-update', { visitId: visit.visitId, status: visit.status, message: `Token ${visit.queueToken} did not come and waits again` });
  await recordAudit(req, 'SKIP_PATIENT', `Token ${visit.queueToken} did not come to ${visit.calledTo}`, visit.patientId);
  return res.json(updated);
});

/** Public, so a TV needs no sign-in. It must never carry a name, a reason or a patient number. */
export const getDisplay = handler(async (_req, res) => {
  const visits = await repos.visits.find({ status: noneOf(CLOSED_VISIT) });
  const called = visits.filter(v => v.calledAt && Date.now() - new Date(v.calledAt).getTime() < RECENT)
    .sort((a, b) => new Date(b.calledAt).getTime() - new Date(a.calledAt).getTime())
    .map(v => ({ token: v.queueToken, room: v.calledTo, calledAt: v.calledAt }));
  const count = (...statuses: string[]) => visits.filter(v => statuses.includes(v.status)).length;
  return res.json({
    // The screen compares with this clock, because the clock of a TV is often wrong.
    calls: called.slice(0, 12), now: new Date(), onScreen: ON_SCREEN,
    waiting: { triage: count('WAITING_TRIAGE'), doctor: count('WAITING_DOCTOR', 'TRIAGE_COMPLETED', 'DOCTOR_REVIEW'), pharmacy: count('PHARMACY') }
  });
});
