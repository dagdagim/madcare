import React, { useCallback, useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { getQueueApi } from '../services/api';
import { Visit } from '../types';
import { useSocket } from '../context/SocketContext';
import { useAuth } from '../context/AuthContext';
import { byPriority, STAGES, TRIAGE_LEVELS, waitedFor } from '../clinical/pathway';
import { Count } from '../components/Count';
import { Loading } from '../components/Loading';
import { Token } from '../components/Token';
import { statusLabel } from '../components/StatusBadge';
import { canOpen } from '../utils/roleRoutes';
import { errorText } from '../utils/notify';

/** When a patient moves to another column, the card travels there, so the eye can follow it. */
const moveCards = (update: () => void) => {
  const doc = document as Document & { startViewTransition?: (cb: () => void) => { ready: Promise<void>; finished: Promise<void> } };
  if (!doc.startViewTransition || document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) return update();
  const move = doc.startViewTransition(() => flushSync(update));
  [move.ready, move.finished].forEach(x => x.catch(() => undefined)); // The next change may cut a movement short.
};

/** Every patient in the building, by where they are now. */
export const FlowBoardPage: React.FC = () => {
  const { socket } = useSocket();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [visits, setVisits] = useState<Visit[] | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const next = (await getQueueApi()).data;
      moveCards(() => setVisits(next));
      setError('');
    } catch (err) {
      setError(errorText(err, 'The board could not be loaded.'));
    }
  }, []);

  useEffect(() => {
    load();
    const minute = setInterval(load, 60000);
    socket?.on('queue-update', load);
    return () => {
      clearInterval(minute);
      socket?.off('queue-update', load);
    };
  }, [socket, load]);

  const stages = STAGES.filter(s => s.id !== 'done');
  const active = (visits || []).filter(v => stages.some(s => s.statuses.includes(v.status)));
  const opens = canOpen(user?.role, '/doctor');

  return (
    <div className="p-4 md:p-6 space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Patient flow</h1>
          <p className="hint">{visits ? `${active.length} patients in the building. Most urgent first in every column.` : 'Loading…'}</p>
        </div>
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs" aria-label="Triage colours">
          {TRIAGE_LEVELS.map(l => <li key={l.name} className="flex items-center gap-1.5"><span className={`w-3 h-3 rounded-sm ${l.color}`} />{l.name}</li>)}
        </ul>
      </div>
      {error && <p className="card p-4 text-sm text-rose-800">{error}</p>}
      <div className="flow-scroll overflow-x-auto pb-2 -mx-4 px-4 md:-mx-6 md:px-6" tabIndex={0} role="region" aria-label="Flow board">
        <div className="grid grid-flow-col auto-cols-[minmax(11.5rem,1fr)] gap-3 items-start">
          {stages.map(stage => {
            const list = active.filter(v => stage.statuses.includes(v.status)).sort(byPriority);
            return (
              <section key={stage.id} className="bg-white/60 border border-border-gray rounded-2xl p-2 min-h-[14rem]" aria-label={stage.label}>
                <h2 className="flex justify-between px-2 py-1.5 text-sm font-bold">{stage.label}<span className="tabular text-muted-navy">{visits ? <Count value={list.length} /> : ''}</span></h2>
                <ul className="space-y-2">
                  {list.map(v => {
                    const color = TRIAGE_LEVELS.find(l => l.name === v.triageLevel)?.color || (v.visitType === 'Emergency' ? 'bg-rose-600' : 'bg-slate-300');
                    const body = <>
                      <span className={`w-1.5 shrink-0 ${color}`} />
                      <span className="min-w-0 flex-1 p-2.5 text-left">
                        <span className="block font-bold text-sm truncate">{v.patientName}</span>
                        <span className="block text-xs text-muted-navy truncate">{v.reasonForVisit}</span>
                        <span className="flex justify-between gap-2 mt-1.5 text-2xs text-muted-navy"><Token>{v.queueToken}</Token><span className="tabular">{waitedFor(v.registrationDate)}</span></span>
                        {stage.statuses.length > 1 && <span className="block text-2xs font-semibold mt-0.5">{statusLabel(v.status)}</span>}
                      </span>
                    </>;
                    const box = 'w-full flex bg-white border border-border-gray rounded-xl overflow-hidden';
                    return <li key={v.visitId} style={{ viewTransitionName: `v-${v.visitId}` } as React.CSSProperties}>{opens && ['doctor', 'tests', 'results'].includes(stage.id)
                      ? <button className={`${box} transition-[border-color,box-shadow,transform] duration-150 hover:border-brand-500 hover:shadow-md hover:-translate-y-0.5 active:translate-y-0`} onClick={() => navigate(`/doctor?visit=${v.visitId}`)}>{body}</button>
                      : <div className={box}>{body}</div>}</li>;
                  })}
                  {!visits && !error && <li><Loading bare rows={2} label={stage.label} /></li>}
                  {visits && !list.length && <li className="px-2 py-4 text-xs text-muted-navy">No one here</li>}
                </ul>
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default FlowBoardPage;
