import React, { useState } from 'react';
import { UserPlus } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { closeUserApi, createUserApi, reopenUserApi, resetPasswordApi } from '../../services/api';
import { Role, User } from '../../types';
import { DataTable } from '../../components/DataTable';
import { Modal } from '../../components/Modal';
import { errorText, notify } from '../../utils/notify';

export const ROLES: Record<string, string> = {
  doctor: 'Doctor', nurse: 'Nurse', receptionist: 'Receptionist', lab_tech: 'Lab technician', radiologist: 'Radiologist', pharmacist: 'Pharmacist',
  cashier: 'Cashier', accountant: 'Accountant', admin: 'Administrator', super_admin: 'Main administrator', patient: 'Patient'
};
const CAN_ADD = ['doctor', 'nurse', 'receptionist', 'lab_tech', 'radiologist', 'pharmacist', 'cashier', 'admin'];
const ADMINS = ['admin', 'super_admin'];
const BLANK = { name: '', email: '', role: 'doctor' as Role, department: '', phone: '' };

/** Shown once. Nobody can read it again later, so the administrator writes it down or gives a new one. */
const TemporaryPassword: React.FC<{ user: User; password: string; onClose: () => void }> = ({ user, password, onClose }) => (
  <Modal title="Temporary password" onClose={onClose} footer={<><button className="btn btn-quiet" onClick={() => navigator.clipboard.writeText(password).then(() => notify.success('Copied.'), () => notify.error('Copying did not work. Write it down.'))}>Copy</button><button className="btn btn-primary" onClick={onClose}>I have given it</button></>}>
    <p>Give this to <strong>{user.name}</strong> in person:</p>
    <p className="my-4 rounded-2xl bg-soft-gray p-4 text-center text-xl md:text-2xl font-bold tabular break-words select-all">{password}</p>
    <p className="text-sm">They sign in with <strong className="break-all">{user.email}</strong> and then choose their own password. This one is not shown again.</p>
  </Modal>
);

export const Staff: React.FC<{ users: User[]; onPay: (user: User) => void; onChanged: () => void }> = ({ users, onPay, onChanged }) => {
  const [query, setQuery] = useState('');
  const [role, setRole] = useState('');
  const [form, setForm] = useState<typeof BLANK | null>(null);
  const [busy, setBusy] = useState(false);
  const { user: me } = useAuth();
  const [managing, setManaging] = useState<User | null>(null);
  const [asking, setAsking] = useState(false);
  const [given, setGiven] = useState<{ user: User; password: string } | null>(null);
  const mayManage = (role: Role) => me?.role === 'super_admin' || !ADMINS.includes(role);
  const q = query.trim().toLowerCase();
  // Closed accounts stay in the list, at the end, because their names are in old records.
  const shown = [...users].sort((a, b) => Number(!!a.closedAt) - Number(!!b.closedAt)).filter(u => (!role || u.role === role) && (!q || [u.name, u.email, u.department, u.phone].some(x => x?.toLowerCase().includes(q))));
  const set = (changes: Partial<typeof BLANK>) => setForm(f => f && { ...f, ...changes });

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { data } = await createUserApi(form as Partial<User>);
      setForm(null);
      setGiven({ user: data.user, password: data.temporaryPassword });
      onChanged();
    } catch (err) {
      notify.error(errorText(err, 'The account was not created.'));
    } finally {
      setBusy(false);
    }
  };

  const manage = (user: User) => { setManaging(user); setAsking(false); };
  const change = async (what: 'reset' | 'close' | 'reopen') => {
    const id = managing!._id || managing!.id;
    setBusy(true);
    try {
      if (what === 'close') {
        await closeUserApi(id);
        notify.success(`${managing!.name} can no longer sign in.`);
      } else {
        const { data } = await (what === 'reset' ? resetPasswordApi : reopenUserApi)(id);
        setGiven({ user: data.user, password: data.temporaryPassword });
      }
      setManaging(null);
      onChanged();
    } catch (err) {
      notify.error(errorText(err, 'The account was not changed.'));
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
        rows={shown.map(u => ({ key: u._id || u.id, cells: [<>{u.name}{u.closedAt && <span className="block font-normal text-rose-800">Account closed</span>}{!u.closedAt && u.mustChangePassword && <span className="block hint font-normal">Has a temporary password</span>}</>, ROLES[u.role] || u.role, u.department || 'Not set', <>{u.email}<span className="block hint">{u.phone || 'No phone'}</span></>, <div className="flex flex-wrap justify-end gap-2">{u.role !== 'patient' && <button className="btn btn-sm btn-quiet" onClick={() => onPay(u)}>Record salary</button>}{(u._id || u.id) !== me?.id && mayManage(u.role) && <button className="btn btn-sm btn-quiet" aria-label={`Account of ${u.name}`} onClick={() => manage(u)}>Account</button>}</div>] }))} />
      {form && (
        <Modal title="Add staff" onClose={() => setForm(null)} footer={<><button className="btn btn-quiet" onClick={() => setForm(null)}>Cancel</button><button className="btn btn-primary" form="staff" disabled={busy} aria-busy={busy}>{busy ? 'Saving…' : 'Create account'}</button></>}>
          <form id="staff" onSubmit={save} className="grid sm:grid-cols-2 gap-4">
            <label className="sm:col-span-2"><span className="label">Full name</span><input autoFocus required className="field" value={form.name} onChange={e => set({ name: e.target.value })} /></label>
            <label><span className="label">Role</span><select className="field" value={form.role} onChange={e => set({ role: e.target.value as Role })}>{CAN_ADD.filter(r => mayManage(r as Role)).map(r => <option key={r} value={r}>{ROLES[r]}</option>)}</select></label>
            <label><span className="label">Department</span><input className="field" value={form.department} onChange={e => set({ department: e.target.value })} /></label>
            <label><span className="label">Email, used to sign in</span><input required type="email" autoComplete="off" className="field" value={form.email} onChange={e => set({ email: e.target.value })} /></label>
            <label><span className="label">Phone</span><input type="tel" className="field" value={form.phone} onChange={e => set({ phone: e.target.value })} /></label>
            <p className="sm:col-span-2 text-sm">You get a temporary password to give them. They choose their own when they first sign in.</p>
          </form>
        </Modal>
      )}
      {managing && (
        <Modal title={managing.name} onClose={() => setManaging(null)}>
          <p className="text-sm">{ROLES[managing.role]}, <span className="break-all">{managing.email}</span></p>
          {managing.closedAt ? (
            <div className="mt-4 space-y-3"><p>This account is closed. Opening it again gives a new temporary password.</p><button className="btn btn-primary" disabled={busy} aria-busy={busy} onClick={() => change('reopen')}>Open the account again</button></div>
          ) : asking ? (
            <div className="mt-4 space-y-3"><p><strong>Close this account?</strong> {managing.name} is signed out at once and can not sign in. Everything they wrote stays in the records.</p><div className="flex flex-wrap gap-2"><button className="btn btn-danger" disabled={busy} aria-busy={busy} onClick={() => change('close')}>Close the account</button><button className="btn btn-quiet" onClick={() => setAsking(false)}>Keep it open</button></div></div>
          ) : (
            <div className="mt-4 divide-y divide-border-gray border-y border-border-gray">
              <div className="py-4 flex flex-wrap items-center gap-3"><p className="flex-1 min-w-[12rem]"><strong className="block">Forgot the password</strong><span className="text-sm">Gives a temporary one. The present password stops working and they are signed out.</span></p><button className="btn btn-quiet" disabled={busy} aria-busy={busy} onClick={() => change('reset')}>New password</button></div>
              <div className="py-4 flex flex-wrap items-center gap-3"><p className="flex-1 min-w-[12rem]"><strong className="block">Left the hospital</strong><span className="text-sm">Closes the account. You can open it again later.</span></p><button className="btn btn-quiet" onClick={() => setAsking(true)}>Close account</button></div>
            </div>
          )}
        </Modal>
      )}
      {given && <TemporaryPassword {...given} onClose={() => setGiven(null)} />}
    </section>
  );
};
