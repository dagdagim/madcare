import React from 'react';

const WIDTHS = ['w-2/5', 'w-1/2', 'w-1/3', 'w-5/12', 'w-1/4'];

/** Grey rows in the shape of the list that is coming. They wait a moment, so a fast answer shows no flicker. */
export const Loading: React.FC<{ label?: string; rows?: number; figures?: boolean; bare?: boolean }> = ({ label = 'Loading', rows = 4, figures, bare }) => (
  <div role="status" className="waiting space-y-5">
    <span className="sr-only">{label}…</span>
    {figures && <div aria-hidden="true" className="card grid grid-cols-2 xl:grid-cols-4">{WIDTHS.slice(0, 4).map((w, i) => <div key={w} className="p-5 space-y-3"><span className="blank h-3 w-1/2" style={{ animationDelay: `${i * 90}ms` }} /><span className="blank h-7 w-2/3" style={{ animationDelay: `${i * 90}ms` }} /></div>)}</div>}
    <div aria-hidden="true" className={`divide-y divide-border-gray ${bare ? '' : 'card'}`}>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="px-4 py-4 flex items-center gap-4">
          <span className="flex-1 space-y-2.5"><span className={`blank h-3.5 ${WIDTHS[i % 5]}`} style={{ animationDelay: `${i * 90}ms` }} /><span className={`blank h-2.5 ${WIDTHS[(i + 2) % 5]}`} style={{ animationDelay: `${i * 90}ms` }} /></span>
          <span className="blank ticket !block h-5 w-16" style={{ animationDelay: `${i * 90}ms` }} />
        </div>
      ))}
    </div>
  </div>
);

/** The first screen while the app starts: the ticket machine at the front desk. */
export const Opening: React.FC = () => (
  <div role="status" className="min-h-screen grid place-content-center justify-items-center gap-5 text-sm font-semibold">
    <div aria-hidden="true" className="machine"><span className="slot" /><span className="paper"><span className="ticket !px-5 !py-2 !text-base !bg-brand-600 !text-white">MediCare</span></span></div>
    Opening MediCare…
  </div>
);
