import React, { useId } from 'react';
import { Check } from 'lucide-react';

const CHOICES = ['Female', 'Male', 'Other'];

/** Buttons instead of a closed list, so the choice stays visible while the rest of the form is filled in. Nothing is chosen beforehand. */
export const SexPicker: React.FC<{ value: string; onChange: (sex: string) => void }> = ({ value, onChange }) => {
  const name = useId();
  return (
    <fieldset>
      <legend className="label">Sex</legend>
      <div className="grid grid-cols-3 gap-1.5">
        {CHOICES.map(c => (
          <label key={c} className={`relative flex items-center justify-center gap-1 min-h-[2.6rem] rounded-xl border text-sm cursor-pointer focus-within:ring-2 ring-brand-600 ${value === c ? 'border-brand-600 bg-brand-600 text-white font-bold' : 'border-border-gray bg-white hover:bg-soft-gray'}`}>
            <input type="radio" required name={name} value={c} checked={value === c} onChange={() => onChange(c)} className="absolute inset-0 opacity-0 cursor-pointer" />
            {value === c && <Check className="w-4 h-4" aria-hidden="true" />}{c}
          </label>
        ))}
      </div>
    </fieldset>
  );
};
