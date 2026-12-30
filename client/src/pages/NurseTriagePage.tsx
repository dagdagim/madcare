import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Check } from 'lucide-react';
import { completeTreatmentApi, getPatientByIdApi, getPendingTreatmentsApi, getQueueApi, recordVitalsApi } from '../services/api';
import { Patient, PendingTreatment, Visit } from '../types';
import { useSocket } from '../context/SocketContext';
import { CallButton } from '../components/CallButton';
import { DetailsDraft, detailsToSend, LastingFields, savedHeight } from '../components/LastingDetails';
import { Token } from '../components/Token';
import { Loading } from '../components/Loading';
import { useRows } from '../utils/motion';
import { ListDetail } from '../components/ListDetail';
import { byPriority, known, TRIAGE_LEVELS, waitedFor } from '../clinical/pathway';
import { readVitals } from '../clinical/vitals';
import { errorText, notify } from '../utils/notify';

const FIELDS = [
  { key: 'temperature', label: 'Temperature', unit: '°C', min: 25, max: 45, step: 0.1, required: true },
  { key: 'bpSystolic', label: 'BP upper', unit: 'mmHg', min: 40, max: 300, step: 1, required: true },
  { key: 'bpDiastolic', label: 'BP lower', unit: 'mmHg', min: 20, max: 200, step: 1, required: true },
  { key: 'pulse', label: 'Pulse', unit: 'per min', min: 20, max: 300, step: 1, required: true },
  { key: 'spO2', label: 'Oxygen (SpO₂)', unit: '%', min: 40, max: 100, step: 1, required: true },
  { key: 'respRate', label: 'Breathing rate', unit: 'per min', min: 4, max: 100, step: 1 },
  { key: 'painScore', label: 'Pain, 0 to 10', unit: '', min: 0, max: 10, step: 1, required: true },
  { key: 'weight', label: 'Weight', unit: 'kg', min: 0.5, max: 400, step: 0.1 },
  { key: 'heightCm', label: 'Height', unit: 'cm', min: 30, max: 250, step: 0.5 },
  { key: 'glucose', label: 'Blood sugar', unit: 'mg/dL', min: 10, max: 900, step: 1 }
] as const;
type Form = Record<Exclude<(typeof FIELDS)[number]['key'], 'heightCm'>, string> & DetailsDraft & { triageLevel: string; notes: string };
const BLANK = { ...Object.fromEntries(FIELDS.map(f => [f.key, ''])), heightCm: undefined, triageLevel: '', notes: '' } as Form;
const num = (v = '') => (v.trim() === '' ? undefined : Number(v));

const toVitals = (f: Form) => {
  const height = num(f.heightCm) ? Number(f.heightCm) / 100 : undefined;
  const weight = num(f.weight);
  return {
    temperature: num(f.temperature), bpSystolic: num(f.bpSystolic), bpDiastolic: num(f.bpDiastolic), pulse: num(f.pulse), spO2: num(f.spO2), respRate: num(f.respRate),
    painScore: num(f.painScore), glucose: num(f.glucose), weight, height, bmi: height && weight ? Number((weight / height ** 2).toFixed(1)) : undefined
  };
};

export const NurseTriagePage: React.FC = () => {
  const { socket } = useSocket();
  const [tab, setTab] = useState<'triage' | 'treatments'>('triage');
  const [queue, setQueue] = useState<Visit[] | null>(null);
  const [work, setWork] = useState<PendingTreatment[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [patient, setPatient] = useState<Patient | null>(null);
  const [returning, setReturning] = useState(false);
  // Keep a separate form per visit so readings can never be saved to the wrong patient.
  const [forms, setForms] = useState<Record<string, Form>>({});
  const [saving, setSaving] = useState('');

  const load = useCallback(async () => {
    try {
      const [q, t] = await Promise.all([getQueueApi(undefined, 'WAITING_TRIAGE'), getPendingTreatmentsApi()]);
      setQueue([...q.data].sort(byPriority));
      setWork(t.data);
    } catch (err) {
      setQueue(list => list || []);
      notify.error(errorText(err, 'The triage list could not be loaded.'));
    }
  }, []);

  useEffect(() => {
    load();
    socket?.on('queue-update', load);
    socket?.on('treatment-update', load);
    return () => {
      socket?.off('queue-update', load);
      socket?.off('treatment-update', load);
    };
  }, [socket, load]);

  // Once a nurse has started on a patient, a new arrival must not switch the screen to someone else.
  useEffect(() => {
    if (queue?.length && !queue.some(v => v.visitId === selectedId)) setSelectedId(queue[0].visitId);
  }, [queue, selectedId]);

  const visit = queue?.find(v => v.visitId === selectedId);
  const patientId = visit?.patientId;
  useEffect(() => {
    setPatient(null);
    if (!patientId) return;
    let stale = false;
    getPatientByIdApi(patientId).then(res => { if (!stale) { setPatient(res.data.patient); setReturning(res.data.visits.length > 1); } }).catch(err => !stale && notify.error(errorText(err, 'The patient’s details could not be loaded.')));
    return () => { stale = true; };
  }, [patientId]);

  const form = forms[selectedId] || BLANK;
  const set = (changes: Partial<Form>) => setForms(all => ({ ...all, [selectedId]: { ...(all[selectedId] || BLANK), ...changes } }));
  const height = form.heightCm ?? savedHeight(patient);
  const vitals = toVitals({ ...form, heightCm: height });
  const flagged = readVitals(vitals as any, patient?.age).filter(r => r.flag);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!visit) return;
    if (!form.triageLevel) return notify.error('Choose how urgent the patient is.');
    if (vitals.bpDiastolic! >= vitals.bpSystolic!) return notify.error('The upper blood pressure must be higher than the lower one.');
    setSaving('vitals');
    try {
      await recordVitalsApi({ visitId: visit.visitId, patientId: visit.patientId, ...vitals, triageLevel: form.triageLevel, bloodGroup: form.bloodGroup || known([patient?.bloodGroup || ''])[0], notes: form.notes, details: detailsToSend({ ...form, heightCm: undefined }) });
      notify.success(`${visit.patientName} is now on the doctor’s list.`);
      setForms(({ [visit.visitId]: _saved, ...rest }) => rest);
      setSelectedId('');
      await load();
    } catch (err) {
      notify.error(errorText(err, 'The vital signs were not saved.'));
    } finally {
      setSaving('');
    }
  };

  const give = async (w: PendingTreatment, id: string, name: string) => {
    setSaving(id);
    try {
      await completeTreatmentApi(w.visitId, id);
      notify.success(`${name} marked as given to ${w.patientName}.`);
    } catch (err) {
      notify.error(errorText(err, 'The treatment was not saved.'));
    } finally {
      setSaving('');
      await load();
    }
  };
  const openTreatments = work.flatMap(w => w.treatments).filter(t => t.status !== 'DONE').length;

  const rows = useRows<HTMLUListElement>(`${tab}|${!queue}`);
  return (
    <div className="p-4 md:p-6 space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-2xl font-bold">Triage and treatment</h1>
        <div className="flex gap-2">
          <button aria-pressed={tab === 'triage'} className={`btn ${tab === 'triage' ? 'btn-primary' : 'btn-quiet'}`} onClick={() => setTab('triage')}>Waiting for triage {queue?.length ?? ''}</button>
          <button aria-pressed={tab === 'treatments'} className={`btn ${tab === 'treatments' ? 'btn-primary' : 'btn-quiet'}`} onClick={() => setTab('treatments')}>Treatments to give {openTreatments}</button>
        </div>
      </div>

      {tab === 'treatments' ? (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4 items-start">
          {work.map(w => (
            <section key={w.visitId} className="card p-4 space-y-3">
              <div><h2 className="font-bold">{w.patientName || w.patientId}</h2><p className="hint">Token {w.queueToken}, {w.doctorName}</p><p className="text-sm mt-1">{w.diagnosis || 'No diagnosis yet'}</p></div>
              {known(w.allergies).length > 0 && <p className="flex gap-2 text-sm bg-rose-50 text-rose-900 border border-rose-300 rounded-xl p-2.5"><AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" /><span><strong>Allergic to</strong> {known(w.allergies).join(', ')}</span></p>}
              <ul className="divide-y divide-border-gray border-t border-border-gray">
                {w.treatments.map(t => (
                  <li key={t.treatmentId} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                    <span><strong>{t.name}</strong>{t.details && <span className="block text-muted-navy">{t.details}</span>}</span>
                    {t.status === 'DONE' ? <span className="hint">Given by {t.doneBy}</span> : <button className="btn btn-sm btn-primary shrink-0" disabled={saving === t.treatmentId} onClick={() => give(w, t.treatmentId!, t.name)}><Check className="w-4 h-4" />Mark as given</button>}
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {!work.length && <p className="card p-10 text-center text-sm text-muted-navy md:col-span-2 xl:col-span-3">No treatments are waiting. They appear here when a doctor orders them.</p>}
        </div>
      ) : (
        <ListDetail record={selectedId} list={
          <section className="card overflow-hidden">
            <ul ref={rows} className="relative divide-y divide-border-gray max-h-[60vh] lg:max-h-[calc(100vh-11rem)] overflow-y-auto">
              {queue?.map(v => (
                <li key={v.visitId}><button onClick={() => setSelectedId(v.visitId)} aria-current={v.visitId === selectedId} className={`w-full text-left px-4 py-3 focus-visible:!outline-offset-[-2px] ${v.visitId === selectedId ? 'bg-brand-50 shadow-[inset_4px_0_0_#11706C]' : 'hover:bg-soft-gray'}`}>
                  <span className="flex justify-between gap-2"><strong className="text-sm">{v.patientName}</strong><span className="hint tabular shrink-0">{waitedFor(v.registrationDate)}</span></span>
                  <span className="block text-xs text-muted-navy">{v.reasonForVisit}</span>
                  <span className="flex items-center gap-2 text-2xs mt-1"><Token>{v.queueToken}</Token>{v.visitType === 'Emergency' && <strong className="text-rose-800">Emergency</strong>}{v.skippedAt && <strong className="text-amber-900">Did not come when called</strong>}</span>
                </button></li>
              ))}
              {!queue && <li><Loading bare /></li>}
              {queue?.length === 0 && <li className="p-8 text-center text-sm text-muted-navy">No one is waiting for triage.</li>}
            </ul>
          </section>}>

          {!visit ? <p className="card p-10 text-center text-sm text-muted-navy">Patients appear here after they pay at reception.</p> : (
            <form onSubmit={submit} className="card p-4 md:p-5 space-y-5 min-w-0">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div><h2 className="text-xl font-bold flex flex-wrap items-center gap-2">{visit.patientName}<Token>{visit.queueToken}</Token></h2><p className="hint">{visit.patientId}{patient ? `, ${patient.age} years, ${patient.gender}` : ''}</p><p className="text-sm mt-1">{visit.reasonForVisit}</p></div>
                <CallButton key={visit.visitId} visit={visit} onSkipped={async () => { await load(); setSelectedId(''); }} />
                {known(patient?.allergies).length > 0 && <p className="flex gap-2 text-sm bg-rose-50 text-rose-900 border border-rose-300 rounded-xl px-3 py-2"><AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" /><span><strong>Allergic to</strong> {known(patient?.allergies).join(', ')}</span></p>}
              </div>

              <fieldset>
                <legend className="label">How urgent is this patient?</legend>
                <div className="grid grid-cols-2 xl:grid-cols-4 gap-2">
                  {TRIAGE_LEVELS.map(l => (
                    <label key={l.name} className={`flex items-stretch rounded-xl border overflow-hidden cursor-pointer focus-within:ring-2 ring-brand-600 ${form.triageLevel === l.name ? 'border-deep-navy bg-soft-gray' : 'border-border-gray'}`}>
                      <input type="radio" name="level" className="sr-only" checked={form.triageLevel === l.name} onChange={() => set({ triageLevel: l.name })} />
                      <span className={`w-2.5 ${l.color}`} />
                      <span className="flex-1 px-3 py-2 text-sm font-bold">{l.name}<span className="block text-2xs font-normal text-muted-navy">{l.target}</span></span>
                      {form.triageLevel === l.name && <Check className="pop w-4 h-4 m-2" />}
                    </label>
                  ))}
                </div>
              </fieldset>

              <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3">
                {FIELDS.map(f => (
                  <label key={f.key}><span className="label">{f.label}{f.unit && <span className="font-normal text-muted-navy"> {f.unit}</span>}{'required' in f ? '' : <span className="font-normal text-muted-navy"> (optional)</span>}</span>
                    <input type="number" inputMode="decimal" className="field text-base font-bold" min={f.min} max={f.max} step={f.step} required={'required' in f} value={f.key === 'heightCm' ? height : form[f.key]} onChange={e => set({ [f.key]: e.target.value })} />
                    {f.key === 'heightCm' && form.heightCm === undefined && height && <span className="block hint mt-1">From an earlier visit</span>}
                  </label>
                ))}
              </div>
              {(flagged.length > 0 || vitals.bmi) && <p className="text-sm">{vitals.bmi ? <span>BMI {vitals.bmi}. </span> : null}{flagged.length > 0 && <span className="text-rose-800 font-bold">Outside the usual range: {flagged.map(r => `${r.label} ${r.value} (${r.flag})`).join(', ')}.</span>}</p>}

              {patient && <fieldset className="rounded-xl border border-border-gray p-3.5">
                <legend className="px-1.5 font-bold text-sm">Kept for every visit</legend>
                <p className="hint mb-3">{returning ? 'Filled in from earlier visits. Ask the patient if anything has changed.' : 'Ask once. The next visit starts with these answers.'} Write a comma between two entries.</p>
                <LastingFields patient={patient} draft={form} onChange={set} />
              </fieldset>}
              <label className="block"><span className="label">Nurse’s note for this visit</span><input className="field" value={form.notes} onChange={e => set({ notes: e.target.value })} /></label>
              <div className="flex justify-end"><button className="btn btn-primary" disabled={!!saving || !patient} aria-busy={!!saving}>{saving ? 'Saving…' : 'Save and send to doctor'}</button></div>
            </form>
          )}
        </ListDetail>
      )}
    </div>
  );
};

export default NurseTriagePage;
