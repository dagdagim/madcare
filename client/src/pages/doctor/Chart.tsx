import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, AlertTriangle, CheckCircle2, FileText } from 'lucide-react';
import { completeVisitApi, getPatientChartApi, getQueueApi, saveVisitNoteApi } from '../../services/api';
import { Consultation, PatientChart, PrescriptionItem } from '../../types';
import { StatusBadge } from '../../components/StatusBadge';
import { CarePathway } from '../../components/CarePathway';
import { Modal } from '../../components/Modal';
import { CallButton } from '../../components/CallButton';
import { Token } from '../../components/Token';
import { VisitSummary } from '../../components/VisitSummary';
import { useSocket } from '../../context/SocketContext';
import { readVitals } from '../../clinical/vitals';
import { bloodGroupOf, isClosed, known, waitedFor } from '../../clinical/pathway';
import { errorText, notify } from '../../utils/notify';
import { NoteTab } from './NoteTab';
import { TestsTab } from './TestsTab';
import { PrescribeTab } from './PrescribeTab';
import { TreatmentTab } from './TreatmentTab';
import { HistoryTab } from './HistoryTab';

export type NoteDraft = Pick<Consultation, 'chiefComplaint' | 'historyOfPresentIllness' | 'physicalExam'> &
  Required<Pick<Consultation, 'assessment' | 'diagnoses' | 'treatments' | 'advice' | 'returnPrecautions' | 'referral' | 'followUpDate'>>;

const toDraft = (n: Consultation | undefined, reason: string): NoteDraft => ({
  chiefComplaint: n?.chiefComplaint ?? reason,
  historyOfPresentIllness: n?.historyOfPresentIllness || '',
  physicalExam: n?.physicalExam || '',
  assessment: n?.assessment || '',
  diagnoses: n?.diagnoses?.length
    ? n.diagnoses
    : n?.primaryDiagnosis
      ? [{ name: n.primaryDiagnosis, type: 'primary', certainty: 'confirmed' }, ...(n.secondaryDiagnoses || []).filter(Boolean).map(name => ({ name, type: 'secondary' as const, certainty: 'confirmed' as const }))]
      : [],
  treatments: n?.treatments || [],
  advice: n?.advice || '',
  returnPrecautions: n?.returnPrecautions || '',
  referral: n?.referral || '',
  followUpDate: n?.followUpDate || ''
});

const TABS = [
  { id: 'note', label: 'Visit note' },
  { id: 'tests', label: 'Tests and results' },
  { id: 'prescribe', label: 'Prescribe' },
  { id: 'treatment', label: 'Treatment plan' },
  { id: 'history', label: 'History' }
] as const;
type TabId = (typeof TABS)[number]['id'];


export const Chart: React.FC<{ visitId: string; onBack: () => void }> = ({ visitId, onBack }) => {
  const { socket } = useSocket();
  const [chart, setChart] = useState<PatientChart | null>(null);
  const [draft, setDraft] = useState<NoteDraft | null>(null);
  const [rxItems, setRxItems] = useState<PrescriptionItem[]>([]);
  const [tab, setTab] = useState<TabId>('note');
  const [error, setError] = useState('');
  const [saveState, setSaveState] = useState<'idle' | 'dirty' | 'saving' | 'saved' | 'failed'>('idle');
  const [openOrders, setOpenOrders] = useState<string[] | null>(null);
  const [finishing, setFinishing] = useState(false);
  const [showSummary, setShowSummary] = useState(false);

  const patientId = useRef('');
  const pending = useRef<Partial<NoteDraft>>({});
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const inFlight = useRef<Promise<boolean>>(Promise.resolve(true));

  const load = useCallback(async () => {
    try {
      if (!patientId.current) {
        const visit = (await getQueueApi()).data.find(v => v.visitId === visitId);
        if (!visit) return setError('This visit was not found.');
        patientId.current = visit.patientId;
      }
      const { data } = await getPatientChartApi(patientId.current);
      setChart(data);
      const note = data.notes.find(n => n.visitId === visitId);
      // Live updates refresh orders and results but never overwrite what the doctor is typing.
      setDraft(current => {
        if (!current) return toDraft(note, data.visits.find(v => v.visitId === visitId)?.reasonForVisit || '');
        return pending.current.treatments || !note?.treatments ? current : { ...current, treatments: note.treatments };
      });
      setError('');
    } catch (err) {
      setError(errorText(err, 'The patient chart could not be loaded.'));
    }
  }, [visitId]);

  useEffect(() => {
    load();
    const events = ['queue-update', 'lab-result-ready', 'radiology-result-ready', 'treatment-update'];
    events.forEach(e => socket?.on(e, load));
    return () => events.forEach(e => socket?.off(e, load));
  }, [socket, load]);

  /** Saves run one after another so an older save can never land on top of a newer one. */
  const flush = useCallback((): Promise<boolean> => {
    clearTimeout(timer.current);
    inFlight.current = inFlight.current.then(async () => {
      const changes = pending.current;
      if (!Object.keys(changes).length) return true;
      pending.current = {};
      setSaveState('saving');
      try {
        const { data } = await saveVisitNoteApi(visitId, changes);
        if (changes.treatments && !pending.current.treatments) setDraft(d => d && { ...d, treatments: data.treatments || [] });
        setSaveState(Object.keys(pending.current).length ? 'dirty' : 'saved');
        return true;
      } catch (err) {
        pending.current = { ...changes, ...pending.current };
        setSaveState('failed');
        notify.error(errorText(err, 'The note was not saved. Your text is still here.'));
        return false;
      }
    });
    return inFlight.current;
  }, [visitId]);

  const edit = (changes: Partial<NoteDraft>) => {
    setDraft(d => d && { ...d, ...changes });
    pending.current = { ...pending.current, ...changes };
    setSaveState('dirty');
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, 1200);
  };

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => Object.keys(pending.current).length && e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => {
      window.removeEventListener('beforeunload', warn);
      flush();
    };
  }, [flush]);

  if (error && !chart) {
    return <div className="p-6"><div className="card p-6 space-y-3"><p className="font-semibold">{error}</p><button className="btn btn-quiet" onClick={onBack}>Back to my patients</button></div></div>;
  }
  if (!chart || !draft) return <p className="p-10 text-center text-sm text-muted-navy">Opening the chart…</p>;

  const { patient } = chart;
  const visit = chart.visits.find(v => v.visitId === visitId)!;
  const note = chart.notes.find(n => n.visitId === visitId);
  const vitals = chart.vitals.find(v => v.visitId === visitId);
  const labOrders = chart.labOrders.filter(o => o.visitId === visitId);
  const radiologyOrders = chart.radiologyOrders.filter(o => o.visitId === visitId);
  const prescriptions = chart.prescriptions.filter(o => o.visitId === visitId);
  const finished = isClosed(visit.status);
  const allergies = known(patient.allergies);
  const conditions = known(patient.chronicConditions);
  const always = known(patient.longTermMedicines);
  const resultsReady = [...labOrders, ...radiologyOrders].filter(o => o.orderStatus === 'COMPLETED').length;
  const activeRx = prescriptions.filter(rx => rx.status !== 'CANCELLED');
  const primary = draft.diagnoses.find(d => d.type === 'primary');

  const goBack = async () => {
    if (rxItems.length && !window.confirm('The prescription has not been sent. Leave and lose it?')) return;
    if (await flush()) onBack();
  };

  const finish = async (withOpenOrders = false) => {
    if (rxItems.length) {
      setTab('prescribe');
      return notify.error('There is an unsent prescription. Send it or clear it first.');
    }
    setFinishing(true);
    try {
      // The complaint may still be the text carried over from reception, so save it explicitly.
      pending.current = { chiefComplaint: draft.chiefComplaint, ...pending.current };
      if (!(await flush())) return;
      const { data } = await completeVisitApi(visitId, withOpenOrders);
      setOpenOrders(null);
      notify.success(data.visit.status === 'PHARMACY' ? `Note signed. ${patient.fullName} goes to the pharmacy next.` : `Note signed for ${patient.fullName}.`);
      await load();
      setShowSummary(true);
    } catch (err: any) {
      if (err.response?.data?.openOrders) setOpenOrders(err.response.data.openOrders);
      else notify.error(errorText(err, 'The visit could not be finished.'));
    } finally {
      setFinishing(false);
    }
  };

  const saveLabel = { idle: note?.status === 'SIGNED' ? 'Signed' : '', dirty: 'Editing…', saving: 'Saving…', saved: 'Saved', failed: 'Not saved' }[saveState];

  return (
    <div>
      <div className="bg-white border-b border-border-gray px-4 md:px-6 pt-3 pb-3 space-y-3">
        <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
          <button onClick={goBack} className="btn btn-sm btn-quiet"><ArrowLeft className="w-4 h-4" />My patients</button>
          <div className="flex-1 min-w-[14rem]">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h1 className="text-xl font-bold">{patient.fullName}</h1>
              <Token>{visit.queueToken}</Token>
              <span className="text-sm">{patient.age} years, {patient.gender}, blood group {bloodGroupOf(patient.bloodGroup)}{patient.bloodGroupConfirmedAt ? ', tested here' : ''}</span>
              <StatusBadge status={visit.status} />
            </div>
            <p className="hint">{patient.patientId}, arrived {waitedFor(visit.registrationDate)} ago</p>
          </div>
          {!finished && visit.status !== 'ADMITTED' && <CallButton visit={visit} onSkipped={goBack} />}
          <div className={`rounded-xl px-3 py-2 text-sm border ${allergies.length ? 'bg-rose-50 border-rose-300 text-rose-900' : 'bg-soft-gray border-border-gray text-muted-navy'}`}>
            {allergies.length ? <span className="flex items-center gap-2"><AlertTriangle className="w-4 h-4 shrink-0" /><span><strong>Allergic to</strong> {allergies.join(', ')}</span></span> : 'No allergies recorded'}
          </div>
        </div>
        {visit.status !== 'ADMITTED' && <CarePathway status={visit.status} />}
      </div>

      <div className="p-4 md:p-6 grid gap-5 xl:grid-cols-[minmax(0,1fr)_19rem] items-start">
        <div className="min-w-0 space-y-4">
          <dl className="card grid grid-cols-4 md:grid-cols-8 divide-x divide-border-gray overflow-hidden" aria-label="Vital signs">
            {vitals ? readVitals(vitals, patient.age).map(r => (
              <div key={r.label} className={`px-3 py-2 ${r.flag ? 'bg-rose-50' : ''}`}>
                <dt className="text-2xs text-muted-navy">{r.label}</dt>
                <dd className={`text-sm font-bold ${r.value === 'Not taken' ? '!font-normal text-muted-navy text-xs' : r.flag ? 'text-rose-800' : ''}`}>{r.value}{r.flag && <span className="block text-2xs font-semibold">{r.flag === 'high' ? 'High' : 'Low'}</span>}</dd>
              </div>
            )) : <p className="col-span-full px-4 py-3 text-sm text-muted-navy">Vital signs have not been taken for this visit.</p>}
          </dl>

          <div className="flex gap-1 overflow-x-auto border-b border-border-gray" role="tablist" aria-label="Chart sections">
            {TABS.map(t => (
              <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}
                className={`px-3.5 py-2.5 text-sm whitespace-nowrap border-b-[3px] -mb-px focus-visible:!outline-offset-[-2px] ${tab === t.id ? 'border-brand-600 font-bold text-brand-800' : 'border-transparent font-semibold text-muted-navy hover:text-deep-navy'}`}>
                {t.label}
                {t.id === 'tests' && resultsReady > 0 && <span className="ml-1.5 rounded-full bg-sky-100 text-sky-900 text-2xs px-1.5 py-0.5">{resultsReady} ready</span>}
                {t.id === 'prescribe' && rxItems.length > 0 && <span className="ml-1.5 rounded-full bg-amber-100 text-amber-900 text-2xs px-1.5 py-0.5">{rxItems.length} unsent</span>}
              </button>
            ))}
          </div>

          {finished && <p className="card p-3.5 text-sm">This visit is finished, so its record is read-only. Reception can start a new visit.</p>}

          {tab === 'note' && <NoteTab draft={draft} edit={edit} readOnly={finished} chart={chart} visitId={visitId} />}
          {tab === 'tests' && <TestsTab patient={patient} visit={visit} labOrders={labOrders} radiologyOrders={radiologyOrders} diagnosis={primary?.name || ''} readOnly={finished} onChange={load} onCorrect={() => setTab('history')} />}
          {tab === 'prescribe' && <PrescribeTab patient={patient} visit={visit} hasDiagnosis={!!primary} items={rxItems} setItems={setRxItems} sent={prescriptions} readOnly={finished} beforeSend={flush} onChange={load} />}
          {tab === 'treatment' && <TreatmentTab draft={draft} edit={edit} readOnly={finished} />}
          {tab === 'history' && <HistoryTab chart={chart} onChange={load} currentVisitId={visitId} canRepeat={!finished} onRepeat={items => { setRxItems(list => [...list, ...items]); setTab('prescribe'); notify.success('Added to the prescription. Check every dose before sending.'); }} />}
        </div>

        <aside className="card p-4 space-y-4 xl:sticky xl:top-20" aria-label="This visit">
          <div className="flex items-center justify-between">
            <h2 className="font-bold">This visit</h2>
            <span className={`text-xs ${saveState === 'failed' ? 'text-rose-800 font-bold' : 'text-muted-navy'}`} aria-live="polite">{saveLabel}</span>
          </div>
          {saveState === 'failed' && <button className="btn btn-sm btn-quiet w-full" onClick={flush}>Try saving again</button>}

          <SideList title="Diagnosis" empty="None yet" onOpen={() => setTab('note')} rows={draft.diagnoses.map(d => ({ text: d.name, note: d.certainty === 'suspected' ? 'Suspected' : d.type === 'primary' ? 'Main' : '' }))} />
          <SideList title="Tests" empty="None ordered" onOpen={() => setTab('tests')} rows={[
            ...labOrders.map(o => ({ text: o.tests.map(t => t.testName).join(', '), badge: o.orderStatus === 'ORDERED' && o.paymentStatus === 'UNPAID' ? 'UNPAID' : o.orderStatus })),
            ...radiologyOrders.map(o => ({ text: `${o.modality}, ${o.bodyPart}`, badge: o.orderStatus === 'ORDERED' && o.paymentStatus === 'UNPAID' ? 'UNPAID' : o.orderStatus }))
          ]} />
          <SideList title="Medicines" empty="None prescribed" onOpen={() => setTab('prescribe')} rows={activeRx.flatMap(rx => rx.items.map(i => ({ text: i.medicineName, badge: rx.status })))} />
          <SideList title="Treatment" empty="None planned" onOpen={() => setTab('treatment')} rows={draft.treatments.map(t => ({ text: t.name, badge: t.status === 'DONE' ? 'COMPLETED' : 'PENDING' }))} />
          {conditions.length > 0 && <SideList title="Long-term conditions" empty="" onOpen={() => setTab('history')} rows={conditions.map(text => ({ text }))} />}
          {always.length > 0 && <SideList title="Medicines taken every day" empty="" onOpen={() => setTab('history')} rows={always.map(text => ({ text }))} />}

          <div className="space-y-2 pt-1">
            {!finished && <button className="btn btn-primary w-full" disabled={finishing} onClick={() => finish()}><CheckCircle2 className="w-4 h-4" />{note?.status === 'SIGNED' ? 'Sign the note again' : 'Sign and finish visit'}</button>}
            {note?.status === 'SIGNED' && <button className="btn btn-quiet w-full" onClick={() => setShowSummary(true)}><FileText className="w-4 h-4" />Summary for the patient</button>}
          </div>
        </aside>
      </div>

      {openOrders && (
        <Modal title="Some work is still open" onClose={() => setOpenOrders(null)} footer={<>
          <button className="btn btn-quiet" onClick={() => setOpenOrders(null)}>Keep the visit open</button>
          <button className="btn btn-primary" disabled={finishing} onClick={() => finish(true)}>Finish anyway</button>
        </>}>
          <ul className="list-disc pl-5 text-sm space-y-1">{openOrders.map(o => <li key={o}>{o.charAt(0).toUpperCase() + o.slice(1)}</li>)}</ul>
          <p className="text-sm mt-3">If you finish now, the results will still be saved, but the patient will not come back to your list.</p>
        </Modal>
      )}
      {showSummary && note && <VisitSummary patient={patient} visit={visit} note={note} prescriptions={prescriptions} labOrders={labOrders} radiologyOrders={radiologyOrders} onClose={() => setShowSummary(false)} />}
    </div>
  );
};

const SideList: React.FC<{ title: string; empty: string; rows: Array<{ text: string; note?: string; badge?: string }>; onOpen: () => void }> = ({ title, empty, rows, onOpen }) => (
  <div>
    <button onClick={onOpen} className="text-xs font-bold text-brand-700 hover:underline">{title}</button>
    {rows.length === 0 ? <p className="hint">{empty}</p> : (
      <ul className="mt-1 space-y-1.5">
        {rows.map((r, i) => (
          <li key={i} className="flex items-start justify-between gap-2 text-sm">
            <span className="min-w-0 break-words">{r.text}</span>
            {r.badge ? <StatusBadge status={r.badge} /> : r.note ? <span className="hint shrink-0">{r.note}</span> : null}
          </li>
        ))}
      </ul>
    )}
  </div>
);
