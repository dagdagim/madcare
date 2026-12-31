import React, { useEffect, useState } from 'react';
import { Smartphone } from 'lucide-react';
import { publicPaymentApi } from '../../services/api';
import { QrCode } from '../../components/QrCode';
import { IPublicBooking, IPublicPayment } from '../../types';

/** Asks the server until the payment is decided. After that it looks a few more times, because the SMS leaves a moment later. */
export const usePayment = (booked: IPublicBooking | null): IPublicPayment | null => {
  const [state, setState] = useState<IPublicPayment | null>(null);
  const txRef = booked?.txRef;
  useEffect(() => {
    setState(null);
    if (!txRef) return;
    let timer: number, gone = false, extra = 3;
    const check = async () => {
      const next = await publicPaymentApi(txRef).then(r => r.data, () => null);
      if (gone) return;
      if (next) setState(next);
      if (!next || next.status === 'PENDING' || (next.status === 'PAID' && !next.texted && extra-- > 0)) timer = window.setTimeout(check, 4000);
    };
    timer = window.setTimeout(check, 4000);
    return () => { gone = true; clearTimeout(timer); };
  }, [txRef]);
  return state;
};

/** The step between the form and the appointment: nothing is booked until this is paid. */
export const BookingFee: React.FC<{ booked: IPublicBooking }> = ({ booked }) => (
  <section className="flex items-start gap-6">
    <div className="flex-1 space-y-4">
      <div><p className="text-3xl font-bold tabular">{booked.amount} ETB</p><p className="text-sm">Registration fee. Your appointment is booked when it is paid.</p><p lang="am" className="text-sm mt-1">ቀጠሮዎ የሚያዘው ክፍያውን በቻፓ ሲከፍሉ ነው።</p></div>
      {booked.test && <p className="text-sm font-semibold text-amber-900 bg-amber-50 rounded-xl py-2 px-3">Test payments: no real money moves.</p>}
      <a className="btn btn-primary w-full !py-3" href={booked.checkoutUrl} target="_blank" rel="noreferrer"><Smartphone className="w-4 h-4" />Pay {booked.amount} ETB with Chapa</a>
      <p role="status" className="hint">Keep this page open. It changes by itself when the payment arrives. After {booked.minutesToPay} minutes without a payment, the booking is dropped.</p>
    </div>
    <div className="hidden sm:block text-center shrink-0"><QrCode value={booked.checkoutUrl} className="w-40 h-40" /><p className="hint">Or scan with your phone</p></div>
  </section>
);
