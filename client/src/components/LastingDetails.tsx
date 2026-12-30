import React from 'react';
import { BadgeCheck } from 'lucide-react';
import { IPatientDetails, Patient } from '../types';
import { bloodGroupOf, known } from '../clinical/pathway';
import { niceDate } from '../clinical/hospitalDay';
import { SexPicker } from './SexPicker';

/** What the user typed. A field that was not touched stays undefined and is not sent, so it can never erase what is saved. */
export type DetailsDraft = Partial<Record<'gender' | 'bloodGroup' | 'heightCm' | 'allergies' | 'chronicConditions' | 'longTermMedicines', string>>;
const GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const LISTS = [
  { key: 'allergies', label: 'Allergies', example: 'Penicillin, peanuts' },
  { key: 'chronicConditions', label: 'Long-term conditions', example: 'Diabetes, asthma' },
  { key: 'longTermMedicines', label: 'Medicines taken every day', example: 'Metformin 500mg' }
] as const;

export const detailsToSend = (draft: DetailsDraft): IPatientDetails => ({
  ...(draft.gender ? { gender: draft.gender } : {}),
  ...(draft.bloodGroup ? { bloodGroup: draft.bloodGroup } : {}),
  ...(draft.heightCm ? { heightCm: Number(draft.heightCm) } : {}),
  ...Object.fromEntries(LISTS.filter(l => draft[l.key] !== undefined).map(l => [l.key, draft[l.key]!.split(',').map(x => x.trim()).filter(Boolean)]))
});

/** An adult keeps the height of the last visit. A child grows, so a child is measured every time. */
export const savedHeight = (patient?: Patient | null) => (patient && patient.age >= 18 && patient.heightCm ? String(patient.heightCm) : '');

export const LastingFields: React.FC<{ patient: Patient; draft: DetailsDraft; onChange: (changes: DetailsDraft) => void; mayChangeGroup?: boolean }> = ({ patient, draft, onChange, mayChangeGroup }) => {
  const group = bloodGroupOf(patient.bloodGroup);
  const confirmed = !!patient.bloodGroupConfirmedAt;
  const note = confirmed ? `Tested by our lab, ${niceDate(patient.bloodGroupConfirmedAt!)}` : group === 'Unknown' ? '' : 'From the record, not tested here';
  return (
    <div className="grid sm:grid-cols-2 gap-3">
      <SexPicker value={draft.gender || patient.gender} onChange={gender => onChange({ gender })} />
      {confirmed && !mayChangeGroup ? (
        <div><span className="label">Blood group</span><p className="field !bg-soft-gray flex items-center gap-2 font-bold"><BadgeCheck className="w-4 h-4 text-green-800" />{group}</p><p className="hint mt-1">{note}. Only a doctor or the lab can change it.</p></div>
      ) : (
        <label><span className="label">Blood group</span>
          <select className="field" value={draft.bloodGroup || (group === 'Unknown' ? '' : group)} onChange={e => onChange({ bloodGroup: e.target.value })}>{group === 'Unknown' && <option value="">Unknown</option>}{GROUPS.map(g => <option key={g}>{g}</option>)}</select>
          {confirmed && draft.bloodGroup && draft.bloodGroup !== group ? <span className="block text-xs text-rose-800 font-bold mt-1">Our lab tested {group}. Change it only if that test was wrong.</span> : note && <span className="block hint mt-1">{note}</span>}
        </label>
      )}
      {LISTS.map(l => (
        <label key={l.key}><span className="label">{l.label}</span>
          <input className="field" placeholder={`None recorded. Example: ${l.example}`} value={draft[l.key] ?? known(patient[l.key]).join(', ')} onChange={e => onChange({ [l.key]: e.target.value })} />
        </label>
      ))}
    </div>
  );
};
