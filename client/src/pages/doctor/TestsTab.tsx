import React, { useState } from 'react';
import { createLabOrderApi, createRadiologyOrderApi } from '../../services/api';
import { LaboratoryOrder, Patient, RadiologyOrder, Visit } from '../../types';
import { LabFlag, RangeMeter } from '../../components/LabFlag';
import { readNumber } from '../../clinical/labFlags';
import { StatusBadge } from '../../components/StatusBadge';
import { fits, LAB_PANELS, LAB_TESTS, SCANS } from '../../clinical/catalog';
import { errorText, notify } from '../../utils/notify';
import { dateAndTime } from '../../clinical/hospitalDay';

interface Props { patient: Patient; visit: Visit; labOrders: LaboratoryOrder[]; radiologyOrders: RadiologyOrder[]; diagnosis: string; readOnly: boolean; onChange: () => Promise<any>; onCorrect: () => void }

type Row = { name: string; value: string; unit: string; range: string; flag: string; group?: string };

/** Older results have no reading, so words such as "positive" are used to mark them. */
const readingOf = (t: LaboratoryOrder['tests'][number]) =>
  t.flag || (/(^|[^-\w])(positive|reactive|high|low|elevated|abnormal)/i.test((t.resultValue || '').replace(/non-?\s?reactive/gi, '')) ? 'Abnormal' : '');

const rowsOf = (order: LaboratoryOrder): Row[] => order.tests.flatMap(t => t.analytes?.length
  ? t.analytes.map((a, i) => ({ ...a, name: t.analytes!.length === 1 && a.name === 'Result' ? t.testName : a.name, group: t.analytes!.length > 1 && i === 0 ? t.testName : undefined }))
  : [{ name: t.testName, value: t.resultValue || 'No value entered', unit: t.unit || '', range: t.referenceRange || '', flag: readingOf(t) }]);

/** Orange for anything a doctor should notice, red for a critical value. The word and the icon say the same. */
const tint = (flag: string) => (flag.startsWith('Critical') ? 'bg-rose-50' : flag && !['Normal', 'Negative'].includes(flag) ? 'bg-orange-50' : '');

export const LabResult: React.FC<{ order: LaboratoryOrder; forPatient?: boolean }> = ({ order, forPatient }) => (
  <div className="card overflow-hidden">
    <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-soft-gray border-b border-border-gray text-sm">
      <span><strong>Lab results</strong> <span className="hint">{order.orderId}, {order.completedAt ? dateAndTime(order.completedAt) : ''}{order.labTechnicianName ? `, by ${order.labTechnicianName}` : ''}</span></span>
      {!forPatient && !!order.critical?.length && <span className="text-xs text-rose-800 font-semibold">{order.acknowledgedBy ? `Critical, seen by ${order.acknowledgedBy}` : 'Critical, not yet seen by a doctor'}</span>}
    </div>
    <div className="overflow-x-auto">
      <table className="w-full text-sm text-left">
        <thead className="text-xs text-muted-navy"><tr><th className="px-4 py-2 font-semibold">Test</th><th className="px-4 py-2 font-semibold">Result</th><th className="px-4 py-2 font-semibold">Reading</th><th className="px-4 py-2 font-semibold">Normal or expected</th></tr></thead>
        <tbody className="divide-y divide-border-gray border-t border-border-gray">
          {rowsOf(order).map((r, i) => (
            <React.Fragment key={i}>
              {r.group && <tr><th colSpan={4} scope="colgroup" className="px-4 pt-3 pb-1 text-xs font-bold text-muted-navy">{r.group}</th></tr>}
              <tr className={tint(r.flag)}>
                <td className="px-4 py-2">{r.name}</td>
                <td className={`px-4 py-2 ${readNumber(r.value) === null ? 'min-w-[9rem]' : 'whitespace-nowrap'}`}><strong className={r.flag.startsWith('Critical') ? 'text-rose-800' : ''}>{r.value}</strong> <span className="text-muted-navy">{r.unit}</span></td>
                <td className="px-4 py-2"><LabFlag flag={r.flag} /></td>
                <td className="px-4 py-2 text-muted-navy whitespace-nowrap"><span className="flex items-center gap-3"><span className="min-w-[4.5rem]">{r.range || (readNumber(r.value) === null ? '' : 'Not given')}</span><RangeMeter value={r.value} range={r.range} flag={r.flag} /></span></td>
              </tr>
            </React.Fragment>
          ))}
        </tbody>
      </table>
    </div>
    {order.comments && <p className="px-4 py-2.5 border-t border-border-gray text-sm"><strong>Comment:</strong> {order.comments}</p>}
  </div>
);

export const ScanResult: React.FC<{ order: RadiologyOrder }> = ({ order }) => (
  <div className="card overflow-hidden">
    <div className="px-4 py-2.5 bg-soft-gray border-b border-border-gray text-sm"><strong>{order.modality}, {order.bodyPart}</strong> <span className="hint">{order.orderId}{order.radiologistName ? `, by ${order.radiologistName}` : ''}</span></div>
    <div className="p-4 text-sm space-y-2">
      <p><strong>Impression:</strong> {order.impression || 'Not written'}</p>
      <p className="text-muted-navy whitespace-pre-line">{order.findings}</p>
    </div>
  </div>
);

export const TestsTab: React.FC<Props> = ({ patient, visit, labOrders, radiologyOrders, diagnosis, readOnly, onChange, onCorrect }) => {
  const sex = patient.gender;
  const suits = (name: string) => fits(LAB_TESTS.find(t => t.testName === name)!, sex);
  const [picked, setPicked] = useState<string[]>([]);
  const [filter, setFilter] = useState('');
  const [priority, setPriority] = useState<'Normal' | 'Urgent' | 'STAT'>('Normal');
  const [reason, setReason] = useState('');
  const [labNote, setLabNote] = useState('');
  const [modality, setModality] = useState<RadiologyOrder['modality']>('X-Ray');
  const [scan, setScan] = useState('');
  const [indication, setIndication] = useState('');
  const [sending, setSending] = useState(false);

  /** The unfinished order that already has this test. The same test is not ordered, or paid for, twice. */
  const orderWith = (name: string) => labOrders.find(o => o.orderStatus !== 'COMPLETED' && o.tests.some(t => t.testName.toLowerCase() === name.toLowerCase()));
  const canPick = (name: string) => suits(name) && !orderWith(name);
  const unpaid = labOrders.find(o => o.orderStatus === 'ORDERED' && o.paymentStatus === 'UNPAID');
  const tests = LAB_TESTS.filter(t => picked.includes(t.testName) && canPick(t.testName));
  const total = tests.reduce((sum, t) => sum + t.price, 0);
  const done = [...labOrders, ...radiologyOrders].filter(o => o.orderStatus === 'COMPLETED');
  const waiting = [...labOrders, ...radiologyOrders].filter(o => o.orderStatus !== 'COMPLETED');
  const visible = LAB_TESTS.filter(t => `${t.testName} ${t.category} ${t.sample}`.toLowerCase().includes(filter.trim().toLowerCase()));

  const send = async (work: () => Promise<any>, message: string | ((reply: any) => string), clear: () => void) => {
    setSending(true);
    try {
      const reply = await work();
      clear();
      notify.success(typeof message === 'string' ? message : message(reply));
      await onChange();
    } catch (err) {
      notify.error(errorText(err, 'The order was not sent.'));
      // Someone else ordered meanwhile: show what is already there.
      if ((err as any)?.response?.status === 409) await onChange().catch(() => undefined);
    } finally {
      setSending(false);
    }
  };

  const sendLab = () => send(
    () => createLabOrderApi({
      visitId: visit.visitId, patientId: visit.patientId, patientName: visit.patientName, priority, suspectedDisease: reason || diagnosis, comments: labNote,
      sampleType: [...new Set(tests.map(t => t.sample))].join(', '), tests: tests.map(t => ({ testName: t.testName, price: t.price, status: 'PENDING' }))
    }),
    reply => (reply.status === 200 ? `Added to ${reply.data.orderId}. The patient has one bill for all of it.` : 'Sent to the lab. The patient pays at reception first.'), () => { setPicked([]); setLabNote(''); setReason(''); setPriority('Normal'); });

  const chosen = SCANS.find(s => s.modality === modality && s.name === scan);
  const sendScan = () => send(
    () => createRadiologyOrderApi({ visitId: visit.visitId, patientId: visit.patientId, patientName: visit.patientName, modality, bodyPart: scan, price: chosen!.price, indication }),
    'Sent to radiology. The patient pays at reception first.', () => { setScan(''); setIndication(''); });

  return (
    <div className="space-y-4">
      {labOrders.filter(o => o.orderStatus === 'COMPLETED').map(o => <LabResult key={o.orderId} order={o} />)}
      {radiologyOrders.filter(o => o.orderStatus === 'COMPLETED').map(o => <ScanResult key={o.orderId} order={o} />)}
      {waiting.length > 0 && (
        <div className="card p-4">
          <h3 className="font-bold text-sm mb-2">Waiting for results</h3>
          <ul className="text-sm space-y-2">{waiting.map(o => (
            <li key={o.orderId} className="flex justify-between gap-3">
              <span>{'tests' in o ? o.tests.map(t => t.testName).join(', ') : `${o.modality}, ${o.bodyPart}`}</span>
              <StatusBadge status={o.paymentStatus === 'UNPAID' ? 'UNPAID' : o.orderStatus} />
            </li>))}</ul>
        </div>
      )}
      {readOnly && !done.length && !waiting.length && <p className="card p-6 text-sm text-center text-muted-navy">No tests were ordered in this visit.</p>}

      {!readOnly && <>
        <section className="card p-4 md:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-bold">Order lab tests</h3>
            <input className="field sm:!w-64" aria-label="Filter lab tests" placeholder="Filter tests" value={filter} onChange={e => setFilter(e.target.value)} />
          </div>
          <div>
            <p className="label">Add a common group</p>
            <div className="flex flex-wrap gap-2">{LAB_PANELS.map(p => <button key={p.name} className="btn btn-sm btn-quiet" disabled={!p.tests.every(suits) || !p.tests.some(canPick)} onClick={() => setPicked(list => [...new Set([...list, ...p.tests.filter(canPick)])])}>{p.name}</button>)}</div>
          </div>
          <fieldset className="grid sm:grid-cols-2 gap-x-4 max-h-72 overflow-y-auto border border-border-gray rounded-xl p-2">
            <legend className="sr-only">Lab tests</legend>
            {visible.map(t => {
              const already = orderWith(t.testName), free = canPick(t.testName);
              return (
                <label key={t.testName} className={`flex items-center gap-2.5 px-2 py-1.5 rounded-lg text-sm ${free ? 'hover:bg-soft-gray' : 'text-muted-navy'}`}>
                  <input type="checkbox" className="w-4 h-4 accent-brand-600 shrink-0" disabled={!free} checked={picked.includes(t.testName) && free} onChange={e => setPicked(list => (e.target.checked ? [...list, t.testName] : list.filter(n => n !== t.testName)))} />
                  <span className="flex-1">{t.testName}
                    {!fits(t, sex) && <span className="block text-xs">Not for a {sex.toLowerCase()} patient</span>}
                    {already && <span className="block text-xs font-semibold">Already ordered, {already.paymentStatus === 'UNPAID' ? 'waiting for payment' : 'waiting for the result'}</span>}
                  </span><span className="hint tabular">{t.price}</span>
                </label>
              );
            })}
            {!visible.length && <p className="p-3 text-sm text-muted-navy">No test matches “{filter}”.</p>}
          </fieldset>
          {[...LAB_TESTS, ...SCANS].some(t => !fits(t, sex)) && <p className="text-sm">This patient is recorded as <strong>{sex.toLowerCase()}</strong>, so pregnancy tests and scans are off. <button type="button" className="font-bold text-brand-700 underline" onClick={onCorrect}>Correct the sex if this is wrong</button></p>}
          <div className="grid md:grid-cols-3 gap-3">
            <label><span className="label">Priority</span>
              <select className="field" value={priority} onChange={e => setPriority(e.target.value as 'Normal')}><option value="Normal">Routine</option><option value="Urgent">Urgent</option><option value="STAT">Emergency (run now)</option></select></label>
            <label><span className="label">Reason for the test</span><input className="field" value={reason} placeholder={diagnosis || 'What are you looking for?'} onChange={e => setReason(e.target.value)} /></label>
            <label><span className="label">Note to the lab</span><input className="field" value={labNote} placeholder="Fasting, on antibiotics…" onChange={e => setLabNote(e.target.value)} /></label>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm">{tests.length ? <><strong>{tests.length} test{tests.length > 1 ? 's' : ''}</strong>, {total} ETB{unpaid && <span className="block text-muted-navy">Will be added to {unpaid.orderId}, which is not paid yet, so the patient gets one bill.</span>}</> : <span className="text-muted-navy">No tests chosen</span>}</p>
            <button className="btn btn-primary" disabled={!tests.length || sending} aria-busy={sending} onClick={sendLab}>Send to lab</button>
          </div>
        </section>

        <section className="card p-4 md:p-5 space-y-4">
          <h3 className="font-bold">Order a scan or ECG</h3>
          <div className="grid md:grid-cols-3 gap-3">
            <label><span className="label">Type</span><select className="field" value={modality} onChange={e => { setModality(e.target.value as RadiologyOrder['modality']); setScan(''); }}>{[...new Set(SCANS.map(s => s.modality))].map(m => <option key={m}>{m}</option>)}</select></label>
            <label className="md:col-span-2"><span className="label">Area</span><select className="field" value={scan} onChange={e => setScan(e.target.value)}><option value="">Choose…</option>{SCANS.filter(s => s.modality === modality).map(s => <option key={s.name} value={s.name} disabled={!fits(s, sex)}>{s.name}, {fits(s, sex) ? `${s.price} ETB` : `not for a ${sex.toLowerCase()} patient`}</option>)}</select></label>
          </div>
          <label className="block"><span className="label">Question for the radiologist</span><input className="field" value={indication} placeholder="Rule out pneumonia" onChange={e => setIndication(e.target.value)} /></label>
          <div className="flex justify-end"><button className="btn btn-primary" disabled={!chosen || sending} aria-busy={sending} onClick={sendScan}>Send to radiology</button></div>
        </section>
      </>}
    </div>
  );
};
