import React, { useEffect, useState } from 'react';
import { CheckCircle2, Printer } from 'lucide-react';
import { bookingStateApi, createPublicAppointmentApi, retryPublicPaymentApi } from '../../services/api';
import { IBookedFree, IBookingState } from '../../types';
import { BookingForm, forgetBooking, keepBooking, PendingBooking, usePayment } from './bookingPayment';
import { ConfirmedFile, longDate, ReturningPatient } from './ReturningPatient';
import { Modal } from '../../components/Modal';
import { hospitalDate, shiftDay } from '../../clinical/hospitalDay';
import { errorText } from '../../utils/notify';
import { DEPARTMENTS, DOCTORS } from './content';

const TIMES = ['08:30 AM', '10:00 AM', '11:30 AM', '02:00 PM', '03:30 PM', '05:00 PM'];
const ANY = 'Any available doctor';
const tomorrow = () => shiftDay(hospitalDate(), 1);
const readable = (date: string) => new Date(`${date}T12:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

export interface BookingStart { department?: string; doctorName?: string; reason?: string; back?: { pending: PendingBooking; fromChapa: boolean } }
/** After paying, the confirmation can take a moment. After giving up there is nothing to wait for. */
const WAIT = { paid: 30000, gaveUp: 5000 };

export const BookingDialog: React.FC<{ start: BookingStart; onClose: () => void }> = ({ start, onClose }) => {
  const [form, setForm] = useState<BookingForm>(start.back?.pending.form || {
    patientName: '', patientPhone: '', patientEmail: '', gender: '', age: '', department: start.department || DEPARTMENTS[0], doctorName: start.doctorName || ANY, date: tomorrow(), timeSlot: TIMES[1], reason: start.reason || ''
  });
  // Asked first, because someone with a valid card does not pay again.
  const [before, setBefore] = useState<'' | 'yes' | 'no'>('');
  const [who, setWho] = useState('');
  const [file, setFile] = useState<ConfirmedFile | null>(null);
  const [withoutCode, setWithoutCode] = useState(false);
  const [booked, setBooked] = useState<IBookedFree | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [pending, setPending] = useState<PendingBooking | null>(start.back?.pending || null);
  const [fromChapa, setFromChapa] = useState(!!start.back?.fromChapa);
  const [leaving, setLeaving] = useState('');
  const [waited, setWaited] = useState(false);
  const [online, setOnline] = useState<IBookingState | null>(null);
  const paid = usePayment(leaving ? undefined : pending?.txRef);
  const notPaid = !!paid?.failed || waited;
  useEffect(() => {
    setWaited(false);
    if (!pending || leaving) return;
    const t = window.setTimeout(() => setWaited(true), fromChapa ? WAIT.paid : WAIT.gaveUp);
    return () => clearTimeout(t);
  }, [pending, leaving, fromChapa]);
  // The Back button can show this page exactly as it was left.
  useEffect(() => {
    const back = (e: PageTransitionEvent) => { if (e.persisted) { setFromChapa(false); setLeaving(''); } };
    window.addEventListener('pageshow', back);
    return () => window.removeEventListener('pageshow', back);
  }, []);
  // A paid booking is finished. Loading the page again starts a new one.
  useEffect(() => { if (paid?.status === 'PAID') forgetBooking(); }, [paid?.status]);
  const close = () => { forgetBooking(); onClose(); };
  const startOver = () => { forgetBooking(); setPending(null); setError(''); };
  const goToChapa = (txRef: string, checkoutUrl: string) => {
    const next = { txRef, form: pending ? pending.form : form };
    keepBooking(next);
    setPending(next);
    setLeaving(checkoutUrl);
    window.location.assign(checkoutUrl);
  };
  // Without an answer the form still opens: the server decides when it is sent.
  useEffect(() => { bookingStateApi().then(r => setOnline(r.data), () => undefined); }, []);
  const set = (changes: Partial<typeof form>) => setForm(f => ({ ...f, ...changes }));
  const doctor = DOCTORS.find(d => d.name === form.doctorName);

  const book = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const { patientName, patientPhone, patientEmail, gender, age, ...visit } = form;
      const { data } = await createPublicAppointmentApi(file ? { ...visit, ticket: file.ticket, patientId: file.patientId } : { ...visit, patientName, patientPhone, patientEmail, gender, age, ...(before === 'yes' ? { who } : {}) });
      if (data.status === 'BOOKED') return setBooked(data as IBookedFree);
      if (!('txRef' in data)) return;
      goToChapa(data.txRef, data.checkoutUrl);
    } catch (err: any) {
      if (err?.response?.status === 410) setFile(null);
      setError(errorText(err, 'The appointment was not booked. Try again, or call us.'));
    } finally {
      setBusy(false);
    }
  };

  const again = async () => {
    setBusy(true);
    setError('');
    try {
      const { data } = await retryPublicPaymentApi(pending!.txRef);
      if (data.checkoutUrl) return goToChapa(data.txRef, data.checkoutUrl);
      // It was paid after all.
      setPending({ ...pending!, txRef: data.txRef });
    } catch (err: any) {
      if (err?.response?.status === 409) { startOver(); setError(errorText(err, 'This booking was dropped. Book again.')); } else setError(errorText(err, 'Chapa did not answer. Try again.'));
    } finally {
      setBusy(false);
    }
  };

  const done = booked || (pending && paid?.status === 'PAID' ? paid : null);
  if (done) {
    const date = done.date || form.date, timeSlot = done.timeSlot || form.timeSlot, mine = booked ? form : pending?.form;
    return (
      <Modal title="Your appointment is booked" onClose={close} footer={<><button className="btn btn-quiet" onClick={() => window.print()}><Printer className="w-4 h-4" />Print</button><button className="btn btn-primary" onClick={close}>Done</button></>}>
        <div data-print className="space-y-5">
          <div className="paper once !block"><div className="ticket !flex justify-between !px-7 !py-5 !rounded-2xl !bg-brand-600 !text-white big-notch"><span className="text-sm font-normal">MediCare<span className="block">Appointment</span></span><span className="text-2xl">{done.appointmentId}</span></div></div>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
            <div className="col-span-2"><dt className="hint">When</dt><dd className="text-lg font-bold">{readable(date)}, {timeSlot}</dd></div>
            {mine && <><div><dt className="hint">Patient</dt><dd className="font-bold">{mine.patientName}</dd></div><div><dt className="hint">Phone</dt><dd className="font-bold">{mine.patientPhone}</dd></div>
              <div><dt className="hint">Department</dt><dd className="font-bold">{mine.department}</dd></div><div><dt className="hint">Doctor</dt><dd className="font-bold">{mine.doctorName}</dd></div></>}
          </dl>
          <p className="rounded-xl border border-green-200 bg-green-50 text-green-900 p-4 text-sm flex gap-3"><CheckCircle2 className="w-5 h-5 shrink-0" /><span><strong className="block">{booked ? 'No card fee for this visit' : `${paid!.amount} ETB is paid`}</strong>{done.cardUntil && `Your card is valid until ${longDate(done.cardUntil)}. `}{done.texted ? 'We sent an SMS with your patient ID and appointment number.' : 'Write down your appointment number.'} You do not queue to pay.<span lang="am" className="block mt-1">{booked ? 'ካርድዎ አሁንም ይሠራል፤ የካርድ ክፍያ የለም። ቀጠሮዎ ተይዟል።' : 'ክፍያዎ ደርሶናል። እናመሰግናለን።'}</span></span></p>
          <p className="text-sm">Come to reception ten minutes early with this number or your phone number.</p>
        </div>
      </Modal>
    );
  }

  if (pending && (paid?.status === 'REVIEW' || paid?.status === 'REFUNDED')) return (
    <Modal title="Your payment needs a check" onClose={close} footer={<button className="btn btn-primary" onClick={close}>Close</button>}>
      <p className="text-sm">Chapa received your money, but the booking could not take it. Call the hospital with your Chapa receipt, so we can give it back or book you in.</p>
    </Modal>
  );
  if (pending && paid?.status === 'CANCELLED') return (
    <Modal title="The booking was dropped" onClose={close} footer={<button className="btn btn-primary" onClick={startOver}>Book again</button>}>
      <p className="text-sm">The fee was not paid, so nothing is booked.{pending.form && ' What you filled in is still here.'}</p>
    </Modal>
  );
  if (pending && leaving) return (
    <Modal title="Taking you to Chapa" onClose={close}>
      <p role="status" className="text-sm">You pay on Chapa’s page and then come back here. <a className="font-bold text-brand-700 underline" href={leaving}>Open Chapa</a> if nothing happens.</p>
      <p lang="am" className="text-sm mt-2">ወደ ቻፓ የክፍያ ገጽ እየወሰድንዎት ነው።</p>
    </Modal>
  );
  if (pending && !notPaid) return (
    <Modal title="Checking your payment" onClose={close}>
      <p role="status" className="text-sm">One moment. We are asking Chapa whether your payment arrived.</p>
      <p lang="am" className="text-sm mt-2">ክፍያዎን እያረጋገጥን ነው። ትንሽ ይጠብቁ።</p>
    </Modal>
  );
  if (pending) return (
    <Modal title="The payment did not go through" onClose={close} footer={<><button className="btn btn-quiet" onClick={close}>Cancel</button><button className="btn btn-primary" disabled={busy} aria-busy={busy} onClick={again}>{busy ? 'One moment…' : 'Try again'}</button></>}>
      <div role="alert" className="space-y-3 text-sm">
        <p>Chapa has not confirmed a payment, so <strong>nothing is booked</strong>.{pending.form && ` ${readable(pending.form.date)}, ${pending.form.timeSlot} is not reserved for you yet.`}</p>
        <p lang="am">ክፍያው አልተሳካም፤ ቀጠሮ አልተያዘም። እንደገና ይሞክሩ።</p>
        <p className="hint">If you have just paid, wait a moment before you try again. This page changes by itself when the payment arrives.</p>
        {error && <p className="rounded-xl border border-rose-300 bg-rose-50 text-rose-900 p-3">{error}</p>}
      </div>
    </Modal>
  );
  if (online && !online.open) return (
    <Modal title="Online booking is closed right now" onClose={onClose} footer={<button className="btn btn-primary" onClick={onClose}>Close</button>}>
      <p className="text-sm">The booking fee cannot be paid online at the moment. Call us or come to reception, and we book you in there.</p>
      <p lang="am" className="text-sm mt-2">አሁን በኦንላይን ቀጠሮ መያዝ አይቻልም። ይደውሉልን ወይም ወደ እንግዳ መቀበያ ይምጡ።</p>
    </Modal>
  );

  const fee = online?.fee ?? 100;
  const free = !!file?.cardUntil && form.date <= file.cardUntil;
  const byCode = before === 'yes' && !withoutCode && online?.codes !== false;
  const ready = byCode ? !!file : !!before;
  const choose = (answer: 'yes' | 'no') => { setBefore(answer); setFile(null); setWithoutCode(false); setError(''); };
  const open = (f: ConfirmedFile | null) => { setFile(f); if (f) set({ patientName: f.fullName, patientPhone: f.phone }); else set({ patientName: '', patientPhone: '' }); };

  return (
    <Modal wide title="Book an appointment" onClose={onClose} footer={<><button className="btn btn-quiet" onClick={onClose}>Cancel</button><button className="btn btn-primary" form="book" disabled={busy || !ready} aria-busy={busy}>{busy ? 'One moment…' : free ? 'Book the appointment' : 'Continue to payment'}</button></>}>
      <form id="book" onSubmit={book} className="space-y-6">
        <fieldset><legend className="font-bold">Have you been treated here before?<span lang="am" className="block text-sm font-normal text-muted-navy">ከዚህ በፊት እዚህ ታክመዋል?</span></legend>
          <div className="grid sm:grid-cols-2 gap-3 mt-3">{([['yes', 'Yes, I have been here before', 'አዎ፣ ከዚህ በፊት ታክሜያለሁ'], ['no', 'No, I am a new patient', 'አይ፣ አዲስ ታካሚ ነኝ']] as const).map(([id, en, am]) =>
            <label key={id} className={`flex items-center gap-3 rounded-xl border p-3.5 text-sm cursor-pointer ${before === id ? 'border-brand-600 bg-brand-50' : 'border-border-gray hover:bg-soft-gray'}`}><input type="radio" name="before" required className="w-4 h-4 accent-brand-600 shrink-0" checked={before === id} onChange={() => choose(id)} /><span><strong className="block">{en}</strong><span lang="am" className="hint">{am}</span></span></label>)}</div>
          <p className="hint mt-3">The {fee} ETB card fee covers your visits for {online?.cardMonths ?? 2} months. After that it is paid again.</p>
        </fieldset>
        {byCode && <ReturningPatient who={who} onWho={setWho} file={file} onFile={open} onWithoutCode={() => { setWithoutCode(true); setFile(null); }} date={form.date} fee={fee} />}
        {ready && <>
        <fieldset className="grid sm:grid-cols-2 gap-4"><legend className="font-bold mb-3">Your visit</legend>
          <label><span className="label">Department</span><select className="field !py-2.5" value={form.department} onChange={e => set({ department: e.target.value, doctorName: ANY })}>{DEPARTMENTS.map(d => <option key={d}>{d}</option>)}</select></label>
          <label><span className="label">Doctor</span><select className="field !py-2.5" value={form.doctorName} onChange={e => set({ doctorName: e.target.value })}><option>{ANY}</option>{DOCTORS.filter(d => d.department === form.department).map(d => <option key={d.name}>{d.name}</option>)}</select>{doctor && <span className="hint block mt-1">{doctor.days}, {doctor.hours}. {doctor.fee}</span>}</label>
          <label><span className="label">Day</span><input type="date" required min={hospitalDate()} className="field !py-2.5" value={form.date} onChange={e => set({ date: e.target.value })} /></label>
          <label><span className="label">Time</span><select className="field !py-2.5" value={form.timeSlot} onChange={e => set({ timeSlot: e.target.value })}>{TIMES.map(t => <option key={t}>{t}</option>)}</select></label>
          <label className="sm:col-span-2"><span className="label">What is the problem? (optional)</span><textarea rows={2} className="field" value={form.reason} onChange={e => set({ reason: e.target.value })} /></label>
        </fieldset>
        {!file && <fieldset className="grid sm:grid-cols-2 gap-4"><legend className="font-bold mb-3">The patient</legend>
          {before === 'yes' && <><p className="sm:col-span-2 rounded-xl bg-soft-gray p-3.5 text-sm">Without a code we cannot open your file here, so the {fee} ETB fee is asked. Reception finds your file when you come.</p>
            <label className="sm:col-span-2"><span className="label">Phone or patient number in your old file</span><input className="field !py-2.5" placeholder="09… or the last digits, like 246" value={who} onChange={e => setWho(e.target.value)} /></label></>}
          <label><span className="label">Full name</span><input required autoComplete="name" className="field !py-2.5" value={form.patientName} onChange={e => set({ patientName: e.target.value })} /></label>
          <label><span className="label">Phone</span><input required type="tel" autoComplete="tel" placeholder="+251 9…" className="field !py-2.5" value={form.patientPhone} onChange={e => set({ patientPhone: e.target.value })} /></label>
          <div className="grid grid-cols-2 gap-4"><label><span className="label">Sex</span><select required className="field !py-2.5" value={form.gender} onChange={e => set({ gender: e.target.value })}><option value="">Choose…</option><option>Female</option><option>Male</option><option>Other</option></select></label>
            <label><span className="label">Age</span><input required type="number" min="0" max="120" className="field !py-2.5" value={form.age} onChange={e => set({ age: e.target.value })} /></label></div>
          <label><span className="label">Email (optional)</span><input type="email" autoComplete="email" className="field !py-2.5" value={form.patientEmail} onChange={e => set({ patientEmail: e.target.value })} /></label>
        </fieldset>}
        {online?.test && !free && <p className="text-sm font-semibold text-amber-900 bg-amber-50 rounded-xl py-2 px-3">Test payments: no real money moves yet. To see a doctor, call us or come to reception.</p>}
        <p className="text-sm">{free ? 'There is nothing to pay now. Your appointment is booked at once.' : `Next you go to Chapa’s page to pay the ${fee} ETB card fee, and then come back here. The appointment is booked only when it is paid.`}</p>
        </>}
        {error && <p role="alert" className="rounded-xl border border-rose-300 bg-rose-50 text-rose-900 text-sm p-3">{error}</p>}
      </form>
    </Modal>
  );
};
