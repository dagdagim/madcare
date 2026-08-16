import React, { createContext, useContext, useEffect, useState } from 'react';
import { io, Socket } from 'socket.io-client';

interface SocketContextType {
  socket: Socket | null;
  notifications: Array<{ id: string; title: string; message: string; type: string; time: string }>;
  addNotification: (title: string, message: string, type?: string) => void;
  removeNotification: (id: string) => void;
}

const SocketContext = createContext<SocketContextType | undefined>(undefined);

export const SocketProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [notifications, setNotifications] = useState<Array<{ id: string; title: string; message: string; type: string; time: string }>>([
    {
      id: 'init-1',
      title: 'MediCare Engine Ready',
      message: 'Real-time department synchronization active.',
      type: 'info',
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    }
  ]);

  const addNotification = (title: string, message: string, type = 'info') => {
    const newNotif = {
      id: Math.random().toString(36).substr(2, 9),
      title,
      message,
      type,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };
    setNotifications(prev => [newNotif, ...prev]);
  };

  const removeNotification = (id: string) => {
    setNotifications(prev => prev.filter(n => n.id !== id));
  };

  useEffect(() => {
    const socketUrl = import.meta.env.VITE_SOCKET_URL || (import.meta.env.PROD ? 'https://madcare.onrender.com' : '/');
    const socketIo = io(socketUrl, { path: '/socket.io' });
    setSocket(socketIo);

    socketIo.on('connect', () => {
      console.log('[Socket] Connected to server');
    });

    socketIo.on('queue-update', (data: any) => {
      addNotification('Queue Updated', data.message || 'Patient status updated in queue', 'info');
    });

    socketIo.on('lab-order-new', (data: any) => {
      addNotification('New Lab Request', data.message || `New lab order ${data.order?.orderId}`, 'warning');
    });

    socketIo.on('lab-result-ready', (data: any) => {
      addNotification('Lab Results Submitted', `Results for ${data.patientName} are ready for review.`, 'success');
    });

    socketIo.on('pharmacy-rx-new', (data: any) => {
      addNotification('New Prescription', `Rx ${data.prescription?.prescriptionId} arrived in Pharmacy.`, 'info');
    });

    return () => {
      socketIo.disconnect();
    };
  }, []);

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
