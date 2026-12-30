import React, { useEffect, useRef, useState } from 'react';
import { Copy, ExternalLink } from 'lucide-react';
import { cancelChapaApi, checkChapaApi } from '../services/api';
import { IChapaResult, Invoice } from '../types';
import { errorText, notify } from '../utils/notify';
import { Modal } from './Modal';
import { QrCode } from './QrCode';

interface Props { first: IChapaResult; test: boolean; onClose: () => void; onBack: () => void; onPaid: (invoice: Invoice) => void }

/** The code the patient scans. The server asks Chapa every few seconds, and only its answer ends this screen. */
export const ChapaPayment: React.FC<Props> = ({ first, test, onClose, onBack, onPaid }) => {
  const [now, setNow] = useState(first);
  const [problem, setProblem] = useState('');
  const [stopping, setStopping] = useState(false);
  const { payment, invoice } = now;
  const paid = useRef(onPaid);
  paid.current = onPaid;

  useEffect(() => {
    if (payment.status === 'PAID') {
      notify.success(`${payment.amount} ETB received with Chapa from ${invoice.patientName}.`);
      paid.current(invoice);
    }
    if (payment.status !== 'PENDING') return;
    let timer: number, gone = false;
    const check = async () => {
      try {
        const { data } = await checkChapaApi(payment.txRef);
        if (gone) return;
        setNow(data);
        setProblem('');
      } catch (err) {
        if (!gone) setProblem(errorText(err, 'The payment could not be checked.'));
      }
      if (!gone) timer = window.setTimeout(check, 4000);
    };
    timer = window.setTimeout(check, 4000);
    return () => { gone = true; clearTimeout(timer); };
  }, [payment.status, payment.txRef]);

  const stop = async () => {
    setStopping(true);
    try {
      const { data } = await cancelChapaApi(payment.txRef);
      if (data.payment.status === 'CANCELLED') onBack(); else setNow(data);
    } catch (err) {
      notify.error(errorText(err, 'The payment could not be stopped.'));
    } finally {
      setStopping(false);
    }
  };
  const copy = () => navigator.clipboard.writeText(payment.checkoutUrl!).then(() => notify.success('Payment link copied.'), () => notify.error('The link could not be copied.'));

  if (payment.status === 'REVIEW' || payment.status === 'CANCELLED') return (
    <Modal title="Pay with Chapa" onClose={onClose} footer={<button className="btn btn-primary" onClick={onClose}>Close</button>}>
      {payment.status === 'CANCELLED' ? <p>This payment was stopped. Start again to get a new code.</p>
        : <><p className="font-bold">Chapa received the money, but the bill could not take it.</p><p className="mt-2 text-sm">{payment.note} Give the money back. It is listed at the top of Billing until then.</p></>}
    </Modal>
  );
  return (
    <Modal title="Pay with Chapa" onClose={onClose} footer={<><button className="btn btn-quiet" onClick={stop} disabled={stopping} aria-busy={stopping}>{stopping ? 'Stopping…' : 'Stop and pay another way'}</button><button className="btn btn-primary" onClick={onClose}>Close, keep waiting</button></>}>
      <div className="text-center space-y-4">
        <div><p className="hint">{invoice.patientName}, {invoice.invoiceId}</p><p className="text-3xl font-bold tabular">{payment.amount.toLocaleString()} ETB</p></div>
        {test && <p className="text-sm font-semibold text-amber-900 bg-amber-50 rounded-xl py-2 px-3">Test mode: no real money moves.</p>}
        <QrCode value={payment.checkoutUrl!} className="w-56 h-56 mx-auto" />
        <div><p className="font-semibold">Scan with the phone camera and pay.</p><p lang="am" className="text-sm">በስልክዎ ካሜራ ስካን አድርገው ይክፈሉ።</p></div>
        <div className="flex flex-wrap justify-center gap-2">
          <button className="btn btn-sm btn-quiet" onClick={copy}><Copy className="w-4 h-4" />Copy the link</button>
          <a className="btn btn-sm btn-quiet" href={payment.checkoutUrl} target="_blank" rel="noreferrer"><ExternalLink className="w-4 h-4" />Open the payment page</a>
        </div>
        <p role="status" className={`text-sm ${problem || now.lastTryFailed ? 'text-rose-800 font-semibold' : 'text-muted-navy'}`}>
          {problem || (now.lastTryFailed ? 'The last try did not work. The patient can try again with the same code.' : 'Waiting for the payment. The receipt opens by itself when Chapa confirms it.')}
        </p>
      </div>
    </Modal>
  );
};
