import React, { useEffect, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { confirmReturningApi, returningCodeApi } from '../../services/api';
import { IFoundFile } from '../../types';
import { PatientNumberInput } from '../../components/PatientNumberInput';
import { errorText } from '../../utils/notify';

export interface ConfirmedFile extends IFoundFile { ticket: string }
export const longDate = (date: string) => new Date(`${date}T12:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

interface Props {
  who: string; onWho: (who: string) => void;
  file: ConfirmedFile | null; onFile: (file: ConfirmedFile | null) => void;
  onWithoutCode: () => void;
  /** The day of the visit, because the card must still be valid then. */
  date: string; fee: number;
}

/** Someone who was here before proves it with a code to the phone in their file. The page never says whether there is a file. */
export const ReturningPatient: React.FC<Props> = ({ who, onWho, file, onFile, onWithoutCode, date, fee }) => {
  const [by, setBy] = useState<'number' | 'other'>('number');
  const [ticket, setTicket] = useState('');
  const [practice, setPractice] = useState('');
  const [code, setCode] = useState('');
  const [files, setFiles] = useState<ConfirmedFile[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [wait, setWait] = useState(0);
  useEffect(() => { if (!wait) return; const t = window.setTimeout(() => setWait(wait - 1), 1000); return () => clearTimeout(t); }, [wait]);
  const run = async (work: () => Promise<void>, fallback: string) => {
    setBusy(true);
    setError('');
    try { await work(); } catch (err) { setError(errorText(err, fallback)); } finally { setBusy(false); }
  };
  const send = () => run(async () => {
    const { data } = await returningCodeApi(who.trim());
    setTicket(data.ticket); setPractice(data.practiceCode || ''); setCode(''); setWait(30);
  }, 'The code could not be sent. Try again, or go on without a code.');
  const confirm = () => run(async () => {
    const { data } = await confirmReturningApi(ticket, code);
    const found = data.patients.map(p => ({ ...p, ticket }));
    setFiles(found);
    onFile(found.length === 1 ? found[0] : null);
  }, 'The code could not be checked. Try again.');
  // These fields sit inside the booking form, so Enter must not send the form.
  const onEnter = (act: () => void, ready: boolean) => (e: React.KeyboardEvent) => { if (e.key === 'Enter') { e.preventDefault(); if (ready && !busy) act(); } };

  if (file || files.length) {
    const valid = file?.cardUntil && date <= file.cardUntil;
    return (
      <div className="space-y-3">
        {files.length > 1 && <fieldset><legend className="label">Who is the appointment for?</legend><div className="grid sm:grid-cols-2 gap-2">
          {files.map(f => <label key={f.patientId} className={`flex items-center gap-3 rounded-xl border p-3 text-sm cursor-pointer ${file?.patientId === f.patientId ? 'border-brand-600 bg-brand-50' : 'border-border-gray'}`}>
            <input type="radio" name="file" required className="w-4 h-4 accent-brand-600" checked={file?.patientId === f.patientId} onChange={() => onFile(f)} /><span><strong className="block">{f.fullName}</strong><span className="hint">{f.patientId}</span></span></label>)}</div></fieldset>}
        {file && <div role="status" className={`rounded-xl border p-4 text-sm flex gap-3 ${valid ? 'border-green-200 bg-green-50 text-green-900' : 'border-border-gray bg-soft-gray'}`}><CheckCircle2 className="w-5 h-5 shrink-0" /><span>
          <strong className="block">{file.fullName}, {file.patientId}</strong>
          {valid ? <>Your card is valid until {longDate(file.cardUntil!)}, so this visit has no card fee.<span lang="am" className="block mt-1">ካርድዎ አሁንም ይሠራል፤ የካርድ ክፍያ የለም።</span></>
            : <>{file.cardUntil ? `Your card is valid until ${longDate(file.cardUntil)}, which is before this visit.` : 'There is no valid card in your file.'} The card fee is {fee} ETB.<span lang="am" className="block mt-1">የካርድ ክፍያ {fee} ብር ነው።</span></>}</span></div>}
        <button type="button" className="text-sm font-bold text-brand-700 underline py-1" onClick={() => { setFiles([]); setTicket(''); onFile(null); }}>This is not me</button>
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <fieldset><legend className="label">Find my file with</legend><div className="flex flex-wrap gap-2">
        {([['number', 'Patient number', 'የታካሚ ቁጥር'], ['other', 'Phone or full name', 'ስልክ ወይም ሙሉ ስም']] as const).map(([id, label, am]) =>
          <label key={id} className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm cursor-pointer ${by === id ? 'border-brand-600 bg-brand-50' : 'border-border-gray'}`}>
            <input type="radio" name="find-by" className="w-4 h-4 accent-brand-600" checked={by === id} onChange={() => { setBy(id); onWho(''); setTicket(''); setError(''); }} /><span><strong>{label}</strong><span lang="am" className="block text-xs text-muted-navy">{am}</span></span></label>)}</div></fieldset>
      <div className="flex flex-wrap items-end gap-3">
        {by === 'number'
          ? <div className="flex-1 basis-64 min-w-0"><p className="label">Type only the last digits <span lang="am" className="font-normal">የመጨረሻዎቹን ቁጥሮች ብቻ ያስገቡ</span></p><PatientNumberInput big onChange={n => { onWho(n); setTicket(''); }} onKeyDown={onEnter(send, !!who && !wait)} /></div>
          : <label className="flex-1 basis-64"><span className="label">Phone or full name</span><input autoComplete="off" className="field !py-2.5" placeholder="09… or your name" value={who} onChange={e => { onWho(e.target.value); setTicket(''); }} onKeyDown={onEnter(send, who.trim().length > 2 && !wait)} /></label>}
        <button type="button" className={`btn ${ticket ? 'btn-quiet' : 'btn-primary'}`} disabled={busy || who.trim().length < 3 || wait > 0} onClick={send}>{ticket ? (wait ? `Send again in ${wait} s` : 'Send again') : 'Send me a code'}</button>
      </div>
      {!ticket && <p className="hint">{by === 'number' && 'Your patient number is in our SMS and on your slip. '}We send a code by SMS to the phone in your file, so nobody else can use it.<span lang="am" className="block">በፋይልዎ ላይ ባለው ስልክ ቁጥር ኮድ እንልካለን።</span></p>}
      {ticket && <div className="rounded-xl bg-soft-gray p-4 space-y-3">
        <p role="status" className="text-sm">If we found your file, a 6-digit code is on its way to the phone in it. It works for 10 minutes.</p>
        {practice && <p className="text-sm font-semibold text-amber-900 bg-amber-50 rounded-xl py-2 px-3">Practice system, no SMS was sent. The code is {practice}.</p>}
        <div className="flex flex-wrap items-end gap-3">
          <label><span className="label">Code from the SMS</span><input inputMode="numeric" autoComplete="one-time-code" maxLength={7} autoFocus className="field !py-2.5 !w-40 tabular tracking-widest" value={code} onChange={e => setCode(e.target.value)} onKeyDown={onEnter(confirm, code.length > 5)} /></label>
          <button type="button" className="btn btn-primary" disabled={busy || code.replace(/\D/g, '').length !== 6} onClick={confirm}>Confirm</button>
        </div>
        <p className="hint">No code after a minute? Try your phone or patient number instead of your name.</p>
      </div>}
      {error && <p role="alert" className="rounded-xl border border-rose-300 bg-rose-50 text-rose-900 text-sm p-3">{error}</p>}
      <button type="button" className="text-sm font-bold text-brand-700 underline py-1" onClick={onWithoutCode}>Go on without a code</button>
    </div>
  );
};
