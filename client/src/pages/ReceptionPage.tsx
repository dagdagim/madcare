import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertTriangle, IdCard, Search, UserPlus } from 'lucide-react';
import { checkInApi, missedAppointmentApi, createInvoiceApi, createPatientApi, createVisitApi, getAppointmentsApi, getDeskApi, getInvoicesApi, getPatientByIdApi, getPatientsApi, savePatientDetailsApi } from '../services/api';
import { SexPicker } from '../components/SexPicker';
import { Appointment, ICard, Invoice, Patient, Visit } from '../types';
import { StatusBadge } from '../components/StatusBadge';
import { SamePersonDialog } from '../components/SamePersonDialog';
import { PatientNumberInput } from '../components/PatientNumberInput';
import { PatientNumberDialog } from '../components/PatientNumberDialog';
import { balanceOf, PaymentDialog, Receipt } from '../components/PaymentDialog';
import { Modal } from '../components/Modal';
import { CarePathway } from '../components/CarePathway';
import { Loading } from '../components/Loading';
import { ListDetail } from '../components/ListDetail';
import { useSocket } from '../context/SocketContext';
import { errorText, notify } from '../utils/notify';
import { isClosed, known } from '../clinical/pathway';
import { appointmentTime, feeOwed } from '../clinical/booking';
import { Token } from '../components/Token';
import { clock, hospitalDate, niceDate } from '../clinical/hospitalDay';

const DEPARTMENTS = ['General Medicine', 'Pediatrics & Child Health', 'Obstetrics & Maternal Care', 'Orthopedics & Trauma', 'Radiology & Imaging'];
const CARD_FEE = 100;
const NEW_PATIENT = {
  fullName: '', phone: '', age: '', dob: '', gender: '', address: '', nationalId: '', emergencyContactName: '', emergencyContactPhone: '',
  allergies: '', chronicConditions: '', insuranceProvider: '', insurancePolicyNumber: '', cardFee: String(CARD_FEE), exempt: false, startVisit: true, department: DEPARTMENTS[0], reason: ''
};
const EMERGENCY = { fullName: '', age: '', gender: '', phone: '', reason: '' };
const list = (text: string) => text.split(',').map(s => s.trim()).filter(Boolean);
const ageFrom = (dob: string) => {
  const birth = new Date(dob), now = new Date();
  return now.getFullYear() - birth.getFullYear() - (now < new Date(now.getFullYear(), birth.getMonth(), birth.getDate()) ? 1 : 0);
};
const yearOfBirth = (age: string) => `${new Date().getFullYear() - Number(age || 0)}-01-01`;
const localToday = () => hospitalDate();

export const ReceptionPage: React.FC = () => {
  const { socket } = useSocket();
  const [params, setParams] = useSearchParams();
  const searched = params.get('search') || '';
  const [tab, setTab] = useState<'patients' | 'arrivals' | 'bills'>('patients');
  const [query, setQuery] = useState(searched);
  const [number, setNumber] = useState('');
  const [numberKey, setNumberKey] = useState(0);
  /** What a search found. Without a search the page lists who is still at reception, or who was sent on. */
  const [found, setFound] = useState<Patient[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [desk, setDesk] = useState<{ waiting: Patient[]; sent: Visit[] } | null>(null);
  const [view, setView] = useState<'waiting' | 'sent'>('waiting');
  const [file, setFile] = useState<{ patient: Patient; visits: Visit[]; card: ICard | null } | null>(null);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [billQuery, setBillQuery] = useState('');
  const [showPaid, setShowPaid] = useState(false);
  const [paying, setPaying] = useState<Invoice | null>(null);
  // After registration the patient first gets the number, then pays the card fee.
  const [giving, setGiving] = useState<{ patient: Patient; bill?: Invoice } | null>(null);
  const [receipt, setReceipt] = useState<Invoice | null>(null);
  // The booking whose patient stands at the desk while the fee is being paid.
  const [arriving, setArriving] = useState<Appointment | null>(null);
  // Booked online without a code, and an older file may be theirs.
  const [comparing, setComparing] = useState<Appointment | null>(null);
  const [missed, setMissed] = useState<Appointment | null>(null);
  // "Remove" appears when the appointment time has passed, also on a page that stays open.
  const [now, setNow] = useState(Date.now);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 60000); return () => clearInterval(t); }, []);
  const [dialog, setDialog] = useState<'' | 'patient' | 'visit' | 'emergency'>('');
  const [form, setForm] = useState(NEW_PATIENT);
  const [emergency, setEmergency] = useState(EMERGENCY);
  const [visitForm, setVisitForm] = useState({ department: DEPARTMENTS[0], reason: '', takeFee: true });
  // The booking that this visit is for. Starting the visit checks it in.
  const [visitFor, setVisitFor] = useState<Appointment | null>(null);
  const [duplicate, setDuplicate] = useState<Patient | null>(null);
  const [busy, setBusy] = useState(false);

  // An answer that comes late must not bring back a file that was closed or changed since.
  const wanted = useRef('');
  const openFile = useCallback(async (id: string) => {
    wanted.current = id;
    try {
      const { data } = await getPatientByIdApi(id);
      if (wanted.current === id) setFile(data);
    } catch (err) {
      notify.error(errorText(err, 'The patient file could not be opened.'));
    }
  }, []);
  const closeFile = useCallback(() => { wanted.current = ''; setFile(null); }, []);

  const search = useCallback(async (text: string) => {
    closeFile();
    if (!text.trim()) return setFound(null);
    setSearching(true);
    try {
      const { data } = await getPatientsApi(text.trim());
      setFound(data);
      if (data[0]) await openFile(data[0].patientId);
    } catch (err) {
      notify.error(errorText(err, 'The search did not work.'));
    } finally {
      setSearching(false);
    }
  }, [openFile, closeFile]);

  const loadDesk = useCallback(async () => {
    try {
      const [a, i, d] = await Promise.all([getAppointmentsApi(), getInvoicesApi(), getDeskApi()]);
      setAppointments(a.data);
      setInvoices(i.data);
      setDesk(d.data);
    } catch (err) {
      setDesk(d => d || { waiting: [], sent: [] });
      notify.error(errorText(err, 'The reception lists could not be loaded.'));
    }
  }, []);

  useEffect(() => {
    setQuery(searched);
    setTab('patients');
    search(searched);
  }, [searched, search]);

  const openId = file?.patient.patientId;
  useEffect(() => {
    loadDesk();
    const sync = () => {
      loadDesk();
      if (wanted.current) openFile(wanted.current);
    };
    const events = ['queue-update', 'appointment-booked', 'triage-unlocked'];
    events.forEach(e => socket?.on(e, sync));
    return () => events.forEach(e => socket?.off(e, sync));
  }, [socket, loadDesk, openFile]);

  const listTop = useRef<HTMLElement>(null);
  /** The patient left reception, so their file closes and the page is ready for the next one. */
  const sentOn = () => {
    closeFile();
    setFound(null);
    setQuery('');
    setNumber('');
    setNumberKey(k => k + 1);
    setView('waiting');
    if (searched) setParams({}, { replace: true });
    if (!matchMedia('(min-width: 1024px)').matches) listTop.current?.scrollIntoView({ block: 'start' });
    return loadDesk();
  };

  const [sex, setSex] = useState('');
  const run = async (work: () => Promise<void>, fallback: string) => {
    setBusy(true);
    try {
      await work();
    } catch (err) {
      notify.error(errorText(err, fallback));
    } finally {
      setBusy(false);
    }
  };

  const register = (e: React.FormEvent) => {
    e.preventDefault();
    run(async () => {
      if (!duplicate) {
        const digits = form.phone.replace(/\D/g, '').slice(-9);
        const same = digits.length === 9 && (await getPatientsApi(digits.slice(-4))).data.find(p => p.phone.replace(/\D/g, '').endsWith(digits));
        if (same) return setDuplicate(same);
      }
      const { data: patient } = await createPatientApi({
        fullName: form.fullName.trim(), phone: form.phone.trim(), age: Number(form.age), dob: form.dob || yearOfBirth(form.age), gender: form.gender as Patient['gender'],
        address: form.address, nationalId: form.nationalId, emergencyContactName: form.emergencyContactName || 'N/A', emergencyContactPhone: form.emergencyContactPhone || 'N/A',
        allergies: known(list(form.allergies)), chronicConditions: list(form.chronicConditions), insuranceProvider: form.insuranceProvider, insurancePolicyNumber: form.insurancePolicyNumber
      });
      // From here the patient exists, so close the form first: sending it twice must not create a second file.
      setDialog('');
      setDuplicate(null);
      setForm(NEW_PATIENT);
      setQuery(patient.patientId);
      const fee = Number(form.cardFee) || 0;
      let bill: Invoice | null = null;
      if (fee > 0) {
        bill = (await createInvoiceApi({
          patientId: patient.patientId, patientName: patient.fullName, insuranceCoveragePercent: form.exempt ? 100 : 0, paidAmount: 0, paymentStatus: form.exempt ? 'PAID' : 'UNPAID',
          items: [{ description: 'Registration and card fee', category: 'Registration', quantity: 1, unitPrice: fee, totalPrice: fee }]
        })).data;
      }
      if (form.startVisit) await createVisitApi({ patientId: patient.patientId, visitType: 'Outpatient', department: form.department, reasonForVisit: form.reason.trim() });
      notify.success(`${patient.fullName}, ${patient.gender.toLowerCase()}, is registered as ${patient.patientId}${form.startVisit ? ' and is on the triage list' : ''}.`);
      await (form.startVisit ? sentOn() : Promise.all([search(patient.patientId), loadDesk()]));
      setGiving({ patient, bill: bill && !form.exempt ? bill : undefined });
    }, 'Registration did not finish. Search for the patient before trying again.');
  };

  const registerEmergency = (e: React.FormEvent) => {
    e.preventDefault();
    run(async () => {
      const { data: patient } = await createPatientApi({
        fullName: emergency.fullName.trim() || `Unknown patient ${clock(new Date())}`,
        age: Number(emergency.age), dob: yearOfBirth(emergency.age), gender: emergency.gender as Patient['gender'], phone: emergency.phone.trim() || 'Not known', allergies: [], chronicConditions: []
      });
      const { data: visit } = await createVisitApi({ patientId: patient.patientId, visitType: 'Emergency', department: 'Emergency', reasonForVisit: emergency.reason.trim() });
      setDialog('');
      setEmergency(EMERGENCY);
      notify.success(`${patient.fullName} is first on the triage list. Token ${visit.queueToken}.`, visit.queueToken);
      await sentOn();
    }, 'The emergency patient was not registered.');
  };

  const correctSex = (e: React.FormEvent) => {
    e.preventDefault();
    run(async () => {
      const { data } = await savePatientDetailsApi(file!.patient.patientId, { gender: sex });
      await Promise.all([openFile(data.patientId), loadDesk()]);
      setFound(list => list && list.map(p => (p.patientId === data.patientId ? data : p)));
      setSex('');
      notify.success(`${data.fullName} is now recorded as ${data.gender.toLowerCase()}.`);
    }, 'The sex was not changed.');
  };

  /** With a booking, the visit is for that booking unless the desk says otherwise. */
  const askVisit = (booking: Appointment | null) => {
    setVisitFor(booking);
    setVisitForm({ department: booking && DEPARTMENTS.includes(booking.department) ? booking.department : DEPARTMENTS[0], reason: booking?.reason || '', takeFee: true });
    setDialog('visit');
  };

  const startVisit = (e: React.FormEvent) => {
    e.preventDefault();
    run(async () => {
      const { data } = await createVisitApi({ patientId: file!.patient.patientId, visitType: 'Outpatient', department: visitForm.department, reasonForVisit: visitForm.reason.trim(), appointmentId: visitFor?.appointmentId });
      const { patient } = file!;
      setDialog('');
      notify.success(`Visit started. Token ${data.queueToken}, now on the triage list.`, data.queueToken);
      // The same order as for a new patient: first the number, then the card fee.
      const bill = !cardValid && visitForm.takeFee ? await cardBill(patient) : undefined;
      await sentOn();
      setGiving({ patient, bill });
    }, 'The visit was not started.');
  };

  const unpaid = invoices.filter(i => ['UNPAID', 'PARTIAL'].includes(i.paymentStatus));
  const arrivals = appointments.filter(a => a.status === 'Scheduled').sort((a, b) => appointmentTime(a) - appointmentTime(b));
  const letIn = (a: Appointment) => run(async () => {
    const { data } = await checkInApi(a.appointmentId);
    notify.success(`${a.patientName} is on the triage list. Token ${data.queueToken}.`, data.queueToken);
    const [{ data: found }] = await Promise.all([getPatientByIdApi(data.patientId), wanted.current === data.patientId ? sentOn() : loadDesk()]);
    setGiving({ patient: found.patient });
  }, 'The patient was not checked in.');
  const removeMissed = (a: Appointment) => run(async () => {
    await missedAppointmentApi(a.appointmentId);
    setMissed(null);
    notify.success(`${a.patientName} is off the list. The booking is kept as "Did not come".`);
    await loadDesk();
  }, 'The booking was not removed.');
  const checkIn = (a: Appointment) => {
    // Without a visit of its own, the booking is checked in by starting one. The card fee is part of that.
    if (!a.visitId) return run(async () => {
      const { data } = await getPatientByIdApi(a.patientId);
      wanted.current = data.patient.patientId;
      setFile(data);
      askVisit(a);
    }, 'The patient file could not be opened.');
    const bill = feeOwed(a, invoices);
    if (bill) { setArriving(a); return setPaying(bill); }
    return letIn(a);
  };
  const cardValid = !!file?.card && localToday() <= file.card.until;
  /** The open card bill of this patient, or a new one, so the fee is never asked twice. */
  const cardBill = async (patient: Patient) => unpaid.find(i => i.patientId === patient.patientId && i.items.some(x => x.category === 'Registration')) || (await createInvoiceApi({
    patientId: patient.patientId, patientName: patient.fullName, paidAmount: 0, paymentStatus: 'UNPAID',
    items: [{ description: 'Registration and card fee', category: 'Registration', quantity: 1, unitPrice: CARD_FEE, totalPrice: CARD_FEE }]
  })).data;
  const takeCardFee = () => run(async () => {
    const bill = await cardBill(file!.patient);
    await loadDesk();
    setPaying(bill);
  }, 'The card fee was not billed.');
  const bq = billQuery.trim().toLowerCase();
  const bills = (showPaid ? invoices : unpaid).filter(i => !bq || `${i.patientName} ${i.patientId} ${i.invoiceId}`.toLowerCase().includes(bq));
  const fileBills = unpaid.filter(i => i.patientId === openId);
  const due = arrivals.filter(a => a.patientId === openId && a.date <= localToday());
  const current = file?.visits.find(v => !isClosed(v.status));
  const set = (changes: Partial<typeof NEW_PATIENT>) => { setForm({ ...form, ...changes }); if ('phone' in changes) setDuplicate(null); };

  const clearSearch = () => { setQuery(''); setNumber(''); setNumberKey(k => k + 1); closeFile(); setFound(null); if (searched) setParams({}, { replace: true }); };
  const row = (key: string, patientId: string, name: string, detail: React.ReactNode, end?: React.ReactNode) => (
    <li key={key}><button onClick={() => openFile(patientId)} aria-current={patientId === openId} className={`w-full text-left px-4 py-3 focus-visible:!outline-offset-[-2px] ${patientId === openId ? 'bg-brand-50 shadow-[inset_4px_0_0_#11706C]' : 'hover:bg-soft-gray'}`}><strong className="text-sm block">{name}</strong>{detail}{end}</button></li>
  );
  const rows = found || view === 'waiting' ? (found || desk?.waiting || []).map(p => row(p.patientId, p.patientId, p.fullName, <span className="hint">{p.patientId}, {p.gender}, {p.phone}</span>))
    : (desk?.sent || []).map(v => row(v.visitId, v.patientId, v.patientName, <span className="hint">{v.patientId}, {clock(v.registrationDate)}</span>, <span className="mt-1.5 flex flex-wrap items-center gap-2"><Token>{v.queueToken}</Token><StatusBadge status={v.status} /></span>));
  const empty = searching || rows.length || (!found && !desk) ? '' : found ? 'No patient found. Check the spelling, or register a new patient.'
    : view === 'waiting' ? 'Nobody is waiting here. New patients stay on this list until they are sent to triage. Search for someone who has been here before.' : 'Nobody was sent to triage in the last 24 hours.';

  const billRow = (i: Invoice) => (
    <li key={i.invoiceId} className="py-3 flex flex-wrap items-center justify-between gap-3 text-sm">
      <span className="min-w-0 flex-1 basis-60"><strong>{i.items.map(x => x.description).join(', ')}</strong><span className="block hint">{i.patientName}, {i.invoiceId}, {new Date(i.createdAt).toLocaleDateString()}</span></span>
      <span className="flex items-center gap-3"><StatusBadge status={i.paymentStatus} />
        {['UNPAID', 'PARTIAL'].includes(i.paymentStatus) ? <button className="btn btn-sm btn-primary" onClick={() => setPaying(i)}>Take {balanceOf(i)} ETB</button>
          : i.paymentStatus === 'PAID' && <button className="btn btn-sm btn-quiet" onClick={() => setReceipt(i)}>Receipt</button>}</span>
    </li>
  );

  return (
    <div className="p-4 md:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Reception</h1>
        <div className="flex gap-2">
          <button className="btn bg-rose-700 text-white hover:bg-rose-800" onClick={() => setDialog('emergency')}><AlertTriangle className="w-4 h-4" />Emergency</button>
          <button className="btn btn-primary" onClick={() => setDialog('patient')}><UserPlus className="w-4 h-4" />New patient</button>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {([['patients', 'Patients', ''], ['arrivals', 'Booked appointments', arrivals.length], ['bills', 'Bills to collect', unpaid.length]] as const).map(([id, label, count]) =>
          <button key={id} aria-pressed={tab === id} className={`btn ${tab === id ? 'btn-primary' : 'btn-quiet'}`} onClick={() => setTab(id)}>{label} {count}</button>)}
      </div>

      {tab === 'patients' && (
        <ListDetail record={openId} list={
          <section ref={listTop} className="card overflow-hidden scroll-mt-16">
            <div className="p-3 border-b border-border-gray space-y-2">
              <form className="flex gap-2" onSubmit={e => { e.preventDefault(); setQuery(''); search(number); }}>
                <PatientNumberInput key={numberKey} onChange={setNumber} />
                <button className="btn btn-quiet !px-3" aria-label="Open patient number"><Search className="w-4 h-4" /></button>
              </form>
              <form className="flex gap-2" onSubmit={e => { e.preventDefault(); setNumber(''); setNumberKey(k => k + 1); search(query); }}>
                <input className="field" aria-label="Search patients" placeholder="Name or phone" value={query} onChange={e => setQuery(e.target.value)} />
                <button className="btn btn-quiet !px-3" aria-label="Search"><Search className="w-4 h-4" /></button>
              </form>
              {found ? <div className="flex items-center justify-between gap-2"><p className="text-sm font-semibold">{found.length === 1 ? '1 patient found' : `${found.length} patients found`}</p><button className="btn btn-sm btn-quiet" onClick={clearSearch}>Close search</button></div>
                : <div className="grid grid-cols-2 gap-2">{([['waiting', 'At reception', desk?.waiting.length], ['sent', 'Sent to triage', desk?.sent.length]] as const).map(([id, label, count]) =>
                  <button key={id} aria-pressed={view === id} className={`btn btn-sm !px-2 ${view === id ? 'btn-primary' : 'btn-quiet'}`} onClick={() => { setView(id); closeFile(); }}>{label} {count ?? ''}</button>)}</div>}
            </div>
            <ul className="divide-y divide-border-gray max-h-[60vh] lg:max-h-[calc(100vh-20rem)] overflow-y-auto">
              {searching ? <li><Loading bare label="Searching" /></li> : !found && !desk ? <li><Loading bare label="Loading the list" /></li> : rows}
              {empty && <li className="p-8 text-center text-sm text-muted-navy">{empty}</li>}
            </ul>
          </section>}>
          {!file && !searching && <p className="card p-10 text-center text-sm text-muted-navy">Choose a patient from the list, or search for someone who has been here before.</p>}
          {file && (
            <div className="space-y-4 min-w-0">
              <section className="card p-4 md:p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div><h2 className="text-xl font-bold">{file.patient.fullName}</h2><p className="hint">{file.patient.patientId}, {file.patient.age} years, {file.patient.gender} <button className="font-bold text-brand-700 underline ml-1" onClick={() => setSex(file.patient.gender)}>Correct the sex</button></p></div>
                  <div className="flex gap-2"><button className="btn btn-quiet" onClick={() => setGiving({ patient: file.patient })}><IdCard className="w-4 h-4" />Patient number</button><button className="btn btn-primary" onClick={() => askVisit(due.find(a => !a.visitId) || null)}>Start a visit</button></div>
                </div>
                {due.map(a => <div key={a.appointmentId} className="rounded-xl bg-brand-50 border border-brand-200 p-3 flex flex-wrap items-center justify-between gap-3 text-sm">
                  <p><strong>Booked {a.date === localToday() ? 'today' : niceDate(a.date)}, {a.timeSlot}</strong><span className="block text-muted-navy">{a.reason}, {a.doctorName}</span></p>
                  <button className="btn btn-sm btn-primary" disabled={busy} onClick={() => (a.possiblePatientId ? setComparing(a) : checkIn(a))}>{a.possiblePatientId ? 'Compare files' : 'Check in'}</button></div>)}
                <dl className="grid sm:grid-cols-2 xl:grid-cols-4 gap-3 text-sm">
                  {[['Phone', file.patient.phone], ['Emergency contact', [file.patient.emergencyContactName, file.patient.emergencyContactPhone].filter(x => x && x !== 'N/A').join(', ')], ['Allergies', known(file.patient.allergies).join(', ')], ['Insurance', [file.patient.insuranceProvider, file.patient.insurancePolicyNumber].filter(Boolean).join(', ')]].map(([k, v]) => <div key={k}><dt className="hint">{k}</dt><dd className={`font-semibold ${k === 'Allergies' && v ? 'text-rose-800' : ''}`}>{v || 'Not recorded'}</dd></div>)}
                </dl>
                <div className="border-t border-border-gray pt-4 flex flex-wrap items-center justify-between gap-3 text-sm">
                  <p><strong>{cardValid ? `Card valid until ${niceDate(file.card!.until)}` : file.card ? `Card ran out on ${niceDate(file.card.until)}` : 'No card fee paid yet'}</strong><span className="block hint">{file.card ? `Fee paid on ${niceDate(file.card.paidOn)}. ` : ''}{cardValid ? 'Nothing to pay for the card.' : `The ${CARD_FEE} ETB card fee is due and covers two months.`}</span></p>
                  {!cardValid && !fileBills.some(i => i.items.some(x => x.category === 'Registration')) && <button className="btn btn-sm btn-quiet" disabled={busy} onClick={takeCardFee}>Take card fee</button>}
                </div>
                {current && <div className="border-t border-border-gray pt-4 space-y-3"><p className="text-sm flex flex-wrap items-center gap-2"><strong>Open visit, token {current.queueToken}</strong><StatusBadge status={current.status} /></p><CarePathway status={current.status} /></div>}
              </section>
              {fileBills.length > 0 && <section className="card px-4 md:px-5 pt-4"><h3 className="font-bold">Bills to pay</h3><ul className="divide-y divide-border-gray">{fileBills.map(billRow)}</ul></section>}
              <section className="card p-4 md:p-5"><h3 className="font-bold mb-1">Visits</h3>
                <ul className="divide-y divide-border-gray">{file.visits.map(v => <li key={v.visitId} className="py-2.5 flex justify-between gap-3 text-sm"><span><strong>{niceDate(v.registrationDate)}</strong><span className="block text-muted-navy">{v.reasonForVisit}, {v.department}</span></span><StatusBadge status={v.status} /></li>)}{!file.visits.length && <li className="py-2 text-sm text-muted-navy">No visits yet.</li>}</ul>
              </section>
            </div>
          )}
        </ListDetail>
      )}

      {tab === 'arrivals' && (
        <section className="card px-4 md:px-5">{arrivals.length > 0 && <p className="hint pt-3">Anyone who does not come is taken off this list automatically two days after the appointment.</p>}<ul className="divide-y divide-border-gray">
          {arrivals.map(a => <li key={a.appointmentId} className="py-3 flex flex-wrap items-center justify-between gap-3 text-sm">
            <span className="flex-1 basis-60"><strong>{a.patientName}</strong><span className="block text-muted-navy">{a.reason}, {a.doctorName}</span></span>
            <span className={a.date === localToday() ? 'font-bold text-brand-700' : ''}>{a.date === localToday() ? 'Today' : niceDate(a.date)}, {a.timeSlot}</span>
            {a.returning && <span className="hint">Been here before</span>}
            {a.cardUntil ? <span className="text-green-800 font-semibold">No fee, card valid until {niceDate(a.cardUntil)}</span> : a.visitId && !feeOwed(a, invoices) && <StatusBadge status="PAID" />}
            <span className="flex gap-2">{appointmentTime(a) < now && <button className="btn btn-sm btn-quiet" disabled={busy} aria-label={`Remove ${a.patientName}`} onClick={() => setMissed(a)}>Remove</button>}
              {a.possiblePatientId ? <button className="btn btn-sm btn-primary" aria-label={`Compare files for ${a.patientName}`} onClick={() => setComparing(a)}>Compare files</button> : <button className="btn btn-sm btn-primary" disabled={busy} onClick={() => checkIn(a)}>Check in</button>}</span>
              {a.possiblePatientId && <p className="basis-full text-amber-900 bg-amber-50 rounded-lg px-3 py-2">May already have a file here. Compare the two files before you check them in.</p>}</li>)}
          {!arrivals.length && <li className="py-10 text-center text-sm text-muted-navy">No booked appointments are waiting.</li>}
        </ul></section>
      )}

      {tab === 'bills' && (
        <section className="card p-4 md:p-5">
          <div className="flex flex-wrap gap-4 items-center pb-2"><input className="field sm:!w-80" aria-label="Search bills" placeholder="Patient name or bill number" value={billQuery} onChange={e => setBillQuery(e.target.value)} /><label className="flex items-center gap-2 text-sm"><input type="checkbox" className="w-4 h-4 accent-brand-600" checked={showPaid} onChange={e => setShowPaid(e.target.checked)} />Show paid bills too</label></div>
          <ul className="divide-y divide-border-gray">{bills.slice(0, 100).map(billRow)}{!bills.length && <li className="py-10 text-center text-sm text-muted-navy">{bq ? 'No bill matches your search.' : 'Every bill is paid.'}</li>}</ul>
          {bills.length > 100 && <p className="hint pt-2">Showing the newest 100. Search to find older bills.</p>}
        </section>
      )}

      {dialog === 'patient' && (
        <Modal title="New patient" wide onClose={() => setDialog('')} footer={<><button className="btn btn-quiet" onClick={() => setDialog('')}>Cancel</button><button className="btn btn-primary" form="new-patient" disabled={busy} aria-busy={busy}>{busy ? 'Saving…' : duplicate ? 'Register as a different person' : 'Register patient'}</button></>}>
          <form id="new-patient" onSubmit={register} className="space-y-5">
            {duplicate && <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-900 space-y-2"><p><strong>{duplicate.fullName}</strong> ({duplicate.patientId}) already uses this phone number.</p><button type="button" className="btn btn-sm btn-quiet" onClick={() => { setDialog(''); setDuplicate(null); setQuery(duplicate.patientId); search(duplicate.patientId); }}>Open that file instead</button></div>}
            <div className="grid sm:grid-cols-2 gap-3">
              <label className="sm:col-span-2"><span className="label">Full name</span><input required className="field" value={form.fullName} onChange={e => set({ fullName: e.target.value })} /></label>
              <label><span className="label">Phone</span><input required type="tel" className="field" placeholder="+251 9…" value={form.phone} onChange={e => set({ phone: e.target.value })} /></label>
              <SexPicker value={form.gender} onChange={gender => set({ gender })} />
              <label><span className="label">Date of birth (if known)</span><input type="date" max={localToday()} className="field" value={form.dob} onChange={e => set({ dob: e.target.value, ...(e.target.value ? { age: String(ageFrom(e.target.value)) } : {}) })} /></label>
              <label><span className="label">Age in years</span><input required type="number" min="0" max="120" className="field" value={form.age} onChange={e => set({ age: e.target.value, dob: '' })} /></label>
              <label><span className="label">Allergies</span><input className="field" placeholder="Ask the patient. Separate with commas" value={form.allergies} onChange={e => set({ allergies: e.target.value })} /></label>
              <label><span className="label">Long-term conditions</span><input className="field" placeholder="Separate with commas" value={form.chronicConditions} onChange={e => set({ chronicConditions: e.target.value })} /></label>
              <label><span className="label">Emergency contact name</span><input className="field" value={form.emergencyContactName} onChange={e => set({ emergencyContactName: e.target.value })} /></label>
              <label><span className="label">Emergency contact phone</span><input type="tel" className="field" value={form.emergencyContactPhone} onChange={e => set({ emergencyContactPhone: e.target.value })} /></label>
            </div>
            <details><summary className="cursor-pointer text-sm font-semibold text-brand-700">Address, ID and insurance</summary><div className="grid sm:grid-cols-2 gap-3 pt-3">
              <label><span className="label">Address</span><input className="field" value={form.address} onChange={e => set({ address: e.target.value })} /></label>
              <label><span className="label">National ID</span><input className="field" value={form.nationalId} onChange={e => set({ nationalId: e.target.value })} /></label>
              <label><span className="label">Insurance company</span><input className="field" value={form.insuranceProvider} onChange={e => set({ insuranceProvider: e.target.value })} /></label>
              <label><span className="label">Policy number</span><input className="field" value={form.insurancePolicyNumber} onChange={e => set({ insurancePolicyNumber: e.target.value })} /></label></div></details>
            <div className="border-t border-border-gray pt-4 space-y-3">
              <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" className="w-4 h-4 accent-brand-600" checked={form.startVisit} onChange={e => set({ startVisit: e.target.checked })} />Start a visit now</label>
              {form.startVisit && <div className="grid sm:grid-cols-2 gap-3"><label><span className="label">Department</span><select className="field" value={form.department} onChange={e => set({ department: e.target.value })}>{DEPARTMENTS.map(d => <option key={d}>{d}</option>)}</select></label><label><span className="label">Reason for the visit</span><input required className="field" value={form.reason} onChange={e => set({ reason: e.target.value })} /></label></div>}
              <div className="flex flex-wrap items-end gap-4"><label><span className="label">Card fee, ETB</span><input type="number" min="0" className="field !w-32" value={form.cardFee} onChange={e => set({ cardFee: e.target.value })} /></label><label className="flex items-center gap-2 text-sm pb-2"><input type="checkbox" className="w-4 h-4 accent-brand-600" checked={form.exempt} onChange={e => set({ exempt: e.target.checked })} />No charge for this patient</label></div>
            </div>
          </form>
        </Modal>
      )}

      {sex && file && (
        <Modal title={`Sex of ${file.patient.fullName}`} onClose={() => setSex('')} footer={<><button className="btn btn-quiet" onClick={() => setSex('')}>Cancel</button><button className="btn btn-primary" form="sex" disabled={busy || sex === file.patient.gender} aria-busy={busy}>Save</button></>}>
          <form id="sex" onSubmit={correctSex} className="space-y-3"><SexPicker value={sex} onChange={setSex} /><p className="hint">Doctors see this, and it decides which tests can be ordered. The change is written in the audit log.</p></form>
        </Modal>
      )}

      {dialog === 'emergency' && (
        <Modal title="Emergency patient" onClose={() => setDialog('')} footer={<><button className="btn btn-quiet" onClick={() => setDialog('')}>Cancel</button><button form="emergency" disabled={busy} aria-busy={busy} className="btn bg-rose-700 text-white hover:bg-rose-800">{busy ? 'Sending…' : 'Send to triage now'}</button></>}>
          <form id="emergency" onSubmit={registerEmergency} className="space-y-3">
            <p className="text-sm">Payment is not needed first. Complete the file later.</p>
            <label className="block"><span className="label">What happened?</span><input required autoFocus className="field" value={emergency.reason} onChange={e => setEmergency({ ...emergency, reason: e.target.value })} /></label>
            <label className="block"><span className="label">Name (leave empty if not known)</span><input className="field" value={emergency.fullName} onChange={e => setEmergency({ ...emergency, fullName: e.target.value })} /></label>
            <div><label><span className="label">Age, best guess</span><input required type="number" min="0" max="120" className="field" value={emergency.age} onChange={e => setEmergency({ ...emergency, age: e.target.value })} /></label></div>
            <SexPicker value={emergency.gender} onChange={gender => setEmergency({ ...emergency, gender })} />
            <label className="block"><span className="label">Phone, if known</span><input type="tel" className="field" value={emergency.phone} onChange={e => setEmergency({ ...emergency, phone: e.target.value })} /></label>
          </form>
        </Modal>
      )}

      {dialog === 'visit' && file && (
        <Modal title={`Start a visit for ${file.patient.fullName}`} onClose={() => setDialog('')} footer={<><button className="btn btn-quiet" onClick={() => setDialog('')}>Cancel</button><button className="btn btn-primary" form="visit" disabled={busy} aria-busy={busy}>Send to triage</button></>}>
          <form id="visit" onSubmit={startVisit} className="space-y-3">
            {visitFor && <p className="rounded-xl border border-brand-200 bg-brand-50 p-3 text-sm flex flex-wrap items-center justify-between gap-2"><span>For the booking {visitFor.date === localToday() ? 'today' : `on ${niceDate(visitFor.date)}`}, <strong>{visitFor.timeSlot}</strong>. It leaves the list of bookings.</span><button type="button" className="font-bold text-brand-700 underline" onClick={() => askVisit(null)}>Not for this booking</button></p>}
            {current && <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">This patient already has an open visit, token {current.queueToken}. Start another only if this is a separate problem.</p>}
            <label className="block"><span className="label">Department</span><select className="field" value={visitForm.department} onChange={e => setVisitForm({ ...visitForm, department: e.target.value })}>{DEPARTMENTS.map(d => <option key={d}>{d}</option>)}</select></label>
            <label className="block"><span className="label">Reason for the visit</span><textarea required rows={2} className="field" value={visitForm.reason} onChange={e => setVisitForm({ ...visitForm, reason: e.target.value })} /></label>
            {cardValid ? <p className="text-sm text-green-800 font-semibold">Card valid until {niceDate(file.card!.until)}. No card fee.</p>
              : <label className="flex gap-3 text-sm"><input type="checkbox" className="w-5 h-5 mt-0.5 accent-brand-600 shrink-0" checked={visitForm.takeFee} onChange={e => setVisitForm({ ...visitForm, takeFee: e.target.checked })} /><span><strong className="block">Take the {CARD_FEE} ETB card fee</strong><span className="hint">{file.card ? `The card ran out on ${niceDate(file.card.until)}. It is paid again after two months.` : 'No card fee is paid yet. It covers two months.'}</span></span></label>}
          </form>
        </Modal>
      )}
      {comparing && <SamePersonDialog appointment={comparing} onClose={() => setComparing(null)} onDone={() => { setComparing(null); loadDesk(); search(query); }} />}
      {missed && (
        <Modal title="Did the patient not come?" onClose={() => setMissed(null)} footer={<><button className="btn btn-quiet" onClick={() => setMissed(null)}>Keep on the list</button><button className="btn btn-primary" disabled={busy} aria-busy={busy} onClick={() => removeMissed(missed)}>Remove from the list</button></>}>
          <p className="text-sm"><strong>{missed.patientName}</strong>, {niceDate(missed.date)}, {missed.timeSlot}</p>
          <p className="text-sm mt-2">The booking is marked “Did not come” and leaves reception and triage. Nothing is deleted. If they come later, check them in under Appointments.</p>
        </Modal>
      )}
      {giving && !receipt && <PatientNumberDialog patient={giving.patient} onClose={() => { if (giving.bill) setPaying(giving.bill); setGiving(null); }} />}
      {paying && <PaymentDialog invoice={paying} onClose={() => { setPaying(null); setArriving(null); }} onPaid={paid => { setPaying(null); setReceipt(paid); if (arriving && paid.paymentStatus === 'PAID') letIn(arriving); else loadDesk(); setArriving(null); if (openId) openFile(openId); }} />}
      {receipt && <Receipt invoice={receipt} onClose={() => setReceipt(null)} />}
    </div>
  );
};

export default ReceptionPage;
