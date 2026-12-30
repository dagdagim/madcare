import { oneOf, repos } from '../config/repo';
import { addDays, localDate, localHour } from '../config/hospitalTime';
import { mobileNumber, sendSms, smsStatus } from '../services/sms';
import { recordAudit } from './apiControllers';
import { handler, HttpError } from './clinicalControllers';

const HOSPITAL = 'MediCare General Hospital';
const MAX_ATTEMPTS = 3;
const SEND_FROM_HOUR = 10, SEND_UNTIL_HOUR = 20;

/** Ethiopian clocks count from sunrise: 9:00 AM is 3 o'clock in the morning. */
const amharicTime = (slot: string) => {
  const m = slot.match(/(\d+):(\d+)\s*(AM|PM)?/i);
  if (!m) return slot;
  const hour = (Number(m[1]) % 12) + (/pm/i.test(m[3] || '') ? 12 : 0);
  const part = hour < 6 ? 'ሌሊት' : hour < 12 ? 'ጠዋት' : hour < 18 ? 'ከሰዓት' : 'ማታ';
  return `${part} ${(hour + 6) % 12 || 12}:${m[2]}`;
};

/** Texts can be read by other people, so the message leaves out the department and the reason. */
export const reminderText = (a: any) =>
  `${HOSPITAL}: you have an appointment on ${a.date} at ${a.timeSlot}.${process.env.HOSPITAL_PHONE ? ` To change it, call ${process.env.HOSPITAL_PHONE}.` : ''}\nቀጠሮዎ ነገ ${amharicTime(a.timeSlot)} ነው።`;

const tomorrows = async () => (await repos.appointments.find({ date: addDays(localDate(), 1), status: 'Scheduled' }));

export const sendDueReminders = async () => {
  const result = { sent: 0, failed: 0 };
  for (const a of await tomorrows()) {
    if ((a.reminderAttempts || 0) >= MAX_ATTEMPTS) continue;
    // Claim it first, so two servers or two clicks cannot send the same reminder twice.
    const claimed = await repos.appointments.updateOne({ appointmentId: a.appointmentId, reminderStatus: oneOf([null, 'FAILED']) }, { reminderStatus: 'SENDING', reminderAttempts: (a.reminderAttempts || 0) + 1 });
    if (!claimed) continue;
    const patient = await repos.patients.findOne({ patientId: a.patientId });
    const message = await sendSms({ to: patient?.phone || '', text: reminderText(a), purpose: 'APPOINTMENT_REMINDER', patientId: a.patientId, appointmentId: a.appointmentId });
    await repos.appointments.updateOne({ appointmentId: a.appointmentId }, { reminderStatus: message.status, reminderAt: new Date() });
    result[message.status === 'FAILED' ? 'failed' : 'sent']++;
  }
  return result;
};

let running = false;
export const startReminders = () => setInterval(async () => {
  const hour = localHour();
  if (running || !smsStatus().ready || hour < SEND_FROM_HOUR || hour >= SEND_UNTIL_HOUR) return;
  running = true;
  try {
    const { sent, failed } = await sendDueReminders();
    if (sent || failed) console.log(`[Reminders] ${sent} sent, ${failed} failed`);
  } catch (err) {
    console.error('[Reminders]', err);
  } finally {
    running = false;
  }
}, 10 * 60000).unref();

export const getReminders = handler(async (_req, res) => {
  const list = await tomorrows();
  const patients = await repos.patients.find({ patientId: oneOf(list.map(a => a.patientId)) });
  const messages = await repos.smsMessages.find({ purpose: 'APPOINTMENT_REMINDER' });
  return res.json({
    ...smsStatus(), date: addDays(localDate(), 1), sendsFrom: SEND_FROM_HOUR, sendsUntil: SEND_UNTIL_HOUR,
    appointments: list.map(a => {
      const phone = patients.find(p => p.patientId === a.patientId)?.phone || '';
      return { appointmentId: a.appointmentId, patientName: a.patientName, timeSlot: a.timeSlot, phone, phoneOk: !!mobileNumber(phone), status: a.reminderStatus || null, error: messages.find(m => m.appointmentId === a.appointmentId)?.error };
    }),
    example: reminderText({ date: addDays(localDate(), 1), timeSlot: '09:00 AM' })
  });
});

export const runReminders = handler(async (req, res) => {
  if (!smsStatus().ready) throw new HttpError(409, 'SMS is not set up yet, so nothing was sent.');
  const result = await sendDueReminders();
  await recordAudit(req, 'SEND_REMINDERS', `Sent ${result.sent} appointment reminders, ${result.failed} failed`);
  return res.json(result);
});
