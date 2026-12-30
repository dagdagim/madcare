import React from 'react';
import { ArrowDown, ArrowUp, Check, OctagonAlert } from 'lucide-react';
import { positionIn } from '../clinical/labFlags';

const LOOK: Record<string, [string, typeof Check]> = {
  'Critical low': ['bg-rose-700 text-white', OctagonAlert],
  'Critical high': ['bg-rose-700 text-white', OctagonAlert],
  High: ['bg-orange-100 text-orange-900', ArrowUp],
  Low: ['bg-sky-100 text-sky-900', ArrowDown],
  Normal: ['bg-green-50 text-green-800', Check],
  Negative: ['bg-green-50 text-green-800', Check]
};

/** Colour, icon and word together, so the reading never depends on colour alone. */
export const LabFlag: React.FC<{ flag?: string }> = ({ flag }) => {
  if (!flag) return null;
  const [tone, Icon] = LOOK[flag] || ['bg-orange-100 text-orange-900', OctagonAlert];
  return <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-bold ${tone}`}><Icon className="w-3.5 h-3.5" aria-hidden="true" />{flag}</span>;
};

/** A small scale: the middle is the normal range, the mark is this patient. */
export const RangeMeter: React.FC<{ value: string; range: string; flag?: string }> = ({ value, range, flag = '' }) => {
  const at = positionIn(value, range);
  if (at === null) return null;
  const mark = flag.startsWith('Critical') ? 'bg-rose-700' : flag === 'High' ? 'bg-orange-600' : flag === 'Low' ? 'bg-sky-700' : 'bg-green-700';
  return (
    <span className="relative block h-1.5 w-28 rounded-full bg-slate-200 print:hidden" aria-hidden="true">
      <span className="absolute inset-y-0 left-1/3 right-1/3 bg-green-300" />
      <span className={`absolute top-1/2 h-3.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-white transition-[left] duration-300 ${mark}`} style={{ left: `${at * 100}%` }} />
    </span>
  );
};
