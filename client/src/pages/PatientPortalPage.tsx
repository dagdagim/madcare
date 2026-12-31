import React, { useEffect, useState } from 'react';
import { getMyChartApi } from '../services/api';
import { PatientChart } from '../types';
import { StatusBadge } from '../components/StatusBadge';
import { CarePathway } from '../components/CarePathway';
import { VisitSummary } from '../components/VisitSummary';
import { bloodGroupOf, isClosed } from '../clinical/pathway';
import { directions, directionsAm } from '../clinical/directions';
import { hospitalDate } from '../clinical/hospitalDay';
import { errorText } from '../utils/notify';
import { LabResult, ScanResult } from './doctor/TestsTab';

const day = (d: string) => new Date(d.length === 10 ? `${d}T00:00` : d).toLocaleDateString(undefined, { dateStyle: 'medium' });

export const PatientPortalPage: React.FC = () => {
  const [chart, setChart] = useState<PatientChart | null>(null);
  const [error, setError] = useState('');
  const [openVisit, setOpenVisit] = useState('');

  useEffect(() => {
    getMyChartApi().then(res => setChart(res.data)).catch(err => setError(errorText(err, 'Your record could not be loaded.')));
  }, []);

  if (error) return <div className="p-6"><p className="card p-6 text-sm">{error}</p></div>;
  if (!chart) return <p className="p-10 text-center text-sm text-muted-navy">Opening your record…</p>;

  const { patient } = chart;
  const current = chart.visits.find(v => !isClosed(v.status));
  const medicines = chart.prescriptions.filter(rx => rx.status !== 'CANCELLED');
  const labs = chart.labOrders.filter(o => o.orderStatus === 'COMPLETED');
  const scans = chart.radiologyOrders.filter(o => o.orderStatus === 'COMPLETED');
  const today = hospitalDate();
  const upcoming = chart.appointments.filter(a => a.date >= today && !['Completed', 'Cancelled', 'No-show', 'Awaiting payment'].includes(a.status));
  const summaryVisit = chart.visits.find(v => v.visitId === openVisit);
  const summaryNote = chart.notes.find(n => n.visitId === openVisit);

  return (
    <div className="p-4 md:p-6 space-y-5 max-w-5xl">
      <div><h1 className="text-2xl font-bold">{patient.fullName}</h1><p className="hint">{patient.patientId}, {patient.age} years, {patient.gender}, blood group {bloodGroupOf(patient.bloodGroup)}</p></div>
      {current && <section className="card p-4 md:p-5 space-y-3"><div className="flex flex-wrap justify-between gap-2"><h2 className="font-bold">Your visit today, token {current.queueToken}</h2><StatusBadge status={current.status} /></div><CarePathway status={current.status} /></section>}

      <div className="grid md:grid-cols-2 gap-5 items-start">
        <section className="card p-4 md:p-5"><h2 className="font-bold mb-2">Appointments</h2>
          {upcoming.map(a => <div key={a.appointmentId} className="py-2 border-t border-border-gray text-sm"><p className="font-semibold">{day(a.date)}, {a.timeSlot}</p><p className="text-muted-navy">{a.doctorName}, {a.reason}</p></div>)}
          {!upcoming.length && <p className="text-sm text-muted-navy">You have no appointments coming up.</p>}
        </section>
        <section className="card p-4 md:p-5"><h2 className="font-bold mb-2">Allergies and conditions</h2>
          <p className="text-sm"><strong>Allergies:</strong> {patient.allergies?.join(', ') || 'None recorded'}</p><p className="text-sm mt-1"><strong>Long-term conditions:</strong> {patient.chronicConditions?.join(', ') || 'None recorded'}</p>
          <p className="hint mt-2">Tell reception if anything here is wrong or missing.</p>
        </section>
      </div>

      <section className="card p-4 md:p-5"><h2 className="font-bold mb-2">Medicines / መድኃኒቶች</h2>
        {medicines.map(rx => <div key={rx.prescriptionId} className="py-3 border-t border-border-gray text-sm space-y-2">
          <p className="flex justify-between gap-2 hint"><span>{day(rx.createdAt)}, {rx.doctorName}</span><StatusBadge status={rx.status} /></p>
          {rx.items.map((m, i) => <div key={i}><p className="font-semibold">{m.medicineName}</p><p>{directions(m)} {m.instructions}</p>{directionsAm(m) && <p lang="am">{directionsAm(m)}</p>}</div>)}
        </div>)}
        {!medicines.length && <p className="text-sm text-muted-navy">No medicines have been prescribed.</p>}
      </section>

      <section className="space-y-3"><h2 className="font-bold">Test results</h2>
        {labs.map(o => <LabResult key={o.orderId} order={o} forPatient />)}{scans.map(o => <ScanResult key={o.orderId} order={o} />)}
        {!labs.length && !scans.length && <p className="card p-4 text-sm text-muted-navy">No results yet.</p>}
        {(labs.length > 0 || scans.length > 0) && <p className="hint">Ask your doctor what a result means for you before changing any treatment.</p>}
      </section>

      <section className="card p-4 md:p-5"><h2 className="font-bold mb-2">Past visits</h2>
        {chart.visits.map(v => { const note = chart.notes.find(n => n.visitId === v.visitId && n.status === 'SIGNED'); return (
          <div key={v.visitId} className="py-2.5 border-t border-border-gray text-sm flex flex-wrap items-center justify-between gap-2"><span><strong>{day(v.registrationDate)}</strong><span className="block text-muted-navy">{note?.primaryDiagnosis || v.reasonForVisit}</span></span>
            {note ? <button className="btn btn-sm btn-quiet" onClick={() => setOpenVisit(v.visitId)}>Open summary</button> : <StatusBadge status={v.status} />}</div>); })}
        {!chart.visits.length && <p className="text-sm text-muted-navy">No visits yet.</p>}
      </section>
      {summaryVisit && summaryNote && <VisitSummary patient={patient} visit={summaryVisit} note={summaryNote} onClose={() => setOpenVisit('')} prescriptions={chart.prescriptions.filter(x => x.visitId === openVisit)} labOrders={chart.labOrders.filter(x => x.visitId === openVisit)} radiologyOrders={chart.radiologyOrders.filter(x => x.visitId === openVisit)} />}
    </div>
  );
};

export default PatientPortalPage;
