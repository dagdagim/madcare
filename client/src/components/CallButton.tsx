import React, { useEffect, useState } from 'react';
import { Megaphone, SkipForward } from 'lucide-react';
import { callPatientApi, skipPatientApi } from '../services/api';
import { Visit } from '../types';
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

const ON_SCREEN = 2 * 60000, RECENT = 30 * 60000;

/**
 * Shows the patient's token on the waiting-room screen for two minutes. Pressing it again repeats the call.
 * With the whole `visit`, a patient who did not come can be skipped: they stay in the list, behind the others.
 */
export const CallButton: React.FC<{ visitId?: string; visit?: Visit; small?: boolean; onSkipped?: () => void }> = ({ visit, visitId = visit?.visitId, small, onSkipped }) => {
  const room = useRoom();
  const token = visit?.queueToken;
  const [calledNow, setCalledNow] = useState<number>();
  const [, tick] = useState(0);
  const [asking, setAsking] = useState(false);
  const [state, setState] = useState<'idle' | 'calling' | 'skipping'>('idle');
  const calledBefore = visit?.calledAt && visit.calledTo === room && !visit.skippedAt ? new Date(visit.calledAt).getTime() : 0;
  const calledAt = calledNow ?? calledBefore;
  const called = calledAt > Date.now() - RECENT;
  useEffect(() => {
    if (!called) return;
    const timer = setInterval(() => tick(n => n + 1), 5000);
    return () => clearInterval(timer);
  }, [called]);
  if (!visitId) return null;

  const call = async (to: string) => {
    setState('calling');
    try {
      const { data } = await callPatientApi(visitId, to);
      notify.success(`Token ${data.token} is called to ${data.room}.`);
      setCalledNow(Date.now());
    } catch (err) {
      notify.error(errorText(err, 'The patient was not called.'));
    }
    setState('idle');
  };
  const skip = async () => {
    setState('skipping');
    try {
      await skipPatientApi(visitId);
      notify.success(`Token ${token} stays in the list, behind the others. Call the next patient.`);
      setCalledNow(0);
      onSkipped?.();
    } catch (err) {
      notify.error(errorText(err, 'The patient was not skipped.'));
    }
    setState('idle');
  };

  return (
    <>
      <span className={`inline-flex shrink-0 gap-1.5 ${small ? 'max-sm:flex-col' : 'flex-wrap'}`}>
      <span className="inline-flex">
        <button type="button" className={`btn btn-quiet ${small ? 'btn-sm' : ''} ${room && !small ? '!rounded-r-none' : ''}`} disabled={state !== 'idle'} aria-label={`${called ? 'Call again' : 'Call'}${token ? ` token ${token}` : ''}${room ? ` to ${room}` : ''}`}
          onClick={() => (room ? call(room) : setAsking(true))}>
          <Megaphone className={`w-4 h-4 ${state === 'calling' ? 'ringing' : ''}`} />{called ? 'Call again' : 'Call'}
        </button>
        {room && !small && <button type="button" className="btn btn-quiet !rounded-l-none !border-l-0 !px-3 !font-normal text-muted-navy" title="Change the room of this computer" onClick={() => setAsking(true)}><span className="max-w-[8rem] truncate">{room}</span></button>}
      </span>
      {visit && called && Date.now() - calledAt >= ON_SCREEN && <button type="button" className={`btn btn-quiet ${small ? 'btn-sm' : ''}`} disabled={state !== 'idle'} aria-label={`Skip token ${token}, the patient did not come`} title="The patient did not come. They stay in the list, behind the others." onClick={skip}><SkipForward className="w-4 h-4" />Skip</button>}
      </span>
      {asking && <RoomDialog onClose={() => setAsking(false)} onSaved={room ? undefined : call} />}
    </>
  );
};
