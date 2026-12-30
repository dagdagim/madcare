import React, { useEffect, useState } from 'react';
import { AlertCircle, X } from 'lucide-react';
import { Tick } from './Tick';
import { notify, Notice } from '../utils/notify';

export const Toaster: React.FC = () => {
  const [notices, setNotices] = useState<Notice[]>([]);
  const dismiss = (id: number) => setNotices(list => list.filter(n => n.id !== id));

  useEffect(
    () =>
      notify.subscribe(notice => {
        setNotices(list => [...list.slice(-3), notice]);
        setTimeout(() => dismiss(notice.id), notice.tone === 'error' ? 9000 : 5000);
      }),
    []
  );

  return (
    <div className="fixed bottom-4 right-4 left-4 sm:left-auto sm:w-96 z-[70] space-y-2" role="status" aria-live="polite" data-noprint>
      {notices.map(n => (
        <div key={n.id} className={`toast flex items-start gap-3 rounded-2xl p-3.5 text-sm shadow-modal text-white ${n.tone === 'error' ? 'bg-rose-800' : 'bg-deep-navy'}`}>
          {n.tone === 'error' ? <AlertCircle className="w-5 h-5 shrink-0" /> : <Tick className="w-5 h-5 shrink-0 text-soft-aqua" />}
          <span className="flex-1">{n.text}{n.ticket && <span aria-hidden="true" className="paper once"><span className="ticket !px-5 !py-1.5 !text-xl !bg-[#F0B429] !text-deep-navy">{n.ticket}</span></span>}</span>
          <button onClick={() => dismiss(n.id)} aria-label="Dismiss message" className="p-0.5"><X className="w-4 h-4" /></button>
        </div>
      ))}
    </div>
  );
};
