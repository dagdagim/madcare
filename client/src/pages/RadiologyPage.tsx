import React, { useCallback, useEffect, useState } from 'react';
import { getRadiologyOrdersApi, submitRadiologyReportApi } from '../services/api';
import { RadiologyOrder } from '../types';
import { OrderQueue, QueueRow, UnpaidNotice } from '../components/OrderQueue';
import { StatusBadge } from '../components/StatusBadge';
import { CallButton } from '../components/CallButton';
import { ListDetail } from '../components/ListDetail';
import { ScanResult } from './doctor/TestsTab';
import { useSocket } from '../context/SocketContext';
import { useAuth } from '../context/AuthContext';
import { waitedFor } from '../clinical/pathway';
import { errorText, notify } from '../utils/notify';

const toRow = (o: RadiologyOrder): QueueRow => ({
  id: o.orderId, name: o.patientName, detail: `${o.modality}, ${o.bodyPart}`,
  badge: o.orderStatus === 'COMPLETED' ? 'COMPLETED' : o.paymentStatus === 'UNPAID' ? 'UNPAID' : 'READY', meta: `${waitedFor(o.createdAt)} ago`
});
type Draft = { findings: string; impression: string; imageUrl: string };
const EMPTY: Draft = { findings: '', impression: '', imageUrl: '' };

export const RadiologyPage: React.FC = () => {
  const { socket } = useSocket();
  const { user } = useAuth();
  const [orders, setOrders] = useState<RadiologyOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('open');
  const [selectedId, setSelectedId] = useState('');
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      setOrders((await getRadiologyOrdersApi()).data);
    } catch (err) {
      notify.error(errorText(err, 'The scan orders could not be loaded.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const events = ['radiology-order-new', 'radiology-payment-confirmed', 'queue-update'];
    events.forEach(e => socket?.on(e, load));
    return () => events.forEach(e => socket?.off(e, load));
  }, [socket, load]);

  const open = orders.filter(o => o.orderStatus !== 'COMPLETED').sort((a, b) => Number(a.paymentStatus === 'UNPAID') - Number(b.paymentStatus === 'UNPAID') || +new Date(a.createdAt) - +new Date(b.createdAt));
  const done = orders.filter(o => o.orderStatus === 'COMPLETED');
  const list = tab === 'open' ? open : done;
  const order = list.find(o => o.orderId === selectedId) || list[0];
  const draft = (order && drafts[order.orderId]) || EMPTY;
  const canWrite = !!order && order.paymentStatus !== 'UNPAID' && user?.role !== 'doctor';
  const change = (changes: Partial<Draft>) => setDrafts(all => ({ ...all, [order!.orderId]: { ...draft, ...changes } }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order) return;
    setSaving(true);
    try {
      await submitRadiologyReportApi(order.orderId, { findings: draft.findings, impression: draft.impression, ...(draft.imageUrl ? { imageUrl: draft.imageUrl } : {}) });
      notify.success(`Report for ${order.patientName} sent to ${order.doctorName}.`);
      setSelectedId('');
      await load();
    } catch (err) {
      notify.error(errorText(err, 'The report was not sent.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="p-4 md:p-6 space-y-4">
      <div><h1 className="text-2xl font-bold">Radiology</h1><p className="hint">X-ray, ultrasound, CT, MRI and ECG. Paid orders come first.</p></div>
      <ListDetail record={order?.orderId} list={
        <OrderQueue loading={loading} tab={tab} onTab={t => { setTab(t); setSelectedId(''); }} selectedId={order?.orderId} onSelect={setSelectedId} empty={tab === 'open' ? 'No scans are waiting.' : 'No finished scans yet.'}
          tabs={[{ id: 'open', label: 'To do', rows: open.map(toRow) }, { id: 'done', label: 'Finished', rows: done.map(toRow) }]} />}>

        {!order ? <p className="card p-10 text-center text-sm text-muted-navy">Orders from doctors appear here.</p> : (
          <div className="space-y-4 min-w-0">
            <section className="card p-4 md:p-5 flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold">{order.patientName}</h2>
                <p className="hint">{order.orderId}, ordered by {order.doctorName}</p>
                <p className="text-sm mt-2"><strong>{order.modality}, {order.bodyPart}</strong></p>
                <p className="text-sm">Question from the doctor: {order.indication || 'None written'}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">{canWrite && order.orderStatus !== 'COMPLETED' && <CallButton key={order.orderId} visitId={order.visitId} />}<StatusBadge status={order.orderStatus} /><StatusBadge status={order.paymentStatus} /></div>
            </section>
            {order.orderStatus === 'COMPLETED' ? <>
              <ScanResult order={order} />
              {/^https?:/.test(order.imageUrl || '') && <a className="btn btn-quiet" href={order.imageUrl} target="_blank" rel="noopener noreferrer">Open the image</a>}
            </> : (
              <form onSubmit={submit} className="card p-4 md:p-5 space-y-4">
                {order.paymentStatus === 'UNPAID' && <UnpaidNotice amount={order.price} />}
                <fieldset disabled={!canWrite} className="space-y-4 disabled:opacity-60">
                  <legend className="sr-only">Report</legend>
                  <label className="block"><span className="label">Findings</span><textarea required rows={7} className="field" placeholder="Describe what you see" value={draft.findings} onChange={e => change({ findings: e.target.value })} /></label>
                  <label className="block"><span className="label">Impression</span><textarea required rows={3} className="field" placeholder="Your conclusion, in one or two sentences" value={draft.impression} onChange={e => change({ impression: e.target.value })} /></label>
                  <label className="block"><span className="label">Link to the image (optional)</span><input type="url" className="field" placeholder="https://" value={draft.imageUrl} onChange={e => change({ imageUrl: e.target.value })} /></label>
                  <div className="flex justify-end"><button className="btn btn-primary" disabled={saving || !canWrite} aria-busy={saving}>{saving ? 'Sending…' : 'Send report to doctor'}</button></div>
                </fieldset>
              </form>
            )}
          </div>
        )}
      </ListDetail>
    </div>
  );
};

export default RadiologyPage;
