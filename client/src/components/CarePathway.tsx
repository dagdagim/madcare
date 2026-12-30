import React, { useEffect, useRef } from 'react';
import { Check } from 'lucide-react';
import { STAGES, stageIndex } from '../clinical/pathway';

/** Shows where a patient is on the route from reception to finish. */
export const CarePathway: React.FC<{ status: string }> = ({ status }) => {
  const current = stageIndex(status);
  // On opening, the route fills from reception to here. Later only the next step fills.
  const opened = useRef(false);
  useEffect(() => { opened.current = true; }, []);
  if (current === -1) return null;
  return (
    <ol className="flex w-full" aria-label="Where the patient is now">
      {STAGES.map((stage, i) => {
        const past = i < current || (i === current && stage.id === 'done');
        const here = i === current && !past;
        return (
          <li key={stage.id} aria-current={here ? 'step' : undefined} className="flex-1 min-w-0">
            <div className={`h-1.5 overflow-hidden bg-border-gray ${i === 0 ? 'rounded-l-full' : ''} ${i === STAGES.length - 1 ? 'rounded-r-full' : ''}`}>
              {(past || here) && <span className={`bar-in block h-full transition-colors duration-500 ${past ? 'bg-brand-300' : 'bg-brand-600'}`} style={{ animationDelay: `${opened.current ? 0 : i * 70}ms`, animationDuration: '260ms' }} />}
            </div>
            <div className={`mt-1.5 items-center gap-1 text-2xs pr-1 ${here ? 'flex font-bold text-brand-800' : 'hidden sm:flex text-muted-navy'}`}>
              {past && <Check className="w-3 h-3 text-brand-600 shrink-0" />}
              <span className="truncate">{stage.label}</span>
            </div>
          </li>
        );
      })}
    </ol>
  );
};
