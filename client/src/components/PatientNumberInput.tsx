import React, { useState } from 'react';
import { hospitalDate } from '../clinical/hospitalDay';

const FIRST_YEAR = 2026;

/**
 * "MC-2026-" is already there, so only the last digits are typed. A whole number can be pasted.
 * Gives "MC-246" while the year is untouched, because older files are found by their last digits too, and "MC-2026-246" once a year was chosen.
 */
export const PatientNumberInput: React.FC<{ onChange: (number: string) => void; onKeyDown?: (e: React.KeyboardEvent) => void; big?: boolean }> = ({ onChange, onKeyDown, big }) => {
  const now = Number(hospitalDate().slice(0, 4));
  const [year, setYear] = useState('');
  const [digits, setDigits] = useState('');
  const years = Array.from({ length: Math.max(1, now - FIRST_YEAR + 1) }, (_, i) => String(now - i));
  const change = (nextYear: string, nextDigits: string) => {
    setYear(nextYear);
    setDigits(nextDigits);
    onChange(nextDigits ? `MC-${nextYear ? `${nextYear}-` : ''}${nextDigits}` : '');
  };
  const type = (typed: string) => {
    const whole = typed.match(/(20\d\d)[\s-]*(\d{6})\s*$/) || typed.match(/^\s*(?:MC)?[\s-]*(20\d\d)[\s-]+(\d{1,6})\s*$/i);
    if (whole) change(years.includes(whole[1]) ? whole[1] : year, whole[2]);
    else change(year, typed.replace(/\D/g, '').slice(0, 6));
  };
  return (
    <div role="group" aria-label="Patient number" className={`field !p-0 flex items-stretch overflow-hidden focus-within:border-brand-600 focus-within:ring-2 focus-within:ring-brand-600/25 ${big ? 'text-base' : ''}`}>
      <span className="flex items-center bg-soft-gray border-r border-border-gray pl-3 pr-2 font-semibold tabular text-muted-navy whitespace-nowrap">
        MC-{years.length > 1
          ? <select aria-label="Year of the patient number" className="bg-transparent font-semibold py-1 cursor-pointer" value={year || years[0]} onChange={e => change(e.target.value, digits)}>{years.map(y => <option key={y}>{y}</option>)}</select>
          : years[0]}-
      </span>
      <input inputMode="numeric" autoComplete="off" aria-label="Last digits of the patient number" placeholder="246" className={`min-w-0 w-0 flex-1 bg-transparent px-3 tabular outline-none ${big ? 'py-2.5' : 'py-2'}`} value={digits} onChange={e => type(e.target.value)} onKeyDown={onKeyDown} />
    </div>
  );
};
