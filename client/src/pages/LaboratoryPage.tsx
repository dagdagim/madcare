import React, { useCallback, useEffect, useState } from 'react';
import { Printer } from 'lucide-react';
import { getLabOrdersApi, getLabReferenceApi, getPatientByIdApi, submitLabResultsApi } from '../services/api';
import { IAnalyteReference, LaboratoryOrder, Patient } from '../types';
import { OrderQueue, QueueRow, UnpaidNotice } from '../components/OrderQueue';
import { StatusBadge } from '../components/StatusBadge';
import { Modal } from '../components/Modal';
import { CallButton } from '../components/CallButton';
import { LabFlag, RangeMeter } from '../components/LabFlag';
import { ListDetail } from '../components/ListDetail';
import { askedFor, readingFor, readNumber } from '../clinical/labFlags';
import { LabResult } from './doctor/TestsTab';
import { useSocket } from '../context/SocketContext';
import { useAuth } from '../context/AuthContext';
import { waitedFor } from '../clinical/pathway';
import { errorText, notify } from '../utils/notify';

const READINGS = ['Normal', 'High', 'Low', 'Negative', 'Positive', 'Abnormal'];
const URGENCY = { STAT: 0, Urgent: 1, Normal: 2 };
type Entry = { value: string; flag: string; range: string };
type Line = { key: string; test: string; analyte?: IAnalyteReference; name: string; unit: string; range: string };

const toRow = (o: LaboratoryOrder): QueueRow => ({
  id: o.orderId, name: o.patientName, detail: o.tests.map(t => t.testName).join(', '),
  badge: o.orderStatus === 'COMPLETED' ? 'COMPLETED' : o.paymentStatus === 'UNPAID' ? 'UNPAID' : 'READY',
  urgent: o.orderStatus === 'COMPLETED' ? undefined : o.priority === 'STAT' ? 'Emergency' : o.priority === 'Urgent' ? 'Urgent' : undefined,
  meta: `${waitedFor(o.createdAt)} ago`
});

/** One part of a test that is answered from a list, in words, or with a number that has no normal range. */
const AnswerRow: React.FC<{ id: string; part: IAnalyteReference; value: string; flag: string; onChange: (value: string) => void }> = ({ id, part, value, flag, onChange }) => {
  const few = !!part.choices && part.choices.join('').length <= 28;
  return (
    <div className="grid sm:grid-cols-[minmax(0,1fr)_minmax(0,1.8fr)_minmax(0,1.6fr)] items-center gap-x-3 gap-y-1.5 py-2">
      {few ? <span className="text-sm font-semibold">{part.name}</span> : <label htmlFor={id} className="text-sm font-semibold">{part.name}</label>}
      {few ? <span role="group" aria-label={part.name} className="flex flex-wrap gap-1.5">{part.choices!.map(c => <button key={c} type="button" aria-pressed={value === c} onClick={() => onChange(value === c ? '' : c)} className={`btn btn-sm ${value === c ? 'btn-primary' : 'btn-quiet'}`}>{c}</button>)}</span>
        : part.choices ? <select id={id} className="field font-bold" value={value} onChange={e => onChange(e.target.value)}><option value="">Choose…</option>{part.choices.map(c => <option key={c}>{c}</option>)}</select>
        : part.words ? <><input id={id} className="field" autoComplete="off" list={part.suggestions && `${id}-list`} value={value} onChange={e => onChange(e.target.value)} />{part.suggestions && <datalist id={`${id}-list`}>{part.suggestions.map(s => <option key={s} value={s} />)}</datalist>}</>
        : <span className="relative"><input id={id} className="field font-bold !pr-[4.75rem]" inputMode="decimal" autoComplete="off" value={value} onChange={e => onChange(e.target.value)} /><span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-navy pointer-events-none">{part.unit}</span></span>}
      <span className="flex flex-wrap items-center gap-2">
        <LabFlag flag={flag} />
        {part.range ? <span className="hint">Expected: {part.range}</span> : !part.choices && !part.words && value.trim() && readNumber(value) === null ? <span className="hint">Enter one number.</span> : null}
      </span>
    </div>
  );
};

export const LaboratoryPage: React.FC = () => {
  const { socket } = useSocket();
  const { user } = useAuth();
  const [orders, setOrders] = useState<LaboratoryOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('open');
  const [selectedId, setSelectedId] = useState('');
  const [entries, setEntries] = useState<Record<string, Record<string, Entry>>>({});
  const [comments, setComments] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [setup, setSetup] = useState<{ orderId: string; reference: Record<string, IAnalyteReference[]>; patient: Patient } | null>(null);
  const [setupFailed, setSetupFailed] = useState(false);

  const load = useCallback(async () => {
    try {
      setOrders((await getLabOrdersApi()).data);
    } catch (err) {
      notify.error(errorText(err, 'The lab orders could not be loaded.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const events = ['lab-order-new', 'lab-payment-confirmed', 'queue-update'];
    events.forEach(e => socket?.on(e, load));
    return () => events.forEach(e => socket?.off(e, load));
  }, [socket, load]);

  // Paid orders first, then the most urgent, then the oldest.
  const open = orders.filter(o => o.orderStatus !== 'COMPLETED').sort((a, b) =>
    Number(a.paymentStatus === 'UNPAID') - Number(b.paymentStatus === 'UNPAID') || (URGENCY[a.priority] ?? 2) - (URGENCY[b.priority] ?? 2) || +new Date(a.createdAt) - +new Date(b.createdAt));
  const done = orders.filter(o => o.orderStatus === 'COMPLETED');
  const list = tab === 'open' ? open : done;
  const order = list.find(o => o.orderId === selectedId) || list[0];
  const openId = order && order.orderStatus !== 'COMPLETED' ? order.orderId : '';

  // The normal range depends on the test and on the patient, so both are needed before results can be typed.
  const prepare = useCallback(async () => {
    const o = orders.find(x => x.orderId === openId);
    if (!o) return;
    setSetupFailed(false);
    try {
      const [reference, patient] = await Promise.all([getLabReferenceApi(o.tests.map(t => t.testName)), getPatientByIdApi(o.patientId)]);
      setSetup({ orderId: o.orderId, reference: reference.data, patient: patient.data.patient });
    } catch (err) {
      setSetupFailed(true);
      notify.error(errorText(err, 'The normal ranges could not be loaded.'));
    }
  }, [openId, orders.length]);
  useEffect(() => { prepare(); }, [prepare]);

  const ready = setup?.orderId === order?.orderId ? setup : null;
  const child = !!ready && ready.patient.age < 18;
  const canEnter = !!order && !!ready && order.paymentStatus !== 'UNPAID' && user?.role !== 'doctor';
  const lines: Line[] = !order || !ready ? [] : order.tests.flatMap(t => {
    const known = ready.reference[t.testName] || [];
    const usual = (a: IAnalyteReference) => (child && !a.choices ? '' : ready.patient.gender === 'Male' && a.rangeMale ? a.rangeMale : a.range);
    const answer = (name: string) => entries[order.orderId]?.[`${t.testName}|${name}`]?.value || '';
    return known.length
      ? askedFor(known, answer).map(a => ({ key: `${t.testName}|${a.name}`, test: t.testName, analyte: a, name: a.name, unit: a.unit, range: usual(a) }))
      : [{ key: t.testName, test: t.testName, name: t.testName, unit: t.unit || '', range: t.referenceRange || '' }];
  });

  const entry = (l: Line): Entry => entries[order!.orderId]?.[l.key] || { value: '', flag: '', range: l.range };
  const change = (l: Line, changes: Partial<Entry>) =>
    setEntries(all => ({ ...all, [order!.orderId]: { ...all[order!.orderId], [l.key]: { ...entry(l), ...changes } } }));
  const flagOf = (l: Line) => { const x = entry(l); return readingFor(x.value, x.range, l.analyte) || x.flag; };
  const critical = lines.filter(l => flagOf(l).startsWith('Critical')).map(l => `${l.name} ${entry(l).value} ${l.unit}`.trim());

  const send = async () => {
    if (!order) return;
    setSaving(true);
    try {
      await submitLabResultsApi(order.orderId, {
        tests: order.tests.map(t => {
          const mine = lines.filter(l => l.test === t.testName);
          return mine[0].analyte
            ? { testName: t.testName, analytes: mine.map(l => ({ name: l.name, value: entry(l).value.trim(), range: entry(l).range })) }
            : { testName: t.testName, resultValue: entry(mine[0]).value.trim(), flag: flagOf(mine[0]), referenceRange: entry(mine[0]).range };
        }),
        comments: comments[order.orderId] || ''
      });
      notify.success(critical.length ? `Critical result sent. ${order.doctorName} is being alerted now.` : `Results for ${order.patientName} sent to ${order.doctorName}.`);
      setSelectedId('');
      setConfirming(false);
      await load();
    } catch (err) {
      notify.error(errorText(err, 'The results were not sent.'));
    } finally {
      setSaving(false);
    }
  };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const empty = order!.tests.filter(t => !lines.some(l => l.test === t.testName && entry(l).value.trim()));
    if (empty.length) return notify.error(`Enter a result for: ${empty.map(t => t.testName).join(', ')}.`);
    const missing = lines.filter(l => l.analyte?.required && !entry(l).value.trim());
    if (missing.length) return notify.error(`Choose an answer for: ${missing.map(l => `${l.test}: ${l.name}`).join(', ')}.`);
    if (critical.length) setConfirming(true);
    else send();
  };

  return (
    <div className="p-4 md:p-6 space-y-4">
      <div><h1 className="text-2xl font-bold">Laboratory</h1><p className="hint">Paid orders come first, then the most urgent.</p></div>
      <ListDetail record={order?.orderId} list={
        <OrderQueue loading={loading} tab={tab} onTab={t => { setTab(t); setSelectedId(''); }} selectedId={order?.orderId} onSelect={setSelectedId} empty={tab === 'open' ? 'No tests are waiting.' : 'No finished tests yet.'}
          tabs={[{ id: 'open', label: 'To do', rows: open.map(toRow) }, { id: 'done', label: 'Finished', rows: done.map(toRow) }]} />}>

        {!order ? <p className="card p-10 text-center text-sm text-muted-navy">Orders from doctors appear here.</p> : (
          <div className="space-y-4 min-w-0">
            <section className="card p-4 md:p-5 flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold">{order.patientName}</h2>
                <p className="hint">{ready ? `${ready.patient.age} years, ${ready.patient.gender}. ` : ''}{order.orderId}, ordered by {order.doctorName}</p>
                <p className="text-sm mt-2">Sample: <strong>{order.sampleType || 'Not stated'}</strong></p>
                {order.suspectedDisease && <p className="text-sm">Reason: {order.suspectedDisease}</p>}
                {order.comments && order.orderStatus !== 'COMPLETED' && <p className="text-sm">Note from the doctor: {order.comments}</p>}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {order.orderStatus !== 'COMPLETED' && order.paymentStatus !== 'UNPAID' && user?.role !== 'doctor' && <CallButton key={order.orderId} visitId={order.visitId} />}
                <StatusBadge status={order.orderStatus} /><StatusBadge status={order.paymentStatus} />
                {order.orderStatus === 'COMPLETED' && <button className="btn btn-sm btn-quiet" onClick={() => setPrinting(true)}><Printer className="w-4 h-4" />Print</button>}
              </div>
            </section>

            {order.orderStatus === 'COMPLETED' ? <LabResult order={order} /> : (
              <form onSubmit={submit} className="card p-4 md:p-5 space-y-4">
                {order.paymentStatus === 'UNPAID' && <UnpaidNotice amount={order.totalPrice} />}
                <fieldset aria-label="Results" disabled={!canEnter} className="space-y-4 disabled:opacity-60">
                  {child && <p className="rounded-xl bg-sky-50 border border-sky-200 text-sky-900 text-sm p-3">This patient is {ready!.patient.age} years old. Type the normal range for this age, because the usual adult ranges do not apply.</p>}
                  {order.tests.map(t => (
                    <div key={t.testName} role="group" aria-label={t.testName} className="border-t border-border-gray first-of-type:border-0 pt-3">
                      {lines.some(l => l.test === t.testName && l.analyte) && <h3 className="font-bold text-sm">{t.testName}</h3>}
                      {lines.filter(l => l.test === t.testName).map(l => {
                        const x = entry(l), flag = flagOf(l), auto = readingFor(x.value, x.range, l.analyte), id = `r-${l.key}`, a = l.analyte;
                        if (a && (a.choices || a.words || !a.range)) return <AnswerRow key={l.key} id={id} part={a} value={x.value} flag={flag} onChange={value => change(l, { value })} />;
                        return (
                          <div key={l.key} className={`grid grid-cols-2 ${l.analyte ? 'sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,.8fr)_minmax(0,1.6fr)]' : 'sm:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)_minmax(0,.8fr)_minmax(0,1fr)]'} items-center gap-x-3 gap-y-1.5 py-2 -mx-2 px-2 rounded-xl transition-colors ${flag.startsWith('Critical') ? 'bg-rose-50' : ''}`}>
                            <label htmlFor={id} className="text-sm font-semibold col-span-2 sm:col-span-1">{l.name}</label>
                            <span className="relative"><input id={id} className={`field font-bold ${l.unit ? '!pr-[4.75rem]' : ''}`} inputMode={l.analyte ? 'decimal' : 'text'} autoComplete="off" placeholder={l.analyte ? '' : 'Result'} value={x.value} onChange={e => change(l, { value: e.target.value })} />{l.unit && <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-navy pointer-events-none">{l.unit}</span>}</span>
                            <input aria-label={`Normal range for ${l.name}`} className="field" placeholder={l.analyte ? 'Normal range' : 'Normal range, if any'} value={x.range} onChange={e => change(l, { range: e.target.value })} />
                            <span className="flex flex-wrap items-center gap-2 sm:min-h-[1.75rem] col-span-2 sm:col-span-1">
                              {x.value.trim() && !auto && !l.analyte ? <select aria-label={`Reading for ${l.name}`} required className="field !w-36" value={x.flag} onChange={e => change(l, { flag: e.target.value })}><option value="">Reading…</option>{READINGS.map(f => <option key={f}>{f}</option>)}</select>
                                : x.value.trim() && !auto ? <span className="hint">Not compared. Enter one number and a range.</span>
                                : <><LabFlag flag={flag} /><RangeMeter value={x.value} range={x.range} flag={flag} /></>}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  ))}
                  {!ready && (setupFailed ? <p className="text-sm">The normal ranges did not load. <button type="button" className="btn btn-sm btn-quiet" onClick={prepare}>Try again</button></p> : <p className="text-sm text-muted-navy">Loading the normal ranges…</p>)}
                  <label className="block"><span className="label">Comment for the doctor</span><textarea rows={2} className="field" value={comments[order.orderId] || ''} onChange={e => setComments(all => ({ ...all, [order.orderId]: e.target.value }))} /></label>
                  <div className="flex justify-end"><button className="btn btn-primary" disabled={saving || !canEnter} aria-busy={saving}>{saving ? 'Sending…' : 'Send results to doctor'}</button></div>
                </fieldset>
              </form>
            )}
          </div>
        )}
      </ListDetail>

      {confirming && order && (
        <Modal title="Critical value: check before sending" onClose={() => setConfirming(false)} footer={<><button className="btn btn-quiet" onClick={() => setConfirming(false)}>Go back and check</button><button className="btn bg-rose-700 text-white hover:bg-rose-800" disabled={saving} aria-busy={saving} onClick={send}>{saving ? 'Sending…' : `Send and alert ${order.doctorName}`}</button></>}>
          <ul className="space-y-1.5 text-lg font-bold text-rose-800">{critical.map(c => <li key={c}>{c}</li>)}</ul>
          <p className="text-sm mt-3">Check the patient’s name, the sample and the number. {order.patientName}, {order.patientId}. If the doctor does not answer the alert soon, call them.</p>
        </Modal>
      )}
      {printing && order && (
        <Modal title="Lab report" wide onClose={() => setPrinting(false)} footer={<><button className="btn btn-quiet" onClick={() => setPrinting(false)}>Close</button><button className="btn btn-primary" onClick={() => window.print()}><Printer className="w-4 h-4" />Print or save as PDF</button></>}>
          <div data-print className="space-y-4">
            <div className="flex justify-between border-b-2 border-deep-navy pb-3"><div><p className="text-lg font-bold">MediCare General Hospital</p><p className="hint">Laboratory report</p></div><div className="text-sm text-right"><p className="font-bold">{order.patientName}</p><p className="hint">{order.patientId}</p></div></div>
            <p className="text-sm">Ordered by {order.doctorName}. Sample: {order.sampleType || 'not stated'}.</p>
            <LabResult order={order} />
            <p className="text-sm pt-6">Lab signature and stamp: ______________________</p>
          </div>
        </Modal>
      )}
    </div>
  );
};

export default LaboratoryPage;
