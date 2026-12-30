import { useSyncExternalStore } from 'react';

// The room belongs to the computer, not to the person, so it stays on this device.
const KEY = 'medicare_room';
const listeners = new Set<() => void>();
const read = () => localStorage.getItem(KEY) || '';

export const setRoom = (room: string) => {
  localStorage.setItem(KEY, room.trim());
  listeners.forEach(l => l());
};
export const useRoom = () => useSyncExternalStore(l => { listeners.add(l); return () => listeners.delete(l); }, read);
