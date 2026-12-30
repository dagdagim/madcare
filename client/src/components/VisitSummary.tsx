import React from 'react';
import { Printer } from 'lucide-react';
import { Modal } from './Modal';
import { Consultation, Patient, Prescription, LaboratoryOrder, RadiologyOrder, Visit } from '../types';
import { directions, directionsAm } from '../clinical/directions';
import { niceDate } from '../clinical/hospitalDay';

interface Props {
  patient: Patient;
  visit: Visit;
  note: Consultation;
  prescriptions: Prescription[];
  labOrders: LaboratoryOrder[];
  radiologyOrders: RadiologyOrder[];
  onClose: () => void;
}

const Section: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <section className="pt-4">
    <h3 className="text-sm font-bold border-b border-border-gray pb-1 mb-2">{title}</h3>
    <div className="text-sm space-y-2">{children}</div>
  </section>
);

/** The sheet a patient takes home: what was found, what to take, what to do next. */
export const VisitSummary: React.FC<Props> = ({ patient, visit, note, prescriptions, labOrders, radiologyOrders, onClose }) => {
  const medicines = prescriptions.filter(rx => rx.status !== 'CANCELLED').flatMap(rx => rx.items);
  const labs = labOrders.filter(o => o.orderStatus === 'COMPLETED');
  const scans = radiologyOrders.filter(o => o.orderStatus === 'COMPLETED');
  return (
    <Modal title="Visit summary for the patient" wide onClose={onClose} footer={<>
      <button className="btn btn-quiet" onClick={onClose}>Close</button>
      <button className="btn btn-primary" onClick={() => window.print()}><Printer className="w-4 h-4" />Print or save as PDF</button>
    </>}>
      <div data-print>
        <div className="flex flex-wrap justify-between gap-3 border-b-2 border-deep-navy pb-3">
          <div>
            <p className="text-lg font-bold">MediCare General Hospital</p>
            <p className="hint">Visit summary, {niceDate(visit.registrationDate)}</p>
          </div>
          <div className="text-sm sm:text-right">
            <p className="font-bold">{patient.fullName}</p>
            <p className="hint">{patient.patientId}, {patient.age} years, {patient.gender}</p>
          </div>
        </div>

        <Section title="What we found">
          {(note.diagnoses?.length ? note.diagnoses.map(d => `${d.name}${d.certainty === 'suspected' ? ' (suspected)' : ''}`) : [note.primaryDiagnosis, ...(note.secondaryDiagnoses || [])])
            .filter(Boolean).map(name => <p key={name} className="font-semibold">{name}</p>)}
          {labs.flatMap(o => o.tests).map((t, i) => <p key={i}>{t.testName}: {t.resultValue}</p>)}
          {scans.map(s => <p key={s.orderId}>{s.modality}, {s.bodyPart}: {s.impression}</p>)}
        </Section>

        {medicines.length > 0 && <Section title="Your medicines / መድኃኒቶችዎ">
          {medicines.map((m, i) => (
            <div key={i} className="break-inside-avoid">
              <p className="font-semibold">{m.medicineName}{m.fulfilment === 'EXTERNAL' ? ' (buy at an outside pharmacy)' : ''}</p>
              <p>{directions(m)} {m.instructions}</p>
              {directionsAm(m) && <p lang="am">{directionsAm(m)}</p>}
            </div>
          ))}
        </Section>}

        {!!note.treatments?.length && <Section title="Treatment given or planned">
          {note.treatments.map((t, i) => <p key={i}>{t.name}{t.details ? `: ${t.details}` : ''}{t.status === 'DONE' ? ' (done)' : ''}</p>)}
        </Section>}

        {note.advice && <Section title="Advice"><p className="whitespace-pre-line">{note.advice}</p></Section>}
        {note.returnPrecautions && <Section title="Come back at once if"><p className="whitespace-pre-line">{note.returnPrecautions}</p></Section>}
        {note.referral && <Section title="Referral"><p className="whitespace-pre-line">{note.referral}</p></Section>}
        {note.followUpDate && <Section title="Next appointment"><p className="font-semibold">{niceDate(note.followUpDate)}</p></Section>}

        <div className="mt-8 grid grid-cols-2 gap-8 text-sm">
          <p>Doctor: <strong>{note.doctorName}</strong></p>
          <p className="border-t border-deep-navy pt-1">Signature and stamp</p>
        </div>
      </div>
    </Modal>
  );
};
