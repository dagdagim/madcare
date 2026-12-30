import React, { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getDefaultRouteForRole } from '../utils/roleRoutes';
import { STAGES } from '../clinical/pathway';
import { errorText } from '../utils/notify';

export const LoginPage: React.FC = () => {
  const { user, login, loading: opening } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (user && !opening) return <Navigate to={getDefaultRouteForRole(user.role)} replace />;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await login(email.trim(), password);
    } catch (err) {
      setError(errorText(err, 'The email or password is not right.'));
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <section className="hidden lg:flex flex-col justify-between bg-deep-navy text-white p-12">
        <p className="text-xl font-bold">MediCare</p>
        <div>
          <h1 className="text-4xl font-bold leading-tight max-w-lg">One patient, one record, from the front desk to the pharmacy.</h1>
          <img src="/hospital.webp" alt="" className="w-full max-w-xl mx-auto my-6 aspect-[16/11] object-contain" />
          <ol className="relative grid grid-cols-7 text-xs text-center" aria-label="The route of a visit">
            <li aria-hidden="true" className="absolute left-[7%] right-[7%] top-[5px] h-0.5 bg-white/30"><span className="route-line block h-full bg-[#F0B429]" /></li>
            {STAGES.map((s, i) => <li key={s.id} className="relative"><span style={{ animationDelay: `${200 + i * 170}ms` }} className="route-stop block mx-auto mb-2 w-3 h-3 rounded-full bg-[#F0B429]" />{s.label}</li>)}
          </ol>
        </div>
        <p className="text-sm text-white/75">Built by Tobya and <a className="underline" href="https://dagimbekelebunera.vercel.app/" target="_blank" rel="noopener noreferrer">Dagim Bekele</a></p>
      </section>
      <section className="flex items-center justify-center p-6 bg-white">
        <form onSubmit={submit} className="w-full max-w-sm space-y-5">
          <div><p className="lg:hidden font-bold text-brand-700 mb-6">MediCare</p><h2 className="text-2xl font-bold">Sign in</h2><p className="text-sm text-muted-navy mt-1">Use your hospital account.</p></div>
          {error && <p role="alert" className="rounded-xl border border-rose-300 bg-rose-50 text-rose-900 text-sm p-3">{error}</p>}
          <label className="block"><span className="label">Email</span><input type="email" required autoComplete="username" className="field !py-3" value={email} onChange={e => setEmail(e.target.value)} /></label>
          <div><label className="label" htmlFor="password">Password</label><div className="relative"><input id="password" type={show ? 'text' : 'password'} required autoComplete="current-password" className="field !py-3 pr-16" value={password} onChange={e => setPassword(e.target.value)} /><button type="button" className="absolute right-2 top-1/2 -translate-y-1/2 px-2 py-1.5 text-xs font-semibold text-brand-700" onClick={() => setShow(!show)}>{show ? 'Hide' : 'Show'}</button></div></div>
          <button className="btn btn-primary w-full !py-3" disabled={busy} aria-busy={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
          <p className="text-sm text-muted-navy">Forgot your password? The hospital administrator can give you a new one. <Link className="text-brand-700 font-semibold underline" to="/portfolio">Go to the hospital website</Link></p>
        </form>
      </section>
    </div>
  );
};

export default LoginPage;
