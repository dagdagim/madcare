import React, { useState } from 'react';
import { dischargeAdmissionApi } from '../../services/api';
import { Admission, Outcome } from '../../types';
import { Combobox } from '../../components/Combobox';
import { Modal } from '../../components/Modal';
import { DIAGNOSES } from '../../clinical/catalog';
import { errorText, notify } from '../../utils/notify';

export const OUTCOMES: Array<{ id: Outcome; label: string }> = [
  { id: 'IMPROVED', label: 'Improved' }, { id: 'REFERRED', label: 'Referred to another hospital' }, { id: 'LAMA', label: 'Left against medical advice' },
  { id: 'ABSCONDED', label: 'Left without telling staff' }, { id: 'DIED', label: 'Died' }
];

export const DischargeDialog: React.FC<{ admission: Admission; onClose: () => void; onDone: () => void }> = ({ admission, onClose, onDone }) => {
  const [outcome, setOutcome] = useState<Outcome | ''>('');
  const [diagnosis, setDiagnosis] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const q = diagnosis.trim().toLowerCase();
  const options = q && !code ? DIAGNOSES.filter(d => `${d.name} ${d.code}`.toLowerCase().includes(q)).slice(0, 7).map(d => ({ key: d.code, label: d.name, detail: d.code })) : [];

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await dischargeAdmissionApi(admission.admissionId, { outcome, diagnosis: diagnosis.trim(), diagnosisCode: code });
      notify.success(`${admission.bedNo} in ${admission.wardName} is free.`);
      onDone();
    } catch (err) {
      notify.error(errorText(err, 'The patient was not discharged.'));
      setBusy(false);
    }
  };

  return (
    <Modal title={`Discharge ${admission.patientName}`} onClose={onClose} footer={<><button className="btn btn-quiet" onClick={onClose}>Keep in ward</button><button className="btn btn-primary" form="discharge" disabled={busy || !outcome || !diagnosis.trim()} aria-busy={busy}>{busy ? 'Saving…' : 'Discharge'}</button></>}>
      <form id="discharge" onSubmit={save} className="space-y-4 min-h-[22rem]">
        <fieldset><legend className="label">How did the stay end?</legend>
          <div className="space-y-1.5">{OUTCOMES.map(o => (
            <label key={o.id} className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 text-sm cursor-pointer ${outcome === o.id ? 'border-brand-600 bg-brand-50 font-bold' : 'border-border-gray hover:bg-soft-gray'}`}><input type="radio" name="outcome" className="w-4 h-4 accent-brand-600" checked={outcome === o.id} onChange={() => setOutcome(o.id)} />{o.label}</label>))}</div>
        </fieldset>
        <div><p className="label">{outcome === 'DIED' ? 'Cause of death' : 'Main diagnosis'}</p>
          <Combobox label="Diagnosis" placeholder="Search by name or code" value={diagnosis} options={options} onChange={v => { setDiagnosis(v); setCode(''); }} onSelect={key => { const d = DIAGNOSES.find(x => x.code === key); if (d) { setDiagnosis(d.name); setCode(d.code); } }} />
          <p className="hint mt-1">{code ? `Code ${code}` : 'The ministry report uses this.'}</p></div>
        <p className="text-sm">All ward medicines stop, and the bed becomes free.</p>
      </form>
    </Modal>
  );
};
