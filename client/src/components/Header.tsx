import React, { useState } from 'react';
import { Search, Bell, AlertTriangle, CheckCircle2, Info, X, LogOut, UserCircle } from 'lucide-react';
import { useSocket } from '../context/SocketContext';
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';

export const Header: React.FC<{ onOpenEmergencyModal?: () => void }> = ({ onOpenEmergencyModal }) => {
  const { notifications, removeNotification } = useSocket();
  const { user, logout } = useAuth();
  const [showNotifDrawer, setShowNotifDrawer] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const navigate = useNavigate();

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      navigate(`/reception?search=${encodeURIComponent(searchQuery)}`);
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <header className="bg-white border-b border-border-gray px-6 py-3 flex items-center justify-between shadow-sm sticky top-0 z-30">
      {/* Global Smart Search Bar */}
      <form onSubmit={handleSearch} className="relative w-full max-w-md">
        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-navy" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search by Patient ID (MC-000245), Phone, or Name..."
          className="w-full pl-9 pr-4 py-1.5 bg-soft-gray border border-border-gray rounded-lg text-sm text-deep-navy placeholder:text-muted-navy/60 focus:outline-none focus:ring-2 focus:ring-soft-aqua focus:bg-white transition-all font-medium"
        />
      </form>

      {/* Action Buttons & User Profile */}
      <div className="flex items-center space-x-3">
        {/* Emergency Quick Action Button */}
        {onOpenEmergencyModal && (
          <button
            onClick={onOpenEmergencyModal}
            className="flex items-center space-x-1.5 bg-clinical-danger text-white text-xs font-semibold px-3 py-1.5 rounded-lg shadow-sm hover:bg-red-700 transition-all animate-pulse-subtle"
          >
            <AlertTriangle className="w-4 h-4" />
            <span>Emergency Registration</span>
          </button>
        )}

        {/* Notifications Bell */}
        <div className="relative">
          <button
            onClick={() => setShowNotifDrawer(!showNotifDrawer)}
            className="relative p-2 rounded-lg bg-soft-gray border border-border-gray text-deep-navy hover:bg-border-gray transition-colors"
          >
            <Bell className="w-5 h-5 text-deep-navy" />
            {notifications.length > 0 && (
              <span className="absolute -top-1 -right-1 bg-clinical-danger text-white text-[10px] font-bold w-4 h-4 rounded-full flex items-center justify-center border border-white">
                {notifications.length}
              </span>
            )}
          </button>

          {/* Notifications Dropdown Drawer */}
          {showNotifDrawer && (
            <div className="absolute right-0 mt-2 w-80 bg-white border border-border-gray rounded-xl shadow-modal z-50 overflow-hidden">
              <div className="p-3 bg-soft-gray border-b border-border-gray flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <Bell className="w-4 h-4 text-deep-navy" />
                  <span className="font-semibold text-sm text-deep-navy">Live Notifications</span>
                </div>
                <span className="text-xs text-muted-navy font-medium">{notifications.length} unread</span>
              </div>

              <div className="max-h-80 overflow-y-auto divide-y divide-border-gray">
                {notifications.length === 0 ? (
                  <div className="p-4 text-center text-xs text-muted-navy">No new notifications</div>
                ) : (
                  notifications.map((n) => (
                    <div key={n.id} className="p-3 hover:bg-soft-gray/50 transition-colors flex items-start space-x-2">
                      {n.type === 'danger' ? (
                        <AlertTriangle className="w-4 h-4 text-clinical-danger shrink-0 mt-0.5" />
                      ) : n.type === 'success' ? (
                        <CheckCircle2 className="w-4 h-4 text-clinical-success shrink-0 mt-0.5" />
                      ) : (
                        <Info className="w-4 h-4 text-deep-navy shrink-0 mt-0.5" />
                      )}
                      <div className="flex-1 text-xs">
                        <div className="flex items-center justify-between font-semibold text-deep-navy">
                          <span>{n.title}</span>
                          <span className="text-[10px] text-muted-navy">{n.time}</span>
                        </div>
                        <p className="text-muted-navy mt-0.5">{n.message}</p>
                      </div>
                      <button onClick={() => removeNotification(n.id)} className="text-muted-navy hover:text-deep-navy">
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* User Profile Info & Logout Button */}
        {user && (
          <div className="flex items-center space-x-2 pl-2 border-l border-border-gray">
            <div className="hidden sm:flex flex-col items-end text-right">
              <span className="text-xs font-bold text-deep-navy">{user.name}</span>
              <span className="text-[10px] text-muted-navy uppercase font-semibold">
                {user.role.replace('_', ' ')}
              </span>
            </div>

            <div className="w-8 h-8 rounded-full bg-deep-navy text-soft-aqua font-bold flex items-center justify-center text-xs shadow-sm">
              {user.name.charAt(0)}
            </div>

            {/* Prominent Header Logout Button */}
            <button
              onClick={handleLogout}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-xs font-bold transition-all shadow-sm"
              title="Sign Out of Session"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Logout</span>
            </button>
          </div>
        )}
      </div>
    </header>
  );
};
