import React, { useState } from 'react';
import { Megaphone } from 'lucide-react';
import { callPatientApi } from '../services/api';
import { errorText, notify } from '../utils/notify';
import { setRoom, useRoom } from '../utils/room';
import { Modal } from './Modal';

const EXAMPLES = ['Room 1', 'Room 2', 'Triage', 'Laboratory', 'Radiology', 'Pharmacy'];

export const RoomDialog: React.FC<{ onClose: () => void; onSaved?: (room: string) => void }> = ({ onClose, onSaved }) => {
  const [name, setName] = useState(useRoom());
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    setRoom(name);
    onClose();
    onSaved?.(name.trim());
  };
  return (
    <Modal title="Which room is this?" onClose={onClose} footer={<><button className="btn btn-quiet" onClick={onClose}>Cancel</button><button className="btn btn-primary" form="room" disabled={!name.trim()}>{onSaved ? 'Save and call' : 'Save room'}</button></>}>
      <form id="room" onSubmit={save} className="space-y-3">
        <label className="block"><span className="label">Room name on the waiting-room screen</span><input autoFocus maxLength={40} className="field !text-base" value={name} onChange={e => setName(e.target.value)} /></label>
        <div className="flex flex-wrap gap-2">{EXAMPLES.map(x => <button type="button" key={x} className="btn btn-sm btn-quiet" onClick={() => setName(x)}>{x}</button>)}</div>
        <p className="hint">This computer remembers it. Patients see only their token and this name.</p>
      </form>
    </Modal>
  );
};

/** Shows the patient's token on the waiting-room screen. Pressing it again repeats the call. */
export const CallButton: React.FC<{ visitId?: string; token?: string; small?: boolean }> = ({ visitId, token, small }) => {
  const room = useRoom();
  const [asking, setAsking] = useState(false);
  const [state, setState] = useState<'idle' | 'calling' | 'called'>('idle');
  if (!visitId) return null;

  const call = async (to: string) => {
    setState('calling');
    try {
      const { data } = await callPatientApi(visitId, to);
      notify.success(`Token ${data.token} is called to ${data.room}.`);
      setState('called');
    } catch (err) {
      notify.error(errorText(err, 'The patient was not called.'));
      setState('idle');
    }
  };

  return (
    <>
      <span className="inline-flex shrink-0">
        <button type="button" className={`btn btn-quiet ${small ? 'btn-sm' : ''} ${room && !small ? '!rounded-r-none' : ''}`} disabled={state === 'calling'} aria-label={`${state === 'called' ? 'Call again' : 'Call'}${token ? ` token ${token}` : ''}${room ? ` to ${room}` : ''}`}
          onClick={() => (room ? call(room) : setAsking(true))}>
          <Megaphone className={`w-4 h-4 ${state === 'calling' ? 'ringing' : ''}`} />{state === 'called' ? 'Call again' : 'Call'}
        </button>
        {room && !small && <button type="button" className="btn btn-quiet !rounded-l-none !border-l-0 !px-3 !font-normal text-muted-navy" title="Change the room of this computer" onClick={() => setAsking(true)}><span className="max-w-[8rem] truncate">{room}</span></button>}
      </span>
      {asking && <RoomDialog onClose={() => setAsking(false)} onSaved={room ? undefined : call} />}
    </>
  );
};
