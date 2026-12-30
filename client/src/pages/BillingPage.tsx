import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Printer, Search } from 'lucide-react';
import { getChapaApi, getInvoicesApi } from '../services/api';
import { IChapa, Invoice } from '../types';
import { useSocket } from '../context/SocketContext';
import { Bars, DataTable, Figures } from '../components/DataTable';
import { balanceOf, PaymentDialog, Receipt } from '../components/PaymentDialog';
import { Loading } from '../components/Loading';
import { StatusBadge } from '../components/StatusBadge';
import { ListDetail } from '../components/ListDetail';
import { dateAndTime, hospitalDate } from '../clinical/hospitalDay';
import { errorText } from '../utils/notify';
import { CloseDrawer, DayTotals } from './billing/CloseDrawer';
import { ChapaReview } from './billing/ChapaReview';

type Range = 'today' | 'day' | 'all';
type Show = 'open' | 'paid' | 'all';
const DEPARTMENTS: Record<string, string> = { Registration: 'Registration', Consultation: 'Consultation', Laboratory: 'Laboratory', Radiology: 'Radiology', Pharmacy: 'Pharmacy', Admission: 'Wards', Inpatient: 'Wards' };
const METHODS: Record<string, string> = { Cash: 'Cash', Telebirr: 'Telebirr and mobile', 'Mobile Payment': 'Telebirr and mobile', CBE: 'Bank transfer', Awash: 'Bank transfer', 'Bank Transfer': 'Bank transfer', Card: 'Card', Chapa: 'Chapa', Insurance: 'Insurance' };
const isOpen = (i: Invoice) => i.paymentStatus === 'UNPAID' || i.paymentStatus === 'PARTIAL';

export const BillingPage: React.FC = () => {
  const { socket } = useSocket();
  const today = hospitalDate();
  const [invoices, setInvoices] = useState<Invoice[] | null>(null);
  const [error, setError] = useState('');
  const [range, setRange] = useState<Range>('today');
  const [picked, setPicked] = useState(today);
  const [view, setView] = useState<'bills' | 'drawer'>('bills');
  const [show, setShow] = useState<Show>('open');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [paying, setPaying] = useState(false);
  const [receipt, setReceipt] = useState<Invoice | null>(null);
  const [chapa, setChapa] = useState<IChapa | null>(null);

  const load = useCallback(async () => {
    try {
      setInvoices((await getInvoicesApi()).data);
      setError('');
      getChapaApi().then(r => setChapa(r.data), () => undefined);
    } catch (err) {
      setError(errorText(err, 'The bills could not be loaded.'));
    }
  }, []);
  useEffect(() => {
    load();
    socket?.on('queue-update', load);
    return () => { socket?.off('queue-update', load); };
  }, [socket, load]);

  const day = range === 'day' ? picked : today;
  const all = invoices || [];
  // A bill counts as billed on the day it was made, and as money on the day it was paid.
  const on = useCallback((date?: string) => range === 'all' || (!!date && hospitalDate(date) === day), [range, day]);
  const totalsFor = useCallback((counts: (date?: string) => boolean): DayTotals => {
    const t: DayTotals = { collected: 0, paidBills: 0, byDepartment: {}, byMethod: {} };
    all.filter(i => i.paymentStatus !== 'CANCELLED' && i.paidAmount > 0 && counts(i.paidAt || i.createdAt)).forEach(i => {
      t.collected += i.paidAmount;
      t.paidBills += 1;
      const method = METHODS[i.paymentMethod || ''] || 'Other';
      t.byMethod[method] = (t.byMethod[method] || 0) + i.paidAmount;
      const full = i.items.reduce((s, x) => s + (x.totalPrice || 0), 0);
      i.items.forEach(x => { const d = DEPARTMENTS[x.category] || 'Other'; t.byDepartment[d] = (t.byDepartment[d] || 0) + (full ? ((x.totalPrice || 0) / full) * i.paidAmount : 0); });
    });
    return t;
  }, [invoices]);
  const totals = useMemo(() => totalsFor(on), [totalsFor, on]);
  const billed = all.filter(i => i.paymentStatus !== 'CANCELLED' && on(i.createdAt));
  const owed = all.filter(isOpen);

  const q = query.trim().toLowerCase();
  // Unpaid bills from earlier days still need to be collected, so they are always listed.
  const listed = all.filter(i => (show === 'open' ? isOpen(i) : (on(i.createdAt) || on(i.paidAt)) && (show === 'all' || i.paymentStatus === 'PAID'))
    && (!q || [i.patientName, i.invoiceId, i.receiptId, i.visitId, i.patientId].some(x => x?.toLowerCase().includes(q))));
  const bill = listed.find(i => i.invoiceId === selectedId) || listed[0];
  const asked = chapa?.waiting.find(w => w.invoiceId === bill?.invoiceId);
  const bars = (rows: Record<string, number>) => Object.entries(rows).sort((a, b) => b[1] - a[1]).map(([name, value]) => ({ name, value, shown: `${Math.round(value).toLocaleString()} ETB` }));
  const period = range === 'all' ? 'All days' : day === today ? 'Today' : new Date(`${day}T12:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });

  return (
    <div className="p-4 md:p-6 space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="text-2xl font-bold">Billing</h1><p className="hint">Take payments, see the day’s income and close the cash drawer.</p></div>
        <div className="flex flex-wrap items-center gap-2">
          {([['today', 'Today'], ['day', 'Pick a day'], ['all', 'All days']] as const).map(([id, label]) => <button key={id} aria-pressed={range === id} className={`btn ${range === id ? 'btn-primary' : 'btn-quiet'}`} onClick={() => setRange(id)}>{label}</button>)}
          {range === 'day' && <input type="date" aria-label="Day" className="field !w-auto" max={today} value={picked} onChange={e => e.target.value && setPicked(e.target.value)} />}
        </div>
      </div>
      {error && <p role="alert" className="card p-4 text-sm text-rose-800">{error} <button className="underline font-semibold" onClick={load}>Try again</button></p>}
      {!!chapa?.review.length && <ChapaReview list={chapa.review} onDone={load} />}
      {!invoices ? !error && <Loading figures rows={5} label="Loading the bills" /> : <>
        <Figures label={`Totals, ${period}`} items={[
          { name: `Money received, ${period.toLowerCase()}`, value: Math.round(totals.collected).toLocaleString(), unit: 'ETB', note: `${totals.paidBills} bills` },
          { name: 'Billed to patients', value: Math.round(billed.reduce((s, i) => s + i.patientAmount, 0)).toLocaleString(), unit: 'ETB', note: `${billed.length} bills made` },
          { name: 'Covered by insurance', value: Math.round(billed.reduce((s, i) => s + (i.insuranceAmount || 0), 0)).toLocaleString(), unit: 'ETB' },
          { name: 'Still owed, all days', value: Math.round(owed.reduce((s, i) => s + balanceOf(i), 0)).toLocaleString(), unit: 'ETB', note: `${owed.length} bills` }
        ]} />
        <div className="flex gap-1 border-b border-border-gray" role="tablist" aria-label="Billing">
          {([['bills', 'Bills and payments'], ['drawer', 'Close the drawer']] as const).map(([id, label]) => <button key={id} role="tab" aria-selected={view === id} onClick={() => setView(id)} className={`px-3.5 py-2.5 text-sm border-b-[3px] -mb-px focus-visible:!outline-offset-[-2px] ${view === id ? 'border-brand-600 font-bold text-brand-800' : 'border-transparent font-semibold text-muted-navy hover:text-deep-navy'}`}>{label}</button>)}
        </div>
        {view === 'drawer' ? <CloseDrawer key={day} date={day} totals={totalsFor(d => !!d && hospitalDate(d) === day)} /> : <>
          <ListDetail wide record={bill?.invoiceId} list={
            <section className="card overflow-hidden">
              <div className="p-3 space-y-3 border-b border-border-gray">
                <div className="grid grid-cols-3 gap-2">{([['open', `To collect ${owed.length}`], ['paid', 'Paid'], ['all', 'All']] as const).map(([id, label]) => <button key={id} aria-pressed={show === id} className={`btn btn-sm !px-2 ${show === id ? 'btn-primary' : 'btn-quiet'}`} onClick={() => setShow(id)}>{label}</button>)}</div>
                <div className="relative"><Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-navy" /><input className="field !pl-9" aria-label="Search bills" placeholder="Name, bill or receipt" value={query} onChange={e => setQuery(e.target.value)} /></div>
              </div>
              <ul className="divide-y divide-border-gray max-h-[60vh] lg:max-h-[34rem] overflow-y-auto">
                {listed.slice(0, 200).map(i => <li key={i.invoiceId}><button aria-current={i === bill} onClick={() => setSelectedId(i.invoiceId)} className={`w-full text-left px-4 py-3 text-sm focus-visible:!outline-offset-[-2px] ${i === bill ? 'bg-brand-50 shadow-[inset_4px_0_0_#11706C]' : 'hover:bg-soft-gray'}`}>
                  <span className="flex justify-between gap-2"><strong className="truncate">{i.patientName}</strong><strong className="tabular shrink-0">{(isOpen(i) ? balanceOf(i) : i.patientAmount).toLocaleString()} ETB</strong></span>
                  <span className="flex justify-between items-center gap-2 mt-1"><span className="hint truncate">{i.items[0]?.description}</span><StatusBadge status={i.paymentStatus} /></span></button></li>)}
                {!listed.length && <li className="p-10 text-center text-sm text-muted-navy">{q ? 'No bill matches this search.' : show === 'open' ? 'Every bill is paid.' : 'No bills on this day.'}</li>}
              </ul>
            </section>}>
            {!bill ? <p className="card p-10 text-center text-sm text-muted-navy">Bills appear here when a desk sends them.</p> : (
              <section className="card overflow-hidden">
                <div className="p-4 md:p-5 flex flex-wrap items-start justify-between gap-3 border-b border-border-gray">
                  <div><h2 className="text-xl font-bold">{bill.patientName}</h2><p className="hint">{bill.invoiceId}, {bill.patientId}. Made {dateAndTime(bill.createdAt)}</p></div>
                  <StatusBadge status={bill.paymentStatus} />
                </div>
                <DataTable empty="This bill has no items." columns={[{ label: 'Service' }, { label: 'Department' }, { label: 'Price', right: true }]} rows={bill.items.map((x, n) => ({ key: String(n), cells: [`${x.description}${x.quantity > 1 ? ` × ${x.quantity}` : ''}`, DEPARTMENTS[x.category] || 'Other', `${(x.totalPrice || 0).toLocaleString()} ETB`] }))} />
                <dl className="p-4 md:p-5 border-t border-border-gray text-sm space-y-1.5 sm:ml-auto sm:max-w-sm">
                  {bill.insuranceAmount > 0 && <><div className="flex justify-between"><dt>Total</dt><dd className="tabular">{bill.subtotal.toLocaleString()} ETB</dd></div><div className="flex justify-between"><dt>Insurance pays {bill.insuranceCoveragePercent}%</dt><dd className="tabular">{bill.insuranceAmount.toLocaleString()} ETB</dd></div></>}
                  <div className="flex justify-between"><dt>Patient pays</dt><dd className="tabular font-semibold">{bill.patientAmount.toLocaleString()} ETB</dd></div>
                  {bill.paidAmount > 0 && <div className="flex justify-between"><dt>Paid{bill.paymentMethod ? ` with ${bill.paymentMethod}` : ''}</dt><dd className="tabular">{bill.paidAmount.toLocaleString()} ETB</dd></div>}
                  {isOpen(bill) && <div className="flex justify-between text-lg font-bold pt-1"><dt>Still owed</dt><dd className="tabular">{balanceOf(bill).toLocaleString()} ETB</dd></div>}
                </dl>
                {isOpen(bill) && asked && <p className="px-4 md:px-5 pb-3 text-sm text-right">Waiting for {asked.amount.toLocaleString()} ETB with Chapa.</p>}
                <div className="px-4 md:px-5 pb-5 flex flex-wrap items-center justify-end gap-2">
                  {bill.paymentStatus === 'CANCELLED' && <p className="text-sm text-muted-navy">This bill was cancelled.</p>}
                  {bill.paidAmount > 0 && <button className="btn btn-quiet" onClick={() => setReceipt(bill)}><Printer className="w-4 h-4" />Receipt</button>}
                  {isOpen(bill) && <button className="btn btn-primary" onClick={() => setPaying(true)}>Take payment</button>}
                </div>
              </section>
            )}
          </ListDetail>
          <div className="grid lg:grid-cols-2 gap-5 items-start"><Bars title="Money received by department" note={period} rows={bars(totals.byDepartment)} empty="No money was received." /><Bars title="Money received by payment type" note={period} rows={bars(totals.byMethod)} empty="No money was received." /></div>
        </>}
      </>}
      {paying && bill && <PaymentDialog invoice={bill} onClose={() => { setPaying(false); load(); }} onPaid={i => { setPaying(false); setReceipt(i); load(); }} />}
      {receipt && <Receipt invoice={receipt} onClose={() => setReceipt(null)} />}
    </div>
  );
};

export default BillingPage;
