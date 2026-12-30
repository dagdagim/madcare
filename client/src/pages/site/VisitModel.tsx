import React, { useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import type { Hospital } from '../../three/hospital';

const STATIONS = [
  { name: 'Reception', am: 'እንግዳ መቀበያ', text: 'Show your number, or pay the card fee here if you did not book online, and take your ticket.' },
  { name: 'Triage', am: 'ትሪያጅ', text: 'A nurse checks your temperature, blood pressure and pulse. The sickest people go first.' },
  { name: 'Doctor', am: 'ሐኪም', text: 'The doctor reads your record, examines you and explains what you need.' },
  { name: 'Laboratory', am: 'ላቦራቶሪ', text: 'Blood tests and scans are done in this building. Results go straight to the doctor.' },
  { name: 'Pharmacy', am: 'ፋርማሲ', text: 'The pharmacist checks your allergies and gives your medicines with written directions.' }
];

/** The hospital in 3D. The picture shows first; the model replaces it when it is ready, and the text works without either. */
export const VisitModel: React.FC = () => {
  const box = useRef<HTMLDivElement>(null);
  const labels = useRef<HTMLElement[]>([]);
  const model = useRef<Hospital>();
  const [station, setStation] = useState(0);
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    let gone = false, idle = 0;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const start = async () => {
      if (gone || (navigator as any).connection?.saveData) return;
      try {
        const { createHospital } = await import('../../three/hospital');
        if (gone || !box.current) return;
        model.current = createHospital(box.current, {
          labels: labels.current, still, onPick: i => { setPlaying(false); setStation(i); }, onReady: () => setReady(true)
        });
        if (new URLSearchParams(location.search).has('poster')) (window as any).hospitalModel = model.current;
        else setTimeout(() => model.current?.go(0), 350);
      } catch {
        setReady(false); // No WebGL: the picture stays.
      }
    };
    // The page comes first. The model waits until the browser has nothing else to do.
    const whenIdle = () => { idle = 'requestIdleCallback' in window ? requestIdleCallback(start, { timeout: 2500 }) : (setTimeout(start, 600) as unknown as number); };
    if (document.readyState === 'complete') whenIdle();
    else addEventListener('load', whenIdle, { once: true });
    return () => {
      gone = true;
      removeEventListener('load', whenIdle);
      window.cancelIdleCallback?.(idle);
      model.current?.dispose();
      model.current = undefined;
    };
  }, []);

  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    model.current?.go(station);
  }, [station]);
  useEffect(() => {
    if (!playing) return;
    const t = setTimeout(() => (station < STATIONS.length - 1 ? setStation(station + 1) : setPlaying(false)), 3600);
    return () => clearTimeout(t);
  }, [playing, station]);
  const play = () => {
    if (playing) return setPlaying(false);
    if (station === STATIONS.length - 1) setStation(0);
    setPlaying(true);
  };

  return (
    <div>
      <div className="visit-model relative w-full aspect-[5/4] sm:aspect-[16/11] select-none">
        <picture>
          <source media="(min-width: 640px)" srcSet="/hospital.webp" />
          <img src="/hospital-phone.webp" alt="Model of the hospital: reception, triage, doctor, laboratory and pharmacy around a courtyard" className={`absolute inset-0 w-full h-full object-contain transition-opacity duration-500 ${ready ? 'opacity-0' : ''}`} fetchPriority="high" />
        </picture>
        <div ref={box} className={`absolute inset-0 transition-opacity duration-500 ${ready ? '' : 'opacity-0'}`} />
        <div className={`pointer-events-none absolute inset-0 ${ready ? '' : 'opacity-0'}`} aria-hidden="true">
          {STATIONS.map((s, i) => <span key={s.name} ref={el => { if (el) labels.current[i] = el; }} className={`absolute left-0 top-0 whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-bold transition-colors ${i === station ? 'bg-[#F0B429] text-deep-navy' : 'hidden sm:block bg-white text-deep-navy border border-border-gray'}`}>{s.name}</span>)}
        </div>
      </div>

      <div className="mt-2">
        <ol className="relative grid grid-cols-5" aria-label="Steps of a visit">
          <li aria-hidden="true" className="absolute left-[10%] right-[10%] top-[21px] h-[3px] bg-border-gray"><span className="block h-full bg-[#F0B429] transition-[width] duration-700" style={{ width: `${(station / (STATIONS.length - 1)) * 100}%` }} /></li>
          {STATIONS.map((s, i) => (
            <li key={s.name} className="relative">
              <button onClick={() => { setPlaying(false); setStation(i); }} aria-current={i === station ? 'step' : undefined} className="w-full min-h-[56px] pt-3 pb-1 flex flex-col items-center gap-1.5 rounded-xl group">
                <span className={`w-5 h-5 rounded-full border-[3px] transition-colors duration-500 ${i === station ? 'bg-deep-navy border-[#F0B429]' : i < station ? 'bg-[#F0B429] border-[#F0B429]' : 'bg-white border-[#A9C4C6] group-hover:border-deep-navy'}`} />
                <span className={`text-xs ${i === station ? 'font-bold' : 'text-muted-navy group-hover:text-deep-navy'}`}>{s.name}</span>
              </button>
            </li>
          ))}
        </ol>
        <div className="mt-3 flex items-start gap-4">
          <p className="flex-1 min-h-[4.5rem] sm:min-h-[3.25rem]" aria-live="polite"><strong>{STATIONS[station].name}</strong> <span lang="am" className="text-muted-navy">{STATIONS[station].am}</span><span className="block text-sm">{STATIONS[station].text}</span></p>
          <button className="btn btn-quiet shrink-0 !min-h-[44px]" onClick={play}>{playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}{playing ? 'Stop' : 'Walk through a visit'}</button>
        </div>
      </div>
    </div>
  );
};
