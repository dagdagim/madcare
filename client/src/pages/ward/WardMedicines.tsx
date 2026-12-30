import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Ban, Check, ChevronLeft, ChevronRight, Clock, Pill, Plus, X } from 'lucide-react';
import { getWardMedicinesApi, stopWardMedicineApi } from '../../services/api';
import { Admission, IDose, IWardMedicine } from '../../types';
import { useSocket } from '../../context/SocketContext';
import { useAuth } from '../../context/AuthContext';
import { Loading } from '../../components/Loading';
import { Modal } from '../../components/Modal';
import { known } from '../../clinical/pathway';
import { clock, dateAndTime, dayName, dayStart, hospitalDate, shiftDay } from '../../clinical/hospitalDay';
import { errorText, notify } from '../../utils/notify';
import { DoseDialog, DoseTarget } from './DoseDialog';
import { OrderMedicine } from './OrderMedicine';

const LOOK: Record<IDose['state'], [string, string, typeof Check]> = {
  GIVEN: ['Given', 'bg-green-50 border-green-300 text-green-900', Check],
  REFUSED: ['Refused', 'bg-amber-50 border-amber-300 text-amber-900', Ban],
  MISSED: ['Missed', 'bg-rose-50 border-rose-300 text-rose-900', X],
  DUE: ['Due now', 'bg-brand-600 border-brand-600 text-white hover:bg-brand-700', Clock],
  LATE: ['Late', 'bg-rose-700 border-rose-700 text-white hover:bg-rose-800', Clock],
  UPCOMING: ['Planned', 'bg-white border-border-gray text-muted-navy', Clock]
};

/** One day of one patient's medicines: each planned dose, what happened to it, who recorded it and when. */
export const WardMedicines: React.FC<{ admission: Admission }> = ({ admission }) => {
  const { socket } = useSocket();
  const { user } = useAuth();
  const [day, setDay] = useState(hospitalDate());
  const [data, setData] = useState<{ allergies: string[]; orders: IWardMedicine[] } | null>(null);
  const [error, setError] = useState('');
  const [target, setTarget] = useState<DoseTarget | null>(null);
  const [ordering, setOrdering] = useState(false);
  const [stopping, setStopping] = useState<IWardMedicine | null>(null);
  const [stopReason, setStopReason] = useState('');
  const inWard = admission.status === 'ADMITTED';
  const doctor = user?.role !== 'nurse';
  const nurse = user?.role !== 'doctor';

  const load = useCallback(async () => {
    try {
      setData((await getWardMedicinesApi(admission.admissionId, dayStart(day).toISOString(), dayStart(shiftDay(day, 1)).toISOString())).data);
      setError('');
    } catch (err) {
      setError(errorText(err, 'The medicines could not be loaded.'));
    }
  }, [admission.admissionId, day]);
  useEffect(() => {
    load();
    socket?.on('ward-update', load);
    const minute = setInterval(load, 60000);
    return () => { clearInterval(minute); socket?.off('ward-update', load); };
  }, [socket, load]);

  const stop = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await stopWardMedicineApi(stopping!.orderNo, stopReason.trim());
      notify.success(`${stopping!.medicineName} is stopped.`);
      setStopping(null); setStopReason('');
      load();
    } catch (err) {
      notify.error(errorText(err, 'The medicine was not stopped.'));
    }
  };

  const open = (o: IWardMedicine, when?: IDose) => setTarget({ ...o, when, patientName: admission.patientName, place: `${admission.wardName}, ${admission.roomNo}, ${admission.bedNo}`, allergies: data!.allergies });
  const active = data?.orders.filter(o => o.status === 'ACTIVE' && (!o.endAt || new Date(o.endAt) > new Date())) || [];
  // Stopped medicines stay visible on the days when they were given.
  const past = data?.orders.filter(o => !active.includes(o) && o.doses.length) || [];
  const allergies = known(data?.allergies);

  const row = (o: IWardMedicine, ended: boolean) => (
    <li key={o.orderNo} className="py-4 space-y-2.5">
      <div className="flex items-start justify-between gap-3">
        <div className={ended ? 'text-muted-navy' : ''}>
          <p className="font-bold">{o.medicineName}</p>
          <p className="text-sm">{o.dose}, {o.route.toLowerCase()}, {o.frequency.toLowerCase()}</p>
          <p className="hint">Ordered by {o.orderedBy}, {dateAndTime(o.startAt)}{o.endAt && !ended ? `, until ${dateAndTime(o.endAt)}` : ''}</p>
          {o.instructions && <p className="text-sm mt-1">{o.instructions}</p>}
          {o.overrideReason && <p className="text-xs text-rose-800 mt-1">Safety alert overridden: {o.overrideReason}</p>}
          {o.stoppedAt && <p className="text-xs mt-1">Stopped by {o.stoppedBy}, {dateAndTime(o.stoppedAt)}: {o.stopReason}</p>}
        </div>
        {!ended && doctor && inWard && <button className="btn btn-sm btn-danger" onClick={() => setStopping(o)}>Stop</button>}
      </div>
      <div className="flex flex-wrap gap-2">
        {o.doses.map(d => {
          const [label, tone, Icon] = LOOK[d.state];
          return (
            <button key={d.scheduledFor} onClick={() => open(o, d)} disabled={d.state === 'UPCOMING'} className={`dose rounded-xl border px-3 py-2 min-h-[52px] min-w-[6.5rem] text-left transition-colors ${tone}`}>
              <span className="flex items-center gap-1.5 text-base font-bold tabular"><Icon className="w-4 h-4" aria-hidden="true" />{clock(d.scheduledFor)}</span>
              <span className="block text-xs">{label}{d.record ? `, ${d.record.recordedBy}` : ''}</span>
            </button>
          );
        })}
        {o.prn && !ended && <span className="flex items-center gap-3 text-sm">{nurse && inWard && <button className="btn btn-quiet" onClick={() => open(o)}><Plus className="w-4 h-4" />Record a dose</button>}<span className="hint">{o.lastGivenAt ? `Last given ${dateAndTime(o.lastGivenAt)}` : 'Not given yet'}</span></span>}
        {!o.doses.length && !o.prn && <p className="hint">No dose on this day.</p>}
      </div>
    </li>
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          <button className="btn btn-quiet !px-2.5" aria-label="Day before" onClick={() => setDay(shiftDay(day, -1))}><ChevronLeft className="w-4 h-4" /></button>
          <strong className="min-w-[8rem] text-center text-sm">{dayName(day)}</strong>
          <button className="btn btn-quiet !px-2.5" aria-label="Next day" onClick={() => setDay(shiftDay(day, 1))}><ChevronRight className="w-4 h-4" /></button>
        </div>
        {doctor && inWard && <button className="btn btn-primary" onClick={() => setOrdering(true)}><Pill className="w-4 h-4" />Order medicine</button>}
      </div>
      {allergies.length > 0 && <p className="flex gap-2 text-sm bg-rose-50 text-rose-900 border border-rose-300 rounded-xl p-3"><AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" /><span><strong>Allergic to</strong> {allergies.join(', ')}</span></p>}
      {error && <p className="text-sm text-rose-800">{error} <button className="underline font-semibold" onClick={load}>Try again</button></p>}
      {!data ? !error && <Loading bare label="Loading the medicines" /> : <>
        <ul className="divide-y divide-border-gray">{active.map(o => row(o, false))}</ul>
        {!active.length && <p className="py-8 text-center text-sm text-muted-navy">{!inWard ? 'This patient has left the ward.' : doctor ? 'No medicines are ordered for the ward yet.' : 'No medicines are ordered. The doctor adds them here.'}</p>}
        {past.length > 0 && <><h4 className="text-sm font-bold pt-2">Stopped or finished</h4><ul className="divide-y divide-border-gray">{past.map(o => row(o, true))}</ul></>}
      </>}

      {target && <DoseDialog target={target} canRecord={nurse && inWard} onClose={() => setTarget(null)} onSaved={async () => { await load(); setTarget(null); }} />}
      {ordering && <OrderMedicine admission={admission} onClose={() => setOrdering(false)} onSaved={() => { setOrdering(false); load(); }} />}
      {stopping && (
        <Modal title={`Stop ${stopping.medicineName}?`} onClose={() => setStopping(null)} footer={<><button className="btn btn-quiet" onClick={() => setStopping(null)}>Keep it</button><button className="btn btn-danger" form="stop" disabled={!stopReason.trim()}>Stop medicine</button></>}>
          <form id="stop" onSubmit={stop}><label className="block"><span className="label">Reason</span><input autoFocus className="field" value={stopReason} onChange={e => setStopReason(e.target.value)} /></label></form>
        </Modal>
      )}
    </div>
  );
};
