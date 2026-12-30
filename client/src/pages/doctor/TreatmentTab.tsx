import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { COMMON_TREATMENTS } from '../../clinical/catalog';
import { StatusBadge } from '../../components/StatusBadge';
import { NoteDraft } from './Chart';
import { TextArea } from './NoteTab';
import { clock } from '../../clinical/hospitalDay';

const inDays = (days: number) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const TreatmentTab: React.FC<{ draft: NoteDraft; edit: (changes: Partial<NoteDraft>) => void; readOnly: boolean }> = ({ draft, edit, readOnly }) => {
  const [name, setName] = useState('');
  const [details, setDetails] = useState('');

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    edit({ treatments: [...draft.treatments, { treatmentId: `T${Date.now()}`, name: name.trim(), details: details.trim(), status: 'PENDING' }] });
    setName('');
    setDetails('');
  };

  return (
    <div className="space-y-4">
      <section className="card p-4 md:p-5 space-y-3">
        <div>
          <h3 className="font-bold">Treatment to give here</h3>
          <p className="hint">Nurses see this list straight away and mark each one when it is given.</p>
        </div>
        {draft.treatments.length > 0 && (
          <ul className="divide-y divide-border-gray border border-border-gray rounded-xl">
            {draft.treatments.map(t => (
              <li key={t.treatmentId} className="flex items-center gap-3 px-3 py-2.5 text-sm">
                <span className="flex-1 min-w-0"><strong>{t.name}</strong>{t.details && <span className="text-muted-navy">: {t.details}</span>}
                  {t.status === 'DONE' && <span className="block hint">Given by {t.doneBy}{t.doneAt ? ` at ${clock(t.doneAt)}` : ''}</span>}</span>
                <StatusBadge status={t.status === 'DONE' ? 'COMPLETED' : 'PENDING'} />
                {!readOnly && t.status !== 'DONE' && <button aria-label={`Remove ${t.name}`} className="p-2 rounded-lg text-rose-800 hover:bg-rose-50" onClick={() => edit({ treatments: draft.treatments.filter(x => x.treatmentId !== t.treatmentId) })}><Trash2 className="w-4 h-4" /></button>}
              </li>
            ))}
          </ul>
        )}
        {!readOnly && (
          <form onSubmit={add} className="grid md:grid-cols-[1fr_1.4fr_auto] gap-3 items-end">
            <label><span className="label">Treatment</span><input className="field" list="treatments" value={name} placeholder="IV fluid" onChange={e => setName(e.target.value)} /></label>
            <datalist id="treatments">{COMMON_TREATMENTS.map(t => <option key={t} value={t} />)}</datalist>
            <label><span className="label">Dose, rate or details</span><input className="field" value={details} placeholder="Normal saline 1 L over 4 hours" onChange={e => setDetails(e.target.value)} /></label>
            <button className="btn btn-quiet" disabled={!name.trim()}><Plus className="w-4 h-4" />Add treatment</button>
          </form>
        )}
      </section>

      <section className="card p-4 md:p-5 space-y-4">
        <h3 className="font-bold">Care at home and next steps</h3>
        <div className="grid md:grid-cols-2 gap-4">
          <TextArea label="Advice for the patient" hint="Diet, rest, wound care, activity" rows={4} value={draft.advice} readOnly={readOnly} onChange={v => edit({ advice: v })} />
          <TextArea label="Come back at once if" hint="Warning signs the patient should watch for" rows={4} value={draft.returnPrecautions} readOnly={readOnly} onChange={v => edit({ returnPrecautions: v })} />
        </div>
        <div className="grid md:grid-cols-2 gap-4">
          <TextArea label="Referral" hint="Where to, and why" rows={2} value={draft.referral} readOnly={readOnly} onChange={v => edit({ referral: v })} />
          <div>
            <label className="label" htmlFor="follow-up">Follow-up date</label>
            <input id="follow-up" type="date" className="field" min={inDays(1)} disabled={readOnly} value={draft.followUpDate} onChange={e => edit({ followUpDate: e.target.value })} />
            {!readOnly && <div className="flex flex-wrap gap-1.5 mt-2">
              {[['3 days', 3], ['1 week', 7], ['2 weeks', 14], ['1 month', 30]].map(([label, days]) => <button key={label} className="btn btn-sm btn-quiet" onClick={() => edit({ followUpDate: inDays(days as number) })}>{label}</button>)}
              {draft.followUpDate && <button className="btn btn-sm btn-quiet" onClick={() => edit({ followUpDate: '' })}>Clear</button>}
            </div>}
            <p className="hint mt-1.5">The appointment is booked when you sign the visit.</p>
          </div>
        </div>
      </section>
    </div>
  );
};
