import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { errorText, notify } from '../utils/notify';
import { Modal } from './Modal';

/** Asks for the present password and a new one. The server decides whether the new one is good enough. */
const PasswordForm: React.FC<{ id: string; first?: boolean; onBusy: (busy: boolean) => void; onDone?: () => void }> = ({ id, first, onBusy, onDone }) => {
  const { user, changePassword } = useAuth();
  const [now, setNow] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const type = show ? 'text' : 'password';

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (next !== again) return setError('The two new passwords are not the same.');
    setError('');
    onBusy(true);
    try {
      await changePassword(now, next);
      notify.success('Your new password is saved. Other computers are signed out.');
      onDone?.();
    } catch (err) {
      setError(errorText(err, 'The password was not changed. Try again.'));
      onBusy(false);
    }
  };

  return (
    <form id={id} onSubmit={save} className="space-y-4">
      {error && <p role="alert" className="rounded-xl border border-rose-300 bg-rose-50 text-rose-900 text-sm p-3">{error}</p>}
      {/* A password manager needs the name to know which account this is. */}
      <input type="text" autoComplete="username" value={user?.email || ''} readOnly hidden />
      <label className="block"><span className="label">{first ? 'Temporary password' : 'Present password'}</span><input autoFocus required type={type} autoComplete="current-password" className="field" value={now} onChange={e => setNow(e.target.value)} /></label>
      <div>
        <label className="label" htmlFor={`${id}-new`}>New password</label>
        <input id={`${id}-new`} required minLength={8} type={type} autoComplete="new-password" aria-describedby={`${id}-hint`} className="field" value={next} onChange={e => setNext(e.target.value)} />
        <p id={`${id}-hint`} className="hint mt-1">At least 8 characters. Three or four words that only you would put together are easy to remember.</p>
      </div>
      <label className="block"><span className="label">New password again</span><input required type={type} autoComplete="new-password" className="field" value={again} onChange={e => setAgain(e.target.value)} /></label>
      <label className="flex items-center gap-2 text-sm w-fit py-1"><input type="checkbox" className="w-5 h-5 accent-brand-600" checked={show} onChange={e => setShow(e.target.checked)} />Show the passwords</label>
    </form>
  );
};

export const PasswordDialog: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const [busy, setBusy] = useState(false);
  return (
    <Modal title="Change password" onClose={onClose} footer={<><button className="btn btn-quiet" onClick={onClose}>Cancel</button><button className="btn btn-primary" form="password" disabled={busy} aria-busy={busy}>{busy ? 'Saving…' : 'Save new password'}</button></>}>
      <PasswordForm id="password" onBusy={setBusy} onDone={onClose} />
    </Modal>
  );
};

/** The only page that opens while the administrator still knows the password. */
export const PasswordPage: React.FC = () => {
  const { user, logout } = useAuth();
  const [busy, setBusy] = useState(false);
  return (
    <main className="min-h-screen flex items-center justify-center p-4">
      <section className="card w-full max-w-md p-6 md:p-8">
        <h1 className="text-2xl font-bold">Choose your own password</h1>
        <p className="text-sm text-muted-navy mt-1 mb-5">Welcome, {user?.name}. The administrator gave you a temporary password. After this, only you know it.</p>
        <PasswordForm id="first-password" first onBusy={setBusy} />
        <button className="btn btn-primary w-full !py-3 mt-5" form="first-password" disabled={busy} aria-busy={busy}>{busy ? 'Saving…' : 'Save and start'}</button>
        <button className="btn btn-quiet w-full mt-2" onClick={logout}>Sign out</button>
      </section>
    </main>
  );
};
