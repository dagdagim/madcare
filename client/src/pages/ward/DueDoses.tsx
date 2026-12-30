import React, { useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { IDueDose } from '../../types';
import { Loading } from '../../components/Loading';
import { useAuth } from '../../context/AuthContext';
import { known } from '../../clinical/pathway';
import { clock, dayName, hospitalDate } from '../../clinical/hospitalDay';
import { DoseDialog, DoseTarget } from './DoseDialog';

const lateBy = (d: IDueDose) => {
  const minutes = Math.round((Date.now() - new Date(d.scheduledFor).getTime()) / 60000);
  return minutes < 60 ? `${minutes} min late` : `${Math.floor(minutes / 60)} h late`;
};

const keyOf = (d: { orderNo: string; scheduledFor: string }) => `${d.orderNo}${d.scheduledFor}`;

/** The medicine round: every dose that needs a nurse now, bed by bed. */
export const DueDoses: React.FC<{ doses: IDueDose[] | null; onSaved: () => void }> = ({ doses: listed, onSaved }) => {
  const { user } = useAuth();
  const [target, setTarget] = useState<DoseTarget | null>(null);
  const [picked, setPicked] = useState('');
  // A saved dose leaves the list at once, so its button cannot be pressed again while the list is read anew.
  const [saved, setSaved] = useState<string[]>([]);
  const doses = listed?.filter(d => !saved.includes(keyOf(d)));
  if (!doses) return <Loading label="Loading the doses" />;
  if (!doses.length) return <div className="card p-10 text-center"><p className="font-bold">No doses are due</p><p className="hint mt-1">The next ones appear here one hour before their time.</p></div>;
  const beds = [...new Map(doses.map(d => [d.admissionId, d])).values()];
  return (
    <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4 items-start">
      {beds.map(b => (
        <section key={b.admissionId} className="card p-4">
          <h2 className="font-bold">{b.patientName}</h2><p className="hint">{b.wardName}, {b.roomNo}, {b.bedNo}</p>
          {known(b.allergies).length > 0 && <p className="flex gap-2 text-sm text-rose-900 mt-2"><AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" /><span><strong>Allergic to</strong> {known(b.allergies).join(', ')}</span></p>}
          <ul className="mt-3 border-t border-border-gray divide-y divide-border-gray">
            {doses.filter(d => d.admissionId === b.admissionId).map(d => (
              <li key={keyOf(d)} className="py-3 flex items-center gap-3 text-sm">
                <span className="w-16 shrink-0"><strong className="text-lg tabular block leading-tight">{clock(d.scheduledFor)}</strong>{hospitalDate(d.scheduledFor) !== hospitalDate() && <span className="hint">{dayName(hospitalDate(d.scheduledFor))}</span>}</span>
                <span className="flex-1 min-w-0"><strong className="block">{d.medicineName}</strong><span className="text-muted-navy">{d.dose}, {d.route.toLowerCase()}</span>{d.state === 'LATE' && <strong className="block text-xs text-rose-800">{lateBy(d)}</strong>}</span>
                <button className={`btn ${d.state === 'LATE' ? 'bg-rose-700 text-white hover:bg-rose-800' : 'btn-primary'}`} onClick={() => { setPicked(keyOf(d)); setTarget({ ...d, when: d, place: `${d.wardName}, ${d.roomNo}, ${d.bedNo}` }); }}>{user?.role === 'doctor' ? 'View' : 'Record'}</button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {target && <DoseDialog target={target} canRecord={user?.role !== 'doctor'} onClose={() => setTarget(null)} onSaved={() => { setSaved(all => [...all, picked]); setTarget(null); onSaved(); }} />}
    </div>
  );
};
