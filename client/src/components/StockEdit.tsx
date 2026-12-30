import React, { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { correctStockApi } from '../services/api';
import { Medicine } from '../types';
import { errorText, notify } from '../utils/notify';
import { Modal } from './Modal';

/** Puts the list right after a count. New deliveries go through "Add stock" instead. */
export const StockEdit: React.FC<{ medicine: Medicine; onClose: () => void; onSaved: () => void }> = ({ medicine, onClose, onSaved }) => {
  const [quantity, setQuantity] = useState(String(medicine.stockQuantity));
  const [location, setLocation] = useState(medicine.location);
  const [batches, setBatches] = useState(() => (medicine.batches?.length ? medicine.batches : [{ batchNo: '', expiryDate: '', quantity: 0 }]).map(b => ({ ...b, expiryDate: (b.expiryDate || '').slice(0, 10) })));
  const [saving, setSaving] = useState(false);
  const difference = quantity === '' ? 0 : Number(quantity) - medicine.stockQuantity;
  const change = (index: number, changes: Partial<Medicine['batches'][number]>) => setBatches(list => list.map((b, i) => (i === index ? { ...b, ...changes } : b)));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await correctStockApi(medicine._id, { countedFrom: medicine.stockQuantity, stockQuantity: Number(quantity), location, batches });
      notify.success(`${medicine.name} is corrected.`);
      onSaved();
      onClose();
    } catch (err) {
      notify.error(errorText(err, 'The stock was not changed.'));
      onSaved();
      setSaving(false);
    }
  };

  return (
    <Modal title={`Edit ${medicine.name}`} onClose={onClose} footer={<><button className="btn btn-quiet" onClick={onClose}>Cancel</button><button className="btn btn-primary" form="stock-edit" disabled={saving} aria-busy={saving}>Save</button></>}>
      <form id="stock-edit" onSubmit={save} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <label><span className="label">Quantity you counted</span><input autoFocus required type="number" min="0" step="1" inputMode="numeric" className="field !text-base font-bold" value={quantity} onChange={e => setQuantity(e.target.value)} /></label>
          <label><span className="label">Shelf</span><input required className="field" value={location} onChange={e => setLocation(e.target.value)} /></label>
        </div>
        <p className="text-sm" aria-live="polite">{difference ? <><strong>{Math.abs(difference)} {difference > 0 ? 'more' : 'fewer'}</strong> than the list says ({medicine.stockQuantity}).</> : `The list says ${medicine.stockQuantity}.`}</p>
        <fieldset className="space-y-2">
          <legend className="label">{batches.length > 1 ? 'Batches. Remove a batch when none of it is left.' : 'Batch'}</legend>
          {batches.map((b, i) => (
            <div key={i} className="flex items-end gap-2">
              <label className="flex-1 min-w-0"><span className="hint">Batch number</span><input required className="field !h-11" value={b.batchNo} onChange={e => change(i, { batchNo: e.target.value })} /></label>
              <label className="flex-1 min-w-0"><span className="hint">Expiry date</span><input required type="date" min="2000-01-01" max="2099-12-31" className="field !h-11" value={b.expiryDate} onChange={e => change(i, { expiryDate: e.target.value })} /></label>
              {batches.length > 1 && <button type="button" className="p-2.5 rounded-lg text-rose-800 hover:bg-rose-50" aria-label={`Remove batch ${b.batchNo}`} onClick={() => setBatches(list => list.filter((_, j) => j !== i))}><Trash2 className="w-4 h-4" /></button>}
            </div>
          ))}
        </fieldset>
        <p className="hint">For a new delivery, use Add stock. The old and new numbers are kept in the audit log.</p>
      </form>
    </Modal>
  );
};
