import React, { useState } from 'react';
import { Lock, Printer } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Modal } from '../../components/Modal';
import { dateAndTime } from '../../clinical/hospitalDay';

export interface Closing {
  closeoutId: string; date: string; shift: 'Morning' | 'Afternoon' | 'Night' | 'Full Day'; cashierName: string; openingFloat: number; totalCashCollected: number; expectedDrawerCash: number;
  actualCashCounted: number; variance: number; totalDailyRevenue: number; totalInvoicesCount: number; departmentBreakdown: Record<string, number>; paymentMethodBreakdown: Record<string, number>; timestamp: string; notes: string;
}
export interface DayTotals { collected: number; paidBills: number; byDepartment: Record<string, number>; byMethod: Record<string, number> }

const KEY = 'medicare_daily_closeouts';
const saved = (): Closing[] => { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; } };
const SHIFTS: Record<Closing['shift'], string> = { 'Full Day': 'The whole day', Morning: 'Morning', Afternoon: 'Afternoon', Night: 'Night' };
const etb = (n: number) => `${Math.round(n * 100) / 100 === 0 ? 0 : (Math.round(n * 100) / 100).toLocaleString()} ETB`;
const plain = (date: string) => new Date(`${date}T12:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const result = (difference: number) => (Math.abs(difference) < 0.005 ? 'The drawer matches' : difference > 0 ? `${etb(difference)} too much in the drawer` : `${etb(-difference)} missing from the drawer`);

const Statement: React.FC<{ closing: Closing; onClose: () => void }> = ({ closing: c, onClose }) => (
  <Modal title="Drawer closing" onClose={onClose} footer={<><button className="btn btn-quiet" onClick={onClose}>Close</button><button className="btn btn-primary" onClick={() => window.print()}><Printer className="w-4 h-4" />Print</button></>}>
    <div data-print className="space-y-5 text-sm">
      <div className="border-b-2 border-deep-navy pb-3"><p className="text-lg font-bold">MediCare General Hospital</p><p>Drawer closing {c.closeoutId}</p><p className="hint">{plain(c.date)}, {SHIFTS[c.shift]?.toLowerCase()}. Closed by {c.cashierName}, {dateAndTime(c.timestamp)}</p></div>
      <dl className="space-y-1.5">
        {([['Cash at the start', c.openingFloat], ['Cash received', c.totalCashCollected], ['Cash that should be there', c.expectedDrawerCash], ['Cash counted', c.actualCashCounted]] as const).map(([k, v]) => <div key={k} className="flex justify-between"><dt>{k}</dt><dd className="tabular">{etb(v)}</dd></div>)}
        <div className="border-t border-border-gray pt-2 font-bold text-base">{result(c.variance)}</div>
      </dl>
      <div className="grid grid-cols-2 gap-6">{([['By department', c.departmentBreakdown], ['By payment type', c.paymentMethodBreakdown]] as const).map(([title, rows]) => (
        <div key={title}><p className="font-bold border-b border-border-gray pb-1 mb-1">{title}</p>{Object.entries(rows).filter(([, v]) => v > 0).map(([k, v]) => <p key={k} className="flex justify-between py-0.5"><span>{k}</span><span className="tabular">{etb(v)}</span></p>)}{!Object.values(rows).some(v => v > 0) && <p className="hint">Nothing received</p>}</div>))}</div>
      <p className="font-bold">All money received: {etb(c.totalDailyRevenue)} from {c.totalInvoicesCount} bills</p>
      {c.notes && <p>Note: {c.notes}</p>}
      <div className="flex flex-wrap gap-x-10 gap-y-5 pt-5"><span>Cashier: ____________________</span><span>Checked by: ____________________</span></div>
    </div>
  </Modal>
);

/** The cashier counts the cash and compares it with the payments that were recorded. */
export const CloseDrawer: React.FC<{ date: string; totals: DayTotals }> = ({ date, totals }) => {
  const { user } = useAuth();
  const [closings, setClosings] = useState(saved);
  const [shift, setShift] = useState<Closing['shift']>('Full Day');
  const [start, setStart] = useState('1000');
  const [counted, setCounted] = useState('');
  const [notes, setNotes] = useState('');
  const [open, setOpen] = useState<Closing | null>(null);
  const cash = totals.byMethod.Cash || 0;
  const expected = (Number(start) || 0) + cash;
  const difference = Number(counted) - expected;
  const isCounted = counted.trim() !== '';
  const off = isCounted && Math.abs(difference) >= 0.005;

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const closing: Closing = {
      closeoutId: `CLS-${date.slice(0, 4)}-${String(closings.length + 101).padStart(4, '0')}`, date, shift, cashierName: user?.name || '', openingFloat: Number(start) || 0, totalCashCollected: cash, expectedDrawerCash: expected,
      actualCashCounted: Number(counted), variance: difference, totalDailyRevenue: totals.collected, totalInvoicesCount: totals.paidBills, departmentBreakdown: totals.byDepartment, paymentMethodBreakdown: totals.byMethod, timestamp: new Date().toISOString(), notes: notes.trim()
    };
    const all = [closing, ...closings];
    localStorage.setItem(KEY, JSON.stringify(all));
    setClosings(all); setOpen(closing); setCounted(''); setNotes('');
  };

  return (
    <div className="grid lg:grid-cols-[minmax(0,1fr)_22rem] gap-5 items-start">
      <form onSubmit={save} className="card p-4 md:p-5 space-y-5">
        <div><h2 className="font-bold">Close the drawer</h2><p className="hint">{plain(date)}, {user?.name}</p></div>
        <div className="grid sm:grid-cols-3 gap-4">
          <label><span className="label">Shift</span><select className="field" value={shift} onChange={e => setShift(e.target.value as Closing['shift'])}>{Object.entries(SHIFTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <label><span className="label">Cash at the start, ETB</span><input type="number" min="0" step="0.01" required className="field text-right" value={start} onChange={e => setStart(e.target.value)} /></label>
          <label><span className="label">Cash counted now, ETB</span><input type="number" min="0" step="0.01" required className="field text-right font-bold" value={counted} onChange={e => setCounted(e.target.value)} /></label>
        </div>
        <dl className="border-y border-border-gray py-3 space-y-1.5 text-sm">
          <div className="flex justify-between"><dt>Cash received</dt><dd className="tabular">{etb(cash)}</dd></div>
          <div className="flex justify-between font-bold"><dt>Cash that should be there</dt><dd className="tabular">{etb(expected)}</dd></div>
        </dl>
        <p className={`text-lg font-bold ${!isCounted ? 'text-muted-navy !text-sm !font-normal' : off ? 'text-rose-800' : 'text-green-800'}`} aria-live="polite">{isCounted ? result(difference) : 'Count the cash and write the amount to compare.'}</p>
        <label className="block"><span className="label">{off ? 'Explain the difference' : 'Note'}</span><textarea rows={2} required={off} className="field" value={notes} onChange={e => setNotes(e.target.value)} /></label>
        <div className="flex justify-end"><button className="btn btn-primary"><Lock className="w-4 h-4" />Save and print</button></div>
      </form>
      <section className="card overflow-hidden">
        <div className="p-4 border-b border-border-gray"><h2 className="font-bold">Past closings</h2><p className="hint">Kept on this computer only. Print each one.</p></div>
        <ul className="divide-y divide-border-gray max-h-[28rem] overflow-y-auto">{closings.map(c => (
          <li key={c.closeoutId + c.timestamp}><button className="w-full text-left px-4 py-3 text-sm hover:bg-soft-gray focus-visible:!outline-offset-[-2px]" onClick={() => setOpen(c)}><span className="flex justify-between gap-3"><strong>{c.date}</strong><span className="tabular">{etb(c.actualCashCounted)}</span></span><span className={`block text-xs ${Math.abs(c.variance) < 0.005 ? 'text-muted-navy' : 'text-rose-800 font-semibold'}`}>{result(c.variance)}</span></button></li>))}
          {!closings.length && <li className="px-4 py-10 text-center text-sm text-muted-navy">No closings yet.</li>}</ul>
      </section>
      {open && <Statement closing={open} onClose={() => setOpen(null)} />}
    </div>
  );
};
