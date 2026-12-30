import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Info, PackagePlus, Printer } from 'lucide-react';
import { createMedicineApi, dispensePrescriptionApi, getMedicinesApi, getPatientByIdApi, getPrescriptionsApi, restockMedicineApi } from '../services/api';
import { Medicine, Patient, Prescription, PrescriptionItem } from '../types';
import { Loading } from '../components/Loading';
import { StatusBadge } from '../components/StatusBadge';
import { CallButton } from '../components/CallButton';
import { OrderQueue, QueueRow, UnpaidNotice } from '../components/OrderQueue';
import { ExternalPrescriptionModal } from '../components/ExternalPrescriptionModal';
import { Modal } from '../components/Modal';
import { ListDetail } from '../components/ListDetail';
import { useSocket } from '../context/SocketContext';
import { useAuth } from '../context/AuthContext';
import { directions, directionsAm } from '../clinical/directions';
import { waitedFor } from '../clinical/pathway';
import { errorText, notify } from '../utils/notify';
import { known } from '../clinical/pathway';
import { hospitalDate, niceDate } from '../clinical/hospitalDay';

const CATEGORIES = ['Antibiotics', 'Analgesics', 'Antimalarial', 'Antidiabetic', 'Antihypertensive', 'Gastrointestinal', 'Respiratory', 'Vitamins', 'Other'];
const FORMS = ['Tablet', 'Capsule', 'Syrup', 'Injectable', 'Ointment', 'Inhaler', 'Drops', 'Sachet'];
const NEW_MEDICINE = { name: '', category: '', dosageForm: '', strength: '', stockQuantity: '', minStockLevel: '20', purchasePrice: '', sellingPrice: '', location: '', supplier: '', batchNo: '', expiryDate: '' };
const isExternal = (i: PrescriptionItem) => i.fulfilment === 'EXTERNAL';
const soonest = (m: Medicine) => m.batches?.map(b => b.expiryDate).filter(Boolean).sort()[0];
const toRow = (rx: Prescription): QueueRow => ({
  id: rx.prescriptionId, name: rx.patientName, detail: rx.items.map(i => i.medicineName).join(', '), badge: rx.status !== 'PENDING' ? rx.status : rx.paymentStatus === 'UNPAID' ? 'UNPAID' : 'READY',
  meta: `${waitedFor(rx.createdAt)} ago`, urgent: rx.status === 'PENDING' && rx.overrideReason ? 'Safety alert' : undefined
});

export const PharmacyPage: React.FC = () => {
  const { socket } = useSocket();
  const { user } = useAuth();
  const [view, setView] = useState<'rx' | 'stock'>('rx');
  const [prescriptions, setPrescriptions] = useState<Prescription[]>([]);
  const [medicines, setMedicines] = useState<Medicine[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('open');
  const [selectedId, setSelectedId] = useState('');
  const [patient, setPatient] = useState<Patient | null>(null);
  const [busy, setBusy] = useState(false);
  const [printing, setPrinting] = useState<'' | 'labels' | 'outside' | 'all'>('');
  const [query, setQuery] = useState('');
  const [stockFilter, setStockFilter] = useState<'all' | 'low' | 'expiring'>('all');
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState(NEW_MEDICINE);
  const [restocking, setRestocking] = useState<Medicine | null>(null);
  const [restock, setRestock] = useState({ quantity: '', batchNo: '', expiryDate: '' });
  const canWork = user?.role !== 'doctor';

  const load = useCallback(async () => {
    try {
      const [rx, med] = await Promise.all([getPrescriptionsApi(), getMedicinesApi()]);
      setPrescriptions(rx.data);
      setMedicines(med.data);
    } catch (err) {
      notify.error(errorText(err, 'The pharmacy could not be loaded.'));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    load();
    const events = ['pharmacy-rx-new', 'pharmacy-rx-paid', 'queue-update'];
    events.forEach(e => socket?.on(e, load));
    return () => events.forEach(e => socket?.off(e, load));
  }, [socket, load]);

  const open = prescriptions.filter(r => r.status === 'PENDING').sort((a, b) => Number(a.paymentStatus === 'UNPAID') - Number(b.paymentStatus === 'UNPAID') || +new Date(a.createdAt) - +new Date(b.createdAt));
  const done = prescriptions.filter(r => r.status !== 'PENDING');
  const list = tab === 'open' ? open : done;
  const rx = list.find(r => r.prescriptionId === selectedId) || list[0];

  const patientId = rx?.patientId;
  useEffect(() => {
    setPatient(null);
    if (!patientId) return;
    let stale = false;
    getPatientByIdApi(patientId).then(r => !stale && setPatient(r.data.patient)).catch(err => !stale && notify.error(errorText(err, 'The patient’s allergies could not be loaded.')));
    return () => { stale = true; };
  }, [patientId]);

  const here = rx?.items.filter(i => !isExternal(i)) || [];
  const outside = rx?.items.filter(isExternal) || [];
  const stockOf = (name: string) => medicines.find(m => m.name.toLowerCase() === name.toLowerCase());

  const run = async (work: () => Promise<void>, fallback: string) => {
    setBusy(true);
    try { await work(); await load(); } catch (err) { notify.error(errorText(err, fallback)); } finally { setBusy(false); }
  };
  const dispense = () => run(async () => {
    const id = rx!.prescriptionId;
    await dispensePrescriptionApi(id);
    notify.success(`Medicines given to ${rx!.patientName}.`);
    setTab('done'); setSelectedId(id);
    if (here.length) setPrinting('labels');
  }, 'The medicines were not marked as given.');
  const addMedicine = (e: React.FormEvent) => {
    e.preventDefault();
    run(async () => {
      const { batchNo, expiryDate, ...rest } = form;
      const stockQuantity = Number(form.stockQuantity);
      await createMedicineApi({ ...rest, stockQuantity, minStockLevel: Number(form.minStockLevel), purchasePrice: Number(form.purchasePrice), sellingPrice: Number(form.sellingPrice), batches: [{ batchNo, expiryDate, quantity: stockQuantity }] });
      notify.success(`${form.name} added to stock.`);
      setAdding(false); setForm(NEW_MEDICINE);
    }, 'The medicine was not added.');
  };
  const addStock = (e: React.FormEvent) => {
    e.preventDefault();
    run(async () => {
      await restockMedicineApi(restocking!._id, { quantityToAdd: Number(restock.quantity), batchNo: restock.batchNo, expiryDate: restock.expiryDate });
      notify.success(`${restock.quantity} added to ${restocking!.name}.`);
      setRestocking(null); setRestock({ quantity: '', batchNo: '', expiryDate: '' });
    }, 'The stock was not added.');
  };

  const today = hospitalDate();
  const in90 = hospitalDate(new Date(Date.now() + 90 * 86400000));
  const isLow = (m: Medicine) => m.stockQuantity <= m.minStockLevel;
  const isExpiring = (m: Medicine) => { const d = soonest(m); return !!d && d.slice(0, 10) <= in90; };
  const low = medicines.filter(isLow), expiring = medicines.filter(isExpiring);
  const q = query.trim().toLowerCase();
  const stock = (stockFilter === 'low' ? low : stockFilter === 'expiring' ? expiring : medicines).filter(m => !q || `${m.name} ${m.category} ${m.location}`.toLowerCase().includes(q));
  const field = (key: keyof typeof form, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => <label><span className="label">{label}</span><input className="field" value={form[key]} onChange={e => setForm({ ...form, [key]: e.target.value })} {...props} /></label>;

  return (
    <div className="p-4 md:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Pharmacy</h1>
        <div className="flex gap-2">
          <button aria-pressed={view === 'rx'} className={`btn ${view === 'rx' ? 'btn-primary' : 'btn-quiet'}`} onClick={() => setView('rx')}>Prescriptions</button>
          <button aria-pressed={view === 'stock'} className={`btn ${view === 'stock' ? 'btn-primary' : 'btn-quiet'}`} onClick={() => setView('stock')}>Stock{low.length ? `, ${low.length} low` : ''}</button>
        </div>
      </div>

      {view === 'rx' ? (
        <ListDetail record={rx?.prescriptionId} list={
          <OrderQueue loading={loading} tab={tab} onTab={t => { setTab(t); setSelectedId(''); }} selectedId={rx?.prescriptionId} onSelect={setSelectedId} empty={tab === 'open' ? 'No prescriptions are waiting.' : 'Nothing here yet.'}
            tabs={[{ id: 'open', label: 'To give', rows: open.map(toRow) }, { id: 'done', label: 'Closed', rows: done.map(toRow) }]} />}>
          {!rx ? <p className="card p-10 text-center text-sm text-muted-navy">Prescriptions from doctors appear here.</p> : (
            <section className="card p-4 md:p-5 space-y-4 min-w-0">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div><h2 className="text-xl font-bold">{rx.patientName}</h2><p className="hint">{rx.patientId}{patient ? `, ${patient.age} years, ${patient.gender}` : ''}. {rx.prescriptionId} by {rx.doctorName}</p>{rx.diagnosis && <p className="text-sm mt-1">Diagnosis: <strong>{rx.diagnosis}</strong></p>}</div>
                <div className="flex flex-wrap items-center gap-2">{rx.status === 'PENDING' && rx.paymentStatus !== 'UNPAID' && user?.role !== 'doctor' && <CallButton key={rx.prescriptionId} visitId={rx.visitId} />}<StatusBadge status={rx.status} /><StatusBadge status={rx.paymentStatus} /><button className="btn btn-sm btn-quiet" onClick={() => setPrinting('all')}><Printer className="w-4 h-4" />Prescription</button></div>
              </div>
              {patient && (known(patient.allergies).length ? <p className="flex gap-2 text-sm bg-rose-50 text-rose-900 border border-rose-300 rounded-xl p-3"><AlertTriangle className="w-5 h-5 shrink-0" /><span><strong>Allergic to</strong> {known(patient.allergies).join(', ')}</span></p> : <p className="text-sm text-muted-navy">No allergies recorded. Ask the patient before giving medicines.</p>)}
              {!!rx.safetyAlerts?.length && <div className="rounded-xl border border-amber-200 bg-amber-50 text-amber-900 p-3.5 text-sm space-y-1.5"><p className="font-bold">Alerts shown to the doctor</p>{rx.safetyAlerts.map((a, i) => <p key={i} className="flex gap-2">{a.severity === 'high' ? <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-800" /> : <Info className="w-4 h-4 shrink-0 mt-0.5" />}{a.message}</p>)}{rx.overrideReason && <p><strong>Doctor’s reason to continue:</strong> {rx.overrideReason}</p>}</div>}
              {rx.notesToPharmacist && <p className="text-sm bg-soft-gray rounded-xl p-3"><strong>Note from the doctor:</strong> {rx.notesToPharmacist}</p>}
              {rx.status === 'PENDING' && rx.paymentStatus === 'UNPAID' && <UnpaidNotice amount={rx.totalPrice} />}
              {rx.status === 'CANCELLED' && <p className="text-sm bg-rose-50 text-rose-900 border border-rose-300 rounded-xl p-3"><strong>Cancelled by the doctor.</strong> {rx.cancelReason}</p>}

              {here.length > 0 && <div><h3 className="font-bold text-sm">Give from this pharmacy</h3><ul className="divide-y divide-border-gray">{here.map((m, i) => { const s = stockOf(m.medicineName); const short = rx.status === 'PENDING' && (s?.stockQuantity ?? 0) < m.quantity; return (
                <li key={i} className="py-3 flex justify-between gap-4 text-sm"><div><p className="font-bold">{m.medicineName}</p><p>{directions(m)} {m.instructions}</p>{rx.status === 'PENDING' && <p className={`text-xs mt-0.5 ${short ? 'text-rose-800 font-bold' : 'text-muted-navy'}`}>{s ? `${s.stockQuantity} in stock, ${s.location || 'shelf not set'}` : 'Not in the stock list'}</p>}</div><p className="text-right shrink-0"><strong className="text-base">{m.quantity}</strong><span className="block hint">{m.quantity * m.unitPrice} ETB</span></p></li>); })}</ul></div>}
              {outside.length > 0 && <div className="rounded-xl border border-border-gray p-3.5"><div className="flex flex-wrap justify-between gap-2 items-center"><h3 className="font-bold text-sm">Buy at an outside pharmacy</h3><button className="btn btn-sm btn-quiet" onClick={() => setPrinting('outside')}><Printer className="w-4 h-4" />Print for outside</button></div><ul className="mt-1 text-sm space-y-1">{outside.map((m, i) => <li key={i}><strong>{m.medicineName}</strong>, quantity {m.quantity}. {directions(m)}</li>)}</ul></div>}

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-gray pt-4">
                <p className="text-sm">{rx.status === 'DISPENSED' ? `Given by ${rx.pharmacistName || 'the pharmacy'}${rx.dispensedAt ? ` on ${niceDate(rx.dispensedAt)}` : ''}` : <><strong>{rx.totalPrice} ETB</strong> in total</>}</p>
                {rx.status === 'PENDING' && canWork && <button className="btn btn-primary" disabled={busy || rx.paymentStatus === 'UNPAID'} aria-busy={busy} onClick={dispense}>{here.length ? 'Give medicines to patient' : 'Outside prescription handed over'}</button>}
                {rx.status === 'DISPENSED' && here.length > 0 && <button className="btn btn-quiet" onClick={() => setPrinting('labels')}><Printer className="w-4 h-4" />Print labels</button>}
              </div>
            </section>
          )}
        </ListDetail>
      ) : (
        <section className="card overflow-hidden">
          <div className="p-4 flex flex-wrap items-center gap-2 border-b border-border-gray">
            {([['all', 'All', medicines.length], ['low', 'Low or out', low.length], ['expiring', 'Expires within 90 days', expiring.length]] as const).map(([id, label, n]) => <button key={id} aria-pressed={stockFilter === id} className={`btn btn-sm ${stockFilter === id ? 'btn-primary' : 'btn-quiet'}`} onClick={() => setStockFilter(id)}>{label} {n}</button>)}
            <input className="field sm:!w-64 sm:ml-auto" aria-label="Search stock" placeholder="Medicine, group or shelf" value={query} onChange={e => setQuery(e.target.value)} />
            {canWork && <button className="btn btn-primary" onClick={() => setAdding(true)}><PackagePlus className="w-4 h-4" />Add medicine</button>}
          </div>
          <div className="overflow-x-auto"><table className="w-full text-sm text-left">
            <thead className="text-xs text-muted-navy bg-soft-gray"><tr>{['Medicine', 'Group', 'In stock', 'Reorder at', 'Price, ETB', 'Shelf', 'First expiry', ''].map((h, i) => <th key={i} className={`px-4 py-2.5 font-semibold ${[2, 3, 4].includes(i) ? 'text-right' : ''}`}>{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-border-gray">{stock.map(m => { const exp = soonest(m); return <tr key={m._id}>
              <td className="px-4 py-2.5 font-bold">{m.name}<span className="block hint font-normal">{m.dosageForm}</span></td><td className="px-4 py-2.5">{m.category}</td>
              <td className={`px-4 py-2.5 text-right font-bold ${isLow(m) ? 'text-rose-800' : ''}`}>{m.stockQuantity}{isLow(m) && <span className="block text-2xs">{m.stockQuantity <= 0 ? 'Out' : 'Low'}</span>}</td><td className="px-4 py-2.5 text-right">{m.minStockLevel}</td><td className="px-4 py-2.5 text-right">{m.sellingPrice}</td><td className="px-4 py-2.5">{m.location}</td>
              <td className={`px-4 py-2.5 whitespace-nowrap ${isExpiring(m) ? 'text-rose-800 font-bold' : ''}`}>{exp ? `${exp.slice(0, 10)}${exp.slice(0, 10) < today ? ', expired' : ''}` : 'Not recorded'}</td>
              <td className="px-4 py-2.5 text-right">{canWork && <button className="btn btn-sm btn-quiet" onClick={() => setRestocking(m)}>Add stock</button>}</td></tr>; })}</tbody>
          </table></div>
          {!stock.length && (loading ? <Loading bare /> : <p className="p-10 text-center text-sm text-muted-navy">No medicine matches.</p>)}
        </section>
      )}

      {adding && <Modal title="Add medicine" wide onClose={() => setAdding(false)} footer={<><button className="btn btn-quiet" onClick={() => setAdding(false)}>Cancel</button><button className="btn btn-primary" form="medicine" disabled={busy} aria-busy={busy}>Add medicine</button></>}>
        <form id="medicine" onSubmit={addMedicine} className="grid sm:grid-cols-2 gap-3">
          <div className="sm:col-span-2 grid">{field('name', 'Name and strength', { required: true, placeholder: 'Amoxicillin 500mg' })}</div>
          <label><span className="label">Group</span><select required className="field" value={form.category} onChange={e => setForm({ ...form, category: e.target.value })}><option value="">Choose…</option>{CATEGORIES.map(c => <option key={c}>{c}</option>)}</select></label>
          <label><span className="label">Form</span><select required className="field" value={form.dosageForm} onChange={e => setForm({ ...form, dosageForm: e.target.value })}><option value="">Choose…</option>{FORMS.map(c => <option key={c}>{c}</option>)}</select></label>
          {field('strength', 'Strength', { required: true, placeholder: '500mg' })}{field('stockQuantity', 'Quantity', { required: true, type: 'number', min: 0 })}
          {field('minStockLevel', 'Reorder when stock reaches', { required: true, type: 'number', min: 0 })}{field('sellingPrice', 'Selling price each, ETB', { required: true, type: 'number', min: 0, step: '0.01' })}
          {field('purchasePrice', 'Cost each, ETB', { required: true, type: 'number', min: 0, step: '0.01' })}{field('location', 'Shelf', { required: true })}
          {field('supplier', 'Supplier', { required: true })}{field('batchNo', 'Batch number', { required: true })}{field('expiryDate', 'Expiry date', { required: true, type: 'date', min: today })}
        </form></Modal>}
      {restocking && <Modal title={`Add stock: ${restocking.name}`} onClose={() => setRestocking(null)} footer={<><button className="btn btn-quiet" onClick={() => setRestocking(null)}>Cancel</button><button className="btn btn-primary" form="restock" disabled={busy} aria-busy={busy}>Add stock</button></>}>
        <form id="restock" onSubmit={addStock} className="space-y-3"><p className="text-sm">{restocking.stockQuantity} in stock now{Number(restock.quantity) > 0 ? `, ${restocking.stockQuantity + Number(restock.quantity)} after this` : ''}.</p>
          <label className="block"><span className="label">Quantity received</span><input required type="number" min="1" className="field" value={restock.quantity} onChange={e => setRestock({ ...restock, quantity: e.target.value })} /></label>
          <label className="block"><span className="label">Batch number</span><input required className="field" value={restock.batchNo} onChange={e => setRestock({ ...restock, batchNo: e.target.value })} /></label>
          <label className="block"><span className="label">Expiry date</span><input required type="date" min={today} className="field" value={restock.expiryDate} onChange={e => setRestock({ ...restock, expiryDate: e.target.value })} /></label></form></Modal>}
      {printing === 'labels' && rx && <Modal title="Medicine labels" onClose={() => setPrinting('')} footer={<><button className="btn btn-quiet" onClick={() => setPrinting('')}>Close</button><button className="btn btn-primary" onClick={() => window.print()}><Printer className="w-4 h-4" />Print labels</button></>}>
        <div data-print className="space-y-3">{here.map((m, i) => <div key={i} className="border-2 border-deep-navy rounded-xl p-3 text-sm break-inside-avoid space-y-1"><p className="flex justify-between gap-3"><strong>{rx.patientName}</strong><span className="hint">{rx.prescriptionId}, {niceDate(rx.dispensedAt || Date.now())}</span></p><p className="text-base font-bold">{m.medicineName}, {m.quantity}</p><p>{directions(m)} {m.instructions}</p>{directionsAm(m) && <p lang="am">{directionsAm(m)}</p>}<p className="hint">MediCare Pharmacy. Keep away from children. / ከልጆች ያርቁ።</p></div>)}</div></Modal>}
      {rx && <ExternalPrescriptionModal isOpen={printing === 'outside' || printing === 'all'} onClose={() => setPrinting('')} prescription={rx} patient={patient} outOfStockItems={printing === 'outside' ? outside : undefined} />}
    </div>
  );
};

export default PharmacyPage;
