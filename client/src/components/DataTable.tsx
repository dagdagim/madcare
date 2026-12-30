import React from 'react';
import { Count } from './Count';

export interface Column { label: string; right?: boolean }
interface Row { key: string; cells: React.ReactNode[]; onClick?: () => void }

/** One table style for every office page. Numbers go right, so they line up. On a phone each row becomes a block with named lines. */
export const DataTable: React.FC<{ columns: Column[]; rows: Row[]; empty: string }> = ({ columns, rows, empty }) => {
  if (!rows.length) return <p className="px-4 py-10 text-center text-sm text-muted-navy">{empty}</p>;
  return (
    <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Table">
      <table role="table" className="stack-table w-full text-sm text-left">
        <thead role="rowgroup"><tr role="row" className="border-b border-border-gray text-xs text-muted-navy">{columns.map(c => <th key={c.label} role="columnheader" scope="col" className={`px-4 py-2.5 font-semibold whitespace-nowrap ${c.right ? 'text-right' : ''}`}>{c.label}</th>)}</tr></thead>
        <tbody role="rowgroup" className="divide-y divide-border-gray">{rows.map(r => <tr key={r.key} role="row" className="hover:bg-soft-gray">{r.cells.map((cell, i) => <td key={i} role="cell" data-label={columns[i].label} className={`px-4 py-3 align-top ${columns[i].right ? 'text-right whitespace-nowrap' : ''} ${i ? '' : 'font-semibold'}`}><div>{cell}</div></td>)}</tr>)}</tbody>
      </table>
    </div>
  );
};

/** A row of figures in one card, with dividers instead of separate boxes. */
export const Figures: React.FC<{ label: string; items: Array<{ name: string; value: React.ReactNode; unit?: string; note?: React.ReactNode; warn?: boolean }> }> = ({ label, items }) => (
  <section className="card overflow-hidden" aria-label={label}>
    <dl className="grid grid-cols-2 xl:grid-cols-4 -mr-px -mb-px">{items.map(i => (
      <div key={i.name} className="p-4 md:p-5 border-r border-b border-border-gray">
        <dt className="text-sm">{i.name}</dt>
        <dd className={`text-2xl md:text-3xl font-bold tabular mt-1 ${i.warn ? 'text-rose-800' : ''}`}>{typeof i.value === 'number' ? <Count value={i.value} /> : typeof i.value === 'string' && /^[\d,]+$/.test(i.value) ? <Count value={Number(i.value.replace(/,/g, ''))} /> : i.value}{i.unit && <span className="text-sm font-normal"> {i.unit}</span>}</dd>
        {i.note && <dd className="hint mt-1">{i.note}</dd>}
      </div>))}</dl>
  </section>
);

/** Labelled horizontal bars, for comparing amounts. */
export const Bars: React.FC<{ title: string; note?: string; rows: Array<{ name: string; value: number; shown?: string }>; empty: string }> = ({ title, note, rows, empty }) => {
  const most = Math.max(1, ...rows.map(r => r.value));
  return (
    <section className="card p-4 md:p-5">
      <h2 className="font-bold">{title}</h2>{note && <p className="hint">{note}</p>}
      {rows.length ? <dl className="mt-3 space-y-2 text-sm">{rows.map((r, n) => (
        <div key={r.name} className="group grid-cols-[minmax(0,10rem)_minmax(0,1fr)_auto] items-center gap-3"><dt className="leading-tight">{r.name}</dt><dd className="h-3 bg-soft-gray rounded-sm overflow-hidden" aria-hidden="true"><span className="bar-in block h-full bg-brand-600 rounded-sm transition-[width,background-color] duration-500 group-hover:bg-brand-800" style={{ animationDelay: `${n * 45}ms`, width: `${(r.value / most) * 100}%` }} /></dd><dd className="text-right tabular font-semibold min-w-[3rem]">{r.shown ?? r.value}</dd></div>))}</dl>
        : <p className="py-8 text-center text-sm text-muted-navy">{empty}</p>}
    </section>
  );
};
