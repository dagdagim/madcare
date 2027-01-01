import React, { useCallback, useEffect, useState } from 'react';
import { CalendarPlus, MessageSquareText } from 'lucide-react';
import { checkInApi, createAppointmentApi, getAppointmentsApi, getInvoicesApi, getPatientByIdApi, getPatientsApi } from '../services/api';
import { Appointment, IBookedWithFee, ICard, Invoice, Patient } from '../types';
import { useSocket } from '../context/SocketContext';
import { useAuth } from '../context/AuthContext';
import { Combobox } from '../components/Combobox';
import { Loading } from '../components/Loading';
import { Modal } from '../components/Modal';
import { ChapaPayment } from '../components/ChapaPayment';
import { feeOwed } from '../clinical/booking';
import { balanceOf, PaymentDialog, Receipt } from '../components/PaymentDialog';
import { StatusBadge } from '../components/StatusBadge';
import { errorText, notify } from '../utils/notify';
import { RemindersDialog } from './RemindersDialog';
import { hospitalDate, niceDate } from '../clinical/hospitalDay';

const DEPARTMENTS = ['General Medicine', 'Pediatrics & Child Health', 'Obstetrics & Maternal Care', 'Orthopedics & Trauma', 'Radiology & Imaging'];
const TIMES = ['08:30 AM', '09:00 AM', '09:30 AM', '10:00 AM', '10:30 AM', '11:00 AM', '11:30 AM', '02:00 PM', '02:30 PM', '03:00 PM', '03:30 PM', '04:00 PM', '04:30 PM'];
const today = () => hospitalDate();
const minutes = (slot: string) => {
  const m = slot.match(/(\d+):(\d+)\s*(AM|PM)?/i);
  return m ? (Number(m[1]) % 12 + (/pm/i.test(m[3] || '') ? 12 : 0)) * 60 + Number(m[2]) : 0;
};

export const AppointmentsPage: React.FC = () => {
  const { socket } = useSocket();
  const { user } = useAuth();
  const blank = { doctorName: user?.role === 'doctor' ? user.name : '', department: DEPARTMENTS[0], date: '', timeSlot: '', reason: '' };
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [when, setWhen] = useState<'today' | 'upcoming' | 'past'>('upcoming');
  const [query, setQuery] = useState('');
  const [booking, setBooking] = useState(false);
  const [reminders, setReminders] = useState(false);
  const [form, setForm] = useState(blank);
  const [patient, setPatient] = useState<Patient | null>(null);
  const [patientQuery, setPatientQuery] = useState('');
  const [matches, setMatches] = useState<Patient[]>([]);
  const [paying, setPaying] = useState<Invoice | null>(null);
  const [receipt, setReceipt] = useState<Invoice | null>(null);
  const takesMoney = ['receptionist', 'cashier', 'accountant', 'admin', 'super_admin'].includes(user?.role || '');
  const [askFee, setAskFee] = useState(takesMoney);
  const [card, setCard] = useState<ICard | null>(null);
  const [asked, setAsked] = useState<IBookedWithFee | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [a, i] = await Promise.all([getAppointmentsApi(), getInvoicesApi()]);
      setAppointments(a.data);
      setInvoices(i.data);
    } catch (err) {
      notify.error(errorText(err, 'The appointments could not be loaded.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const events = ['appointment-booked', 'queue-update'];
    events.forEach(e => socket?.on(e, load));
    return () => events.forEach(e => socket?.off(e, load));
  }, [socket, load]);

  useEffect(() => {
    if (patientQuery.trim().length < 2) return setMatches([]);
    let stale = false;
    const t = setTimeout(() => getPatientsApi(patientQuery.trim()).then(r => !stale && setMatches(r.data.slice(0, 7))).catch(() => !stale && setMatches([])), 250);
    return () => { stale = true; clearTimeout(t); };
  }, [patientQuery]);

  useEffect(() => {
    setCard(null);
    if (!patient) return;
    let stale = false;
    getPatientByIdApi(patient.patientId).then(r => !stale && setCard(r.data.card), () => undefined);
    return () => { stale = true; };
  }, [patient]);
  // The card must still be valid on the day of the visit. The desk can decide otherwise.
  const cardValid = !!card && (form.date || today()) <= card.until;
  useEffect(() => setAskFee(takesMoney && !cardValid), [takesMoney, cardValid]);

  const taken = appointments.filter(a => a.date === form.date && a.doctorName === form.doctorName && form.doctorName && !['Cancelled', 'No-show'].includes(a.status)).map(a => a.timeSlot);
  const book = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!patient) return notify.error('Choose a patient first.');
    setBusy(true);
    try {
      const { data } = await createAppointmentApi({ askFee: takesMoney && askFee, patientId: patient.patientId, patientName: patient.fullName, ...form, doctorName: form.doctorName || 'Any available doctor', ...(user?.role === 'doctor' ? { doctorId: user.id } : {}) });
      notify.success(`Appointment booked for ${patient.fullName}.`);
      if (data.problem) notify.error(`${data.problem} The fee can still be paid in cash.`);
      if (data.payment?.checkoutUrl) setAsked(data);
      else if (data.invoice) setPaying(data.invoice);
      setBooking(false); setAskFee(takesMoney); setForm(blank); setPatient(null); setPatientQuery('');
      await load();
    } catch (err) {
      notify.error(errorText(err, 'The appointment was not booked.'));
    } finally {
      setBusy(false);
    }
  };

  const cameAfterAll = async (a: Appointment) => {
    setBusy(true);
    try {
      const { data } = await checkInApi(a.appointmentId);
      notify.success(`${a.patientName} is on the triage list. Token ${data.queueToken}.`, data.queueToken);
      await load();
    } catch (err) {
      notify.error(errorText(err, 'The patient was not checked in.'));
    } finally {
      setBusy(false);
    }
  };

  const q = query.trim().toLowerCase();
  // Someone who is checked in is with triage or the doctor now, so their booking is history.
  const isPast = (a: Appointment) => a.date < today() || a.status === 'Checked-In';
  const inRange = (a: Appointment) => when === 'past' ? isPast(a) : !isPast(a) && (when === 'upcoming' || a.date === today());
  const shown = appointments.filter(a => inRange(a) && (!q || `${a.patientName} ${a.patientId} ${a.doctorName} ${a.department}`.toLowerCase().includes(q)))
    .sort((a, b) => (a.date.localeCompare(b.date) || minutes(a.timeSlot) - minutes(b.timeSlot)) * (when === 'past' ? -1 : 1));
  const days = [...new Set(shown.map(a => a.date))];
  const bill = (a: Appointment) => user?.role === 'doctor' ? undefined : feeOwed(a, invoices);

  return (
    <div className="p-4 md:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-2xl font-bold">Appointments</h1><div className="flex flex-wrap gap-2">{user?.role !== 'doctor' && <button className="btn btn-quiet" onClick={() => setReminders(true)}><MessageSquareText className="w-4 h-4" />SMS reminders</button>}<button className="btn btn-primary" onClick={() => setBooking(true)}><CalendarPlus className="w-4 h-4" />Book appointment</button></div></div>
      <div className="flex flex-wrap gap-2">
        {(['today', 'upcoming', 'past'] as const).map(w => <button key={w} aria-pressed={when === w} className={`btn ${when === w ? 'btn-primary' : 'btn-quiet'}`} onClick={() => setWhen(w)}>{{ today: 'Today', upcoming: 'Upcoming', past: 'Past and checked in' }[w]}</button>)}
        <input className="field sm:!w-72 sm:ml-auto" aria-label="Search appointments" placeholder="Patient, doctor or department" value={query} onChange={e => setQuery(e.target.value)} />
      </div>
      {days.map(d => (
        <section key={d} className="card px-4 md:px-5 pt-4">
          <h2 className="font-bold">{d === today() ? 'Today' : niceDate(d)}</h2>
          <ul className="divide-y divide-border-gray">{shown.filter(a => a.date === d).map(a => { const owed = ['Scheduled', 'No-show'].includes(a.status) && bill(a); return (
            <li key={a.appointmentId} className="py-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
              <strong className="w-20 tabular">{a.timeSlot}</strong>
              <span className="flex-1 basis-56"><strong>{a.patientName}</strong><span className="block text-muted-navy">{a.reason}</span></span>
              <span className="basis-48 text-muted-navy">{a.doctorName}<span className="block hint">{a.department}</span></span>
              <StatusBadge status={a.status} />
              {owed && <button className="btn btn-sm btn-primary" onClick={() => setPaying(owed)}>Take {balanceOf(owed)} ETB</button>}
              {takesMoney && !owed && a.status === 'No-show' && a.visitId && <button className="btn btn-sm btn-quiet" disabled={busy} aria-label={`Check in ${a.patientName}`} onClick={() => cameAfterAll(a)}>Check in</button>}
            </li>); })}</ul>
        </section>
      ))}
      {!days.length && (loading ? <Loading rows={5} /> : <p className="card p-10 text-center text-sm text-muted-navy">No appointments here.</p>)}

      {booking && (
        <Modal title="Book appointment" onClose={() => setBooking(false)} footer={<><button className="btn btn-quiet" onClick={() => setBooking(false)}>Cancel</button><button className="btn btn-primary" form="booking" disabled={busy} aria-busy={busy}>{busy ? 'Booking…' : 'Book appointment'}</button></>}>
          <form id="booking" onSubmit={book} className="space-y-3 min-h-[22rem]">
            {patient ? <p className="flex items-center justify-between gap-3 text-sm bg-soft-gray rounded-xl p-3"><span><strong>{patient.fullName}</strong>, {patient.patientId}</span><button type="button" className="btn btn-sm btn-quiet" onClick={() => setPatient(null)}>Change</button></p>
              : <div><p className="label">Patient</p><Combobox label="Find patient" placeholder="Name, phone, or last digits like 246" value={patientQuery} onChange={setPatientQuery} options={matches.map(p => ({ key: p.patientId, label: p.fullName, detail: p.patientId }))} onSelect={id => setPatient(matches.find(p => p.patientId === id) || null)} /></div>}
            <label className="block"><span className="label">Department</span><select className="field" value={form.department} onChange={e => setForm({ ...form, department: e.target.value })}>{DEPARTMENTS.map(d => <option key={d}>{d}</option>)}</select></label>
            <label className="block"><span className="label">Doctor</span><input className="field" list="doctors" placeholder="Any available doctor" value={form.doctorName} onChange={e => setForm({ ...form, doctorName: e.target.value })} /></label>
            <datalist id="doctors">{[...new Set(appointments.map(a => a.doctorName))].map(d => <option key={d} value={d} />)}</datalist>
            <div className="grid grid-cols-2 gap-3">
              <label><span className="label">Date</span><input required type="date" min={today()} className="field" value={form.date} onChange={e => setForm({ ...form, date: e.target.value })} /></label>
              <label><span className="label">Time</span><select required className="field" value={form.timeSlot} onChange={e => setForm({ ...form, timeSlot: e.target.value })}><option value="">Choose…</option>{TIMES.map(t => <option key={t} value={t} disabled={taken.includes(t)}>{t}{taken.includes(t) ? ', taken' : ''}</option>)}</select></label>
            </div>
            <label className="block"><span className="label">Reason</span><input required className="field" value={form.reason} onChange={e => setForm({ ...form, reason: e.target.value })} /></label>
            {takesMoney && <label className="flex gap-3 text-sm"><input type="checkbox" className="w-5 h-5 mt-0.5 accent-brand-600 shrink-0" checked={askFee} onChange={e => setAskFee(e.target.checked)} /><span><strong className="block">Ask for the 100 ETB card fee</strong><span className="hint">{cardValid ? `Not needed: the card is valid until ${niceDate(card!.until)}.` : card ? `The card is valid until ${niceDate(card.until)}, so the fee is due for this day.` : 'It covers two months. The patient scans a Chapa code, or pays in cash.'}</span></span></label>}
          </form>
        </Modal>
      )}
      {reminders && <RemindersDialog onClose={() => setReminders(false)} />}
      {asked?.payment && asked.invoice && <ChapaPayment first={{ payment: asked.payment, invoice: asked.invoice, lastTryFailed: false }} test={!!asked.test} onClose={() => { setAsked(null); load(); }}
        onBack={() => { setPaying(asked.invoice!); setAsked(null); }} onPaid={i => { setAsked(null); setReceipt(i); load(); }} />}
      {paying && <PaymentDialog invoice={paying} onClose={() => setPaying(null)} onPaid={i => { setPaying(null); setReceipt(i); load(); }} />}
      {receipt && <Receipt invoice={receipt} onClose={() => setReceipt(null)} />}
    </div>
  );
};

export default AppointmentsPage;
