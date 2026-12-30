import React, { useCallback, useEffect, useState } from 'react';
import { Send } from 'lucide-react';
import { getRemindersApi, runRemindersApi } from '../services/api';
import { IReminders } from '../types';
import { Loading } from '../components/Loading';
import { Modal } from '../components/Modal';
import { useAuth } from '../context/AuthContext';
import { errorText, notify } from '../utils/notify';

const STATUS: Record<string, [string, string]> = {
  SENT: ['Sent', 'text-green-800'], TEST: ['Test only, not sent', 'text-amber-900'], FAILED: ['Not sent', 'text-rose-800'], SENDING: ['Sending', 'text-muted-navy']
};
const SETTINGS: Array<[string, string]> = [
  ['SMS_PROVIDER', 'http to send, test to try it without sending'], ['SMS_URL', 'the address of your SMS company'], ['SMS_HEADERS', 'your key, as the company describes it'],
  ['SMS_BODY', 'the message format the company expects'], ['SMS_SENDER', 'your approved sender name'], ['HOSPITAL_PHONE', 'the number patients call to change a booking']
];

/** Tomorrow's text messages: what is set up, who gets one, and what happened to each. */
export const RemindersDialog: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { user } = useAuth();
  const [data, setData] = useState<IReminders | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const load = useCallback(() => getRemindersApi().then(r => { setData(r.data); setError(''); }).catch(err => setError(errorText(err, 'The reminders could not be loaded.'))), []);
  useEffect(() => { load(); }, [load]);

  const waiting = data?.appointments.filter(a => a.phoneOk && (!a.status || a.status === 'FAILED')).length || 0;
  const send = async () => {
    setBusy(true);
    try {
      const { data: r } = await runRemindersApi();
      notify.success(`${r.sent} sent${r.failed ? `, ${r.failed} not sent` : ''}.`);
    } catch (err) {
      notify.error(errorText(err, 'The reminders were not sent.'));
    } finally {
      await load();
      setBusy(false);
    }
  };

  return (
    <Modal wide title="Appointment reminders by SMS" onClose={onClose} footer={<><button className="btn btn-quiet" onClick={onClose}>Close</button>{data?.ready && <button className="btn btn-primary" disabled={busy || !waiting} aria-busy={busy} onClick={send}><Send className="w-4 h-4" />{busy ? 'Sending…' : data.provider === 'test' ? `Test ${waiting} now` : `Send ${waiting} now`}</button>}</>}>
      {error && <p className="text-sm text-rose-800">{error} <button className="underline font-semibold" onClick={load}>Try again</button></p>}
      {!data ? !error && <Loading bare rows={3} /> : (
        <div className="space-y-5">
          {!data.ready ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 text-amber-900 p-4 text-sm space-y-2">
              <p><strong>SMS is not set up yet, so nothing is sent.</strong> {!data.known ? `“${data.provider}” is not a known provider.` : ''}</p>
              {user?.role === 'receptionist' ? <p>Call these patients, or ask the administrator to set up SMS.</p> : <>
                <p>Choose an SMS company, then add these settings on the server and restart it:</p>
                <ul className="space-y-1">{SETTINGS.map(([k, v]) => <li key={k}><code className="font-bold">{k}</code>: {v}</li>)}</ul>
              </>}
            </div>
          ) : <p className="text-sm">{data.provider === 'test' ? 'Test mode: messages are written to the log and nobody receives them.' : `Messages go out by themselves the day before, between ${data.sendsFrom}:00 and ${data.sendsUntil}:00.`}</p>}

          <section><h3 className="font-bold">Appointments on {new Date(`${data.date}T12:00`).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</h3>
            <ul className="divide-y divide-border-gray">
              {data.appointments.map(a => { const [label, tone] = a.status ? STATUS[a.status] || [a.status, ''] : ['Waiting', 'text-muted-navy']; return (
                <li key={a.appointmentId} className="py-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                  <strong className="w-20 tabular">{a.timeSlot}</strong><span className="flex-1 basis-40">{a.patientName}<span className="block hint">{a.phone || 'No phone number'}</span></span>
                  {!a.phoneOk ? <span className="text-xs font-semibold text-rose-800">Not a mobile number. Call the patient.</span> : <span className={`text-xs font-semibold ${tone}`}>{label}{a.status === 'FAILED' && a.error ? `: ${a.error}` : ''}</span>}
                </li>); })}
              {!data.appointments.length && <li className="py-6 text-center text-sm text-muted-navy">No appointments are booked for tomorrow.</li>}
            </ul>
          </section>
          <section><h3 className="label">What the patient receives</h3><p className="max-w-sm rounded-2xl rounded-bl-sm bg-soft-gray border border-border-gray p-3.5 text-sm whitespace-pre-line">{data.example}</p><p className="hint mt-1.5">It leaves out the department and the reason, because other people may read the phone.</p></section>
        </div>
      )}
    </Modal>
  );
};
