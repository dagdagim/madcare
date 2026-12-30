import React, { useState } from 'react';
import { chapaRefundedApi } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { IChapaPayment } from '../../types';
import { errorText, notify } from '../../utils/notify';

/** Money that Chapa received but no bill could take, for example when the patient also paid in cash. */
export const ChapaReview: React.FC<{ list: IChapaPayment[]; onDone: () => void }> = ({ list, onDone }) => {
  const { user } = useAuth();
  const [sure, setSure] = useState('');
  const mayGiveBack = ['cashier', 'accountant', 'admin', 'super_admin'].includes(user?.role || '');

  const done = async (p: IChapaPayment) => {
    if (sure !== p.txRef) return setSure(p.txRef);
    try {
      await chapaRefundedApi(p.txRef);
      onDone();
      notify.success(`Saved: ${p.amount} ETB given back.`);
    } catch (err) {
      notify.error(errorText(err, 'This could not be saved.'));
    }
  };

  return (
    <section className="card p-4 border-l-4 !border-l-amber-500" aria-label="Chapa money to give back">
      <h2 className="font-bold">Give this Chapa money back</h2>
      <p className="hint">Refund it in the Chapa dashboard or in cash, then mark it here.</p>
      <ul className="mt-2 divide-y divide-border-gray">{list.map(p => (
        <li key={p.txRef} className="py-3 flex flex-wrap items-center justify-between gap-3 text-sm">
          <span><strong>{p.patientName}, {p.amount.toLocaleString()} ETB</strong><span className="block">{p.note}</span><span className="hint">{p.invoiceId}, Chapa number {p.reference || p.txRef}</span></span>
          {mayGiveBack && <button className={`btn btn-sm ${sure === p.txRef ? 'btn-primary' : 'btn-quiet'}`} onClick={() => done(p)}>{sure === p.txRef ? 'Yes, it was given back' : 'Mark as given back'}</button>}
        </li>))}</ul>
    </section>
  );
};
