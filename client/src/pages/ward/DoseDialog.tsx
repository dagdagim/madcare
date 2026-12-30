import React, { useState } from 'react';
import { AlertTriangle, Check, X, Ban } from 'lucide-react';
import { recordDoseApi } from '../../services/api';
import { DoseStatus, IDose } from '../../types';
import { Modal } from '../../components/Modal';
import { known } from '../../clinical/pathway';
import { clock, dateAndTime, dayName, hospitalDate } from '../../clinical/hospitalDay';
import { errorText, notify } from '../../utils/notify';

export interface DoseTarget { orderNo: string; medicineName: string; dose: string; route: string; instructions?: string; patientName: string; place: string; allergies: string[]; when?: IDose }

const CHOICES: Array<{ id: DoseStatus; label: string; icon: typeof Check; on: string }> = [
  { id: 'GIVEN', label: 'Given', icon: Check, on: 'bg-green-700 border-green-700 text-white' },
  { id: 'REFUSED', label: 'Refused', icon: Ban, on: 'bg-amber-700 border-amber-700 text-white' },
  { id: 'MISSED', label: 'Missed', icon: X, on: 'bg-rose-700 border-rose-700 text-white' }
];
const REASONS: Record<DoseStatus, string[]> = {
  GIVEN: [], REFUSED: ['Patient did not want it', 'Patient vomited', 'Family refused'], MISSED: ['Out of stock', 'Patient was at a test or theatre', 'Held on the doctor’s advice', 'No working IV line']
};
const WORD: Record<DoseStatus, string> = { GIVEN: 'Given', REFUSED: 'Refused', MISSED: 'Missed' };

/** Nurses record a dose here. A recorded dose can only be corrected, and the first entry is kept. */
export const DoseDialog: React.FC<{ target: DoseTarget; canRecord: boolean; onClose: () => void; onSaved: () => void | Promise<void> }> = ({ target, canRecord, onClose, onSaved }) => {
  const record = target.when?.record;
  const [correcting, setCorrecting] = useState(false);
  const [status, setStatus] = useState<DoseStatus | ''>('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const editing = canRecord && (!record || correcting);
  const needsReason = correcting || status === 'MISSED' || status === 'REFUSED';
  const allergies = known(target.allergies);
  const planned = target.when && `${dayName(hospitalDate(target.when.scheduledFor))} at ${clock(target.when.scheduledFor)}`;

  const save = async () => {
    setBusy(true);
    try {
      await recordDoseApi(target.orderNo, { status, reason: reason.trim(), scheduledFor: target.when?.scheduledFor, ...(correcting ? { correct: true } : {}) });
      notify.success(`${target.medicineName} for ${target.patientName}: ${WORD[status as DoseStatus].toLowerCase()}.`);
      await onSaved();
    } catch (err) {
      notify.error(errorText(err, 'The dose was not saved.'));
      setBusy(false);
    }
  };

  return (
    <Modal title={record && !correcting ? 'Dose record' : correcting ? 'Correct this record' : 'Record a dose'} onClose={onClose} footer={editing
      ? <><button className="btn btn-quiet" onClick={onClose}>Cancel</button><button className="btn btn-primary" disabled={busy || !status || (needsReason && reason.trim().length < 3)} aria-busy={busy} onClick={save}>{busy ? 'Saving…' : correcting ? 'Save correction' : 'Save'}</button></>
      : <>{canRecord && record && <button className="btn btn-quiet" onClick={() => setCorrecting(true)}>Correct this record</button>}<button className="btn btn-primary" onClick={onClose}>Close</button></>}>
      <div className="space-y-4">
        <div><p className="text-xl font-bold">{target.patientName}</p><p className="hint">{target.place}</p></div>
        {allergies.length > 0 && <p className="flex gap-2 text-sm bg-rose-50 text-rose-900 border border-rose-300 rounded-xl p-3"><AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" /><span><strong>Allergic to</strong> {allergies.join(', ')}</span></p>}
        <dl className="grid grid-cols-2 gap-3 text-sm">
          <div className="col-span-2"><dt className="hint">Medicine</dt><dd className="text-lg font-bold">{target.medicineName}</dd></div>
          <div><dt className="hint">Dose</dt><dd className="font-bold">{target.dose}</dd></div>
          <div><dt className="hint">Route</dt><dd className="font-bold">{target.route}</dd></div>
          <div className="col-span-2"><dt className="hint">Time</dt><dd className="font-bold">{planned || 'When needed, now'}</dd></div>
          {target.instructions && <div className="col-span-2"><dt className="hint">Instructions</dt><dd>{target.instructions}</dd></div>}
        </dl>

        {record && (
          <div className="rounded-xl bg-soft-gray p-3.5 text-sm space-y-2">
            <p><strong>{WORD[record.status]}</strong> by {record.recordedBy}, {dateAndTime(record.recordedAt)}{record.reason ? `. ${record.reason}` : ''}</p>
            {record.corrections?.map((c, i) => <p key={i} className="text-muted-navy">Before the correction: {WORD[c.status].toLowerCase()} by {c.recordedBy}, {dateAndTime(c.recordedAt)}{c.reason ? `. ${c.reason}` : ''}</p>)}
          </div>
        )}
        {!canRecord && !record && <p className="text-sm text-muted-navy">Nurses record doses. Nothing is recorded for this one yet.</p>}

        {editing && <>
          <fieldset><legend className="label">What happened?</legend>
            <div className="grid grid-cols-3 gap-2">{CHOICES.map(({ id, label, icon: Icon, on }) => (
              <label key={id} className={`flex flex-col items-center gap-1 rounded-xl border-2 py-3 text-sm font-bold cursor-pointer transition-colors focus-within:ring-2 ring-offset-2 ring-brand-600 ${status === id ? on : 'border-border-gray hover:bg-soft-gray'}`}>
                <input type="radio" name="dose" className="sr-only" checked={status === id} onChange={() => setStatus(id)} /><Icon className="w-5 h-5" />{label}
              </label>))}</div>
          </fieldset>
          {needsReason && <div className="space-y-2">
            <label className="block"><span className="label">{correcting ? 'Why is the record corrected?' : 'Reason'}</span><input className="field" value={reason} onChange={e => setReason(e.target.value)} /></label>
            {!correcting && <div className="flex flex-wrap gap-1.5">{REASONS[status as DoseStatus].map(r => <button key={r} type="button" className="btn btn-sm btn-quiet" onClick={() => setReason(r)}>{r}</button>)}</div>}
          </div>}
        </>}
      </div>
    </Modal>
  );
};
