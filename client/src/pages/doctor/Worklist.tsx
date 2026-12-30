import React, { useCallback, useEffect, useState } from 'react';
import { Search, ChevronRight } from 'lucide-react';
import { getQueueApi } from '../../services/api';
import { Visit } from '../../types';
import { StatusBadge } from '../../components/StatusBadge';
import { CallButton } from '../../components/CallButton';
import { Token } from '../../components/Token';
import { Loading } from '../../components/Loading';
import { useRows } from '../../utils/motion';
import { useSocket } from '../../context/SocketContext';
import { useAuth } from '../../context/AuthContext';
import { byPriority, TRIAGE_LEVELS, waitedFor } from '../../clinical/pathway';
import { errorText } from '../../utils/notify';

const GROUPS: Array<{ id: string; label: string; statuses: string[] }> = [
  { id: 'waiting', label: 'Waiting', statuses: ['TRIAGE_COMPLETED', 'WAITING_DOCTOR'] },
  { id: 'results', label: 'Results ready', statuses: ['DOCTOR_REVIEW', 'LAB_COMPLETED', 'RADIOLOGY_COMPLETED'] },
  { id: 'open', label: 'With doctor', statuses: ['IN_CONSULTATION'] },
  { id: 'tests', label: 'Out for tests', statuses: ['LAB_REQUESTED', 'RADIOLOGY_REQUESTED'] },
  { id: 'ward', label: 'Ward patients', statuses: ['ADMITTED'] }
];
const ACTIVE = GROUPS.flatMap(g => g.statuses);
const CALLABLE = [...GROUPS[0].statuses, ...GROUPS[1].statuses];

export const Worklist: React.FC<{ onOpen: (visitId: string) => void }> = ({ onOpen }) => {
  const { socket } = useSocket();
  const { user } = useAuth();
  const [visits, setVisits] = useState<Visit[] | null>(null);
  const [error, setError] = useState('');
  const [group, setGroup] = useState('all');
  const [mine, setMine] = useState(false);
  const [query, setQuery] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await getQueueApi();
      setVisits(res.data.filter(v => ACTIVE.includes(v.status)).sort(byPriority));
      setError('');
    } catch (err) {
      setError(errorText(err, 'The patient list could not be loaded.'));
    }
  }, []);

  useEffect(() => {
    load();
    socket?.on('queue-update', load);
    socket?.on('lab-result-ready', load);
    return () => {
      socket?.off('queue-update', load);
      socket?.off('lab-result-ready', load);
    };
  }, [socket, load]);

  const q = query.trim().toLowerCase();
  const scoped = (visits || []).filter(v =>
    (!mine || v.attendingDoctorId === user?.id) &&
    (!q || [v.patientName, v.patientId, v.queueToken, v.reasonForVisit].some(t => t?.toLowerCase().includes(q))));
  const statuses = GROUPS.find(g => g.id === group)?.statuses;
  const shown = statuses ? scoped.filter(v => statuses.includes(v.status)) : scoped;

  const rows = useRows<HTMLUListElement>(`${group}|${mine}|${q}`);

  return (
    <div className="p-4 md:p-6 space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">My patients</h1>
          <p className="hint">Sorted by triage priority, then by waiting time.</p>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <label className="flex items-center gap-2 text-sm font-semibold min-h-[40px]">
            <input type="checkbox" className="w-4 h-4 accent-brand-600" checked={mine} onChange={e => setMine(e.target.checked)} />
            Only patients I have seen
          </label>
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-navy" />
            <input className="field pl-9" aria-label="Find a patient in this list" placeholder="Name, number or token" value={query} onChange={e => setQuery(e.target.value)} />
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by stage">
        {[{ id: 'all', label: 'All', statuses: ACTIVE }, ...GROUPS].map(g => (
          <button key={g.id} aria-pressed={group === g.id} onClick={() => setGroup(g.id)}
            className={`btn btn-sm ${group === g.id ? 'btn-primary' : 'btn-quiet'}`}>
            {g.label} <span className="tabular opacity-80">{scoped.filter(v => g.statuses.includes(v.status)).length}</span>
          </button>
        ))}
      </div>

      {error && <div className="card p-4 text-sm border-rose-300 text-rose-800 flex justify-between items-center gap-3">{error}<button className="btn btn-sm btn-quiet" onClick={load}>Try again</button></div>}

      <div className="card overflow-hidden">
        {visits === null && !error ? (
          <Loading bare rows={5} label="Loading patients" />
        ) : shown.length === 0 ? (
          <div className="p-10 text-center">
            <p className="font-semibold">No patients here right now</p>
            <p className="hint mt-1">Patients appear as soon as triage sends them.</p>
          </div>
        ) : (
          <ul ref={rows} className="relative divide-y divide-border-gray">
            {shown.map(v => {
              const level = TRIAGE_LEVELS.find(l => l.name === v.triageLevel);
              const emergency = v.visitType === 'Emergency' && !level;
              return (
                <li key={v.visitId} className="flex items-center">
                  <button onClick={() => onOpen(v.visitId)} className="group flex-1 min-w-0 text-left flex items-stretch transition-colors duration-150 hover:bg-brand-50/60 active:bg-brand-100 focus-visible:!outline-offset-[-2px]">
                    <span className={`w-1.5 shrink-0 ${level?.color || (emergency ? 'bg-rose-600' : 'bg-slate-300')}`} />
                    <span className="flex-1 min-w-0 grid gap-x-4 gap-y-1 px-4 py-3 grid-cols-[minmax(0,1fr)_auto] xl:grid-cols-[7.5rem_minmax(0,1.3fr)_minmax(0,2fr)_6.5rem_9.5rem_1.25rem] xl:items-center">
                      <span className="hidden xl:block text-xs font-semibold">{level?.name || (emergency ? 'Emergency' : 'Not graded')}</span>
                      <span className="min-w-0 col-span-2 sm:col-span-1">
                        <span className="block font-bold text-sm xl:truncate">{v.patientName}</span>
                        <span className="mt-1 flex"><Token>{v.queueToken}</Token>{v.skippedAt && <span className="ml-2 self-center text-2xs font-bold text-amber-900">Did not come when called</span>}</span>
                      </span>
                      <span className="text-sm text-muted-navy xl:truncate max-sm:order-1 order-3 xl:order-none col-span-2 xl:col-span-1">{v.reasonForVisit}</span>
                      <span className="hint tabular max-sm:order-3 order-4 xl:order-none" title="Time since arrival">{waitedFor(v.registrationDate)}</span>
                      <span className="max-sm:order-2 max-sm:justify-self-start justify-self-end xl:justify-self-start"><StatusBadge status={v.status} /></span>
                      <ChevronRight className="hidden xl:block w-5 h-5 text-muted-navy transition-transform duration-150 group-hover:translate-x-1" />
                    </span>
                  </button>
                  {CALLABLE.includes(v.status) && <span className="pr-3 pl-1"><CallButton small visit={v} /></span>}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
};
