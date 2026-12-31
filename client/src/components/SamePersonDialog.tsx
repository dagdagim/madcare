import React, { useEffect, useState } from 'react';
import { decidePatientApi, getPatientByIdApi } from '../services/api';
import { Appointment, ICard, Patient, Visit } from '../types';
import { niceDate } from '../clinical/hospitalDay';
import { errorText, notify } from '../utils/notify';
import { Loading } from './Loading';
import { Modal } from './Modal';

type File = { patient: Patient; visits: Visit[]; card: ICard | null };

/** An online booking without a code: reception has the patient in front of them and says which file is theirs. */
export const SamePersonDialog: React.FC<{ appointment: Appointment; onClose: () => void; onDone: () => void }> = ({ appointment: a, onClose, onDone }) => {
  const [files, setFiles] = useState<[File, File] | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let gone = false;
    Promise.all([getPatientByIdApi(a.patientId), getPatientByIdApi(a.possiblePatientId!)]).then(([x, y]) => !gone && setFiles([x.data, y.data]), err => { if (!gone) { notify.error(errorText(err, 'The two files could not be opened.')); onClose(); } });
    return () => { gone = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [a.patientId, a.possiblePatientId]);
  const decide = async (same: boolean) => {
    setBusy(true);
    try {
      const { data } = await decidePatientApi(a.appointmentId, same);
      notify.success(same ? `The booking is now in the file of ${data.patientName}, ${data.patientId}.` : `${a.patientName} keeps a separate file, ${a.patientId}.`);
      onDone();
    } catch (err) {
      notify.error(errorText(err, 'This was not saved.'));
      setBusy(false);
    }
  };
  const [made, older] = files || [];
  const last = older?.visits.find(v => v.status !== 'REGISTERED' && v.status !== 'NO_SHOW');
  const rows: Array<[string, (f: File) => React.ReactNode]> = [
    ['Name', f => f.patient.fullName], ['Phone', f => f.patient.phone], ['Sex and age', f => `${f.patient.gender}, ${f.patient.age}`], ['Patient number', f => f.patient.patientId]
  ];
  return (
    <Modal title="Is this the same person?" onClose={onClose} footer={files && <><button className="btn btn-quiet" disabled={busy} onClick={() => decide(false)}>Different person</button><button className="btn btn-primary" disabled={busy} aria-busy={busy} onClick={() => decide(true)}>Same person, use the older file</button></>}>
      {!made || !older ? <Loading bare label="Opening both files" /> : (
        <div className="space-y-4 text-sm">
          <p>This booking was made online without a code. Compare it with the older file, and ask the patient.</p>
          <table className="w-full"><thead><tr className="text-left"><th /><th className="py-2 pr-3">Typed online</th><th className="py-2">Older file</th></tr></thead>
            <tbody className="divide-y divide-border-gray">{rows.map(([label, show]) => <tr key={label}><th className="hint text-left font-normal py-2 pr-3 align-top">{label}</th><td className="py-2 pr-3 break-words align-top">{show(made)}</td><td className="py-2 break-words align-top">{show(older)}</td></tr>)}
              <tr><th className="hint text-left font-normal py-2 pr-3 align-top">Last visit</th><td className="py-2 pr-3">None</td><td className="py-2">{last ? niceDate(last.registrationDate) : 'None'}</td></tr></tbody></table>
          {older.card && a.date <= older.card.until && <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-900">The card in the older file is valid until {niceDate(older.card.until)}. If this is the same person, the card fee was paid twice.</p>}
        </div>
      )}
    </Modal>
  );
};
