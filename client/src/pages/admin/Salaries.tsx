import React, { useState } from 'react';
import { Plus, Printer } from 'lucide-react';
import { disbursePayrollApi, updatePayrollStatusApi } from '../../services/api';
import { PayrollRecord, PayrollSummary, User } from '../../types';
import { DataTable, Figures } from '../../components/DataTable';
import { Modal } from '../../components/Modal';
import { StatusBadge } from '../../components/StatusBadge';
import { errorText, notify } from '../../utils/notify';
import { ROLES } from './Staff';
import { niceDate } from '../../clinical/hospitalDay';

const etb = (n: number) => `${(n || 0).toLocaleString()} ETB`;
const idOf = (u: User) => u._id || u.id;
const METHODS = ['Bank Transfer (CBE)', 'Bank Transfer (Awash)', 'Telebirr', 'Cash', 'Check'];

const SalaryForm: React.FC<{ users: User[]; records: PayrollRecord[]; month: string; start?: User; onClose: () => void; onSaved: (r: PayrollRecord) => void }> = ({ users, records, month, start, onClose, onSaved }) => {
  // The last salary of the same person is the best starting point. Nothing is guessed from the role.
  const last = (id: string) => records.filter(r => r.employeeId === id).sort((a, b) => +new Date(b.paymentDate) - +new Date(a.paymentDate))[0];
  const filled = (id: string) => { const r = last(id); return { employeeId: id, baseSalary: r ? String(r.baseSalary) : '', allowances: r ? String(r.allowances || '') : '', bonus: '', deductions: r ? String(r.deductions || '') : '' }; };
  const [form, setForm] = useState({ month, paymentMethod: METHODS[0], transactionReference: '', notes: '', ...filled(start ? idOf(start) : '') });
  const [busy, setBusy] = useState(false);
  const set = (changes: Partial<typeof form>) => setForm(f => ({ ...f, ...changes }));
  const n = (v: string) => Number(v) || 0;
  const net = n(form.baseSalary) + n(form.allowances) + n(form.bonus) - n(form.deductions);
  const person = users.find(u => idOf(u) === form.employeeId);
  const paidBefore = records.some(r => r.employeeId === form.employeeId && r.month === form.month.trim());

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (net <= 0) return notify.error('The pay after deductions must be more than zero.');
    setBusy(true);
    try {
      const { data } = await disbursePayrollApi({
        ...form, month: form.month.trim(), employeeName: person!.name, employeeEmail: person!.email, role: person!.role, department: person!.department || 'General',
        baseSalary: n(form.baseSalary), allowances: n(form.allowances), bonus: n(form.bonus), deductions: n(form.deductions)
      });
      onSaved(data);
    } catch (err) {
      notify.error(errorText(err, 'The salary was not saved.'));
      setBusy(false);
    }
  };
  const money = (label: string, key: 'baseSalary' | 'allowances' | 'bonus' | 'deductions', required = false) =>
    <label><span className="label">{label}</span><input type="number" min="0" step="0.01" required={required} className="field text-right" value={form[key]} onChange={e => set({ [key]: e.target.value })} /></label>;

  return (
    <Modal title="Record a salary payment" onClose={onClose} footer={<><button className="btn btn-quiet" onClick={onClose}>Cancel</button><button className="btn btn-primary" form="salary" disabled={busy || !person} aria-busy={busy}>{busy ? 'Saving…' : 'Save as paid'}</button></>}>
      <form id="salary" onSubmit={save} className="space-y-4">
        <p className="text-sm">This keeps a record and prints a payslip. It does not send money: pay the person first.</p>
        <label className="block"><span className="label">Who was paid</span><select required className="field" value={form.employeeId} onChange={e => set(filled(e.target.value))}><option value="">Choose a person</option>{users.filter(u => u.role !== 'patient').map(u => <option key={idOf(u)} value={idOf(u)}>{u.name}, {(ROLES[u.role] || u.role).toLowerCase()}</option>)}</select></label>
        {paidBefore && <p className="rounded-xl border border-amber-200 bg-amber-50 text-amber-900 text-sm p-3"><strong>{person?.name} already has a payment for {form.month}.</strong> Save again only if this is a second payment.</p>}
        <div className="grid grid-cols-2 gap-4">
          <label><span className="label">For the month</span><input required className="field" value={form.month} onChange={e => set({ month: e.target.value })} /></label>
          <label><span className="label">Paid by</span><select className="field" value={form.paymentMethod} onChange={e => set({ paymentMethod: e.target.value })}>{METHODS.map(m => <option key={m}>{m}</option>)}</select></label>
          {money('Basic salary, ETB', 'baseSalary', true)}{money('Allowances, ETB', 'allowances')}{money('Overtime or bonus, ETB', 'bonus')}{money('Tax and deductions, ETB', 'deductions')}
        </div>
        <p className="flex justify-between items-baseline border-y border-border-gray py-3"><span className="font-bold">Paid to the person</span><span className="text-xl font-bold tabular">{etb(net)}</span></p>
        <div className="grid sm:grid-cols-2 gap-4">
          <label><span className="label">Bank reference, if there is one</span><input className="field" value={form.transactionReference} onChange={e => set({ transactionReference: e.target.value })} /></label>
          <label><span className="label">Note</span><input className="field" value={form.notes} onChange={e => set({ notes: e.target.value })} /></label>
        </div>
      </form>
    </Modal>
  );
};

const Payslip: React.FC<{ record: PayrollRecord; onClose: () => void }> = ({ record: r, onClose }) => (
  <Modal title="Payslip" onClose={onClose} footer={<><button className="btn btn-quiet" onClick={onClose}>Close</button><button className="btn btn-primary" onClick={() => window.print()}><Printer className="w-4 h-4" />Print payslip</button></>}>
    <div data-print className="space-y-5 text-sm">
      <div className="border-b-2 border-deep-navy pb-3 flex justify-between gap-4"><div><p className="text-lg font-bold">MediCare General Hospital</p><p className="hint">Payslip {r.payrollId}</p></div><p className="font-bold">{r.month}</p></div>
      <div><p className="text-base font-bold">{r.employeeName}</p><p className="text-muted-navy">{ROLES[r.role] || r.role}, {r.department}</p></div>
      <dl className="divide-y divide-border-gray border-y border-border-gray">
        {([['Basic salary', r.baseSalary], ['Allowances', r.allowances], ['Overtime or bonus', r.bonus], ['Tax and deductions', -r.deductions]] as Array<[string, number]>).filter(([, v], i) => !i || v).map(([k, v]) => <div key={k} className="flex justify-between py-2"><dt>{k}</dt><dd className="tabular">{etb(v)}</dd></div>)}
        <div className="flex justify-between py-3 text-base font-bold"><dt>Paid to the person</dt><dd className="tabular">{etb(r.netSalary)}</dd></div>
      </dl>
      <p>{r.paymentStatus === 'PAID' ? `Paid on ${niceDate(r.paymentDate)}` : 'Not paid yet'}, {r.paymentMethod}{r.transactionReference ? `, reference ${r.transactionReference}` : ''}. Recorded by {r.disbursedBy}.</p>
      <p className="pt-6">Signature: ______________________</p>
    </div>
  </Modal>
);

export const Salaries: React.FC<{ records: PayrollRecord[]; summary: PayrollSummary | null; users: User[]; month: string; start?: User; onStartUsed: () => void; onChanged: () => void }> = ({ records, summary, users, month, start, onStartUsed, onChanged }) => {
  const [query, setQuery] = useState('');
  const [when, setWhen] = useState('');
  const [status, setStatus] = useState('');
  const [adding, setAdding] = useState(!!start);
  const [slip, setSlip] = useState<PayrollRecord | null>(null);
  const q = query.trim().toLowerCase();
  const shown = records.filter(r => (!when || r.month === when) && (!status || (status === 'PAID') === (r.paymentStatus === 'PAID')) && (!q || [r.employeeName, r.payrollId, r.transactionReference, r.department].some(x => x?.toLowerCase().includes(q))));
  const close = () => { setAdding(false); onStartUsed(); };
  const markPaid = async (r: PayrollRecord) => {
    try {
      await updatePayrollStatusApi(r._id || r.payrollId, 'PAID');
      notify.success(`${r.employeeName} is marked as paid.`);
      onChanged();
    } catch (err) {
      notify.error(errorText(err, 'This was not saved.'));
    }
  };
  return (
    <div className="space-y-5">
      <Figures label="Salaries this month" items={[
        { name: `Recorded for ${summary?.currentMonth || month}`, value: (summary?.totalBudget || 0).toLocaleString(), unit: 'ETB' },
        { name: 'Paid', value: (summary?.totalPaid || 0).toLocaleString(), unit: 'ETB', note: `${summary?.employeesPaidCount || 0} payments` },
        { name: 'Not paid yet', value: (summary?.totalPending || 0).toLocaleString(), unit: 'ETB' },
        { name: 'People on staff', value: users.filter(u => u.role !== 'patient').length }
      ]} />
      <section className="card overflow-hidden">
        <div className="p-4 flex flex-wrap items-center gap-3 border-b border-border-gray">
          <input className="field sm:!w-64" aria-label="Find a payment" placeholder="Name or reference" value={query} onChange={e => setQuery(e.target.value)} />
          <select className="field !w-auto" aria-label="Month" value={when} onChange={e => setWhen(e.target.value)}><option value="">All months</option>{[...new Set(records.map(r => r.month))].map(m => <option key={m}>{m}</option>)}</select>
          <select className="field !w-auto" aria-label="Status" value={status} onChange={e => setStatus(e.target.value)}><option value="">Paid and not paid</option><option value="PAID">Paid</option><option value="OPEN">Not paid yet</option></select>
          <button className="btn btn-primary sm:ml-auto" onClick={() => setAdding(true)}><Plus className="w-4 h-4" />Record a salary</button>
        </div>
        <DataTable empty={records.length ? 'No payment matches this search.' : 'No salaries are recorded yet.'}
          columns={[{ label: 'Person' }, { label: 'Month' }, { label: 'Basic', right: true }, { label: 'Added', right: true }, { label: 'Taken off', right: true }, { label: 'Paid out', right: true }, { label: 'Paid by' }, { label: 'Status' }, { label: '', right: true }]}
          rows={shown.map(r => ({ key: r._id || r.payrollId, cells: [
            <>{r.employeeName}<span className="block hint font-normal">{ROLES[r.role] || r.role}, {r.department}</span></>, r.month, r.baseSalary.toLocaleString(), (r.allowances + (r.bonus || 0)).toLocaleString(), (r.deductions || 0).toLocaleString(), <strong>{etb(r.netSalary)}</strong>,
            <>{r.paymentMethod}{r.transactionReference && <span className="block hint">{r.transactionReference}</span>}</>, <StatusBadge status={r.paymentStatus === 'PROCESSING' ? 'IN_PROGRESS' : r.paymentStatus} />,
            <span className="inline-flex gap-2">{r.paymentStatus !== 'PAID' && <button className="btn btn-sm btn-primary" onClick={() => markPaid(r)}>Mark as paid</button>}<button className="btn btn-sm btn-quiet" onClick={() => setSlip(r)}>Payslip</button></span>] }))} />
      </section>
      {adding && <SalaryForm users={users} records={records} month={month} start={start} onClose={close} onSaved={r => { close(); setSlip(r); onChanged(); }} />}
      {slip && <Payslip record={slip} onClose={() => setSlip(null)} />}
    </div>
  );
};
