import React, { useId, useState } from 'react';
import { Copy, Undo2, X } from 'lucide-react';
import { DIAGNOSES } from '../../clinical/catalog';
import { Combobox } from '../../components/Combobox';
import { Consultation, PatientChart } from '../../types';
import { niceDate } from '../../clinical/hospitalDay';
import { NoteDraft } from './Chart';

type Kept = 'historyOfPresentIllness' | 'physicalExam';
interface Earlier { text: string; date: string; doctor: string }
interface Props { draft: NoteDraft; edit: (changes: Partial<NoteDraft>) => void; readOnly: boolean; chart: PatientChart; visitId: string }

/** What was written the last time, from the newest earlier visit where this box was filled in. */
const lastWritten = (chart: PatientChart, visitId: string, field: Kept): Earlier | null => {
  const now = new Date(chart.visits.find(v => v.visitId === visitId)?.registrationDate || Date.now()).getTime();
  const [found] = chart.notes
    .map((note: Consultation) => ({ note, date: chart.visits.find(v => v.visitId === note.visitId)?.registrationDate || note.createdAt }))
    .filter(x => x.note.visitId !== visitId && x.note[field]?.trim() && new Date(x.date).getTime() < now)
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  return found ? { text: found.note[field].trim(), date: niceDate(found.date), doctor: found.note.doctorName } : null;
};

/** Shows the older text beside the box. It is copied only when the doctor asks, and keeps its date so it is never taken for today's findings. */
const LastTime: React.FC<{ what: string; earlier: Earlier | null; value: string; onChange: (v: string) => void }> = ({ what, earlier, value, onChange }) => {
  if (!earlier) return null;
  const copy = /^From \d[^\n]*$/.test(earlier.text) ? earlier.text : `From ${earlier.date}: ${earlier.text}`;
  const copied = value.includes(copy);
  return (
    <section className="mt-2 rounded-xl border border-border-gray bg-soft-gray p-3 text-sm" aria-label={`${what} from ${earlier.date}`}>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <p className="text-xs text-muted-navy"><strong>{earlier.date}</strong>, {earlier.doctor}</p>
        {copied
          ? <button type="button" className="btn btn-sm btn-quiet" onClick={() => onChange(value.replace(copy, '').trim())}><Undo2 className="w-4 h-4" />Take out again</button>
          : <button type="button" className="btn btn-sm btn-quiet" aria-label={`Copy ${what.toLowerCase()} from last visit`} onClick={() => onChange([value.trim(), copy].filter(Boolean).join('\n'))}><Copy className="w-4 h-4" />Copy from last visit</button>}
      </div>
      <p className="mt-1.5 max-h-32 overflow-y-auto whitespace-pre-line break-words" tabIndex={0}>{earlier.text}</p>
    </section>
  );
};

export const TextArea: React.FC<{ label: string; hint?: string; value: string; rows?: number; readOnly?: boolean; onChange: (v: string) => void }> = ({ label, hint, value, rows = 3, readOnly, onChange }) => {
  const id = useId();
  return (
    <div>
      <label className="label" htmlFor={id}>{label}</label>
      <textarea id={id} className="field read-only:bg-soft-gray" rows={rows} value={value} readOnly={readOnly} placeholder={hint} onChange={e => onChange(e.target.value)} />
    </div>
  );
};

export const NoteTab: React.FC<Props> = ({ draft, edit, readOnly, chart, visitId }) => {
  const [search, setSearch] = useState('');
  const q = search.trim().toLowerCase();
  const matches = q ? DIAGNOSES.filter(d => `${d.name} ${d.code}`.toLowerCase().includes(q)).slice(0, 8) : [];
  const options = [
    ...matches.map(d => ({ key: d.code, label: d.name, detail: d.code })),
    ...(q && !matches.some(d => d.name.toLowerCase() === q) ? [{ key: 'custom', label: `Use “${search.trim()}”`, detail: 'No code' }] : [])
  ];

  const add = (key: string) => {
    const found = matches.find(d => d.code === key);
    const name = found?.name || search.trim();
    setSearch('');
    if (!draft.diagnoses.some(d => d.name === name)) {
      edit({ diagnoses: [...draft.diagnoses, { code: found?.code || '', name, type: draft.diagnoses.length ? 'secondary' : 'primary', certainty: 'confirmed' }] });
    }
  };
  const remove = (index: number) => {
    const rest = draft.diagnoses.filter((_, i) => i !== index);
    edit({ diagnoses: rest.map((d, i) => (rest.some(x => x.type === 'primary') ? d : { ...d, type: i === 0 ? 'primary' : 'secondary' })) });
  };

  return (
    <div className="card p-4 md:p-5 space-y-5">
      <TextArea label="Chief complaint (required)" rows={1} value={draft.chiefComplaint} readOnly={readOnly} onChange={v => edit({ chiefComplaint: v })} />
      <div className="grid md:grid-cols-2 gap-4">
        <div>
          <TextArea label="History" hint="Onset, duration, what makes it better or worse, related symptoms" rows={6} value={draft.historyOfPresentIllness} readOnly={readOnly} onChange={v => edit({ historyOfPresentIllness: v })} />
          {!readOnly && <LastTime what="History" earlier={lastWritten(chart, visitId, 'historyOfPresentIllness')} value={draft.historyOfPresentIllness} onChange={v => edit({ historyOfPresentIllness: v })} />}
        </div>
        <div>
          <TextArea label="Examination" hint="General condition and findings by system" rows={6} value={draft.physicalExam} readOnly={readOnly} onChange={v => edit({ physicalExam: v })} />
          {!readOnly && <LastTime what="Examination" earlier={lastWritten(chart, visitId, 'physicalExam')} value={draft.physicalExam} onChange={v => edit({ physicalExam: v })} />}
        </div>
      </div>

      <div>
        <p className="label">Diagnosis (required)</p>
        {!readOnly && <Combobox label="Search diagnosis" placeholder="Search by name or ICD-10 code, or type your own" value={search} onChange={setSearch} options={options} onSelect={add} />}
        {draft.diagnoses.length > 0 && (
          <ul className="mt-2 divide-y divide-border-gray border border-border-gray rounded-xl">
            {draft.diagnoses.map((d, i) => (
              <li key={d.name} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2 text-sm">
                <span className="flex-1 min-w-[10rem] font-semibold">{d.name} {d.code && <span className="font-normal text-muted-navy">{d.code}</span>}</span>
                <label className="flex items-center gap-1.5 text-xs">
                  <input type="radio" name="primary-diagnosis" className="accent-brand-600 w-4 h-4" disabled={readOnly} checked={d.type === 'primary'}
                    onChange={() => edit({ diagnoses: draft.diagnoses.map((x, j) => ({ ...x, type: j === i ? 'primary' : 'secondary' })) })} />
                  Main
                </label>
                <select aria-label={`Certainty of ${d.name}`} className="field !w-auto !py-1 text-xs" disabled={readOnly} value={d.certainty}
                  onChange={e => edit({ diagnoses: draft.diagnoses.map((x, j) => (j === i ? { ...x, certainty: e.target.value as 'confirmed' } : x)) })}>
                  <option value="confirmed">Confirmed</option>
                  <option value="suspected">Suspected</option>
                </select>
                {!readOnly && <button aria-label={`Remove ${d.name}`} onClick={() => remove(i)} className="p-1.5 rounded-lg hover:bg-rose-50 text-rose-800"><X className="w-4 h-4" /></button>}
              </li>
            ))}
          </ul>
        )}
      </div>

      <TextArea label="Assessment" hint="Your reasoning, and other causes you are considering" value={draft.assessment} readOnly={readOnly} onChange={v => edit({ assessment: v })} />
    </div>
  );
};
