import React, { useState } from 'react';
import { Pencil, RotateCcw } from 'lucide-react';
import { savePatientDetailsApi } from '../../services/api';
import { DetailsDraft, detailsToSend, LastingFields } from '../../components/LastingDetails';
import { Modal } from '../../components/Modal';
import { bloodGroupOf } from '../../clinical/pathway';
import { errorText, notify } from '../../utils/notify';
import { PatientChart, PrescriptionItem } from '../../types';
import { StatusBadge } from '../../components/StatusBadge';
import { directions, FREQUENCIES, quantityFor } from '../../clinical/directions';
import { defaultsFor } from '../../clinical/catalog';
import { LabResult, ScanResult } from './TestsTab';
import { niceDate } from '../../clinical/hospitalDay';

const List: React.FC<{ title: string; values?: string[] }> = ({ title, values }) => (
  <div><p className="text-xs font-bold text-muted-navy">{title}</p><p className="text-sm">{values?.filter(Boolean).join(', ') || 'None recorded'}</p></div>
);

/** Older prescriptions only hold text, so fill the structured fields from the usual dose for the doctor to confirm. */
const toDraftItem = (item: PrescriptionItem): PrescriptionItem => {
  if (item.frequencyCode && item.doseAmount && item.route) return { ...item };
  const base = { ...defaultsFor(item.medicineName), ...Object.fromEntries(Object.entries(item).filter(([, v]) => v !== '' && v != null)) } as PrescriptionItem;
  base.frequencyCode = item.frequencyCode || FREQUENCIES.find(f => f.label.toLowerCase() === item.frequency?.toLowerCase())?.code || base.frequencyCode;
  return { ...base, quantity: quantityFor(base) };
};

export const HistoryTab: React.FC<{ chart: PatientChart; currentVisitId: string; canRepeat: boolean; onRepeat: (items: PrescriptionItem[]) => void; onChange: () => Promise<void> }> = ({ chart, currentVisitId, canRepeat, onRepeat, onChange }) => {
  const [draft, setDraft] = useState<DetailsDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await savePatientDetailsApi(chart.patient.patientId, detailsToSend(draft!));
      await onChange();
      setDraft(null);
      notify.success('Saved. The next visit starts with these details.');
    } catch (err) {
      notify.error(errorText(err, 'The details were not saved.'));
    } finally {
      setSaving(false);
    }
  };
  const { patient } = chart;
  const past = chart.visits.filter(v => v.visitId !== currentVisitId);
  return (
    <div className="space-y-4">
      <section className="card p-4 md:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-bold">Kept for every visit</h2><button className="btn btn-sm btn-quiet" onClick={() => setDraft({})}><Pencil className="w-4 h-4" />Update</button></div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <List title="Sex" values={[patient.gender]} />
        <List title="Blood group" values={[bloodGroupOf(patient.bloodGroup) + (patient.bloodGroupConfirmedAt ? `, tested here ${niceDate(patient.bloodGroupConfirmedAt)}` : '')]} />
        <List title="Height" values={patient.heightCm ? [`${patient.heightCm} cm`] : []} />
        <List title="Allergies" values={patient.allergies} />
        <List title="Long-term conditions" values={patient.chronicConditions} />
        <List title="Surgeries" values={patient.previousSurgeries} />
        <List title="Medicines taken every day" values={patient.longTermMedicines} />
        <List title="Family history" values={patient.familyHistory} />
        </div>
      </section>
      {draft && <Modal wide title="Details kept for every visit" onClose={() => setDraft(null)} footer={<><button className="btn btn-quiet" onClick={() => setDraft(null)}>Cancel</button><button className="btn btn-primary" form="details" disabled={saving} aria-busy={saving}>Save details</button></>}>
        <form id="details" onSubmit={save} className="space-y-3">
          <LastingFields patient={patient} draft={draft} onChange={c => setDraft(d => ({ ...d, ...c }))} mayChangeGroup />
          <label className="block sm:w-1/2 sm:pr-1.5"><span className="label">Height, cm</span><input type="number" min="30" max="250" step="0.5" className="field" value={draft.heightCm ?? patient.heightCm ?? ''} onChange={e => setDraft(d => ({ ...d, heightCm: e.target.value }))} /></label>
          <p className="hint">Write a comma between two entries.</p>
        </form></Modal>}
      {past.length === 0 && <p className="card p-6 text-sm text-center text-muted-navy">This is the patient’s first visit.</p>}
      {past.map(v => {
        const note = chart.notes.find(n => n.visitId === v.visitId);
        const rx = chart.prescriptions.filter(p => p.visitId === v.visitId && p.status !== 'CANCELLED');
        return (
          <details key={v.visitId} className="card group">
            <summary className="cursor-pointer px-4 py-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
              <strong className="tabular">{niceDate(v.registrationDate)}</strong>
              <span className="flex-1 min-w-[10rem]">{note?.primaryDiagnosis || v.reasonForVisit}</span>
              <StatusBadge status={v.status} />
            </summary>
            <div className="px-4 pb-4 space-y-3 text-sm border-t border-border-gray pt-3">
              {!note && !rx.length && <p className="text-muted-navy">No note was written for this visit.</p>}
              {note && <>
                <p><strong>Seen by:</strong> {note.doctorName}</p>
                {note.chiefComplaint && <p><strong>Complaint:</strong> {note.chiefComplaint}</p>}
                {note.historyOfPresentIllness && <p className="whitespace-pre-line"><strong>History:</strong> {note.historyOfPresentIllness}</p>}
                {note.physicalExam && <p className="whitespace-pre-line"><strong>Examination:</strong> {note.physicalExam}</p>}
                {note.assessment && <p className="whitespace-pre-line"><strong>Assessment:</strong> {note.assessment}</p>}
                {!!note.treatments?.length && <p><strong>Treatment:</strong> {note.treatments.map(t => t.name).join(', ')}</p>}
              </>}
              {rx.map(p => (
                <div key={p.prescriptionId} className="border border-border-gray rounded-xl p-3">
                  <div className="flex items-center justify-between gap-2"><strong>Medicines</strong>{canRepeat && <button className="btn btn-sm btn-quiet" onClick={() => onRepeat(p.items.map(toDraftItem))}><RotateCcw className="w-4 h-4" />Prescribe again</button>}</div>
                  <ul className="mt-1.5 space-y-1">{p.items.map((m, i) => <li key={i}><strong>{m.medicineName}</strong> {directions(m)}</li>)}</ul>
                </div>
              ))}
              {chart.labOrders.filter(o => o.visitId === v.visitId && o.orderStatus === 'COMPLETED').map(o => <LabResult key={o.orderId} order={o} />)}
              {chart.radiologyOrders.filter(o => o.visitId === v.visitId && o.orderStatus === 'COMPLETED').map(o => <ScanResult key={o.orderId} order={o} />)}
            </div>
          </details>
        );
      })}
    </div>
  );
};
