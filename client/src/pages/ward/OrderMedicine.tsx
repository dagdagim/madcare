import React, { useEffect, useState } from 'react';
import { AlertTriangle, Info } from 'lucide-react';
import { getMedicinesApi, orderWardMedicineApi, previewWardMedicineApi } from '../../services/api';
import { Admission, ISafetyAlert, IWardMedicineDraft, Medicine } from '../../types';
import { Combobox } from '../../components/Combobox';
import { Modal } from '../../components/Modal';
import { defaultsFor, DRUGS } from '../../clinical/catalog';
import { doseText, DOSE_UNITS, FREQUENCIES, ROUTES } from '../../clinical/directions';
import { errorText, notify } from '../../utils/notify';

/** Usual round times. Keep in step with server/src/services/wardSchedule.ts. */
const TIMES: Record<string, string[]> = {
  OD: ['08:00'], BID: ['08:00', '20:00'], TID: ['08:00', '14:00', '20:00'], QID: ['06:00', '12:00', '18:00', '22:00'],
  Q4H: ['02:00', '06:00', '10:00', '14:00', '18:00', '22:00'], Q6H: ['00:00', '06:00', '12:00', '18:00'], Q8H: ['06:00', '14:00', '22:00'], Q12H: ['08:00', '20:00'], NOCTE: ['21:00'], STAT: []
};

export const OrderMedicine: React.FC<{ admission: Admission; onClose: () => void; onSaved: () => void }> = ({ admission, onClose, onSaved }) => {
  const [stock, setStock] = useState<Medicine[]>([]);
  const [search, setSearch] = useState('');
  const [draft, setDraft] = useState<IWardMedicineDraft | null>(null);
  const [check, setCheck] = useState<{ name: string; alerts: ISafetyAlert[]; current: string[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => { getMedicinesApi().then(r => setStock(r.data)).catch(() => undefined); }, []);

  const key = draft ? JSON.stringify([draft.medicineName, draft.doseAmount, draft.doseUnit, draft.frequencyCode, draft.route, draft.durationDays, draft.prn]) : '';
  const full = (): IWardMedicineDraft => ({
    ...draft!, dose: doseText(draft!), frequency: `${FREQUENCIES.find(f => f.code === draft!.frequencyCode)?.label || ''}${draft!.prn ? ', when needed' : ''}`, overrideReason: reason.trim()
  });
  useEffect(() => {
    if (!draft) { setCheck(null); return; }
    let stale = false;
    const t = setTimeout(async () => {
      try {
        const { data } = await previewWardMedicineApi(admission.admissionId, full());
        if (!stale) { setCheck({ name: key, ...data }); setFailed(false); }
      } catch { if (!stale) setFailed(true); }
    }, 300);
    return () => { stale = true; clearTimeout(t); };
  }, [key, admission.admissionId]);

  const q = search.trim().toLowerCase();
  const names = [...new Set([...stock.map(m => m.name), ...DRUGS.map(d => d.medicineName)])];
  const options = !q ? [] : [...names.filter(n => n.toLowerCase().includes(q)).slice(0, 8).map(n => ({ key: n, label: n, detail: stock.find(m => m.name === n) ? `${stock.find(m => m.name === n)!.stockQuantity} in stock` : '' })),
    ...(names.some(n => n.toLowerCase() === q) ? [] : [{ key: search.trim(), label: `Use “${search.trim()}”`, detail: 'Not in the list' }])];
  const choose = (name: string) => {
    const d = defaultsFor(name, stock.find(m => m.name === name)?.dosageForm);
    setDraft({ medicineName: name, dose: '', doseAmount: d.doseAmount || 0, doseUnit: d.doseUnit || '', route: d.route || '', frequency: '', frequencyCode: d.frequencyCode || '', prn: !!d.prn, instructions: d.instructions || '', durationDays: d.durationDays || undefined, times: TIMES[d.frequencyCode || ''] || [] });
    setSearch('');
  };
  const set = (changes: Partial<IWardMedicineDraft>) => setDraft(d => d && { ...d, ...changes, ...('frequencyCode' in changes ? { times: TIMES[changes.frequencyCode!] } : {}) });

  const alerts = check?.alerts || [];
  const high = alerts.some(a => a.severity === 'high');
  const checked = !!check && check.name === key;
  const oneDose = draft?.frequencyCode === 'STAT';

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await orderWardMedicineApi(admission.admissionId, full());
      notify.success(`${draft!.medicineName} is on ${admission.patientName}’s chart.`);
      onSaved();
    } catch (err) {
      notify.error(errorText(err, 'The medicine was not ordered.'));
      setBusy(false);
    }
  };

  return (
    <Modal wide title={`Order a medicine for ${admission.patientName}`} onClose={onClose} footer={<><button className="btn btn-quiet" onClick={onClose}>Cancel</button><button className="btn btn-primary" form="ward-order" disabled={busy || !draft || !checked || (high && reason.trim().length < 5)} aria-busy={busy}>{busy ? 'Saving…' : draft && !checked && !failed ? 'Checking safety…' : 'Order medicine'}</button></>}>
      <form id="ward-order" onSubmit={save} className="space-y-4 min-h-[20rem]">
        {!draft ? <Combobox label="Search medicine" placeholder="Search a medicine" value={search} onChange={setSearch} options={options} onSelect={choose} /> : <>
          <p className="flex items-center justify-between gap-3 bg-soft-gray rounded-xl p-3"><strong className="text-lg">{draft.medicineName}</strong><button type="button" className="btn btn-sm btn-quiet" onClick={() => { setDraft(null); setReason(''); }}>Change</button></p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="col-span-2 sm:col-span-1"><label className="label" htmlFor="ward-dose">Dose</label><div className="flex gap-1.5"><input id="ward-dose" required type="number" min="0" step="any" className="field !w-16 !px-2" value={draft.doseAmount || ''} onChange={e => set({ doseAmount: Number(e.target.value) })} /><select aria-label="Dose unit" required className="field !px-2 min-w-0" value={draft.doseUnit} onChange={e => set({ doseUnit: e.target.value })}>{!draft.doseUnit && <option value="">Unit…</option>}{DOSE_UNITS.map(u => <option key={u}>{u}</option>)}</select></div></div>
            <label><span className="label">Route</span><select required className="field !px-2" value={draft.route} onChange={e => set({ route: e.target.value })}>{!draft.route && <option value="">Choose…</option>}{ROUTES.map(r => <option key={r.name}>{r.name}</option>)}</select></label>
            <label><span className="label">How often</span><select required className="field !px-2" value={draft.frequencyCode} onChange={e => set({ frequencyCode: e.target.value })}>{!draft.frequencyCode && <option value="">Choose…</option>}{FREQUENCIES.map(f => <option key={f.code} value={f.code}>{f.label}</option>)}</select></label>
            {!oneDose && <label><span className="label">Days (0 = until stopped)</span><input required type="number" min="0" max="365" className="field !px-2" value={draft.durationDays ?? ''} onChange={e => set({ durationDays: e.target.value === '' ? undefined : Number(e.target.value) })} /></label>}
          </div>
          {(!draft.doseAmount || !draft.doseUnit || !draft.route || !draft.frequencyCode) && <p className="text-sm rounded-xl border border-amber-200 bg-amber-50 text-amber-900 p-3">MedCare does not know the usual dose of this medicine. Fill in every field.</p>}
          {!oneDose && <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="w-4 h-4 accent-brand-600" checked={draft.prn} onChange={e => set({ prn: e.target.checked })} />Only when needed. “How often” is then the shortest gap between doses.</label>}
          {!oneDose && !draft.prn && !!draft.times?.length && <fieldset><legend className="label">Dose times</legend><div className="flex flex-wrap gap-2">{(draft.times || []).map((t, i) => <input key={i} type="time" required aria-label={`Dose time ${i + 1}`} className="field !w-32" value={t} onChange={e => set({ times: draft.times!.map((x, j) => (j === i ? e.target.value : x)) })} />)}</div></fieldset>}
          <label className="block"><span className="label">Instructions for the nurse</span><input className="field" placeholder="Give slowly over 30 minutes" value={draft.instructions} onChange={e => set({ instructions: e.target.value })} /></label>

          {!!check?.current.length && <p className="text-sm"><strong>Already taking:</strong> {check.current.join(', ')}</p>}
          {failed && <p className="text-sm rounded-xl border border-rose-300 bg-rose-50 text-rose-900 p-3">The safety check did not run. Check the connection. You cannot order until it runs.</p>}
          {alerts.length > 0 && <div className="space-y-2" role="alert">{alerts.map((a, i) => (
            <p key={i} className={`flex items-start gap-2.5 text-sm rounded-xl border p-3 ${a.severity === 'high' ? 'bg-rose-50 border-rose-300 text-rose-900' : 'bg-amber-50 border-amber-200 text-amber-900'}`}>{a.severity === 'high' ? <AlertTriangle className="w-5 h-5 shrink-0" /> : <Info className="w-5 h-5 shrink-0" />}<span><strong>{a.severity === 'high' ? 'Serious: ' : 'Take care: '}</strong>{a.message}</span></p>))}</div>}
          {high && <label className="block"><span className="label">Change the medicine, or write why it is safe to continue. The nurse will see this.</span><input className="field" value={reason} onChange={e => setReason(e.target.value)} /></label>}
        </>}
      </form>
    </Modal>
  );
};
