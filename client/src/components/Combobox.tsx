import React, { useEffect, useId, useState } from 'react';
import { Search } from 'lucide-react';

export interface Option { key: string; label: string; detail?: string }
interface Props {
  label: string;
  placeholder: string;
  value: string;
  options: Option[];
  onChange: (value: string) => void;
  onSelect: (key: string) => void;
}

/** Search box with a keyboard-friendly result list: arrows to move, Enter to choose, Escape to close. */
export const Combobox: React.FC<Props> = ({ label, placeholder, value, options, onChange, onSelect }) => {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  useEffect(() => setActive(0), [value]);
  const show = open && options.length > 0;

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!show) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(a => (a + 1) % options.length); }
    if (e.key === 'ArrowUp') { e.preventDefault(); setActive(a => (a - 1 + options.length) % options.length); }
    if (e.key === 'Enter') { e.preventDefault(); onSelect(options[Math.min(active, options.length - 1)].key); }
    if (e.key === 'Escape') setOpen(false);
  };

  return (
    <div className="relative">
      <Search className="w-4 h-4 absolute left-3 top-3 text-muted-navy pointer-events-none" />
      <input className="field pl-9" role="combobox" aria-label={label} aria-expanded={show} aria-controls={id} aria-autocomplete="list" autoComplete="off"
        aria-activedescendant={show ? `${id}-${active}` : undefined} placeholder={placeholder} value={value}
        onFocus={() => setOpen(true)} onBlur={() => setOpen(false)} onKeyDown={onKeyDown}
        onChange={e => { onChange(e.target.value); setOpen(true); }} />
      {show && (
        <ul id={id} role="listbox" className="absolute z-20 mt-1 w-full max-h-80 overflow-y-auto bg-white border border-border-gray rounded-xl shadow-modal py-1">
          {options.map((o, i) => (
            <li key={o.key} id={`${id}-${i}`} role="option" aria-selected={i === active} onMouseEnter={() => setActive(i)}
              onMouseDown={e => { e.preventDefault(); onSelect(o.key); }}
              className={`flex justify-between gap-3 px-3 py-2 text-sm cursor-pointer ${i === active ? 'bg-brand-50' : ''}`}>
              <span className="font-semibold">{o.label}</span>
              {o.detail && <span className="hint shrink-0">{o.detail}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
