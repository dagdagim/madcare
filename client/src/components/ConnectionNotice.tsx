import React, { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';
import { useSocket } from '../context/SocketContext';

/** Says so when live updates stop, because an old list that looks current is dangerous in a hospital. */
export const ConnectionNotice: React.FC = () => {
  const { socket } = useSocket();
  const [lost, setLost] = useState(false);
  useEffect(() => {
    if (!socket) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // A short break repairs itself, so wait a moment before saying anything.
    const down = () => { timer ??= setTimeout(() => setLost(true), 4000); };
    const up = () => { clearTimeout(timer); timer = undefined; setLost(false); };
    if (!socket.connected) down();
    socket.on('connect', up); socket.on('disconnect', down); socket.on('connect_error', down);
    return () => { clearTimeout(timer); socket.off('connect', up); socket.off('disconnect', down); socket.off('connect_error', down); };
  }, [socket]);
  if (!lost) return null;
  return <p role="alert" data-noprint className="toast flex items-start gap-2.5 bg-amber-100 text-amber-950 border-b border-amber-300 px-4 md:px-6 py-2.5 text-sm"><WifiOff className="w-4 h-4 shrink-0 mt-0.5" /><span><strong>Live updates have stopped.</strong> This page may be out of date. It is trying to connect again. Check the internet connection.</span></p>;
};
