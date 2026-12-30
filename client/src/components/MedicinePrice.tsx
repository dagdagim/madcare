import React, { useState } from 'react';
import { setMedicinePriceApi } from '../services/api';
import { Medicine } from '../types';
import { errorText, notify } from '../utils/notify';
import { Modal } from './Modal';

export const etb = (amount: number) => `${Number(amount.toFixed(2)).toLocaleString('en-US')} ETB`;

export const PriceDialog: React.FC<{ medicine: Medicine; onClose: () => void; onSaved: () => void }> = ({ medicine, onClose, onSaved }) => {
  const [price, setPrice] = useState(medicine.sellingPrice ? String(medicine.sellingPrice) : '');
  const [saving, setSaving] = useState(false);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await setMedicinePriceApi(medicine._id, Number(price));
      notify.success(`${medicine.name} now costs ${etb(Number(price))} each.`);
      onSaved();
      onClose();
    } catch (err) {
      notify.error(errorText(err, 'The price was not saved.'));
      setSaving(false);
    }
  };
  return (
    <Modal title={`Price of ${medicine.name}`} onClose={onClose} footer={<><button className="btn btn-quiet" onClick={onClose}>Cancel</button><button className="btn btn-primary" form="price" disabled={saving} aria-busy={saving}>Save price</button></>}>
      <form id="price" onSubmit={save} className="space-y-3">
        <label className="block"><span className="label">Selling price each, ETB</span><input autoFocus required type="number" min="0.01" step="0.01" inputMode="decimal" className="field !text-base font-bold" value={price} onChange={e => setPrice(e.target.value)} /></label>
        {medicine.purchasePrice > 0 && <p className={`text-sm ${Number(price) > 0 && Number(price) < medicine.purchasePrice ? 'text-rose-800 font-bold' : ''}`}>It cost the hospital {etb(medicine.purchasePrice)} each{Number(price) > 0 && Number(price) < medicine.purchasePrice ? ', so this price is a loss' : ''}.</p>}
        <p className="hint">New prescriptions use this price. Bills that were already made do not change.</p>
      </form>
    </Modal>
  );
};
