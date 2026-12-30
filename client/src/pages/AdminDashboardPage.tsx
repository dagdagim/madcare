import React, { useCallback, useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import { getAdminStatsApi, getAuditLogsApi, getPayrollRecordsApi, getPayrollSummaryApi, getUsersApi } from '../services/api';
import { AdminStats, AuditLog, PayrollRecord, PayrollSummary, User } from '../types';
import { useSocket } from '../context/SocketContext';
import { errorText } from '../utils/notify';
import { Loading } from '../components/Loading';
import { AuditList } from './admin/AuditList';
import { Overview } from './admin/Overview';
import { Salaries } from './admin/Salaries';
import { Staff } from './admin/Staff';
import { thisMonth } from '../clinical/hospitalDay';

type Tab = 'overview' | 'staff' | 'salaries' | 'audit' | 'system';
interface Data { stats: AdminStats; logs: AuditLog[]; users: User[]; payroll: PayrollRecord[]; summary: PayrollSummary }
const THIS_MONTH = thisMonth();

export const AdminDashboardPage: React.FC = () => {
  const { socket } = useSocket();
  const { pathname } = useLocation();
  const [tab, setTab] = useState<Tab>('overview');
  const [data, setData] = useState<Data | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [toPay, setToPay] = useState<User>();
  useEffect(() => setTab(pathname.endsWith('audit-logs') ? 'audit' : 'overview'), [pathname]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [stats, logs, users, payroll, summary] = await Promise.all([getAdminStatsApi(), getAuditLogsApi(), getUsersApi(), getPayrollRecordsApi(), getPayrollSummaryApi()]);
      setData({ stats: stats.data, logs: logs.data, users: users.data, payroll: payroll.data, summary: summary.data });
      setError('');
    } catch (err) {
      setError(errorText(err, 'The dashboard could not be loaded.'));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    load();
    const events = ['payroll-disbursed', 'queue-update'];
    events.forEach(e => socket?.on(e, load));
    return () => events.forEach(e => socket?.off(e, load));
  }, [socket, load]);

  const state = (on?: boolean) => <strong className={on ? 'text-green-800' : 'text-rose-800'}>{on ? 'Connected' : 'Not connected'}</strong>;
  return (
    <div className="p-4 md:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-2xl font-bold">Administration</h1><button onClick={load} className="btn btn-quiet" disabled={loading}><RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />Refresh</button></div>
      <div className="flex flex-wrap gap-2">
        {([['overview', 'Overview'], ['staff', 'Staff'], ['salaries', 'Salaries'], ['audit', 'Audit log'], ['system', 'System status']] as const).map(([id, label]) => <button key={id} aria-pressed={tab === id} onClick={() => setTab(id)} className={`btn ${tab === id ? 'btn-primary' : 'btn-quiet'}`}>{label}</button>)}
      </div>
      {error && <p role="alert" className="card p-4 text-sm text-rose-800">{error} <button className="underline font-semibold" onClick={load}>Try again</button></p>}
      {!data ? !error && <Loading figures rows={5} /> : <>
        {tab === 'overview' && <Overview stats={data.stats} />}
        {tab === 'staff' && <Staff users={data.users} onChanged={load} onPay={u => { setToPay(u); setTab('salaries'); }} />}
        {tab === 'salaries' && <Salaries records={data.payroll} summary={data.summary} users={data.users} month={THIS_MONTH} start={toPay} onStartUsed={() => setToPay(undefined)} onChanged={load} />}
        {tab === 'audit' && <AuditList logs={data.logs} />}
        {tab === 'system' && (
          <section className="card divide-y divide-border-gray text-sm max-w-2xl">
            <p className="p-4 flex justify-between gap-4"><span><strong>Database</strong><span className="block hint">{data.stats.databaseConnected ? 'Records are being saved.' : 'The server is using temporary memory. Records will be lost when it restarts. Contact IT now.'}</span></span>{state(data.stats.databaseConnected)}</p>
            <p className="p-4 flex justify-between gap-4"><span><strong>Live updates</strong><span className="block hint">Queues and results refresh by themselves while this is connected.</span></span>{state(socket?.connected)}</p>
          </section>
        )}
      </>}
    </div>
  );
};

export default AdminDashboardPage;
