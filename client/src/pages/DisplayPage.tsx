import React, { useCallback, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { Maximize, Volume2, VolumeX, WifiOff } from 'lucide-react';
import { getDisplayApi, SOCKET_URL } from '../services/api';
import { IDisplay, IRoomCall } from '../types';
import { Count } from '../components/Count';
import { useRows } from '../utils/motion';
import { clock } from '../clinical/hospitalDay';

const HOLD = 8000;
const idOf = (c: IRoomCall) => `${c.token}|${new Date(c.calledAt).getTime()}`;
const ROOMS_AM: Array<[RegExp, string]> = [[/^room\s*/i, 'ክፍል '], [/^triage/i, 'ትሪያጅ'], [/^laboratory|^lab\b/i, 'ላቦራቶሪ'], [/^radiology/i, 'ራዲዮሎጂ'], [/^pharmacy/i, 'ፋርማሲ'], [/^reception/i, 'እንግዳ መቀበያ']];
const roomAm = (room: string) => ROOMS_AM.reduce((text, [en, am]) => text.replace(en, am), room);

/** Two soft notes, made in the browser so no sound file is needed. */
const chime = (audio: AudioContext) => [660, 880].forEach((pitch, i) => {
  const tone = audio.createOscillator(), volume = audio.createGain(), start = audio.currentTime + i * 0.28;
  tone.frequency.value = pitch;
  volume.gain.setValueAtTime(0.0001, start);
  volume.gain.exponentialRampToValueAtTime(0.25, start + 0.03);
  volume.gain.exponentialRampToValueAtTime(0.0001, start + 0.9);
  tone.connect(volume).connect(audio.destination);
  tone.start(start);
  tone.stop(start + 1);
});
const say = (call: IRoomCall) => {
  if (!('speechSynthesis' in window)) return;
  const words = new SpeechSynthesisUtterance(`Token ${call.token.replace('-', ' ').split('').join(' ')}. Please go to ${call.room}.`);
  words.lang = 'en-GB';
  words.rate = 0.85;
  speechSynthesis.speak(words);
};

/** Open this on the waiting-room TV. It needs no sign-in, so it shows tokens and rooms only, never a name. */
export const DisplayPage: React.FC = () => {
  const [data, setData] = useState<IDisplay | null>(null);
  const [current, setCurrent] = useState<IRoomCall | null>(null);
  const [online, setOnline] = useState(true);
  const [now, setNow] = useState(new Date());
  const clockError = useRef(0);
  const [sound, setSound] = useState(false);
  const audio = useRef<AudioContext>();
  const soundOn = useRef(false);
  const seen = useRef<Set<string> | null>(null);
  const waiting = useRef<IRoomCall[]>([]);
  const holding = useRef<ReturnType<typeof setTimeout>>();

  /** Calls made close together are shown one after another, so nobody's number flashes past. */
  const next = useCallback(() => {
    holding.current = undefined;
    const call = waiting.current.shift();
    if (!call) return;
    setCurrent(call);
    if (soundOn.current && audio.current) { chime(audio.current); setTimeout(() => say(call), 1100); }
    holding.current = setTimeout(next, HOLD);
  }, []);
  const add = useCallback((call: IRoomCall) => {
    if (seen.current?.has(idOf(call))) return;
    (seen.current ||= new Set()).add(idOf(call));
    waiting.current.push(call);
    if (!holding.current) next();
  }, [next]);

  const load = useCallback(async () => {
    try {
      const { data: fresh } = await getDisplayApi();
      clockError.current = new Date(fresh.now).getTime() - Date.now();
      setData(fresh);
      setOnline(true);
      if (seen.current) [...fresh.calls].reverse().forEach(add);
      else {
        seen.current = new Set(fresh.calls.map(idOf));
        setCurrent(fresh.calls[0] || null);
      }
      if (!fresh.calls.length && !holding.current) setCurrent(null);
    } catch {
      setOnline(false);
    }
  }, [add]);

  useEffect(() => {
    load();
    const poll = setInterval(load, 15000), tick = setInterval(() => setNow(new Date()), 1000);
    const socket = io(`${SOCKET_URL}/display`, { path: '/socket.io' });
    socket.on('call', (call: IRoomCall) => { add(call); load(); });
    socket.on('connect', load);
    socket.on('disconnect', () => setOnline(false));
    let lock: any;
    const keepAwake = () => document.visibilityState === 'visible' && (navigator as any).wakeLock?.request('screen').then((l: any) => { lock = l; }).catch(() => undefined);
    keepAwake();
    document.addEventListener('visibilitychange', keepAwake);
    return () => { clearInterval(poll); clearInterval(tick); clearTimeout(holding.current); socket.disconnect(); lock?.release?.(); document.removeEventListener('visibilitychange', keepAwake); };
  }, [load, add]);

  const toggleSound = () => {
    audio.current ||= new AudioContext();
    audio.current.resume();
    soundOn.current = !soundOn.current;
    setSound(soundOn.current);
    if (soundOn.current) chime(audio.current);
    else window.speechSynthesis?.cancel();
  };

  const calledBefore = useRows<HTMLUListElement>(String(!data), '#1f6f6c');
  // A call stays big for two minutes. Then it moves to "Called before", also when the connection is lost.
  const isNew = (c: IRoomCall) => now.getTime() + clockError.current - new Date(c.calledAt).getTime() < (data?.onScreen ?? 120000);
  const shown = current && isNew(current) ? current : null;
  const others = (data?.calls || []).filter((c, i, all) => c.token !== shown?.token && all.findIndex(x => x.token === c.token) === i);
  const also = shown ? others.filter(isNew).slice(0, 4) : [];
  const recent = others.filter(c => !also.includes(c)).slice(0, 5);
  const counts = data && ([['Triage', 'ትሪያጅ', data.waiting.triage], ['Doctor', 'ሐኪም', data.waiting.doctor], ['Pharmacy', 'ፋርማሲ', data.waiting.pharmacy]] as const);

  return (
    <div className="tv min-h-screen bg-deep-navy text-white flex flex-col">
      <header className="flex items-center justify-between gap-4 px-[3vw] py-[2.2vh]">
        <p className="tv-m font-bold flex items-center gap-[.6em]"><svg viewBox="0 0 32 32" className="w-[1.5em] h-[1.5em]" aria-hidden="true"><rect width="32" height="32" rx="8" fill="#79CFC5" /><path d="M13 7h6v6h6v6h-6v6h-6v-6H7v-6h6z" fill="#17324D" /></svg>MediCare General Hospital</p>
        <div className="flex items-center gap-4">
          {!online && <p role="status" className="flex items-center gap-2 rounded-xl bg-amber-300 text-deep-navy font-bold px-3 py-1.5 text-sm"><WifiOff className="w-4 h-4" />Reconnecting. Listen for staff.</p>}
          <span className="tv-buttons flex gap-1">
            <button className="p-3 rounded-xl hover:bg-white/10 focus-visible:!outline-white" onClick={toggleSound} aria-pressed={sound} aria-label={sound ? 'Turn sound off' : 'Turn sound on'} title={sound ? 'Turn sound off' : 'Turn sound on'}>{sound ? <Volume2 className="w-6 h-6" /> : <VolumeX className="w-6 h-6" />}</button>
            <button className="p-3 rounded-xl hover:bg-white/10 focus-visible:!outline-white" onClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.())} aria-label="Full screen" title="Full screen"><Maximize className="w-6 h-6" /></button>
          </span>
          <p className="tv-m font-bold tabular">{clock(now)}</p>
        </div>
      </header>

      <main className="flex-1 grid lg:grid-cols-[minmax(0,1fr)_32vw]">
        <section className="px-[3vw] py-[3vh] flex flex-col justify-center" aria-live="assertive" aria-atomic="true">
          {shown ? <>
            <p className="flaps" key={idOf(shown)} aria-hidden="true">{shown.token.split('').map((c, i) => c === '-' ? <span key={i} className="w-[.12em]" /> : <span key={i} className="flap" style={{ animationDelay: `${i * 90}ms` }}>{c}</span>)}</p>
            <p className="sr-only">Token {shown.token}, please go to {shown.room}</p>
            <div key={`${idOf(shown)} room`} className="tv-room">
            <p className="tv-m text-white/80 mt-[4vh]" aria-hidden="true">Please go to</p>
            <p className="tv-xl font-bold break-words" aria-hidden="true">{shown.room}</p>
            <p lang="am" className="tv-l text-soft-aqua mt-[1.5vh]" aria-hidden="true">እባክዎ ወደ {roomAm(shown.room)} ይሂዱ</p></div>
            {also.length > 0 && <div className="mt-[4vh] border-t border-white/20 pt-[2vh]"><h2 className="tv-s text-white/75">Also called now</h2><ul className="flex flex-wrap gap-x-[3.5vw] gap-y-[1vh] mt-[.6vh]">{also.map(c => <li key={idOf(c)} className="tv-m"><strong className="tabular">{c.token}</strong> {c.room}</li>)}</ul></div>}
          </> : <>
            <p className="tv-xl font-bold">Please keep your ticket.</p>
            <p className="tv-l text-white/85 mt-[1vh]">Your number appears here when it is your turn.</p>
            <p lang="am" className="tv-l text-soft-aqua mt-[3vh]">ተራዎ ሲደርስ ቁጥርዎ እዚህ ይታያል።</p>
          </>}
        </section>
        <section className="bg-[#102638] px-[2.4vw] py-[3vh]">
          <h2 className="tv-s text-white/75">Called before</h2>
          <ul ref={calledBefore} className="relative">
            {recent.map(c => <li key={idOf(c)} className="flex items-center justify-between gap-4 border-b border-white/15 py-[1.9vh]"><strong className="tv-l tabular">{c.token}</strong><span className="tv-m text-right break-words min-w-0">{c.room}</span></li>)}
            {!recent.length && <li className="tv-m text-white/75 py-[2vh]">No earlier calls</li>}
          </ul>
        </section>
      </main>

      <footer className="bg-brand-700 px-[3vw] py-[2.2vh] flex flex-wrap items-baseline gap-x-[4vw] gap-y-2">
        <p className="tv-s">Patients waiting</p>
        {counts?.map(([name, am, n]) => <p key={name} className="tv-m"><strong className="tabular"><Count value={n} /></strong> {name} <span lang="am" className="text-white/80 tv-s">{am}</span></p>)}
        <p className="tv-s lg:ml-auto">Emergency patients are seen first.</p>
      </footer>
    </div>
  );
};

export default DisplayPage;
