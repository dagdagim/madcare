import React, { useEffect, useState } from 'react';
import { Printer } from 'lucide-react';
import { getChapaApi, processPaymentApi, startChapaApi } from '../services/api';
import { IChapa, IChapaResult, Invoice } from '../types';
import { errorText, notify } from '../utils/notify';
import { ChapaPayment } from './ChapaPayment';
import { Modal } from './Modal';
import { dateAndTime } from '../clinical/hospitalDay';

const METHODS = [['Cash', 'Cash'], ['Telebirr', 'Telebirr'], ['CBE', 'CBE transfer'], ['Awash', 'Awash transfer'], ['Card', 'Card']];
export const balanceOf = (i: Invoice) => Math.max(0, i.patientAmount - (i.paidAmount || 0));

export const PaymentDialog: React.FC<{ invoice: Invoice; onClose: () => void; onPaid: (invoice: Invoice) => void }> = ({ invoice, onClose, onPaid }) => {
  const [method, setMethod] = useState('Cash');
  const [amount, setAmount] = useState(String(balanceOf(invoice)));
  const [busy, setBusy] = useState(false);
  const [chapa, setChapa] = useState<IChapa | null>(null);
  const [asked, setAsked] = useState<IChapaResult | null>(null);
  useEffect(() => { getChapaApi().then(r => setChapa(r.data), () => undefined); }, []); // Without Chapa the other ways still work.
  const byPhone = method === 'Chapa';

  const pay = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (byPhone) return setAsked((await startChapaApi(invoice.invoiceId, Number(amount))).data);
      const { data } = await processPaymentApi(invoice.invoiceId, { paymentMethod: method, paidAmount: Number(amount) });
      notify.success(data.paymentStatus === 'PAID' ? `${invoice.patientName} has paid in full.` : `${amount} ETB received. ${balanceOf(data)} ETB is still owed.`);
      onPaid(data);
    } catch (err) {
      notify.error(errorText(err, byPhone ? 'The Chapa payment could not be started.' : 'The payment was not saved.'));
    } finally {
      setBusy(false);
    }
  };

  if (asked) return <ChapaPayment first={asked} test={!!chapa?.test} onClose={onClose} onBack={() => setAsked(null)} onPaid={onPaid} />;

  return (
    <Modal title="Take payment" onClose={onClose} footer={<><button className="btn btn-quiet" onClick={onClose}>Cancel</button><button className="btn btn-primary" form="payment" disabled={busy} aria-busy={busy}>{busy ? (byPhone ? 'Asking Chapa…' : 'Saving…') : byPhone ? 'Show the payment code' : `Receive ${amount || 0} ETB`}</button></>}>
      <form id="payment" onSubmit={pay} className="space-y-4">
        <div><p className="font-bold">{invoice.patientName}</p><p className="hint">{invoice.invoiceId}</p></div>
        <ul className="text-sm border-y border-border-gray divide-y divide-border-gray">{invoice.items.map((i, n) => <li key={n} className="py-2 flex justify-between gap-3"><span>{i.description}</span><span className="tabular shrink-0">{i.totalPrice} ETB</span></li>)}</ul>
        <p className="flex justify-between font-bold"><span>Still owed</span><span className="tabular">{balanceOf(invoice)} ETB</span></p>
        <fieldset><legend className="label">Paid with</legend><div className="flex flex-wrap gap-2">{[...METHODS, ...(chapa?.ready ? [['Chapa', 'Chapa, on their phone']] : [])].map(([id, label]) => <button key={id} type="button" aria-pressed={method === id} onClick={() => setMethod(id)} className={`btn btn-sm ${method === id ? 'btn-primary' : 'btn-quiet'}`}>{label}</button>)}</div>{byPhone && <p className="hint mt-2">{chapa?.test ? 'Chapa is in test mode, so no real money moves.' : 'The patient scans a code and pays on their own phone.'}</p>}</fieldset>
        <label className="block"><span className="label">{byPhone ? 'Amount to ask for, ETB' : 'Amount received, ETB'}</span><input type="number" min={byPhone ? '1' : '0.01'} step="0.01" max={balanceOf(invoice)} required className="field text-base font-bold" value={amount} onChange={e => setAmount(e.target.value)} /></label>
      </form>
    </Modal>
  );
};

export const Receipt: React.FC<{ invoice: Invoice; onClose: () => void }> = ({ invoice, onClose }) => (
  <Modal title="Receipt" onClose={onClose} footer={<><button className="btn btn-quiet" onClick={onClose}>Close</button><button className="btn btn-primary" onClick={() => window.print()}><Printer className="w-4 h-4" />Print receipt</button></>}>
    <div data-print className="space-y-4 text-sm">
      <div className="border-b-2 border-deep-navy pb-3"><p className="text-lg font-bold">MediCare General Hospital</p><p className="hint">Receipt {invoice.receiptId || invoice.invoiceId}, {dateAndTime(invoice.paidAt || invoice.createdAt)}</p></div>
      <p>Patient: <strong>{invoice.patientName}</strong>, {invoice.patientId}</p>
      <ul className="border-y border-border-gray divide-y divide-border-gray">{invoice.items.map((i, n) => <li key={n} className="py-2 flex justify-between gap-3"><span>{i.description}{i.quantity > 1 ? ` × ${i.quantity}` : ''}</span><span className="tabular shrink-0">{i.totalPrice} ETB</span></li>)}</ul>
      <div className="space-y-1">
        {invoice.insuranceAmount > 0 && <p className="flex justify-between"><span>Covered by insurance</span><span>{invoice.insuranceAmount} ETB</span></p>}
        <p className="flex justify-between font-bold text-base"><span>Paid{invoice.paymentMethod ? ` with ${invoice.paymentMethod}` : ''}</span><span>{invoice.paidAmount} ETB</span></p>
        {balanceOf(invoice) > 0 && <p className="flex justify-between"><span>Still owed</span><span>{balanceOf(invoice)} ETB</span></p>}
      </div>
      {invoice.cashierName && <p className="hint">Received by {invoice.cashierName}</p>}
    </div>
  </Modal>
);
