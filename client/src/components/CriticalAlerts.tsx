import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { OctagonAlert } from 'lucide-react';
import { acknowledgeCriticalApi, getCriticalResultsApi } from '../services/api';
import { LaboratoryOrder } from '../types';
import { useSocket } from '../context/SocketContext';
import { waitedFor } from '../clinical/pathway';
import { errorText, notify } from '../utils/notify';

/** Critical lab values stay at the top of the doctor's screen until a doctor confirms them. */
export const CriticalAlerts: React.FC = () => {
  const { socket } = useSocket();
  const navigate = useNavigate();
  const [orders, setOrders] = useState<LaboratoryOrder[]>([]);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState('');

  const load = useCallback(async () => {
    try {
      setOrders((await getCriticalResultsApi()).data);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);
  useEffect(() => {
    load();
    const events = ['lab-critical', 'lab-critical-seen', 'connect'];
    events.forEach(e => socket?.on(e, load));
    const again = setInterval(load, 60000);
    return () => { clearInterval(again); events.forEach(e => socket?.off(e, load)); };
  }, [socket, load]);

  const confirm = async (o: LaboratoryOrder) => {
    setBusy(o.orderId);
    try {
      await acknowledgeCriticalApi(o.orderId);
      await load();
    } catch (err) {
      notify.error(errorText(err, 'This was not saved. Try again.'));
    } finally {
      setBusy('');
    }
  };

  if (failed) return <p role="alert" className="bg-amber-100 text-amber-900 px-4 md:px-6 py-2 text-sm">Critical results cannot be checked right now. Check the connection.</p>;
  if (!orders.length) return null;
  return (
    <section role="alert" aria-label="Critical lab results" className="bg-rose-800 text-white divide-y divide-white/20">
      {orders.map(o => (
        <div key={o.orderId} className="critical-in px-4 md:px-6 py-3 flex flex-wrap items-center gap-x-4 gap-y-2">
          <OctagonAlert className="w-6 h-6 shrink-0" />
          <p className="flex-1 min-w-[14rem] text-sm"><strong className="block text-base">{o.patientName}: {o.critical!.join(', ')}</strong>Critical lab result, sent {waitedFor(o.completedAt || o.createdAt)} ago by {o.labTechnicianName}</p>
          <span className="flex gap-2">
            <button className="btn bg-white text-rose-900 hover:bg-rose-50 focus-visible:!outline-white" onClick={() => navigate(`/doctor?visit=${o.visitId}`)}>Open chart</button>
            <button className="btn border border-white/60 hover:bg-white/10 focus-visible:!outline-white" disabled={busy === o.orderId} onClick={() => confirm(o)}>I have seen this</button>
          </span>
        </div>
      ))}
    </section>
  );
};
