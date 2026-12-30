import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Bell, CheckCircle2, Info, Menu, X } from 'lucide-react';
import { useSocket } from '../context/SocketContext';
import { useAuth } from '../context/AuthContext';
import { canOpen } from '../utils/roleRoutes';
import { dayStart, hospitalDate } from '../clinical/hospitalDay';

export const Header: React.FC<{ onOpenMenu: () => void }> = ({ onOpenMenu }) => {
  const { notifications, removeNotification } = useSocket();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState(0);
  const [query, setQuery] = useState('');
  const unread = notifications.filter(n => n.id > seen).length;

  const search = (e: React.FormEvent) => {
    e.preventDefault();
    if (query.trim()) navigate(`/reception?search=${encodeURIComponent(query.trim())}`);
  };
  const toggle = () => {
    setSeen(notifications[0]?.id || seen);
    setOpen(!open);
  };

  return (
    <header className="bg-white border-b border-border-gray px-4 md:px-6 h-14 flex items-center gap-3 sticky top-0 z-30">
      <button className="lg:hidden p-3 -ml-3 rounded-lg hover:bg-soft-gray" aria-label="Open menu" onClick={onOpenMenu}><Menu className="w-5 h-5" /></button>
      {canOpen(user?.role, '/reception') ? (
        <form onSubmit={search} role="search" className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-navy" />
          <input className="field pl-9" aria-label="Find a patient" placeholder="Find a patient by name, phone or number" value={query} onChange={e => setQuery(e.target.value)} />
        </form>
      ) : <span className="flex-1 max-w-md" />}
      <span className="hidden md:block ml-auto text-sm text-muted-navy">{dayStart(hospitalDate()).toLocaleDateString('en-GB', { timeZone: 'Africa/Addis_Ababa', weekday: 'long', day: 'numeric', month: 'long' })}</span>
      {user?.role !== 'patient' && (
        <div className="relative ml-auto md:ml-0" onKeyDown={e => e.key === 'Escape' && setOpen(false)}>
          <button onClick={toggle} aria-expanded={open} aria-label={`Notifications, ${unread} new`} className="relative p-2 rounded-lg hover:bg-soft-gray">
            <Bell className="w-5 h-5" />
            {unread > 0 && <span className="absolute top-0 right-0 bg-rose-700 text-white text-2xs font-bold min-w-[18px] h-[18px] px-1 rounded-full flex items-center justify-center">{unread}</span>}
          </button>
          {open && (
            <div className="absolute right-0 mt-2 w-[min(20rem,calc(100vw-2rem))] bg-white border border-border-gray rounded-2xl shadow-modal overflow-hidden">
              <p className="px-4 py-3 font-bold text-sm border-b border-border-gray">Notifications</p>
              <ul className="max-h-80 overflow-y-auto divide-y divide-border-gray">
                {notifications.length === 0 && <li className="p-4 text-sm text-muted-navy">Nothing new.</li>}
                {notifications.map(n => (
                  <li key={n.id} className="p-3 flex items-start gap-2.5 text-sm">
                    {n.type === 'success' ? <CheckCircle2 className="w-4 h-4 text-green-700 shrink-0 mt-0.5" /> : <Info className="w-4 h-4 text-brand-600 shrink-0 mt-0.5" />}
                    <span className="flex-1"><strong className="block">{n.title}</strong><span className="text-muted-navy">{n.message}</span> <span className="hint">{n.time}</span></span>
                    <button onClick={() => removeNotification(n.id)} aria-label={`Dismiss ${n.title}`} className="p-1"><X className="w-3.5 h-3.5" /></button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </header>
  );
};
