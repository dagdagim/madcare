import React from 'react';
import { Printer } from 'lucide-react';
import { Patient, Prescription, PrescriptionItem } from '../types';
import { directions, directionsAm } from '../clinical/directions';
import { Modal } from './Modal';
import { known } from '../clinical/pathway';
import { niceDate } from '../clinical/hospitalDay';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  prescription: Prescription;
  patient?: Patient | null;
  /** Print only these medicines, for example the ones the patient must buy outside. */
  outOfStockItems?: PrescriptionItem[];
}

/** The paper prescription. It carries every detail an outside pharmacy needs, and space for a real signature and stamp. */
export const ExternalPrescriptionModal: React.FC<Props> = ({ isOpen, onClose, prescription, patient, outOfStockItems }) => {
  if (!isOpen) return null;
  const items = outOfStockItems?.length ? outOfStockItems : prescription.items;
  return (
    <Modal title="Prescription" wide onClose={onClose} footer={<>
      <button className="btn btn-quiet" onClick={onClose}>Close</button>
      <button className="btn btn-primary" onClick={() => window.print()}><Printer className="w-4 h-4" />Print or save as PDF</button>
    </>}>
      <div data-print className="space-y-5 text-sm">
        <div className="flex flex-wrap justify-between gap-3 border-b-2 border-deep-navy pb-3">
          <div><p className="text-lg font-bold">MediCare General Hospital</p><p className="hint">Prescription / የመድኃኒት ማዘዣ</p></div>
          <div className="sm:text-right"><p className="font-bold">{prescription.prescriptionId}</p><p className="hint">{niceDate(prescription.createdAt)}</p></div>
        </div>
        {prescription.status === 'CANCELLED' && <p className="border-2 border-rose-700 text-rose-800 font-bold p-3 rounded-xl">This prescription was cancelled. Do not dispense.</p>}
        <div className="grid sm:grid-cols-2 gap-x-6 gap-y-1">
          <p>Patient: <strong>{prescription.patientName}</strong></p>
          <p>Card number: <strong>{prescription.patientId}</strong></p>
          {patient && <p>Age and sex: <strong>{patient.age}, {patient.gender}</strong></p>}
          {prescription.diagnosis && <p>Diagnosis: <strong>{prescription.diagnosis}</strong></p>}
          {known(patient?.allergies).length > 0 && <p className="sm:col-span-2">Allergic to: <strong>{known(patient?.allergies).join(', ')}</strong></p>}
        </div>
        <ol className="border-y border-border-gray divide-y divide-border-gray">
          {items.map((m, i) => (
            <li key={i} className="py-3 flex justify-between gap-4 break-inside-avoid">
              <div><p className="font-bold">{i + 1}. {m.medicineName}</p><p>{directions(m)} {m.instructions}</p>{directionsAm(m) && <p lang="am">{directionsAm(m)}</p>}</div>
              <p className="shrink-0">Quantity <strong>{m.quantity}</strong></p>
            </li>
          ))}
        </ol>
        <div className="grid grid-cols-2 gap-8 pt-8">
          <p>Prescribed by <strong>{prescription.doctorName}</strong></p>
          <p className="border-t border-deep-navy pt-1">Signature, licence number and stamp</p>
        </div>
      </div>
    </Modal>
  );
};
