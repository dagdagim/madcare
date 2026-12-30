import React, { useState } from 'react';
import { UserPlus } from 'lucide-react';
import { createUserApi } from '../../services/api';
import { Role, User } from '../../types';
import { DataTable } from '../../components/DataTable';
import { Modal } from '../../components/Modal';
import { errorText, notify } from '../../utils/notify';

export const ROLES: Record<string, string> = {
  doctor: 'Doctor', nurse: 'Nurse', receptionist: 'Receptionist', lab_tech: 'Lab technician', radiologist: 'Radiologist', pharmacist: 'Pharmacist',
  cashier: 'Cashier', accountant: 'Accountant', admin: 'Administrator', super_admin: 'Main administrator', patient: 'Patient'
};
const CAN_ADD = ['doctor', 'nurse', 'receptionist', 'lab_tech', 'radiologist', 'pharmacist', 'cashier', 'admin'];
const BLANK = { name: '', email: '', password: '', role: 'doctor' as Role, department: '', phone: '' };

export const Staff: React.FC<{ users: User[]; onPay: (user: User) => void; onChanged: () => void }> = ({ users, onPay, onChanged }) => {
  const [query, setQuery] = useState('');
  const [role, setRole] = useState('');
  const [form, setForm] = useState<typeof BLANK | null>(null);
  const [busy, setBusy] = useState(false);
  const q = query.trim().toLowerCase();
  const shown = users.filter(u => (!role || u.role === role) && (!q || [u.name, u.email, u.department, u.phone].some(x => x?.toLowerCase().includes(q))));
  const set = (changes: Partial<typeof BLANK>) => setForm(f => f && { ...f, ...changes });

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await createUserApi(form as Partial<User>);
      notify.success(`${form!.name} can sign in now.`);
      setForm(null);
      onChanged();
    } catch (err) {
      notify.error(errorText(err, 'The account was not created.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card overflow-hidden">
      <div className="p-4 flex flex-wrap items-center gap-3 border-b border-border-gray">
        <input className="field sm:!w-72" aria-label="Find a person" placeholder="Name, email or department" value={query} onChange={e => setQuery(e.target.value)} />
        <select className="field !w-auto" aria-label="Role" value={role} onChange={e => setRole(e.target.value)}><option value="">All roles</option>{[...new Set(users.map(u => u.role))].map(r => <option key={r} value={r}>{ROLES[r] || r}</option>)}</select>
        <button className="btn btn-primary sm:ml-auto" onClick={() => setForm(BLANK)}><UserPlus className="w-4 h-4" />Add staff</button>
      </div>
      <DataTable empty="No one matches this search." columns={[{ label: 'Name' }, { label: 'Role' }, { label: 'Department' }, { label: 'Contact' }, { label: '', right: true }]}
        rows={shown.map(u => ({ key: u._id || u.id, cells: [u.name, ROLES[u.role] || u.role, u.department || 'Not set', <>{u.email}<span className="block hint">{u.phone || 'No phone'}</span></>, u.role === 'patient' ? null : <button className="btn btn-sm btn-quiet" onClick={() => onPay(u)}>Record salary</button>] }))} />
      {form && (
        <Modal title="Add staff" onClose={() => setForm(null)} footer={<><button className="btn btn-quiet" onClick={() => setForm(null)}>Cancel</button><button className="btn btn-primary" form="staff" disabled={busy} aria-busy={busy}>{busy ? 'Saving…' : 'Create account'}</button></>}>
          <form id="staff" onSubmit={save} className="grid sm:grid-cols-2 gap-4">
            <label className="sm:col-span-2"><span className="label">Full name</span><input autoFocus required className="field" value={form.name} onChange={e => set({ name: e.target.value })} /></label>
            <label><span className="label">Role</span><select className="field" value={form.role} onChange={e => set({ role: e.target.value as Role })}>{CAN_ADD.map(r => <option key={r} value={r}>{ROLES[r]}</option>)}</select></label>
            <label><span className="label">Department</span><input className="field" value={form.department} onChange={e => set({ department: e.target.value })} /></label>
            <label><span className="label">Email, used to sign in</span><input required type="email" autoComplete="off" className="field" value={form.email} onChange={e => set({ email: e.target.value })} /></label>
            <label><span className="label">Phone</span><input type="tel" className="field" value={form.phone} onChange={e => set({ phone: e.target.value })} /></label>
            <label className="sm:col-span-2"><span className="label">First password, at least 8 characters</span><input required type="password" minLength={8} autoComplete="new-password" className="field" value={form.password} onChange={e => set({ password: e.target.value })} /></label>
          </form>
        </Modal>
      )}
    </section>
  );
};
