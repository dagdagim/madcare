import React, { useEffect, useState } from 'react';
import { Printer, Send } from 'lucide-react';
import { getPatientNumberApi, textPatientNumberApi } from '../services/api';
import { IPatientNumber, IWaiting, Patient } from '../types';
import { dateAndTime, niceDate } from '../clinical/hospitalDay';
import { errorText, notify } from '../utils/notify';
import { Modal } from './Modal';
import { QrCode } from './QrCode';

/** Black on white and 72 mm wide, for a receipt printer or the corner of an A4 sheet. */
export const PatientSlip: React.FC<{ patient: Patient; waiting?: IWaiting | null }> = ({ patient, waiting }) => (
  <div data-print className="slip mx-auto bg-white text-black text-center border border-border-gray p-4">
    <style>{'@page { margin: 4mm }'}</style>
    <p className="font-bold">MediCare General Hospital</p>
    {waiting && <div className="border-y border-dashed border-black my-2 py-2">
      <p className="text-sm">Waiting number <span lang="am">የተራ ቁጥር</span></p>
      <p className="text-4xl font-bold tabular leading-tight">{waiting.token}</p>
      <p className="text-sm">{dateAndTime(waiting.since)}</p>
      <p className="text-sm break-words">{waiting.department}{waiting.doctor && `, ${waiting.doctor}`}</p>
      <p className="text-sm mt-1">Wait until the screen shows this number.<span lang="am" className="block">ይህ ቁጥር በስክሪኑ ላይ እስኪታይ ይጠብቁ።</span></p>
    </div>}
    <QrCode value={patient.patientId} className="w-40 h-40 mx-auto my-1" />
    {waiting && <p className="text-sm">Patient number <span lang="am">የታካሚ ቁጥር</span></p>}
    <p className="slip-number font-bold tabular leading-tight">{patient.patientId}</p>
    <p className="text-lg font-bold leading-tight mt-1 break-words">{patient.fullName}</p>
    <p className="text-sm mt-2">Phone: {patient.phone}</p>
    <p className="text-sm">Registered: {niceDate(patient.registrationDate)}</p>
    <p className="text-sm mt-2 pt-2 border-t border-dashed border-black">Bring this slip each time you come.<span lang="am" className="block">ሲመጡ ይህን ወረቀት ይዘው ይምጡ።</span></p>
  </div>
);

/** How the patient gets their number: a text message, a paper slip, or both. */
export const PatientNumberDialog: React.FC<{ patient: Patient; onClose: () => void }> = ({ patient, onClose }) => {
  const [info, setInfo] = useState<IPatientNumber | null>(null);
  const [failed, setFailed] = useState('');
  const [sms, setSms] = useState(false);
  const [print, setPrint] = useState(true);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let gone = false;
    getPatientNumberApi(patient.patientId)
      .then(({ data }) => { if (!gone) { setInfo(data); setSms(data.ready && data.phoneOk && (!data.last || (!!data.waiting && data.last.at < data.waiting.since))); } })
      .catch(err => !gone && setFailed(errorText(err, 'SMS cannot be checked right now.')));
    return () => { gone = true; };
  }, [patient.patientId]);

  const canText = !!info?.ready && info.phoneOk;
  const why = failed || (!info ? 'Checking…' : !info.ready ? 'SMS is not set up yet. Print the slip.' : !info.phoneOk ? `${patient.phone} is not a mobile number.` : info.test ? `Test mode: nothing really reaches ${patient.phone}.` : `To ${patient.phone}`);
  const give = async () => {
    setBusy(true);
    let sent = true;
    if (sms) {
      try {
        const { data } = await textPatientNumberApi(patient.patientId);
        notify.success(data.status === 'TEST' ? 'Test message written to the log. Nobody received it.' : `${info?.waiting ? 'Patient number and waiting number' : 'Patient number'} sent to ${patient.phone}.`);
      } catch (err) {
        sent = false;
        notify.error(errorText(err, 'The SMS was not sent. Print the slip instead.'));
      }
    }
    setBusy(false);
    if (!sent) setSms(false);
    // The slip must stay on the page until the printer has it: a phone goes on before printing is done.
    if (sent && print) addEventListener('afterprint', onClose, { once: true });
    if (print) window.print();
    else if (sent) onClose();
  };

  return (
    <Modal title={info?.waiting ? `Waiting number ${info.waiting.token}` : 'Give the patient their number'} onClose={onClose} footer={<><button className="btn btn-quiet" onClick={onClose}>Not now</button>
      <button className="btn btn-primary" disabled={busy || (!info && !failed) || (!sms && !print)} aria-busy={busy} onClick={give}>{sms ? <Send className="w-4 h-4" /> : <Printer className="w-4 h-4" />}{sms && print ? 'Send SMS and print slip' : sms ? 'Send SMS' : 'Print slip'}</button></>}>
      <div className="space-y-4">
        <fieldset className="grid sm:grid-cols-2 gap-3" data-noprint><legend className="sr-only">How to give the number</legend>
          <label className={`flex gap-3 rounded-xl border p-3 text-sm ${canText ? 'cursor-pointer' : 'text-muted-navy'} ${sms ? 'border-brand-600 bg-brand-50' : 'border-border-gray'}`}><input type="checkbox" className="w-5 h-5 mt-0.5 accent-brand-600 shrink-0" disabled={!canText} checked={sms} onChange={e => setSms(e.target.checked)} /><span><strong className="block">SMS</strong>{why}{info?.last && <span className="block hint">{info.last.status === 'FAILED' ? 'Last try failed' : info.last.status === 'TEST' ? 'Test made' : 'Already sent'}, {dateAndTime(info.last.at)}</span>}</span></label>
          <label className={`flex gap-3 rounded-xl border p-3 text-sm cursor-pointer ${print ? 'border-brand-600 bg-brand-50' : 'border-border-gray'}`}><input type="checkbox" className="w-5 h-5 mt-0.5 accent-brand-600 shrink-0" checked={print} onChange={e => setPrint(e.target.checked)} /><span><strong className="block">Printed slip</strong>Receipt printer or A4</span></label>
        </fieldset>
        {sms && info && <p className="max-w-sm rounded-2xl rounded-bl-sm bg-soft-gray border border-border-gray p-3.5 text-sm whitespace-pre-line" data-noprint>{info.text}</p>}
        <div className={print ? '' : 'hidden'}><PatientSlip patient={patient} waiting={info?.waiting} /></div>
      </div>
    </Modal>
  );
};
