import React, { useState } from 'react';
import { Search } from 'lucide-react';
import { useRows } from '../utils/motion';
import { Loading } from './Loading';
import { StatusBadge } from './StatusBadge';

export interface QueueRow { id: string; name: string; detail: string; badge: string; urgent?: string; meta?: string }
interface Props {
  tabs: Array<{ id: string; label: string; rows: QueueRow[] }>;
  tab: string;
  onTab: (id: string) => void;
  selectedId?: string;
  onSelect: (id: string) => void;
  loading: boolean;
  empty: string;
}

/** The list on the left of the lab, radiology and pharmacy pages. */
export const OrderQueue: React.FC<Props> = ({ tabs, tab, onTab, selectedId, onSelect, loading, empty }) => {
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const rows = (tabs.find(t => t.id === tab)?.rows || []).filter(r => !q || `${r.name} ${r.id} ${r.detail}`.toLowerCase().includes(q));
  const list = useRows<HTMLUListElement>(`${tab}|${q}|${loading}`);
  return (
    <section className="card overflow-hidden">
      <div className="p-3 border-b border-border-gray space-y-3">
        <div className="flex gap-2">
          {tabs.map(t => <button key={t.id} aria-pressed={t.id === tab} onClick={() => onTab(t.id)} className={`btn btn-sm flex-1 ${t.id === tab ? 'btn-primary' : 'btn-quiet'}`}>{t.label} {t.rows.length}</button>)}
        </div>
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-navy" />
          <input className="field pl-9" aria-label="Search this list" placeholder="Search" value={query} onChange={e => setQuery(e.target.value)} />
        </div>
      </div>
      <ul ref={list} className="relative divide-y divide-border-gray max-h-[60vh] lg:max-h-[calc(100vh-15rem)] overflow-y-auto">
        {rows.map(r => (
          <li key={r.id}>
            <button onClick={() => onSelect(r.id)} aria-current={r.id === selectedId} className={`w-full text-left px-4 py-3 focus-visible:!outline-offset-[-2px] ${r.id === selectedId ? 'bg-brand-50 shadow-[inset_4px_0_0_#11706C]' : 'hover:bg-soft-gray'}`}>
              <span className="flex items-start justify-between gap-2"><strong className="text-sm">{r.name}</strong><StatusBadge status={r.badge} /></span>
              <span className="block text-xs text-muted-navy mt-0.5">{r.detail}</span>
              <span className="flex justify-between gap-2 text-2xs text-muted-navy mt-1"><span>{r.id}{r.meta ? `, ${r.meta}` : ''}</span>{r.urgent && <strong className="text-rose-800">{r.urgent}</strong>}</span>
            </button>
          </li>
        ))}
        {!rows.length && loading && <li><Loading bare /></li>}
        {!rows.length && !loading && <li className="p-8 text-center text-sm text-muted-navy">{q ? 'Nothing matches your search.' : empty}</li>}
      </ul>
    </section>
  );
};

export const UnpaidNotice: React.FC<{ amount: number }> = ({ amount }) => (
  <p className="rounded-xl border border-amber-200 bg-amber-50 text-amber-900 text-sm p-3.5"><strong>Not paid yet ({amount} ETB).</strong> Ask the patient to pay at reception. This page unlocks by itself after payment.</p>
);
