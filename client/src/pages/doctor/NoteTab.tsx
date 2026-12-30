import React, { useId, useState } from 'react';
import { X } from 'lucide-react';
import { DIAGNOSES } from '../../clinical/catalog';
import { Combobox } from '../../components/Combobox';
import { NoteDraft } from './Chart';

interface Props { draft: NoteDraft; edit: (changes: Partial<NoteDraft>) => void; readOnly: boolean }

export const TextArea: React.FC<{ label: string; hint?: string; value: string; rows?: number; readOnly?: boolean; onChange: (v: string) => void }> = ({ label, hint, value, rows = 3, readOnly, onChange }) => {
  const id = useId();
  return (
    <div>
      <label className="label" htmlFor={id}>{label}</label>
      <textarea id={id} className="field read-only:bg-soft-gray" rows={rows} value={value} readOnly={readOnly} placeholder={hint} onChange={e => onChange(e.target.value)} />
    </div>
  );
};

export const NoteTab: React.FC<Props> = ({ draft, edit, readOnly }) => {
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
        <TextArea label="History" hint="Onset, duration, what makes it better or worse, related symptoms" rows={6} value={draft.historyOfPresentIllness} readOnly={readOnly} onChange={v => edit({ historyOfPresentIllness: v })} />
        <TextArea label="Examination" hint="General condition and findings by system" rows={6} value={draft.physicalExam} readOnly={readOnly} onChange={v => edit({ physicalExam: v })} />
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
