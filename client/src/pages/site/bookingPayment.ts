import { useEffect, useState } from 'react';
import { publicPaymentApi } from '../../services/api';
import { IPublicPayment } from '../../types';

export interface BookingForm { patientName: string; patientPhone: string; patientEmail: string; gender: string; age: string; department: string; doctorName: string; date: string; timeSlot: string; reason: string }
/** A booking that went to Chapa. The form is missing when the payment was finished in another browser. */
export interface PendingBooking { txRef: string; form?: BookingForm }

// The page is left for Chapa, so the booking waits in this tab until the patient is back.
const KEY = 'medcare_booking';
export const keepBooking = (b: PendingBooking) => { try { sessionStorage.setItem(KEY, JSON.stringify(b)); } catch { /* Private browsing: the address still carries the reference. */ } };
export const forgetBooking = () => { try { sessionStorage.removeItem(KEY); } catch { /* Nothing was kept. */ } };
const kept = (): PendingBooking | null => { try { return JSON.parse(sessionStorage.getItem(KEY) || 'null'); } catch { return null; } };

/** Chapa sends the patient back with the reference in the address. Someone who gave up comes back without it. */
export const returningBooking = (): { pending: PendingBooking; fromChapa: boolean } | null => {
  const params = new URLSearchParams(window.location.search);
  const ref = params.get('booking');
  const saved = kept();
  if (!ref) return saved && { pending: saved, fromChapa: false };
  const pending = saved?.txRef === ref ? saved : { txRef: ref };
  keepBooking(pending);
  window.history.replaceState(null, '', window.location.pathname + window.location.hash);
  return { pending, fromChapa: true };
};

/** Asks the server until the payment is decided. After that it looks a few more times, because the SMS leaves a moment later. */
export const usePayment = (txRef?: string): IPublicPayment | null => {
  const [state, setState] = useState<IPublicPayment | null>(null);
  useEffect(() => {
    setState(null);
    if (!txRef) return;
    let timer: number, gone = false, extra = 3;
    const check = async () => {
      const next = await publicPaymentApi(txRef).then(r => r.data, err => (err?.response?.status === 404 ? { status: 'CANCELLED' as const } : null));
      if (gone) return;
      if (next) setState(before => (next.status === 'PENDING' && before?.failed ? { ...next, failed: true } : next));
      if (!next || next.status === 'PENDING' || (next.status === 'PAID' && !next.texted && extra-- > 0)) timer = window.setTimeout(check, 4000);
    };
    void check();
    return () => { gone = true; clearTimeout(timer); };
  }, [txRef]);
  return state;
};
