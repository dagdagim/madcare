import React, { useState } from 'react';
import { Printer } from 'lucide-react';
import { createPublicAppointmentApi } from '../../services/api';
import { Modal } from '../../components/Modal';
import { hospitalDate, shiftDay } from '../../clinical/hospitalDay';
import { errorText } from '../../utils/notify';
import { DEPARTMENTS, DOCTORS } from './content';

const TIMES = ['08:30 AM', '10:00 AM', '11:30 AM', '02:00 PM', '03:30 PM', '05:00 PM'];
const ANY = 'Any available doctor';
const tomorrow = () => shiftDay(hospitalDate(), 1);
const readable = (date: string) => new Date(`${date}T12:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

export interface BookingStart { department?: string; doctorName?: string; reason?: string }

export const BookingDialog: React.FC<{ start: BookingStart; onClose: () => void }> = ({ start, onClose }) => {
  const [form, setForm] = useState({
    patientName: '', patientPhone: '', patientEmail: '', gender: '', age: '', department: start.department || DEPARTMENTS[0], doctorName: start.doctorName || ANY, date: tomorrow(), timeSlot: TIMES[1], reason: start.reason || ''
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [booked, setBooked] = useState<{ appointmentId: string } | null>(null);
  const set = (changes: Partial<typeof form>) => setForm(f => ({ ...f, ...changes }));
  const doctor = DOCTORS.find(d => d.name === form.doctorName);

  const book = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      setBooked((await createPublicAppointmentApi(form)).data);
    } catch (err) {
      setError(errorText(err, 'The appointment was not booked. Try again, or call us.'));
    } finally {
      setBusy(false);
    }
  };

  if (booked) {
    return (
      <Modal title="Your appointment is booked" onClose={onClose} footer={<><button className="btn btn-quiet" onClick={() => window.print()}><Printer className="w-4 h-4" />Print</button><button className="btn btn-primary" onClick={onClose}>Done</button></>}>
        <div data-print className="space-y-5">
          <div className="paper once !block"><div className="ticket !flex justify-between !px-7 !py-5 !rounded-2xl !bg-brand-600 !text-white big-notch"><span className="text-sm font-normal">MediCare<span className="block">Appointment</span></span><span className="text-2xl">{booked.appointmentId}</span></div></div>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
            <div className="col-span-2"><dt className="hint">When</dt><dd className="text-lg font-bold">{readable(form.date)}, {form.timeSlot}</dd></div>
            <div><dt className="hint">Patient</dt><dd className="font-bold">{form.patientName}</dd></div><div><dt className="hint">Phone</dt><dd className="font-bold">{form.patientPhone}</dd></div>
            <div><dt className="hint">Department</dt><dd className="font-bold">{form.department}</dd></div><div><dt className="hint">Doctor</dt><dd className="font-bold">{form.doctorName}</dd></div>
          </dl>
          <p className="text-sm">Come to reception ten minutes early with this number or your phone number. You pay the card fee there.</p>
        </div>
      </Modal>
    );
  }

  return (
    <Modal wide title="Book an appointment" onClose={onClose} footer={<><button className="btn btn-quiet" onClick={onClose}>Cancel</button><button className="btn btn-primary" form="book" disabled={busy} aria-busy={busy}>{busy ? 'Booking…' : 'Book appointment'}</button></>}>
      <form id="book" onSubmit={book} className="space-y-6">
        <fieldset className="grid sm:grid-cols-2 gap-4"><legend className="font-bold mb-3">Your visit</legend>
          <label><span className="label">Department</span><select className="field !py-2.5" value={form.department} onChange={e => set({ department: e.target.value, doctorName: ANY })}>{DEPARTMENTS.map(d => <option key={d}>{d}</option>)}</select></label>
          <label><span className="label">Doctor</span><select className="field !py-2.5" value={form.doctorName} onChange={e => set({ doctorName: e.target.value })}><option>{ANY}</option>{DOCTORS.filter(d => d.department === form.department).map(d => <option key={d.name}>{d.name}</option>)}</select>{doctor && <span className="hint block mt-1">{doctor.days}, {doctor.hours}. {doctor.fee}</span>}</label>
          <label><span className="label">Day</span><input type="date" required min={hospitalDate()} className="field !py-2.5" value={form.date} onChange={e => set({ date: e.target.value })} /></label>
          <label><span className="label">Time</span><select className="field !py-2.5" value={form.timeSlot} onChange={e => set({ timeSlot: e.target.value })}>{TIMES.map(t => <option key={t}>{t}</option>)}</select></label>
          <label className="sm:col-span-2"><span className="label">What is the problem? (optional)</span><textarea rows={2} className="field" value={form.reason} onChange={e => set({ reason: e.target.value })} /></label>
        </fieldset>
        <fieldset className="grid sm:grid-cols-2 gap-4"><legend className="font-bold mb-3">The patient</legend>
          <label><span className="label">Full name</span><input required autoComplete="name" className="field !py-2.5" value={form.patientName} onChange={e => set({ patientName: e.target.value })} /></label>
          <label><span className="label">Phone</span><input required type="tel" autoComplete="tel" placeholder="+251 9…" className="field !py-2.5" value={form.patientPhone} onChange={e => set({ patientPhone: e.target.value })} /></label>
          <div className="grid grid-cols-2 gap-4"><label><span className="label">Sex</span><select required className="field !py-2.5" value={form.gender} onChange={e => set({ gender: e.target.value })}><option value="">Choose…</option><option>Female</option><option>Male</option><option>Other</option></select></label>
            <label><span className="label">Age</span><input required type="number" min="0" max="120" className="field !py-2.5" value={form.age} onChange={e => set({ age: e.target.value })} /></label></div>
          <label><span className="label">Email (optional)</span><input type="email" autoComplete="email" className="field !py-2.5" value={form.patientEmail} onChange={e => set({ patientEmail: e.target.value })} /></label>
        </fieldset>
        {error && <p role="alert" className="rounded-xl border border-rose-300 bg-rose-50 text-rose-900 text-sm p-3">{error}</p>}
      </form>
    </Modal>
  );
};
