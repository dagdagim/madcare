import React, { createContext, useContext, useEffect, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { useAuth } from './AuthContext';
import { SOCKET_URL } from '../services/api';
import { clock } from '../clinical/hospitalDay';

export type LiveNotice = { id: number; title: string; message: string; type: string; time: string };

interface SocketContextType {
  socket: Socket | null;
  notifications: LiveNotice[];
  addNotification: (title: string, message: string, type?: string) => void;
  removeNotification: (id: number) => void;
}

const SocketContext = createContext<SocketContextType | undefined>(undefined);
let nextId = 1;

export const SocketProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, token } = useAuth();
  const [socket, setSocket] = useState<Socket | null>(null);
  const [notifications, setNotifications] = useState<LiveNotice[]>([]);

  const addNotification = (title: string, message: string, type = 'info') =>
    setNotifications(list => [
      { id: nextId++, title, message, type, time: clock(new Date()) },
      ...list
    ].slice(0, 30));

  const removeNotification = (id: number) => setNotifications(list => list.filter(n => n.id !== id));

  // Live updates carry patient names, so only signed-in staff connect.
  const staff = !!user && user.role !== 'patient';
  useEffect(() => {
    if (!token || !staff) return;
    const connection = io(SOCKET_URL || '/', { path: '/socket.io', auth: { token } });

    connection.on('lab-order-new', (d: any) => addNotification(d?.added ? 'Tests added to a lab order' : 'New lab order', `${d?.order?.patientName || 'A patient'}, ${d?.order?.orderId || ''}`));
    connection.on('radiology-order-new', (d: any) => addNotification('New scan order', `${d?.order?.patientName || 'A patient'}, ${d?.order?.orderId || ''}`));
    connection.on('lab-result-ready', (d: any) => addNotification('Lab results ready', d?.patientName || 'Open your patient list to see them.', 'success'));
    connection.on('radiology-result-ready', (d: any) => addNotification('Scan report ready', d?.patientName || 'Open your patient list to see it.', 'success'));
    connection.on('pharmacy-rx-new', (d: any) => addNotification('New prescription', `${d?.prescription?.patientName || 'A patient'}, ${d?.prescription?.prescriptionId || ''}`));
    connection.on('pharmacy-rx-paid', (d: any) => addNotification('Prescription paid', d?.message || 'A prescription is ready to dispense.', 'success'));

    connection.on('lab-critical', (d: any) => addNotification('Critical lab result', `${d?.patientName}: ${(d?.critical || []).join(', ')}`, 'critical'));

    // Messages sent during a break are lost, so every open list is read again.
    connection.io.on('reconnect', () => connection.listeners('queue-update').forEach(refresh => refresh()));

    setSocket(connection);
    return () => {
      connection.disconnect();
      setSocket(null);
      setNotifications([]);
    };
  }, [token, staff]);

  return (
    <SocketContext.Provider value={{ socket, notifications, addNotification, removeNotification }}>
      {children}
    </SocketContext.Provider>
  );
};

export const useSocket = () => {
  const context = useContext(SocketContext);
  if (!context) throw new Error('useSocket must be used within SocketProvider');
  return context;
};
