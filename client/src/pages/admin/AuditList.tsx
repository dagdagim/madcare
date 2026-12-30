import React, { useState } from 'react';
import { AuditLog } from '../../types';
import { DataTable } from '../../components/DataTable';
import { statusLabel } from '../../components/StatusBadge';
import { dateAndTime } from '../../clinical/hospitalDay';
import { ROLES } from './Staff';

const LABELS: Record<string, string> = { USER_LOGIN: 'Signed in', DISBURSE_PAYROLL: 'Salary recorded', UPDATE_PAYROLL_STATUS: 'Salary changed', CREATE_USER: 'Staff added', PROCESS_PAYMENT: 'Payment taken', DISCHARGE_PATIENT: 'Patient discharged', SEND_REMINDERS: 'Reminders sent' };
const computer = (ip?: string) => (!ip ? 'Not recorded' : ['::1', '127.0.0.1', '::ffff:127.0.0.1'].includes(ip) ? 'The server itself' : ip.replace('::ffff:', ''));
const label = (action: string) => LABELS[action] || statusLabel(action);

export const AuditList: React.FC<{ logs: AuditLog[] }> = ({ logs }) => {
  const [query, setQuery] = useState('');
  const [quiet, setQuiet] = useState(true);
  const q = query.trim().toLowerCase();
  const signIns = logs.filter(l => l.action === 'USER_LOGIN').length;
  const shown = logs.filter(l => (!quiet || l.action !== 'USER_LOGIN') && (!q || [l.userName, label(l.action), l.details].some(x => x?.toLowerCase().includes(q))));
  return (
    <section className="card overflow-hidden">
      <div className="p-4 flex flex-wrap items-center gap-x-5 gap-y-3 border-b border-border-gray">
        <input className="field sm:!w-72" aria-label="Search the log" placeholder="Person, action or patient" value={query} onChange={e => setQuery(e.target.value)} />
        <label className="flex items-center gap-2 text-sm min-h-[40px]"><input type="checkbox" className="w-4 h-4 accent-brand-600" checked={!quiet} onChange={e => setQuiet(!e.target.checked)} />Show sign-ins ({signIns})</label>
        <p className="hint sm:ml-auto">The last {logs.length} actions</p>
      </div>
      <DataTable empty={quiet && signIns ? 'Only sign-ins are in the log. Tick “Show sign-ins” to see them.' : 'Nothing matches this search.'} columns={[{ label: 'What happened' }, { label: 'Who' }, { label: 'When' }, { label: 'Computer' }]}
        rows={shown.map(l => ({ key: l._id, cells: [<>{label(l.action)}<span className="block font-normal text-muted-navy">{l.details}</span></>, <>{l.userName}<span className="block hint">{ROLES[l.userRole] || l.userRole}</span></>, <span className="whitespace-nowrap">{dateAndTime(l.createdAt)}</span>, <span className="text-muted-navy">{computer(l.ipAddress)}</span>] }))} />
    </section>
  );
};
