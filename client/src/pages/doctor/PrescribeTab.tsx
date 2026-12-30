import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ChevronDown, Info, Printer, Send, Trash2, XCircle } from 'lucide-react';
import { cancelPrescriptionApi, createPrescriptionApi, getMedicinesApi, previewPrescriptionApi } from '../../services/api';
import { Medicine, Patient, Prescription, PrescriptionItem, ISafetyAlert, Visit } from '../../types';
import { Combobox } from '../../components/Combobox';
import { ExternalPrescriptionModal } from '../../components/ExternalPrescriptionModal';
import { Modal } from '../../components/Modal';
import { etb } from '../../components/MedicinePrice';
import { StockList } from '../../components/StockList';
import { StatusBadge } from '../../components/StatusBadge';
import { defaultsFor, DRUGS, RX_SETS } from '../../clinical/catalog';
import { ADVICE, directions, directionsAm, doseText, DOSE_UNITS, FREQUENCIES, missingFrom, quantityFor, ROUTES } from '../../clinical/directions';
import { errorText, notify } from '../../utils/notify';
import { dateAndTime } from '../../clinical/hospitalDay';

interface Props {
  patient: Patient;
  visit: Visit;
  hasDiagnosis: boolean;
  items: PrescriptionItem[];
  setItems: React.Dispatch<React.SetStateAction<PrescriptionItem[]>>;
  sent: Prescription[];
  readOnly: boolean;
  beforeSend: () => Promise<boolean>;
  onChange: () => Promise<any>;
}

const complete = (item: PrescriptionItem): PrescriptionItem => ({
  ...item,
  dose: doseText(item),
  frequency: `${FREQUENCIES.find(f => f.code === item.frequencyCode)?.label || item.frequency}${item.prn ? ', when needed' : ''}`
});

const OVERRIDE_REASONS = ['Has taken this before without a problem', 'Benefit is greater than the risk, will monitor', 'No suitable alternative available'];
const simple = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, '');

export const PrescribeTab: React.FC<Props> = ({ patient, visit, hasDiagnosis, items, setItems, sent, readOnly, beforeSend, onChange }) => {
  const [medicines, setMedicines] = useState<Medicine[]>([]);
  const [search, setSearch] = useState('');
  const [preview, setPreview] = useState<{ key: string; items: PrescriptionItem[]; alerts: ISafetyAlert[]; activeMedicines: string[] } | null>(null);
  const [checkFailed, setCheckFailed] = useState(false);
  const [reason, setReason] = useState('');
  const [pharmacyNote, setPharmacyNote] = useState('');
  const [sending, setSending] = useState(false);
  const [printing, setPrinting] = useState<Prescription | null>(null);
  const [cancelling, setCancelling] = useState<Prescription | null>(null);
  const [cancelReason, setCancelReason] = useState('');

  const [listOpen, setListOpen] = useState(true);
  const [stockLoaded, setStockLoaded] = useState(false);
  // Read again after sending and each time the list is opened, because other doctors use the same stock.
  useEffect(() => {
    getMedicinesApi().then(res => { setMedicines(res.data); setStockLoaded(true); }).catch(err => notify.error(errorText(err, 'The pharmacy stock list could not be loaded.')));
  }, [listOpen, sent.length]);

  const finalItems = useMemo(() => items.map(complete), [items]);
  const key = JSON.stringify(finalItems);

  useEffect(() => {
    if (!items.length) { setPreview(null); setReason(''); return; }
    let stale = false;
    const timer = setTimeout(async () => {
      try {
        const { data } = await previewPrescriptionApi(patient.patientId, finalItems);
        if (!stale) { setPreview({ key, ...data }); setCheckFailed(false); }
      } catch {
        if (!stale) setCheckFailed(true);
      }
    }, 350);
    return () => { stale = true; clearTimeout(timer); };
  }, [key, patient.patientId]);

  /** Prefer the exact name the pharmacy uses, so the price and stock can be found. */
  const inStock = (name: string) => medicines.find(m => simple(m.name) === simple(name));
  const addMedicine = (name: string) => {
    const base = { ...defaultsFor(inStock(name)?.name || name, inStock(name)?.dosageForm), unitPrice: 0, quantity: 0, dose: '', frequency: '' } as PrescriptionItem;
    setItems(list => [...list, { ...base, quantity: quantityFor(base) }]);
  };

  const q = search.trim().toLowerCase();
  const options = useMemo(() => {
    if (!q) return [];
    const stock = medicines.filter(m => `${m.name} ${m.category}`.toLowerCase().includes(q)).map(m => ({ key: m.name, label: m.name, detail: m.stockQuantity > 0 ? `${m.stockQuantity} in stock, ${m.sellingPrice ? `${m.sellingPrice} ETB each` : 'no price yet'}` : 'Out of stock' }));
    const others = DRUGS.filter(d => d.medicineName.toLowerCase().includes(q) && !medicines.some(m => simple(m.name) === simple(d.medicineName))).map(d => ({ key: d.medicineName, label: d.medicineName, detail: 'Outside pharmacy' }));
    const list = [...stock, ...others].slice(0, 9);
    return list.some(o => o.label.toLowerCase() === q) ? list : [...list, { key: search.trim(), label: `Use “${search.trim()}”`, detail: 'Not in the list' }];
  }, [q, medicines]);

  const change = (index: number, changes: Partial<PrescriptionItem>) =>
    setItems(list => list.map((item, i) => {
      if (i !== index) return item;
      const next = { ...item, ...changes };
      if (changes.frequencyCode === 'STAT' && !next.durationDays) next.durationDays = 1;
      return 'quantity' in changes ? next : { ...next, quantity: ['doseAmount', 'doseUnit', 'frequencyCode', 'durationDays'].some(k => k in changes) ? quantityFor(next) : next.quantity };
    }));
  const toggleAdvice = (index: number, text: string) => {
    const parts = (items[index].instructions || '').split('. ').map(s => s.replace(/\.$/, '').trim()).filter(Boolean);
    change(index, { instructions: (parts.includes(text) ? parts.filter(p => p !== text) : [...parts, text]).join('. ') });
  };

  const checked = !!preview && preview.key === key;
  const alerts = preview?.alerts || [];
  const high = alerts.filter(a => a.severity === 'high');
  const unfinished = items.filter(i => missingFrom(i).length || !i.quantity).map(i => i.medicineName);
  const total = (preview?.items || []).filter(i => i.fulfilment === 'HOSPITAL').reduce((sum, i) => sum + i.quantity * i.unitPrice, 0);

  const send = async () => {
    setSending(true);
    try {
      if (!(await beforeSend())) return;
      const { data } = await createPrescriptionApi({ visitId: visit.visitId, patientId: patient.patientId, patientName: patient.fullName, items: finalItems, overrideReason: high.length ? reason : '', notesToPharmacist: pharmacyNote });
      setItems([]);
      setReason('');
      setPharmacyNote('');
      notify.success(`Prescription ${data.prescriptionId} sent to the pharmacy.`);
      await onChange();
    } catch (err) {
      notify.error(errorText(err, 'The prescription was not sent.'));
    } finally {
      setSending(false);
    }
  };

  const cancel = async () => {
    try {
      await cancelPrescriptionApi(cancelling!.prescriptionId, cancelReason);
      setCancelling(null);
      setCancelReason('');
      notify.success('Prescription cancelled.');
      await onChange();
    } catch (err) {
      notify.error(errorText(err, 'The prescription was not cancelled.'));
    }
  };

  return (
    <div className="space-y-4">
      {!readOnly && (
        <section className="card p-4 md:p-5 space-y-4">
          <Combobox label="Search medicine" placeholder="Search a medicine to add" value={search} onChange={setSearch} options={options} onSelect={name => { addMedicine(name); setSearch(''); }} />
          <div className="space-y-2">
            <button type="button" className="flex items-center gap-1.5 text-sm font-bold text-brand-700" aria-expanded={listOpen} onClick={() => setListOpen(o => !o)}><ChevronDown className={`w-4 h-4 transition-transform ${listOpen ? '' : '-rotate-90'}`} />In our pharmacy{stockLoaded ? `, ${medicines.length} medicine${medicines.length === 1 ? '' : 's'}` : ''}</button>
            {listOpen && stockLoaded && <StockList medicines={medicines} chosen={items.map(i => i.medicineName)} onAdd={addMedicine} />}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-muted-navy">Start from a set</span>
            {RX_SETS.map(s => <button key={s.name} className="btn btn-sm btn-quiet" onClick={() => s.medicines.forEach(addMedicine)}>{s.name}</button>)}
          </div>
          {!!preview?.activeMedicines.length && <p className="text-sm bg-soft-gray rounded-xl px-3 py-2"><strong>Already taking:</strong> {preview.activeMedicines.join(', ')}</p>}

          {items.length === 0 && <p className="text-sm text-muted-navy text-center py-6 border border-dashed border-border-gray rounded-xl">Search for a medicine or start from a set. Allergies and interactions are checked as you write.</p>}

          <ul className="space-y-3">
            {items.map((item, i) => {
              const info = preview?.items[i]?.medicineName === item.medicineName ? preview.items[i] : undefined;
              const missing = missingFrom(item), gap = (field: string) => (missing.includes(field) ? '!border-amber-500 !bg-amber-50' : '');
              const flagged = high.some(a => a.medicines.some(m => m === item.medicineName));
              return (
                <li key={i} className={`rounded-xl border ${flagged ? 'border-rose-400' : 'border-border-gray'}`}>
                  <div className="flex items-start justify-between gap-3 px-3.5 pt-3">
                    <div>
                      <p className="font-bold">{item.medicineName}</p>
                      {info && !item.quantity && <p className="text-xs text-muted-navy">{info.inStock ? `${info.inStock} in stock${info.unitPrice ? `, ${etb(info.unitPrice)} each` : ''}` : 'Not in stock. The patient buys it outside.'}</p>}
                      {info && !!item.quantity && <p className={`text-xs ${info.fulfilment === 'HOSPITAL' ? 'text-green-800' : 'text-amber-900'}`}>
                        {info.fulfilment === 'HOSPITAL' ? (info.unitPrice ? `In stock, ${info.quantity} × ${etb(info.unitPrice)} = ${etb(info.quantity * info.unitPrice)}` : 'In stock, but it has no price yet. The pharmacy sets it before the patient pays.') : info.inStock ? `Only ${info.inStock} in stock. The patient buys it outside.` : 'Not in stock. The patient buys it outside.'}
                      </p>}
                    </div>
                    <button aria-label={`Remove ${item.medicineName}`} className="p-2 rounded-lg text-rose-800 hover:bg-rose-50" onClick={() => setItems(list => list.filter((_, j) => j !== i))}><Trash2 className="w-4 h-4" /></button>
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-[1.6fr_1fr_1.3fr_.6fr_.7fr] gap-3 px-3.5 py-3">
                    <div className="col-span-2 md:col-span-1"><label className="label" htmlFor={`dose-${i}`}>Dose</label>
                      <div className="flex gap-1.5">
                        <input id={`dose-${i}`} type="number" min="0" step="any" className={`field !w-14 !px-2 ${gap('dose')}`} value={item.doseAmount || ''} onChange={e => change(i, { doseAmount: Number(e.target.value) })} />
                        <select aria-label="Dose unit" className={`field !px-2 min-w-0 ${item.doseUnit ? '' : gap('dose')}`} value={item.doseUnit} onChange={e => change(i, { doseUnit: e.target.value })}>{!item.doseUnit && <option value="">Unit…</option>}{DOSE_UNITS.map(u => <option key={u}>{u}</option>)}</select>
                      </div></div>
                    <label><span className="label">Route</span><select className={`field !px-2 ${gap('route')}`} value={item.route} onChange={e => change(i, { route: e.target.value })}>{!item.route && <option value="">Choose…</option>}{ROUTES.map(r => <option key={r.name}>{r.name}</option>)}</select></label>
                    <label><span className="label">How often</span><select className={`field !px-2 ${gap('how often')}`} value={item.frequencyCode} onChange={e => change(i, { frequencyCode: e.target.value })}>{!item.frequencyCode && <option value="">Choose…</option>}{FREQUENCIES.map(f => <option key={f.code} value={f.code}>{f.label}</option>)}</select></label>
                    <label><span className="label">Days</span><input type="number" min="1" className={`field !px-2 ${gap('days')}`} value={item.durationDays || ''} onChange={e => change(i, { durationDays: Number(e.target.value) })} /></label>
                    <label><span className="label">Quantity</span><input type="number" min="1" className="field !px-2" value={item.quantity || ''} onChange={e => change(i, { quantity: Number(e.target.value) })} /></label>
                  </div>
                  <div className="px-3.5 pb-3 space-y-2.5">
                    <div className="flex flex-wrap gap-1.5">
                      <button aria-pressed={!!item.prn} onClick={() => change(i, { prn: !item.prn })} className={`rounded-full border px-2.5 py-1 text-xs ${item.prn ? 'bg-brand-600 border-brand-600 text-white font-semibold' : 'border-border-gray hover:bg-soft-gray'}`}>Only when needed</button>
                      {ADVICE.map(a => {
                        const on = (item.instructions || '').includes(a.en);
                        return <button key={a.en} aria-pressed={on} onClick={() => toggleAdvice(i, a.en)} className={`rounded-full border px-2.5 py-1 text-xs ${on ? 'bg-brand-600 border-brand-600 text-white font-semibold' : 'border-border-gray hover:bg-soft-gray'}`}>{a.en}</button>;
                      })}
                    </div>
                    <input className="field" aria-label={`Extra instructions for ${item.medicineName}`} placeholder="Other instructions" value={item.instructions} onChange={e => change(i, { instructions: e.target.value })} />
                    <div className="text-sm bg-soft-gray rounded-xl px-3 py-2">
                      {missing.length ? <p className="font-semibold text-amber-900">Fill in: {missing.join(', ')}.</p> : <>
                        <p>{directions(item)} {item.instructions}</p>
                        <p lang="am" className="text-muted-navy">{directionsAm(item)}</p></>}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>

          {items.length > 0 && <>
            {checkFailed && <p className="text-sm rounded-xl border border-rose-300 bg-rose-50 text-rose-900 p-3">The safety check did not run. Check the connection. You cannot send until it runs.</p>}
            {alerts.length > 0 && (
              <div className="space-y-2" role="alert">
                {alerts.map((a, i) => (
                  <p key={i} className={`flex items-start gap-2.5 text-sm rounded-xl border p-3 ${a.severity === 'high' ? 'bg-rose-50 border-rose-300 text-rose-900' : 'bg-amber-50 border-amber-200 text-amber-900'}`}>
                    {a.severity === 'high' ? <AlertTriangle className="w-5 h-5 shrink-0" /> : <Info className="w-5 h-5 shrink-0" />}
                    <span><strong>{a.severity === 'high' ? 'Serious: ' : 'Take care: '}</strong>{a.message}</span>
                  </p>
                ))}
              </div>
            )}
            {high.length > 0 && (
              <div className="rounded-xl border border-rose-300 p-3.5 space-y-2">
                <label className="label" htmlFor="override">Change the medicine, or write why it is safe to continue. The pharmacist will see this.</label>
                <input id="override" className="field" value={reason} onChange={e => setReason(e.target.value)} />
                <div className="flex flex-wrap gap-1.5">{OVERRIDE_REASONS.map(r => <button key={r} className="btn btn-sm btn-quiet" onClick={() => setReason(r)}>{r}</button>)}</div>
              </div>
            )}
            <label className="block"><span className="label">Note to the pharmacist</span><input className="field" value={pharmacyNote} onChange={e => setPharmacyNote(e.target.value)} /></label>
            {!hasDiagnosis && <p className="text-sm text-amber-900">No diagnosis is recorded yet. The pharmacist uses it to check the prescription.</p>}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-gray pt-4">
              <p className="text-sm">{unfinished.length ? <span className="text-amber-900">Not complete yet: <strong>{unfinished.join(', ')}</strong></span> : checked ? <><strong>{etb(total)}</strong> to pay at reception</> : <span className="text-muted-navy">Checking safety and stock…</span>}</p>
              <div className="flex gap-2">
                <button className="btn btn-quiet" onClick={() => setItems([])}>Clear</button>
                <button className="btn btn-primary" disabled={sending || !checked || unfinished.length > 0 || (high.length > 0 && reason.trim().length < 5)} aria-busy={sending} onClick={send}><Send className="w-4 h-4" />Send to pharmacy</button>
              </div>
            </div>
            <p className="hint">Checks cover common allergies, interactions and doses only. They do not replace your judgement or the pharmacist’s.</p>
          </>}
        </section>
      )}

      {sent.map(rx => (
        <section key={rx.prescriptionId} className="card p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm"><strong>{rx.prescriptionId}</strong> <span className="hint">{dateAndTime(rx.createdAt)}, {rx.doctorName}</span></p>
            <div className="flex items-center gap-2">
              <StatusBadge status={rx.status} />{rx.status === 'PENDING' && <StatusBadge status={rx.paymentStatus} />}
              <button className="btn btn-sm btn-quiet" onClick={() => setPrinting(rx)}><Printer className="w-4 h-4" />Print</button>
              {rx.status === 'PENDING' && !readOnly && <button className="btn btn-sm btn-danger" onClick={() => setCancelling(rx)}><XCircle className="w-4 h-4" />Cancel</button>}
            </div>
          </div>
          <ul className={`mt-2 text-sm space-y-1.5 ${rx.status === 'CANCELLED' ? 'line-through text-muted-navy' : ''}`}>{rx.items.map((m, i) => <li key={i}><strong>{m.medicineName}</strong> {directions(m)}</li>)}</ul>
          {rx.cancelReason && <p className="hint mt-2">Cancelled: {rx.cancelReason}</p>}
          {rx.overrideReason && <p className="text-xs text-rose-800 mt-2">Safety alert overridden: {rx.overrideReason}</p>}
        </section>
      ))}
      {readOnly && !sent.length && <p className="card p-6 text-sm text-center text-muted-navy">Nothing was prescribed in this visit.</p>}

      {printing && <ExternalPrescriptionModal isOpen onClose={() => setPrinting(null)} prescription={printing} patient={patient} />}
      {cancelling && (
        <Modal title={`Cancel ${cancelling.prescriptionId}?`} onClose={() => setCancelling(null)} footer={<>
          <button className="btn btn-quiet" onClick={() => setCancelling(null)}>Keep it</button>
          <button className="btn btn-danger" disabled={!cancelReason.trim()} onClick={cancel}>Cancel prescription</button>
        </>}>
          <label className="block"><span className="label">Reason</span><input className="field" autoFocus value={cancelReason} onChange={e => setCancelReason(e.target.value)} /></label>
        </Modal>
      )}
    </div>
  );
};
