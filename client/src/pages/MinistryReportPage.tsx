import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { FileSpreadsheet, FileText, Printer } from 'lucide-react';
import { getMinistryReportApi } from '../services/api';
import { IMinistryReport } from '../types';
import { useAuth } from '../context/AuthContext';
import { hospitalDate } from '../clinical/hospitalDay';
import { lastEthiopianMonths, lastGregorianMonths } from '../clinical/ethiopianDate';
import { downloadExcel, downloadPdf, Facility, fitsPdf, tablesOf } from '../utils/ministryReport';
import { errorText, notify } from '../utils/notify';

const KEY = 'medicare_facility';
const saved = (): Partial<Facility> => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; } };
const plain = (date: string) => new Date(`${date}T12:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

export const MinistryReportPage: React.FC = () => {
  const { user } = useAuth();
  const today = hospitalDate();
  const months = useMemo(() => ({ ethiopian: lastEthiopianMonths(today), gregorian: lastGregorianMonths(today) }), [today]);
  const [calendar, setCalendar] = useState<'ethiopian' | 'gregorian' | 'custom'>('ethiopian');
  const [period, setPeriod] = useState(months.ethiopian[1]);
  const [facility, setFacility] = useState<Facility>({ name: 'MediCare General Hospital', region: '', preparedBy: user?.name || '', checkedBy: '', ...saved() });
  const [report, setReport] = useState<IMinistryReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [making, setMaking] = useState('');

  const valid = !!period.from && !!period.to && period.from <= period.to;
  const load = useCallback(async () => {
    if (!valid) return;
    setLoading(true);
    try {
      setReport((await getMinistryReportApi(period.from, period.to)).data);
      setError('');
    } catch (err) {
      setReport(null);
      setError(errorText(err, 'The report could not be made.'));
    } finally {
      setLoading(false);
    }
  }, [period.from, period.to, valid]);
  useEffect(() => { load(); }, [load]);

  const choose = (c: typeof calendar) => {
    setCalendar(c);
    setPeriod(c === 'custom' ? { id: 'custom', label: '', from: period.from, to: period.to } : months[c][1]);
  };
  const set = (changes: Partial<Facility>) => { const next = { ...facility, ...changes }; setFacility(next); localStorage.setItem(KEY, JSON.stringify(next)); };
  const make = async (kind: string, work: () => Promise<void>) => {
    setMaking(kind);
    try { await work(); } catch { notify.error(`The ${kind} file could not be made. Check the connection and try again.`); } finally { setMaking(''); }
  };
  const pdf = () => (fitsPdf(report!, facility) ? make('PDF', () => downloadPdf(report!, facility, period.label)) : notify.error('The PDF file supports Latin letters only. For Amharic text, use Print and choose “Save as PDF”.'));
  const ready = !!report && !loading && report.from === period.from && report.to === period.to;

  return (
    <div className="p-4 md:p-6 space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="text-2xl font-bold">Ministry report</h1><p className="hint max-w-2xl">Monthly totals in the style of the Ministry of Health HMIS form. No patient names are included.</p></div>
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-quiet" disabled={!ready} onClick={() => window.print()}><Printer className="w-4 h-4" />Print</button>
          <button className="btn btn-quiet" disabled={!ready || !!making} onClick={() => make('Excel', () => downloadExcel(report!, facility, period.label))}><FileSpreadsheet className="w-4 h-4" />{making === 'Excel' ? 'Making…' : 'Excel'}</button>
          <button className="btn btn-primary" disabled={!ready || !!making} onClick={pdf}><FileText className="w-4 h-4" />{making === 'PDF' ? 'Making…' : 'PDF'}</button>
        </div>
      </div>

      <section className="card p-4 md:p-5 grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-x-8 gap-y-5">
        <div className="space-y-3">
          <fieldset><legend className="label">Calendar</legend><div className="flex flex-wrap gap-2">{([['ethiopian', 'Ethiopian'], ['gregorian', 'Gregorian'], ['custom', 'Choose dates']] as const).map(([id, label]) => <button key={id} type="button" aria-pressed={calendar === id} className={`btn btn-sm ${calendar === id ? 'btn-primary' : 'btn-quiet'}`} onClick={() => choose(id)}>{label}</button>)}</div></fieldset>
          {calendar === 'custom' ? <div className="grid grid-cols-2 gap-3">
            <label><span className="label">First day</span><input type="date" max={today} className="field" value={period.from} onChange={e => setPeriod({ ...period, from: e.target.value })} /></label>
            <label><span className="label">Last day</span><input type="date" className="field" value={period.to} onChange={e => setPeriod({ ...period, to: e.target.value })} /></label></div>
            : <label className="block"><span className="label">Month</span><select className="field" value={period.id} onChange={e => setPeriod(months[calendar].find(m => m.id === e.target.value)!)}>{months[calendar].map(m => <option key={m.id} value={m.id}>{m.label}</option>)}</select></label>}
          <p className="text-sm">{valid ? `${plain(period.from)} to ${plain(period.to)}` : 'The last day must be after the first day.'}</p>
          <p className="hint">Hospital reports were due by the 8th of the next month in the 2013 Ministry guide. Confirm the date, the period and the form with your health bureau.</p>
        </div>
        <div className="grid sm:grid-cols-2 gap-3 content-start">
          <label><span className="label">Hospital</span><input className="field" value={facility.name} onChange={e => set({ name: e.target.value })} /></label>
          <label><span className="label">Region and woreda</span><input className="field" value={facility.region} onChange={e => set({ region: e.target.value })} /></label>
          <label><span className="label">Prepared by</span><input className="field" value={facility.preparedBy} onChange={e => set({ preparedBy: e.target.value })} /></label>
          <label><span className="label">Checked by</span><input className="field" value={facility.checkedBy} onChange={e => set({ checkedBy: e.target.value })} /></label>
        </div>
      </section>

      {error && <p className="card p-4 text-sm text-rose-800">{error} <button className="underline font-semibold" onClick={load}>Try again</button></p>}
      {report && !report.complete && ready && <p className="rounded-xl border border-amber-200 bg-amber-50 text-amber-900 text-sm p-3.5"><strong>This period is not over yet.</strong> The numbers will still change.</p>}
      {!report && loading && <p className="card p-10 text-center text-sm text-muted-navy">Counting…</p>}

      {report && (
        <article data-print className={`card p-4 md:p-6 space-y-7 transition-opacity ${loading ? 'opacity-50' : ''}`}>
          <header className="border-b-2 border-deep-navy pb-4 flex flex-wrap justify-between gap-4">
            <div><h2 className="text-xl font-bold">Monthly health service report</h2><p className="text-sm">{facility.name}{facility.region ? `, ${facility.region}` : ''}</p></div>
            <div className="text-sm sm:text-right"><p className="font-bold">{period.label || 'Chosen dates'}</p><p>{plain(report.from)} to {plain(report.to)}</p></div>
          </header>
          {tablesOf(report).map(t => (
            <section key={t.title} className="break-inside-avoid">
              <h3 className="font-bold mb-2">{t.title}</h3>
              {!t.rows.length ? <p className="text-sm text-muted-navy">{t.empty}</p> : (
                <div className="overflow-x-auto"><table className={`text-sm ${t.head.length > 3 ? 'w-full' : 'w-full max-w-xl'}`}>
                  <thead><tr className="border-b border-deep-navy text-left text-xs">{t.head.map((h, i) => <th key={h} scope="col" className={`py-1.5 pr-3 align-bottom font-semibold ${/^(No\.|Code|Diagnosis|Cause|Visits|Inpatients|Outcome|Measure|Test|Type)$/.test(h) ? '' : 'text-right'} ${i ? 'pl-2' : ''}`}>{h.replace('-', '\u2011')}</th>)}</tr></thead>
                  <tbody>{t.rows.map((row, i) => <tr key={i} className={`border-b border-border-gray ${/^All /.test(String(row[0])) ? 'font-bold' : ''}`}>{row.map((c, j) => { const left = /^(No\.|Code|Diagnosis|Cause|Visits|Inpatients|Outcome|Measure|Test|Type)$/.test(t.head[j]); return <td key={j} className={`py-1.5 pr-3 ${left ? '' : 'text-right'} ${j ? 'pl-2' : ''} ${c === 0 ? 'text-muted-navy' : ''}`}>{c}</td>; })}</tr>)}</tbody>
                </table></div>)}
              {t.note && <p className="hint mt-2">{t.note}</p>}
            </section>
          ))}
          <footer className="text-sm flex flex-wrap gap-x-10 gap-y-4 pt-4"><span>Prepared by: {facility.preparedBy || '____________________'}</span><span>Checked by: {facility.checkedBy || '____________________'}</span><span>Signature and stamp: ____________________</span></footer>
        </article>
      )}
    </div>
  );
};

export default MinistryReportPage;
