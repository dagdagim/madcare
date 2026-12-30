import React, { useState } from 'react';
import { Check, Plus } from 'lucide-react';
import { Medicine } from '../types';
import { etb } from './MedicinePrice';

export const isOut = (m: Medicine) => m.stockQuantity <= 0;
export const isLow = (m: Medicine) => m.stockQuantity <= m.minStockLevel;

/** The same words on the pharmacy's Stock page and in the doctor's list. */
export const StockLevel: React.FC<{ medicine: Medicine }> = ({ medicine: m }) => (
  isOut(m) ? <span className="rounded-full bg-rose-100 text-rose-900 text-xs font-bold px-2 py-0.5 whitespace-nowrap">Out of stock</span>
    : <span className={`text-sm tabular whitespace-nowrap ${isLow(m) ? 'font-bold text-amber-900' : ''}`}>{m.stockQuantity} in stock{isLow(m) ? ', low' : ''}</span>
);

/** What our own pharmacy has, for the doctor to choose from. Medicines that are out come last. */
export const StockList: React.FC<{ medicines: Medicine[]; chosen: string[]; onAdd: (name: string) => void }> = ({ medicines, chosen, onAdd }) => {
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState('');
  const [onlyIn, setOnlyIn] = useState(false);
  const q = query.trim().toLowerCase();
  const rows = medicines
    .filter(m => (!q || `${m.name} ${m.strength} ${m.dosageForm} ${m.category}`.toLowerCase().includes(q)) && (!group || m.category === group) && (!onlyIn || !isOut(m)))
    .sort((a, b) => Number(isOut(a)) - Number(isOut(b)) || a.name.localeCompare(b.name));
  if (!medicines.length) return <p className="rounded-xl border border-amber-200 bg-amber-50 text-amber-900 text-sm p-3">The pharmacy has not put any medicine in its stock list yet, so everything you prescribe is bought outside.</p>;
  return (
    <div className="rounded-xl border border-border-gray overflow-hidden">
      <div className="p-2.5 flex flex-wrap items-center gap-2 bg-soft-gray border-b border-border-gray">
        <input className="field flex-1 basis-40" aria-label="Filter the pharmacy list" placeholder="Name, strength or form" value={query} onChange={e => setQuery(e.target.value)} />
        <select className="field !w-auto" aria-label="Medicine group" value={group} onChange={e => setGroup(e.target.value)}><option value="">All groups</option>{[...new Set(medicines.map(m => m.category))].filter(Boolean).sort().map(c => <option key={c}>{c}</option>)}</select>
        <label className="flex items-center gap-2 text-sm px-1"><input type="checkbox" className="w-4 h-4 accent-brand-600" checked={onlyIn} onChange={e => setOnlyIn(e.target.checked)} />Only in stock</label>
      </div>
      <ul className="divide-y divide-border-gray max-h-72 overflow-y-auto" aria-label="Medicines in our pharmacy">
        {rows.map(m => {
          const added = chosen.includes(m.name);
          return (
            <li key={m._id} className="flex items-center gap-3 px-3 py-2">
              <span className="flex-1 min-w-0 sm:flex sm:items-center sm:gap-3">
                <span className="block flex-1 min-w-0 text-sm"><strong className={isOut(m) ? 'text-muted-navy' : ''}>{m.name}</strong><span className="block hint">{[m.dosageForm, m.strength].filter(Boolean).join(', ')}</span></span>
                <span className="flex flex-wrap items-center gap-x-3 sm:w-56 sm:justify-end"><StockLevel medicine={m} /><span className="text-sm font-bold tabular sm:w-24 sm:text-right">{m.sellingPrice > 0 ? etb(m.sellingPrice) : 'No price yet'}</span></span>
              </span>
              <button type="button" className="btn btn-sm btn-quiet shrink-0 !px-3" disabled={added} aria-label={added ? `${m.name} is added` : `Add ${m.name}${isOut(m) ? ', to buy outside' : ''}`} onClick={() => onAdd(m.name)}>{added ? <><Check className="w-4 h-4" />Added</> : <><Plus className="w-4 h-4" />{isOut(m) ? 'Buy outside' : 'Add'}</>}</button>
            </li>
          );
        })}
        {!rows.length && <li className="p-4 text-sm text-center text-muted-navy">Our pharmacy has nothing like that. Search above to prescribe it from outside.</li>}
      </ul>
    </div>
  );
};
