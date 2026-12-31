import React, { useCallback, useEffect, useState } from 'react';
import { BedDouble } from 'lucide-react';
import { addNursingNoteApi, createAdmissionApi, getAdmissionsApi, getDueDosesApi, searchPatientsApi } from '../services/api';
import { Admission, IDueDose, Patient } from '../types';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { Combobox } from '../components/Combobox';
import { Modal } from '../components/Modal';
import { Loading } from '../components/Loading';
import { useRows } from '../utils/motion';
import { ListDetail } from '../components/ListDetail';
import { errorText, notify } from '../utils/notify';
import { DischargeDialog, OUTCOMES } from './ward/DischargeDialog';
import { DueDoses } from './ward/DueDoses';
import { WardMedicines } from './ward/WardMedicines';
import { niceDate } from '../clinical/hospitalDay';

/** Keep the total number of beds in step with BEDS in server/src/controllers/ministryReportController.ts. */
const WARDS = [
  { name: 'General Male Ward', beds: 12, rate: 600 }, { name: 'General Female Ward', beds: 12, rate: 600 }, { name: 'Pediatric Ward', beds: 8, rate: 550 },
  { name: 'Surgical ICU', beds: 6, rate: 1500 }, { name: 'Maternity Ward', beds: 10, rate: 700 }
];

export const InpatientPage: React.FC = () => {
  const { user } = useAuth();
  const { socket } = useSocket();
  const [view, setView] = useState<'patients' | 'due'>(user?.role === 'nurse' ? 'due' : 'patients');
  const [part, setPart] = useState<'medicines' | 'notes'>('medicines');
  const [due, setDue] = useState<IDueDose[] | null>(null);
  const [admissions, setAdmissions] = useState<Admission[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState('');
  const [note, setNote] = useState('');
  const [admitting, setAdmitting] = useState(false);
  const [discharging, setDischarging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState('');
  const [matches, setMatches] = useState<Patient[]>([]);
  const [patient, setPatient] = useState<Patient | null>(null);
  const [form, setForm] = useState({ wardName: WARDS[0].name, roomNo: '', bedNo: '', dailyRate: WARDS[0].rate });

  const load = useCallback(async () => {
    try {
      const [a, d] = await Promise.all([getAdmissionsApi(), getDueDosesApi()]);
      setAdmissions(a.data);
      setDue(d.data);
    } catch (err) {
      notify.error(errorText(err, 'The wards could not be loaded.'));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    load();
    const events = ['ward-update', 'queue-update'];
    events.forEach(e => socket?.on(e, load));
    const minute = setInterval(load, 60000);
    return () => { clearInterval(minute); events.forEach(e => socket?.off(e, load)); };
  }, [socket, load]);

  useEffect(() => {
    if (query.trim().length < 2) return setMatches([]);
    let stale = false;
    const t = setTimeout(() => searchPatientsApi(query.trim()).then(r => !stale && setMatches(r.data.slice(0, 7))).catch(() => !stale && setMatches([])), 250);
    return () => { stale = true; clearTimeout(t); };
  }, [query]);

  const run = async (work: () => Promise<void>, fallback: string) => {
    setBusy(true);
    try { await work(); await load(); } catch (err) { notify.error(errorText(err, fallback)); } finally { setBusy(false); }
  };
  const inBed = admissions.filter(a => a.status === 'ADMITTED');
  const selected = admissions.find(a => a.admissionId === selectedId) || inBed[0];

  const admit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!patient) return notify.error('Choose a patient first.');
    run(async () => {
      const { data } = await createAdmissionApi({ patientId: patient.patientId, patientName: patient.fullName, ...form });
      notify.success(`${patient.fullName} is admitted to ${form.wardName}.`);
      setSelectedId(data.admissionId); setAdmitting(false); setPatient(null); setQuery(''); setForm({ wardName: WARDS[0].name, roomNo: '', bedNo: '', dailyRate: WARDS[0].rate });
    }, 'The patient was not admitted.');
  };
  const addNote = (e: React.FormEvent) => {
    e.preventDefault();
    run(async () => { await addNursingNoteApi(selected!.admissionId, note.trim()); setNote(''); }, 'The note was not saved.');
  };
  const late = (due || []).filter(d => d.state === 'LATE').length;

  const rows = useRows<HTMLUListElement>(`${view}|${loading}`);
  return (
    <div className="p-4 md:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h1 className="text-2xl font-bold">Wards</h1><p className="hint">{inBed.length === 1 ? '1 patient in a bed' : `${inBed.length} patients in beds`}</p></div>
        <div className="flex flex-wrap gap-2">
          <button aria-pressed={view === 'due'} className={`btn ${view === 'due' ? 'btn-primary' : 'btn-quiet'}`} onClick={() => setView('due')}>Medicines due {due?.length ?? ''}{late > 0 && <span className="rounded-md bg-rose-700 text-white text-2xs px-1.5 py-0.5">{late} late</span>}</button>
          <button aria-pressed={view === 'patients'} className={`btn ${view === 'patients' ? 'btn-primary' : 'btn-quiet'}`} onClick={() => setView('patients')}>Patients and beds</button>
          <button className="btn btn-quiet" onClick={() => setAdmitting(true)}><BedDouble className="w-4 h-4" />Admit patient</button>
        </div>
      </div>
      {view === 'due' ? <DueDoses doses={due} onSaved={load} /> : <>
        <section className="card flex max-xl:overflow-x-auto xl:grid xl:grid-cols-5 divide-x divide-border-gray" aria-label="Free beds" tabIndex={0}>
          {WARDS.map(w => { const used = inBed.filter(a => a.wardName === w.name).length; return (
            <div key={w.name} className="p-4 max-xl:min-w-[11.5rem] max-xl:flex-1"><p className="text-sm font-bold">{w.name}</p><p className="text-sm mt-1"><strong className="text-xl tabular">{Math.max(0, w.beds - used)}</strong> of {w.beds} beds free</p>
              <div className="flex gap-1 mt-2" aria-hidden="true">{Array.from({ length: w.beds }, (_, i) => <span key={i} className={`h-2.5 flex-1 rounded-sm transition-colors duration-500 ${i < used ? 'bg-brand-600' : 'bg-border-gray'}`} />)}</div></div>); })}
        </section>
        <ListDetail record={selected?.admissionId} list={
          <section className="card overflow-hidden"><ul ref={rows} className="relative divide-y divide-border-gray max-h-[60vh] lg:max-h-[70vh] overflow-y-auto">
            {[...inBed, ...admissions.filter(a => a.status !== 'ADMITTED')].map(a => <li key={a.admissionId}><button onClick={() => setSelectedId(a.admissionId)} aria-current={a.admissionId === selected?.admissionId} className={`w-full text-left px-4 py-3 text-sm focus-visible:!outline-offset-[-2px] ${a.admissionId === selected?.admissionId ? 'bg-brand-50 shadow-[inset_4px_0_0_#11706C]' : 'hover:bg-soft-gray'}`}>
              <span className="flex justify-between gap-2"><strong>{a.patientName}</strong>{a.status !== 'ADMITTED' && <span className="hint shrink-0">Left the ward</span>}</span><span className="block hint">{a.wardName}, {a.roomNo}, {a.bedNo}</span></button></li>)}
            {!admissions.length && (loading ? <li><Loading bare /></li> : <li className="p-10 text-center text-sm text-muted-navy">No one is admitted.</li>)}
          </ul></section>}>
          {!selected ? <p className="card p-10 text-center text-sm text-muted-navy">Admit a patient to start a medicine chart.</p> : (
            <section className="card p-4 md:p-5 space-y-4 min-w-0">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div><h2 className="text-xl font-bold">{selected.patientName}</h2><p className="hint">{selected.wardName}, {selected.roomNo}, {selected.bedNo}. {selected.patientId}</p><p className="text-sm mt-1">Admitted {niceDate(selected.admissionDate)} by {selected.admittedByDoctor}. {selected.dailyRate} ETB a day.</p>
                  {selected.dischargeDate && <p className="text-sm">Left {niceDate(selected.dischargeDate)}: {OUTCOMES.find(o => o.id === selected.outcome)?.label || 'outcome not recorded'}{selected.dischargeDiagnosis ? `, ${selected.dischargeDiagnosis}` : ''}.</p>}</div>
                {selected.status === 'ADMITTED' && user?.role !== 'nurse' && <button className="btn btn-quiet" onClick={() => setDischarging(true)}>Discharge</button>}
              </div>
              <div className="flex gap-1 border-b border-border-gray" role="tablist" aria-label="Ward record">
                {([['medicines', 'Medicines'], ['notes', `Ward notes ${selected.nursingNotes?.length || ''}`]] as const).map(([id, label]) => <button key={id} role="tab" aria-selected={part === id} onClick={() => setPart(id)} className={`px-3.5 py-2.5 text-sm border-b-[3px] -mb-px focus-visible:!outline-offset-[-2px] ${part === id ? 'border-brand-600 font-bold text-brand-800' : 'border-transparent font-semibold text-muted-navy hover:text-deep-navy'}`}>{label}</button>)}
              </div>
              {part === 'medicines' ? <WardMedicines key={selected.admissionId} admission={selected} /> : <>
                {selected.status === 'ADMITTED' && <form onSubmit={addNote} className="space-y-2"><label className="block"><span className="label">New note</span><textarea required rows={3} className="field" value={note} onChange={e => setNote(e.target.value)} /></label><div className="flex justify-end"><button className="btn btn-primary" disabled={busy || !note.trim()} aria-busy={busy}>Add note</button></div></form>}
                <ul className="space-y-2">{(selected.nursingNotes || []).map((n, i) => <li key={i} className="text-sm bg-soft-gray rounded-xl p-3">{n}</li>)}{!selected.nursingNotes?.length && <li className="text-sm text-muted-navy">No notes yet.</li>}</ul>
              </>}
            </section>
          )}
        </ListDetail>
      </>}
      {admitting && (
        <Modal title="Admit patient" onClose={() => setAdmitting(false)} footer={<><button className="btn btn-quiet" onClick={() => setAdmitting(false)}>Cancel</button><button className="btn btn-primary" form="admit" disabled={busy} aria-busy={busy}>Admit patient</button></>}>
          <form id="admit" onSubmit={admit} className="space-y-3 min-h-[18rem]">
            {patient ? <p className="flex items-center justify-between gap-3 text-sm bg-soft-gray rounded-xl p-3"><span><strong>{patient.fullName}</strong>, {patient.age} years, {patient.gender}</span><button type="button" className="btn btn-sm btn-quiet" onClick={() => setPatient(null)}>Change</button></p>
              : <div><p className="label">Patient</p><Combobox label="Find patient" placeholder="Name, phone, or last digits like 246" value={query} onChange={setQuery} options={matches.map(p => ({ key: p.patientId, label: p.fullName, detail: p.patientId }))} onSelect={id => setPatient(matches.find(p => p.patientId === id) || null)} /></div>}
            <label className="block"><span className="label">Ward</span><select className="field" value={form.wardName} onChange={e => setForm({ ...form, wardName: e.target.value, dailyRate: WARDS.find(w => w.name === e.target.value)!.rate })}>{WARDS.map(w => <option key={w.name}>{w.name}</option>)}</select></label>
            <div className="grid grid-cols-3 gap-3"><label><span className="label">Room</span><input required className="field" placeholder="Room 101" value={form.roomNo} onChange={e => setForm({ ...form, roomNo: e.target.value })} /></label><label><span className="label">Bed</span><input required className="field" placeholder="Bed 01" value={form.bedNo} onChange={e => setForm({ ...form, bedNo: e.target.value })} /></label><label><span className="label">ETB a day</span><input required type="number" min="0" className="field" value={form.dailyRate} onChange={e => setForm({ ...form, dailyRate: Number(e.target.value) })} /></label></div>
          </form>
        </Modal>
      )}
      {discharging && selected && <DischargeDialog admission={selected} onClose={() => setDischarging(false)} onDone={() => { setDischarging(false); setSelectedId(selected.admissionId); load(); }} />}
    </div>
  );
};

export default InpatientPage;
