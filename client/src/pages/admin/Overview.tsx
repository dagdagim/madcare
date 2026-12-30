import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getQueueApi } from '../../services/api';
import { AdminStats, Visit } from '../../types';
import { useSocket } from '../../context/SocketContext';
import { Bars, Figures } from '../../components/DataTable';
import { Count } from '../../components/Count';
import { STAGES, waitedFor } from '../../clinical/pathway';

const Go: React.FC<{ to: string; children: React.ReactNode }> = ({ to, children }) => <Link to={to} className="text-brand-700 font-semibold underline underline-offset-2">{children}</Link>;

/** Where patients are now, and who has been in the building longest. Everything here is counted from live records. */
const Now: React.FC = () => {
  const { socket } = useSocket();
  const [visits, setVisits] = useState<Visit[] | null>(null);
  const load = useCallback(() => { getQueueApi().then(r => setVisits(r.data)).catch(() => undefined); }, []);
  useEffect(() => {
    load();
    socket?.on('queue-update', load);
    const minute = setInterval(load, 60000);
    return () => { clearInterval(minute); socket?.off('queue-update', load); };
  }, [socket, load]);
  return (
    <section className="card p-4 md:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 className="font-bold">Patients in the building now <span className="hint font-normal">with the longest time since arrival</span></h2><span className="text-sm"><Go to="/flow">Open the flow board</Go></span></div>
      <ol className="mt-4 grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-y-5">
        {STAGES.filter(s => s.id !== 'done').map(s => {
          const here = (visits || []).filter(v => s.statuses.includes(v.status)).sort((a, b) => +new Date(a.registrationDate) - +new Date(b.registrationDate));
          return (
            <li key={s.id} className="border-l-[3px] border-brand-100 px-3">
              <p className="text-sm">{s.label}</p>
              <p className="text-2xl font-bold tabular">{visits ? <Count value={here.length} /> : '–'}</p>
              <p className="hint">{here[0] ? `Longest ${waitedFor(here[0].registrationDate)}` : 'No one here'}</p>
            </li>);
        })}
      </ol>
    </section>
  );
};

export const Overview: React.FC<{ stats: AdminStats }> = ({ stats }) => {
  const most = Math.max(1, ...stats.visitTrends.map(d => d.visits));
  return (
    <div className="space-y-5">
      <Figures label="Today" items={[
        { name: 'Visits today', value: stats.totalPatientsToday, note: `${stats.appointmentsToday} booked appointments` },
        { name: 'Money received today', value: stats.todayRevenue.toLocaleString(), unit: 'ETB', note: <Go to="/admin/reports">See the bills</Go> },
        { name: 'Bills not paid', value: stats.pendingPaymentsCount, note: <Go to="/billing">Open billing</Go> },
        { name: 'Medicines running low', value: stats.lowStockMedicinesCount, warn: stats.lowStockMedicinesCount > 0, note: <Go to="/pharmacy">Open the pharmacy stock</Go> }
      ]} />
      <Now />
      <div className="grid lg:grid-cols-2 gap-5 items-start">
        <section className="card p-4 md:p-5">
          <h2 className="font-bold">Visits in the last seven days</h2>
          <ol className="mt-4 grid grid-cols-7 gap-2 md:gap-4">{stats.visitTrends.map((d, i) => (
            <li key={i} className="group flex flex-col items-center text-sm">
              <span className="font-bold tabular">{d.visits}</span>
              <span className="w-full h-40 flex items-end my-1" aria-hidden="true"><span className={`bar-up block w-full rounded-t-md transition-[height,background-color] duration-500 ${i === 6 ? 'bg-brand-600' : 'bg-soft-aqua group-hover:bg-brand-300'}`} style={{ animationDelay: `${i * 45}ms`, height: `${Math.max(1.5, (d.visits / most) * 100)}%` }} /></span>
              <span className={i === 6 ? 'font-bold' : 'text-muted-navy'}>{i === 6 ? 'Today' : d.day}</span>
            </li>))}</ol>
        </section>
        <Bars title="Visits by department" note="All visits on record" rows={stats.departmentDistribution.slice(0, 8)} empty="No visits yet." />
      </div>
    </div>
  );
};
