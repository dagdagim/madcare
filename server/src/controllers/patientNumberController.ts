import { atLeast, repos } from '../config/repo';
import { mobileNumber, sendSms, smsStatus } from '../services/sms';
import { recordAudit } from './apiControllers';
import { handler, HttpError } from './clinicalControllers';

const PURPOSE = 'PATIENT_NUMBER';
const AGAIN_AFTER = 60000;

/** Only the name and the number: a text can be read by other people, so it says nothing about health. */
export const patientNumberText = (p: { fullName: string; patientId: string }) =>
  `MediCare General Hospital: ${p.fullName}, your patient number is ${p.patientId}. Show this message at reception when you come.${process.env.HOSPITAL_PHONE ? ` Call: ${process.env.HOSPITAL_PHONE}.` : ''}\nየታካሚ ቁጥርዎ ${p.patientId} ነው። ሲመጡ ይህን መልእክት ለእንግዳ መቀበያ ያሳዩ።`;

const find = async (id: string) => {
  const patient = await repos.patients.findOne({ patientId: id });
  if (!patient) throw new HttpError(404, 'This patient was not found.');
  return patient;
};

/** What reception needs to know before choosing: can a text be sent, what does it say, and was one sent already. */
export const getPatientNumber = handler(async (req, res) => {
  const patient = await find(req.params.id);
  const { provider, ready } = smsStatus();
  const last = (await repos.smsMessages.find({ patientId: patient.patientId, purpose: PURPOSE }, { limit: 1 }))[0];
  return res.json({ ready, test: provider === 'test', phoneOk: !!mobileNumber(patient.phone), text: patientNumberText(patient), last: last ? { status: last.status, at: last.createdAt } : null });
});

const sending = new Set<string>();
export const textPatientNumber = handler(async (req, res) => {
  const patient = await find(req.params.id);
  if (!smsStatus().ready) throw new HttpError(409, 'SMS is not set up yet, so nothing was sent. Print the slip instead.');
  if (!mobileNumber(patient.phone)) throw new HttpError(400, 'This is not an Ethiopian mobile number. Print the slip instead.');
  if (sending.has(patient.patientId)) throw new HttpError(409, 'The message is being sent.');
  sending.add(patient.patientId); // Two clicks must not send, and cost, two messages.
  try {
    const recent = await repos.smsMessages.find({ patientId: patient.patientId, purpose: PURPOSE, createdAt: atLeast(new Date(Date.now() - AGAIN_AFTER)) });
    if (recent.some(m => m.status !== 'FAILED')) throw new HttpError(409, 'This message was sent less than a minute ago.');
    const message = await sendSms({ to: patient.phone, text: patientNumberText(patient), purpose: PURPOSE, patientId: patient.patientId });
    await recordAudit(req, 'SEND_PATIENT_NUMBER', `Patient number ${patient.patientId} by SMS: ${message.status}`, patient.patientId);
    if (message.status === 'FAILED') throw new HttpError(502, `The SMS was not sent. ${message.error} Print the slip instead.`);
    return res.json({ status: message.status });
  } finally {
    sending.delete(patient.patientId);
  }
});
